import { ConflictException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { RestaurantService, normalizeSettings, vnInstant, vnToday } from './restaurant.service';

const USER = '11111111-1111-4111-8111-111111111111';
const PARTNER = '22222222-2222-4222-8222-222222222222';
const RID = '33333333-3333-4333-8333-333333333333';

function restaurant(over: Record<string, unknown> = {}) {
  return {
    id: RID,
    slug: 'quan-ngon-33333333',
    name: 'Quán Ngon',
    description: 'Ẩm thực miền Trung, hải sản tươi mỗi ngày.',
    cuisineTypes: ['Hải sản'],
    priceRange: '200-400k',
    addressLine: '1 Bạch Đằng',
    city: 'Đà Nẵng',
    phone: '0905123456',
    openingHours: { text: '10:00–22:00' },
    lat: null,
    lng: null,
    partnerId: PARTNER,
    partnerStatus: 'ACTIVE',
    status: 'ACTIVE',
    reviewReason: null,
    reservationSettings: { enabled: true, slots: ['18:00', '19:00'], seatsPerSlot: 10, maxPartySize: 6, daysAhead: 30, minNoticeHours: 0 },
    updatedAt: new Date('2030-01-01T00:00:00Z'),
    ...over,
  };
}

function tomorrow() {
  return new Date(new Date(`${vnToday()}T00:00:00Z`).getTime() + 86_400_000).toISOString().slice(0, 10);
}

function createPrisma() {
  const tx = {
    $executeRaw: jest.fn().mockResolvedValue(1),
    tableReservation: {
      aggregate: jest.fn().mockResolvedValue({ _sum: { partySize: 0 } }),
      findFirst: jest.fn().mockResolvedValue(null),
      create: jest.fn().mockImplementation(({ data }) =>
        Promise.resolve({ id: 'r1', ...data, partnerNote: null, decidedAt: null, createdAt: new Date(), restaurant: { name: 'Quán Ngon' } })
      ),
    },
  };
  const prisma: Record<string, any> = {
    restaurant: { findFirst: jest.fn().mockResolvedValue(restaurant()), update: jest.fn(), findMany: jest.fn() },
    partnerProfile: { findUnique: jest.fn().mockResolvedValue({ id: PARTNER, status: 'ACTIVE' }) },
    mediaAsset: { count: jest.fn().mockResolvedValue(1), findMany: jest.fn().mockResolvedValue([]) },
    tableReservation: { groupBy: jest.fn().mockResolvedValue([]), findFirst: jest.fn(), update: jest.fn() },
    $transaction: jest.fn((fn: (t: typeof tx) => unknown) => fn(tx)),
  };
  return { prisma, tx };
}

describe('RestaurantService', () => {
  it('normalizes reservation settings: valid sorted unique slots, bounded numbers', () => {
    const s = normalizeSettings({ slots: ['19:00', 'bad', '18:30', '19:00', '25:00'], seatsPerSlot: -5, maxPartySize: 500, daysAhead: 'x' });
    expect(s.slots).toEqual(['18:30', '19:00']);
    expect(s.seatsPerSlot).toBe(1);
    expect(s.maxPartySize).toBe(100);
    expect(s.daysAhead).toBe(30);
  });

  it('converts Vietnam local time to an instant (UTC+7)', () => {
    expect(new Date(vnInstant('2030-01-01', '19:00')).toISOString()).toBe('2030-01-01T12:00:00.000Z');
  });

  it('reports remaining seats per slot from holding reservations', async () => {
    const { prisma } = createPrisma();
    prisma.tableReservation.groupBy.mockResolvedValue([{ slotTime: '18:00', _sum: { partySize: 8 } }]);
    const service = new RestaurantService(prisma as unknown as PrismaService);
    const res = await service.availability(RID, tomorrow());
    expect(res.slots).toEqual([
      { time: '18:00', remaining: 2, available: true },
      { time: '19:00', remaining: 10, available: true },
    ]);
  });

  it('creates a pending reservation under the slot lock when seats remain', async () => {
    const { prisma, tx } = createPrisma();
    const service = new RestaurantService(prisma as unknown as PrismaService);
    const res = await service.reserve(RID, USER, { date: tomorrow(), time: '18:00', partySize: 4, guestName: 'Lan', guestPhone: '0905 111 222' });
    expect(res.status).toBe('PENDING');
    expect(res.code).toMatch(/^TB[0-9A-F]{7}$/);
    expect(tx.$executeRaw).toHaveBeenCalled();
    expect(tx.tableReservation.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ guestPhone: '0905111222', partySize: 4 }) }));
  });

  it('rejects a reservation that would overbook the slot', async () => {
    const { prisma, tx } = createPrisma();
    tx.tableReservation.aggregate.mockResolvedValue({ _sum: { partySize: 8 } });
    const service = new RestaurantService(prisma as unknown as PrismaService);
    await expect(service.reserve(RID, USER, { date: tomorrow(), time: '18:00', partySize: 3, guestName: 'Lan', guestPhone: '0905111222' })).rejects.toThrow(ConflictException);
    expect(tx.tableReservation.create).not.toHaveBeenCalled();
  });

  it('rejects slots outside the configured list and parties above the maximum', async () => {
    const { prisma } = createPrisma();
    const service = new RestaurantService(prisma as unknown as PrismaService);
    await expect(service.reserve(RID, USER, { date: tomorrow(), time: '20:00', partySize: 2, guestName: 'Lan', guestPhone: '0905111222' })).rejects.toThrow('khung giờ');
    await expect(service.reserve(RID, USER, { date: tomorrow(), time: '18:00', partySize: 7, guestName: 'Lan', guestPhone: '0905111222' })).rejects.toThrow('Số khách');
  });

  it('hides restaurants that are not admin-approved from booking', async () => {
    const { prisma } = createPrisma();
    prisma.restaurant.findFirst.mockResolvedValue(restaurant({ partnerStatus: 'PENDING_REVIEW', status: 'INACTIVE' }));
    const service = new RestaurantService(prisma as unknown as PrismaService);
    await expect(service.availability(RID, tomorrow())).rejects.toThrow(NotFoundException);
  });

  it('only lets the owning partner decide a reservation', async () => {
    const { prisma } = createPrisma();
    prisma.tableReservation.findFirst.mockResolvedValue(null);
    const service = new RestaurantService(prisma as unknown as PrismaService);
    await expect(service.decideReservation('r1', USER, 'CONFIRM')).rejects.toThrow(NotFoundException);
    expect(prisma.tableReservation.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'r1', restaurant: { partnerId: PARTNER } } }));
  });

  it('requires every approval check (including an approved photo) before an admin approves', async () => {
    const { prisma } = createPrisma();
    prisma.restaurant.findFirst.mockResolvedValue(restaurant({ partnerStatus: 'PENDING_REVIEW', status: 'INACTIVE' }));
    prisma.mediaAsset.count.mockImplementation(({ where }: { where: { moderationState?: unknown } }) => Promise.resolve(where.moderationState ? 0 : 2));
    const service = new RestaurantService(prisma as unknown as PrismaService);
    await expect(service.adminDecide(RID, 'APPROVE')).rejects.toThrow('ảnh đã được duyệt');
    expect(prisma.restaurant.update).not.toHaveBeenCalled();
  });
});
