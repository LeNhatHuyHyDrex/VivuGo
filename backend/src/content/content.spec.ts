import { BadRequestException, NotFoundException } from '@nestjs/common';
import { PERMISSIONS_METADATA_KEY } from '../auth/auth.types';
import { AdminFeaturedController, AdminPlacesController, AdminSampleTripsController } from './content.controllers';
import { FeaturedService } from './featured.service';
import { parsePlaceInput, PlacesAdminService, slugify } from './places-admin.service';
import { SampleTripsService } from './sample-trips.service';

const actor = { id: '11111111-1111-4111-8111-111111111111', roles: ['ADMIN'] } as never;
const ID = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const item = (n: number, type = 'PLACE') => ({ id: ID(n), type, name: `Item ${n}`, location: { city: 'Huế' }, media: [] });

describe('FeaturedService', () => {
  const build = (rows: Array<Record<string, unknown>>, max?: number, catalogItems = rows.map((r) => item(Number(r.n)))) => {
    const prisma = {
      featuredSection: { findUnique: jest.fn().mockResolvedValue(max ? { maxItems: max } : null), upsert: jest.fn() },
      featuredItem: {
        findMany: jest.fn().mockResolvedValue(rows.map((r) => ({ entityType: 'PLACE', entityId: ID(Number(r.n)), ...r }))),
        findFirst: jest.fn().mockResolvedValue(null),
        findUnique: jest.fn(),
        create: jest.fn().mockResolvedValue({ id: ID(99) }),
        update: jest.fn(),
        delete: jest.fn(),
      },
      place: { findFirst: jest.fn().mockResolvedValue({ id: ID(1) }) },
      restaurant: { findFirst: jest.fn() },
      accommodation: { findFirst: jest.fn() },
      auditLog: { create: jest.fn() },
      $transaction: jest.fn((ops: unknown[]) => Promise.all(ops)),
    };
    const catalog = {
      resolvePersisted: jest.fn(async (refs: Array<{ id: string }>) => catalogItems.filter((c) => refs.some((r) => r.id === c.id))),
      listAllPersisted: jest.fn().mockResolvedValue({ data: [] }),
    };
    return { prisma, catalog, service: new FeaturedService(prisma as never, catalog as never) };
  };

  it('returns active items in curated order, limited to the configured max', async () => {
    const { service, prisma } = build([{ n: 3 }, { n: 1 }, { n: 2 }], 2, [item(3), item(1), item(2)]);
    const res = await service.publicList();
    expect(res.data.map((i) => i.id)).toEqual([ID(3), ID(1)]);
    expect(res.curated).toBe(true);
    expect(prisma.featuredItem.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { sectionKey: 'HOME_HIGHLIGHTS', active: true } }));
  });

  it('skips entities the catalog no longer resolves (inactive or deleted) and reports not curated when none remain', async () => {
    const { service } = build([{ n: 1 }, { n: 2 }], undefined, [item(2)]);
    expect((await service.publicList()).data.map((i) => i.id)).toEqual([ID(2)]);
    const empty = build([{ n: 1 }], undefined, []);
    expect(await empty.service.publicList()).toEqual({ data: [], curated: false, maxItems: 8 });
  });

  it('validates max items between 1 and 24', async () => {
    const { service } = build([]);
    await expect(service.setMax(actor, { maxItems: 0 })).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.setMax(actor, { maxItems: 25 })).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.setMax(actor, { maxItems: 'x' })).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.setMax(actor, { maxItems: 12 })).resolves.toEqual({ maxItems: 12 });
  });

  it('rejects bad types, ids, unknown entities and duplicates when adding', async () => {
    const { service, prisma } = build([]);
    await expect(service.add(actor, { entityType: 'HOTEL', entityId: ID(1) })).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.add(actor, { entityType: 'PLACE', entityId: 'nope' })).rejects.toBeInstanceOf(BadRequestException);
    prisma.place.findFirst.mockResolvedValueOnce(null);
    await expect(service.add(actor, { entityType: 'PLACE', entityId: ID(1) })).rejects.toBeInstanceOf(NotFoundException);
    prisma.featuredItem.findFirst.mockResolvedValueOnce({ id: 'x' });
    await expect(service.add(actor, { entityType: 'PLACE', entityId: ID(1) })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('appends new items at the end and writes an audit log', async () => {
    const { service, prisma } = build([]);
    prisma.featuredItem.findFirst.mockResolvedValueOnce(null).mockResolvedValueOnce({ sortOrder: 4 });
    await service.add(actor, { entityType: 'PLACE', entityId: ID(1) });
    expect(prisma.featuredItem.create).toHaveBeenCalledWith({ data: expect.objectContaining({ sortOrder: 5, active: true }) });
    expect(prisma.auditLog.create).toHaveBeenCalled();
  });

  it('reorders by writing sequential sortOrder and rejects foreign or duplicate ids', async () => {
    const { service, prisma } = build([]);
    prisma.featuredItem.findMany.mockResolvedValueOnce([{ id: 'a' }, { id: 'b' }]);
    await service.reorder(actor, { ids: ['b', 'a'] });
    expect(prisma.featuredItem.update).toHaveBeenCalledWith({ where: { id: 'b' }, data: { sortOrder: 0 } });
    expect(prisma.featuredItem.update).toHaveBeenCalledWith({ where: { id: 'a' }, data: { sortOrder: 1 } });
    await expect(service.reorder(actor, { ids: ['a', 'a'] })).rejects.toBeInstanceOf(BadRequestException);
    prisma.featuredItem.findMany.mockResolvedValueOnce([{ id: 'a' }]);
    await expect(service.reorder(actor, { ids: ['a', 'zzz'] })).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('SampleTripsService', () => {
  const build = (pinned: unknown[], pub: unknown[] = []) => {
    const prisma = {
      trip: { findFirst: jest.fn(), findMany: jest.fn(), update: jest.fn() },
      auditLog: { create: jest.fn() },
      $transaction: jest.fn((ops: unknown[]) => Promise.all(ops)),
    };
    const trips = { listSamples: jest.fn().mockResolvedValue(pinned), listPublic: jest.fn().mockResolvedValue(pub) };
    return { prisma, trips, service: new SampleTripsService(prisma as never, trips as never) };
  };

  it('shows only pinned trips when any exist, otherwise falls back to public trips', async () => {
    const withPinned = build([{ id: 'p' }], [{ id: 'q' }]);
    expect(await withPinned.service.publicList()).toEqual({ data: [{ id: 'p' }], curated: true });
    const none = build([], [{ id: 'q' }]);
    expect(await none.service.publicList()).toEqual({ data: [{ id: 'q' }], curated: false });
  });

  it('only pins public approved trips and appends them', async () => {
    const { service, prisma } = build([]);
    prisma.trip.findFirst.mockResolvedValueOnce({ id: 't', visibility: 'PRIVATE', moderationState: 'NONE', isSample: false });
    await expect(service.pin(actor, 't')).rejects.toBeInstanceOf(BadRequestException);
    prisma.trip.findFirst
      .mockResolvedValueOnce({ id: 't', visibility: 'PUBLIC', moderationState: 'APPROVED', isSample: false })
      .mockResolvedValueOnce({ sampleOrder: 2 });
    await service.pin(actor, 't');
    expect(prisma.trip.update).toHaveBeenCalledWith({ where: { id: 't' }, data: { isSample: true, sampleHidden: false, sampleOrder: 3 } });
  });

  it('requires pinned trips to hide and validates reorder lists', async () => {
    const { service, prisma } = build([]);
    prisma.trip.findFirst.mockResolvedValue({ id: 't', isSample: false });
    await expect(service.setHidden(actor, 't', { hidden: true })).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.setHidden(actor, 't', {})).rejects.toBeInstanceOf(BadRequestException);
    prisma.trip.findFirst.mockResolvedValue(null);
    await expect(service.unpin(actor, 'missing')).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.reorder(actor, { ids: [] })).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('Place input validation', () => {
  it('slugifies Vietnamese names', () => {
    expect(slugify('Đại Nội Huế')).toBe('dai-noi-hue');
  });

  it('requires a name, valid coordinates, status and https images', () => {
    expect(() => parsePlaceInput({ name: 'a' })).toThrow(BadRequestException);
    expect(() => parsePlaceInput({ name: 'Chợ Đông Ba', lat: 200, lng: 10 })).toThrow(BadRequestException);
    expect(() => parsePlaceInput({ name: 'Chợ Đông Ba', lat: 16 })).toThrow(BadRequestException);
    expect(() => parsePlaceInput({ name: 'Chợ Đông Ba', status: 'ARCHIVED' })).toThrow(BadRequestException);
    expect(() => parsePlaceInput({ name: 'Chợ Đông Ba', imageUrls: ['http://x.com/a.jpg'] })).toThrow(BadRequestException);
    expect(parsePlaceInput({ name: ' Chợ Đông Ba ', lat: '16.47', lng: '107.58', imageUrls: ['https://x.com/a.jpg'] })).toMatchObject({ name: 'Chợ Đông Ba', lat: 16.47, status: 'ACTIVE' });
  });

  it('soft deletes and invalidates the catalog snapshot', async () => {
    const prisma = {
      place: { findFirst: jest.fn().mockResolvedValue({ id: ID(1), name: 'X', status: 'ACTIVE' }), update: jest.fn() },
      auditLog: { create: jest.fn() },
    };
    const catalog = { invalidatePersisted: jest.fn() };
    const service = new PlacesAdminService(prisma as never, catalog as never);
    await service.remove(actor, ID(1));
    expect(prisma.place.update).toHaveBeenCalledWith({ where: { id: ID(1) }, data: { deletedAt: expect.any(Date), status: 'INACTIVE' } });
    expect(catalog.invalidatePersisted).toHaveBeenCalled();
    await expect(service.remove(actor, 'not-a-uuid')).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('Admin curation controllers', () => {
  it.each([
    [AdminFeaturedController, ['list', 'search', 'add', 'reorder', 'settings', 'update', 'remove']],
    [AdminSampleTripsController, ['list', 'reorder', 'pin', 'unpin', 'hide']],
    [AdminPlacesController, ['list', 'get', 'create', 'update', 'remove']],
  ])('%p requires content.curate.global on every route', (controller, methods) => {
    for (const method of methods) {
      const handler = (controller.prototype as unknown as Record<string, unknown>)[method] as object;
      expect(Reflect.getMetadata(PERMISSIONS_METADATA_KEY, handler)).toEqual(['content.curate.global']);
    }
  });
});
