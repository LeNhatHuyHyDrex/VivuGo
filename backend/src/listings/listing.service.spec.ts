import { ConflictException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { ListingService } from './listing.service';

const USER_ID = '33333333-3333-4333-8333-333333333333';
const PARTNER_ID = '44444444-4444-4444-8444-444444444444';
const LISTING_ID = '11111111-1111-4111-8111-111111111111';
const ROOM_ID = '22222222-2222-4222-8222-222222222222';

/** Minimal Accommodation row with the partner relation ListingService loads. */
function accommodationRow(over: Record<string, unknown> = {}) {
  return {
    id: LISTING_ID,
    slug: 'son-tra-retreat-abcd1234',
    name: 'Son Tra Retreat',
    description: 'Eco lodge',
    city: 'Da Nang',
    addressLine: 'Son Tra',
    type: 'HOTEL',
    partnerId: PARTNER_ID,
    verificationStatus: 'VERIFIED',
    status: 'DRAFT',
    readinessPassedAt: null,
    amenities: ['wifi'],
    createdAt: new Date('2026-09-20T00:00:00.000Z'),
    updatedAt: new Date('2026-09-20T00:00:00.000Z'),
    partner: { userId: USER_ID },
    ...over,
  };
}

/** Minimal RoomType row. */
function roomTypeRow(over: Record<string, unknown> = {}) {
  return {
    id: ROOM_ID,
    accommodationId: LISTING_ID,
    name: 'Garden room',
    description: 'Two guests',
    maxOccupancy: 2,
    maxAdults: 2,
    maxChildren: 1,
    totalUnits: 4,
    basePriceMinor: 0n,
    currency: 'VND',
    status: 'ACTIVE',
    createdAt: new Date('2026-09-20T00:00:00.000Z'),
    updatedAt: new Date('2026-09-20T00:00:00.000Z'),
    deletedAt: null,
    ...over,
  };
}

function roomRateRow(over: Record<string, unknown> = {}) {
  return {
    id: 'rate-1',
    roomTypeId: ROOM_ID,
    stayDate: new Date('2099-10-01T00:00:00.000Z'),
    priceMinor: 1250000n,
    currency: 'VND',
    minStayNights: 1,
    closedToArrival: false,
    closedToDeparture: false,
    ...over,
  };
}

function inventoryRow(over: Record<string, unknown> = {}) {
  return {
    id: 'inv-1',
    roomTypeId: ROOM_ID,
    stayDate: new Date('2099-10-01T00:00:00.000Z'),
    totalUnits: 4,
    bookedUnits: 0,
    heldUnits: 0,
    status: 'OPEN',
    version: 1,
    ...over,
  };
}

function policyRow(over: Record<string, unknown> = {}) {
  return {
    id: 'policy-1',
    accommodationId: LISTING_ID,
    type: 'CANCELLATION',
    title: 'Flexible',
    description: 'Free cancellation 48 hours before check-in',
    isRefundable: true,
    freeCancelUntilHours: 48,
    ...over,
  };
}

function createPrismaMock() {
  const prisma: Record<string, any> = {
    user: { findUnique: jest.fn() },
    partnerProfile: { findUnique: jest.fn(), create: jest.fn() },
    accommodation: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    mediaAsset: { count: jest.fn(), findMany: jest.fn() },
    roomType: { findMany: jest.fn(), findFirst: jest.fn(), create: jest.fn(), update: jest.fn() },
    roomRate: { upsert: jest.fn(), count: jest.fn() },
    roomInventory: { findUnique: jest.fn(), upsert: jest.fn(), count: jest.fn() },
    accommodationPolicy: {
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      count: jest.fn(),
    },
    listingReadinessCheck: { create: jest.fn() },
    listingReviewEvent: { create: jest.fn(), findMany: jest.fn() },
  };
  prisma.$transaction = jest.fn((arg: any) =>
    typeof arg === 'function' ? arg(prisma) : Promise.all(arg)
  );
  return prisma;
}

describe('ListingService (Prisma-backed)', () => {
  let prisma: Record<string, any>;
  let service: ListingService;

  beforeEach(() => {
    prisma = createPrismaMock();
    prisma.user.findUnique.mockResolvedValue({ id: USER_ID });
    prisma.partnerProfile.findUnique.mockResolvedValue({ id: PARTNER_ID });
    prisma.partnerProfile.create.mockResolvedValue({ id: PARTNER_ID });
    prisma.accommodation.findFirst.mockResolvedValue(accommodationRow());
    prisma.accommodation.create.mockResolvedValue(accommodationRow());
    prisma.accommodation.update.mockResolvedValue(accommodationRow({ status: 'ACTIVE' }));
    prisma.mediaAsset.count.mockResolvedValue(0);
    prisma.roomType.findMany.mockResolvedValue([roomTypeRow()]);
    prisma.roomType.findFirst.mockResolvedValue(roomTypeRow());
    prisma.roomType.create.mockResolvedValue(roomTypeRow());
    prisma.roomType.update.mockResolvedValue(roomTypeRow());
    prisma.roomRate.upsert.mockResolvedValue(roomRateRow());
    prisma.roomRate.count.mockResolvedValue(1);
    prisma.roomInventory.findUnique.mockResolvedValue(null);
    prisma.roomInventory.upsert.mockResolvedValue(inventoryRow());
    prisma.roomInventory.count.mockResolvedValue(1);
    prisma.accommodationPolicy.findFirst.mockResolvedValue(null);
    prisma.accommodationPolicy.create.mockResolvedValue(policyRow());
    prisma.accommodationPolicy.count.mockResolvedValue(1);
    prisma.listingReadinessCheck.create.mockResolvedValue({ id: 'check-1' });
    service = new ListingService(prisma as unknown as PrismaService);
  });

  async function readyListing() {
    const listing = await service.createListing({
      partnerUserId: USER_ID,
      name: 'Son Tra Retreat',
      description: 'Eco lodge',
      city: 'Da Nang',
      address: 'Son Tra',
      mediaCount: 0,
    });
    // Simulate the separate upload/confirm step required before activation readiness.
    prisma.mediaAsset.count.mockResolvedValue(3);
    const room = await service.createRoomType(
      {
        listingId: listing.id,
        name: 'Garden room',
        description: 'Two guests',
        maxOccupancy: 2,
        maxAdults: 2,
        maxChildren: 1,
        totalUnits: 4,
      },
      USER_ID
    );
    await service.upsertRate(
      {
        roomTypeId: room.id,
        stayDate: '2099-10-01',
        priceMinor: 1250000,
        currency: 'VND',
        minStayNights: 1,
        closedToArrival: false,
        closedToDeparture: false,
      },
      USER_ID
    );
    await service.upsertInventory(
      { roomTypeId: room.id, stayDate: '2099-10-01', totalUnits: 4, status: 'OPEN' },
      USER_ID
    );
    await service.upsertPolicy(
      {
        listingId: listing.id,
        type: 'CANCELLATION',
        title: 'Flexible',
        description: 'Free cancellation 48 hours before check-in',
        isRefundable: true,
        freeCancelUntilHours: 48,
      },
      USER_ID
    );
    return listing;
  }

  it('persists a listing for the acting partner without inventing media assets', async () => {
    const listing = await service.createListing({
      partnerUserId: USER_ID,
      name: 'Son Tra Retreat',
      description: 'Eco lodge',
      city: 'Da Nang',
      address: 'Son Tra',
      mediaCount: 0,
    });

    expect(listing.status).toBe('DRAFT');
    expect(listing.mediaCount).toBe(0);
    expect(prisma.accommodation.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          partnerId: PARTNER_ID,
          name: 'Son Tra Retreat',
          status: 'DRAFT',
          // Verification is admin-only: a new listing always starts PENDING.
          verificationStatus: 'PENDING',
        }),
      })
    );
    const slug = prisma.accommodation.create.mock.calls[0][0].data.slug as string;
    const createdId = prisma.accommodation.create.mock.calls[0][0].data.id as string;
    expect(slug.startsWith('son-tra-retreat-')).toBe(true);
    expect(prisma.mediaAsset.count).toHaveBeenCalledWith({
      where: { ownerType: 'ACCOMMODATION', ownerId: createdId, deletedAt: null },
    });
  });

  it('keeps partner scope isolated', async () => {
    await expect(service.getListing(LISTING_ID, 'partner-b')).rejects.toThrow('Listing not found');
    await expect(service.getListing(LISTING_ID, USER_ID)).resolves.toMatchObject({
      id: LISTING_ID,
      partnerUserId: USER_ID,
    });
  });

  it('reports missing readiness rules', async () => {
    const minimal = accommodationRow({
      name: 'A',
      description: 'B',
      city: 'Da Nang',
      addressLine: 'C',
      status: 'DRAFT',
      verificationStatus: 'PENDING',
    });
    prisma.accommodation.create.mockResolvedValue(minimal);
    prisma.accommodation.findFirst.mockResolvedValue(minimal);
    prisma.roomType.findMany.mockResolvedValue([]);
    prisma.accommodationPolicy.count.mockResolvedValue(0);
    prisma.mediaAsset.count.mockResolvedValue(0);

    const listing = await service.createListing({
      partnerUserId: USER_ID,
      name: 'A',
      description: 'B',
      city: 'Da Nang',
      address: 'C',
    });
    const result = await service.readiness(listing.id, USER_ID);

    expect(result.passed).toBe(false);
    expect(result.failedRules.map((rule) => rule.key)).toEqual(
      expect.arrayContaining([
        'MEDIA',
        'ROOM',
        'FUTURE_INVENTORY',
        'PRICE',
        'POLICY',
        'VERIFIED_PARTNER',
      ])
    );
    expect(prisma.listingReadinessCheck.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ accommodationId: LISTING_ID, passed: false }),
      })
    );
  });

  it('activates only after all readiness conditions pass', async () => {
    const listing = await readyListing();

    await expect(service.readiness(listing.id, USER_ID)).resolves.toMatchObject({ passed: true });
    const activated = await service.activate(listing.id, USER_ID);
    expect(activated.status).toBe('ACTIVE');
    expect(prisma.accommodation.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: LISTING_ID }, data: { status: 'ACTIVE' } })
    );
  });

  it('submits a ready listing for admin review only when the partner account is approved', async () => {
    const listing = await readyListing();
    prisma.accommodation.findFirst.mockResolvedValue(accommodationRow({ status: 'DRAFT', verificationStatus: 'PENDING' }));
    prisma.partnerProfile.findUnique.mockResolvedValueOnce({ status: 'PENDING' });
    await expect(service.submitForReview(listing.id, USER_ID)).rejects.toThrow(ConflictException);

    prisma.partnerProfile.findUnique.mockResolvedValue({ id: PARTNER_ID, status: 'ACTIVE' });
    prisma.accommodation.update.mockResolvedValue(accommodationRow({ status: 'PENDING_REVIEW', verificationStatus: 'PENDING' }));
    const result = await service.submitForReview(listing.id, USER_ID);
    expect(result.listing.status).toBe('PENDING_REVIEW');
    expect(prisma.accommodation.update).toHaveBeenCalledWith(expect.objectContaining({ data: { status: 'PENDING_REVIEW', verificationStatus: 'PENDING' } }));
    expect(prisma.listingReviewEvent.create).toHaveBeenCalledWith({ data: { accommodationId: LISTING_ID, action: 'SUBMITTED', actorId: null } });
  });

  it('rejects activation when readiness is incomplete', async () => {
    prisma.accommodation.findFirst.mockResolvedValue(
      accommodationRow({ verificationStatus: 'VERIFIED' })
    );
    prisma.roomType.findMany.mockResolvedValue([]);
    await expect(service.activate(LISTING_ID, USER_ID)).rejects.toThrow(ConflictException);
    expect(prisma.accommodation.update).not.toHaveBeenCalled();
  });

  it('uses optimistic version checks for inventory edits', async () => {
    const listing = await readyListing();
    const room = (await service.listRoomTypes(listing.id, USER_ID))[0];
    prisma.roomInventory.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ version: 1 });

    const first = await service.upsertInventory(
      { roomTypeId: room.id, stayDate: '2099-10-02', totalUnits: 2, status: 'OPEN' },
      USER_ID
    );
    expect(first.version).toBe(1);
    await expect(
      service.upsertInventory(
        {
          roomTypeId: room.id,
          stayDate: '2099-10-02',
          totalUnits: 1,
          status: 'OPEN',
          version: first.version - 1,
        },
        USER_ID
      )
    ).rejects.toThrow('changed by another request');
  });

  it('persists rates, inventory and policies through Prisma and validates inputs', async () => {
    const listing = await readyListing();

    expect(prisma.roomRate.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          roomTypeId_stayDate: {
            roomTypeId: ROOM_ID,
            stayDate: new Date('2099-10-01T00:00:00.000Z'),
          },
        },
      })
    );
    expect(prisma.roomInventory.upsert).toHaveBeenCalled();
    expect(prisma.accommodationPolicy.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ accommodationId: LISTING_ID, type: 'CANCELLATION' }),
      })
    );

    await expect(
      service.upsertRate(
        {
          roomTypeId: ROOM_ID,
          stayDate: 'not-a-date',
          priceMinor: 1000,
          currency: 'VND',
          minStayNights: 1,
          closedToArrival: false,
          closedToDeparture: false,
        },
        USER_ID
      )
    ).rejects.toThrow(ConflictException);
    await expect(
      service.upsertInventory(
        {
          roomTypeId: ROOM_ID,
          stayDate: '2099-10-02',
          totalUnits: 1,
          status: 'OPEN',
          bookedUnits: 2,
        },
        USER_ID
      )
    ).rejects.toThrow(ConflictException);
    expect(listing.id).toBe(LISTING_ID);
  });

  it('scopes room-type operations to the listing owner', async () => {
    prisma.roomType.findFirst.mockResolvedValue(roomTypeRow());
    await expect(
      service.upsertRate(
        {
          roomTypeId: ROOM_ID,
          stayDate: '2099-10-01',
          priceMinor: 1000,
          currency: 'VND',
          minStayNights: 1,
          closedToArrival: false,
          closedToDeparture: false,
        },
        'partner-b'
      )
    ).rejects.toThrow(NotFoundException);
  });

  it('lists only the accommodations owned by the acting partner', async () => {
    prisma.accommodation.findMany.mockResolvedValue([accommodationRow()]);
    prisma.mediaAsset.findMany.mockResolvedValue([
      { ownerId: LISTING_ID, secureUrl: 'https://img/cover.jpg', isCover: true, sortOrder: 1 },
      { ownerId: LISTING_ID, secureUrl: 'https://img/other.jpg', isCover: false, sortOrder: 0 },
    ]);

    const listings = await service.listListings(USER_ID);

    expect(listings).toHaveLength(1);
    expect(listings[0]).toMatchObject({ id: LISTING_ID, partnerUserId: USER_ID, mediaCount: 2, coverUrl: 'https://img/cover.jpg' });
    expect(prisma.accommodation.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { partnerId: PARTNER_ID, deletedAt: null },
        orderBy: { createdAt: 'desc' },
      })
    );
  });

  it('reads a day-by-day calendar merging rates and inventory, with gaps left null', async () => {
    prisma.roomRate.findMany = jest.fn().mockResolvedValue([{ stayDate: new Date('2030-01-01T00:00:00Z'), priceMinor: 900000n }]);
    prisma.roomInventory.findMany = jest.fn().mockResolvedValue([
      { stayDate: new Date('2030-01-01T00:00:00Z'), totalUnits: 4, bookedUnits: 1, heldUnits: 1, status: 'OPEN' },
    ]);

    const cal = await service.getCalendar(roomTypeRow().id, USER_ID, '2030-01-01', 3);

    expect(cal.days).toHaveLength(3);
    expect(cal.days[0]).toEqual({ date: '2030-01-01', priceMinor: 900000, totalUnits: 4, bookedUnits: 1, heldUnits: 1, status: 'OPEN' });
    expect(cal.days[1]).toMatchObject({ date: '2030-01-02', priceMinor: null, totalUnits: null, status: null });
  });

  it('returns an empty listing index when the actor has no partner profile', async () => {
    prisma.partnerProfile.findUnique.mockResolvedValue(null);

    expect(await service.listListings(USER_ID)).toEqual([]);
    expect(prisma.accommodation.findMany).not.toHaveBeenCalled();
  });
});
