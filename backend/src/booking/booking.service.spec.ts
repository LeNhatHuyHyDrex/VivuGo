import { ConflictException, NotFoundException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { PrismaService } from '../database/prisma.service';
import { BookingService } from './booking.service';

const ROOM_ID = '11111111-1111-4111-8111-111111111111';
const ACCOMMODATION_ID = '22222222-2222-4222-8222-222222222222';
const USER_ID = '33333333-3333-4333-8333-333333333333';

/** Minimal RoomType row with the rates/inventory relations resolveRoom loads. */
function roomTypeRow(over: Record<string, unknown> = {}) {
  return {
    id: ROOM_ID,
    accommodationId: ACCOMMODATION_ID,
    name: 'Garden Room',
    status: 'ACTIVE',
    totalUnits: 4,
    basePriceMinor: 1250000n,
    rates: [],
    inventory: [],
    ...over,
  };
}

function snapshot(over: Record<string, unknown> = {}) {
  return {
    roomTypeId: ROOM_ID,
    checkIn: '2099-10-01',
    checkOut: '2099-10-03',
    nights: 2,
    roomsRequested: 1,
    days: [],
    available: true,
    subtotal: { amountMinor: 2500000, currency: 'VND', formatted: '2.500.000 ₫' },
    generatedAt: '2099-09-01T00:00:00.000Z',
    ...over,
  };
}

/** Minimal Booking row as returned by Prisma (bookings) with statusEvents loaded. */
function bookingRow(over: Record<string, unknown> = {}) {
  return {
    id: 'booking-1',
    bookingCode: 'VVG-2099-ABC123',
    userId: USER_ID,
    accommodationId: ACCOMMODATION_ID,
    status: 'PENDING_PAYMENT',
    checkInDate: new Date('2099-10-01T00:00:00.000Z'),
    checkOutDate: new Date('2099-10-03T00:00:00.000Z'),
    nights: 2,
    adults: 2,
    children: 0,
    roomsCount: 1,
    currency: 'VND',
    subtotalMinor: 2500000n,
    taxMinor: 0n,
    feeMinor: 0n,
    discountMinor: 0n,
    totalMinor: 2500000n,
    guestName: 'Nguyen Van A',
    guestEmail: 'a@example.com',
    specialRequest: null,
    pricingSnapshot: snapshot(),
    expiresAt: new Date('2099-10-01T00:15:00.000Z'),
    confirmedAt: null,
    completedAt: null,
    cancelledAt: null,
    cancelReason: null,
    createdAt: new Date('2099-10-01T00:00:00.000Z'),
    updatedAt: new Date('2099-10-01T00:00:00.000Z'),
    statusEvents: [],
    ...over,
  };
}

function createPrismaMock() {
  const prisma: Record<string, any> = {
    booking: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    bookingItem: { findMany: jest.fn() },
    bookingStatusEvent: { findMany: jest.fn(), create: jest.fn() },
    inventoryHold: { findMany: jest.fn(), updateMany: jest.fn() },
    idempotencyKey: { findUnique: jest.fn(), create: jest.fn() },
    roomType: { findFirst: jest.fn() },
    partnerProfile: { findUnique: jest.fn() },
  };
  prisma.$transaction = jest.fn((arg: any) =>
    typeof arg === 'function' ? arg(prisma) : Promise.all(arg)
  );
  return prisma;
}

describe('BookingService (Prisma-backed)', () => {
  let prisma: Record<string, any>;
  let service: BookingService;

  const input = {
    userId: USER_ID,
    accommodationId: 'accommodation-demo-001',
    roomTypeId: ROOM_ID,
    checkIn: '2099-10-01',
    checkOut: '2099-10-03',
    adults: 2,
    children: 0,
    roomsCount: 1,
    guestName: 'Nguyen Van A',
    guestEmail: 'a@example.com',
  };

  beforeEach(() => {
    prisma = createPrismaMock();
    prisma.roomType.findFirst.mockResolvedValue(roomTypeRow());
    prisma.bookingItem.findMany.mockResolvedValue([]);
    prisma.inventoryHold.findMany.mockResolvedValue([]);
    prisma.booking.findUnique.mockResolvedValue(null);
    prisma.booking.create.mockResolvedValue(bookingRow());
    prisma.idempotencyKey.create.mockResolvedValue({ id: 'idem-1' });
    prisma.bookingStatusEvent.create.mockResolvedValue({ id: 'evt-1' });
    prisma.inventoryHold.updateMany.mockResolvedValue({ count: 0 });
    service = new BookingService(prisma as unknown as PrismaService);
  });

  describe('availability', () => {
    it('quotes persisted room price and totals per night', async () => {
      const result = await service.availability(ROOM_ID, '2099-10-01', '2099-10-03', 1);

      expect(result.nights).toBe(2);
      expect(result.available).toBe(true);
      expect(result.subtotal.amountMinor).toBe(2500000);
      expect(result.subtotal.formatted).toContain('2.500.000');
      expect(result.days.map((day) => day.stayDate)).toEqual(['2099-10-01', '2099-10-02']);
      expect(prisma.roomType.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: ROOM_ID, deletedAt: null } })
      );
    });

    it('subtracts persisted booked and active held units per stay date', async () => {
      prisma.bookingItem.findMany.mockResolvedValue([
        { stayDate: new Date('2099-10-01T00:00:00.000Z'), quantity: 2 },
      ]);
      prisma.inventoryHold.findMany.mockResolvedValue([
        { stayDate: new Date('2099-10-02T00:00:00.000Z'), units: 1 },
      ]);

      const result = await service.availability(ROOM_ID, '2099-10-01', '2099-10-03', 1);

      expect(result.days[0]).toMatchObject({ bookedUnits: 2, heldUnits: 0, availableUnits: 2 });
      expect(result.days[1]).toMatchObject({ bookedUnits: 0, heldUnits: 1, availableUnits: 3 });
      expect(prisma.bookingItem.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ booking: { status: { in: ['PAID', 'CONFIRMED'] } } }),
        })
      );
      expect(prisma.inventoryHold.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ releasedAt: null, expiresAt: { gt: expect.any(Date) } }),
        })
      );
    });

    it('reports unavailable when requested rooms exceed available units', async () => {
      prisma.bookingItem.findMany.mockResolvedValue([
        { stayDate: new Date('2099-10-01T00:00:00.000Z'), quantity: 2 },
      ]);

      const result = await service.availability(ROOM_ID, '2099-10-01', '2099-10-03', 3);

      expect(result.available).toBe(false);
    });

    it('falls back to the seeded demo room alias for the local web checkout', async () => {
      prisma.roomType.findFirst.mockResolvedValue(roomTypeRow());

      const result = await service.availability('room-demo-garden', '2099-10-01', '2099-10-03', 1);

      expect(prisma.roomType.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            deletedAt: null,
            name: 'Garden Room',
            accommodation: { slug: 'son-tra-retreat' },
          },
        })
      );
      expect(result.roomTypeId).toBe('room-demo-garden');
      expect(result.available).toBe(true);
    });

    it('rejects an unknown room type', async () => {
      prisma.roomType.findFirst.mockResolvedValue(null);
      await expect(
        service.availability('99999999-9999-4999-8999-999999999999', '2099-10-01', '2099-10-03')
      ).rejects.toThrow(NotFoundException);
    });

    it('rejects an invalid stay range', async () => {
      await expect(service.availability(ROOM_ID, '2099-10-03', '2099-10-01')).rejects.toThrow(
        ConflictException
      );
      await expect(service.availability(ROOM_ID, '2099-10-01', '2099-10-03', 0)).rejects.toThrow(
        ConflictException
      );
    });
  });

  describe('create', () => {
    it('persists booking, per-night items, holds, event and idempotency in one transaction', async () => {
      const result = await service.create(input, 'key-1');

      expect(result.replayed).toBe(false);
      expect(result.booking.status).toBe('PENDING_PAYMENT');
      expect(result.booking.roomTypeId).toBe(ROOM_ID);
      expect(prisma.$transaction).toHaveBeenCalled();

      const data = prisma.booking.create.mock.calls[0][0].data;
      expect(data).toMatchObject({
        userId: USER_ID,
        accommodationId: ACCOMMODATION_ID,
        status: 'PENDING_PAYMENT',
        roomsCount: 1,
        subtotalMinor: 2500000n,
        totalMinor: 2500000n,
      });
      expect(data.items.create).toHaveLength(2);
      expect(data.items.create[0]).toMatchObject({
        itemType: 'NIGHT',
        roomTypeId: ROOM_ID,
        quantity: 1,
      });
      expect(data.holds.create).toHaveLength(2);
      expect(data.holds.create[0]).toMatchObject({ roomTypeId: ROOM_ID, units: 1 });
      expect(data.statusEvents.create).toMatchObject({
        toStatus: 'PENDING_PAYMENT',
        actorType: 'USER',
        actorId: USER_ID,
      });
      expect(prisma.idempotencyKey.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ key: 'key-1', endpoint: 'POST /bookings' }),
        })
      );
    });

    it('replays the stored booking for the same key and body', async () => {
      const bodyHash = createHash('sha256').update(JSON.stringify(input)).digest('hex');
      prisma.idempotencyKey.findUnique.mockResolvedValue({
        requestHash: bodyHash,
        expiresAt: new Date(Date.now() + 60_000),
        responseBody: { bookingId: 'booking-1' },
      });
      prisma.booking.findUnique.mockResolvedValue(bookingRow());

      const result = await service.create(input, 'key-1');

      expect(result.replayed).toBe(true);
      expect(result.booking.id).toBe('booking-1');
      expect(prisma.booking.create).not.toHaveBeenCalled();
    });

    it('rejects a reused key with a different body', async () => {
      const bodyHash = createHash('sha256').update(JSON.stringify(input)).digest('hex');
      prisma.idempotencyKey.findUnique.mockResolvedValue({
        requestHash: bodyHash,
        expiresAt: new Date(Date.now() + 60_000),
        responseBody: { bookingId: 'booking-1' },
      });

      await expect(service.create({ ...input, roomsCount: 2 }, 'key-1')).rejects.toThrow(
        'reused with a different body'
      );
      expect(prisma.booking.create).not.toHaveBeenCalled();
    });

    it('requires an idempotency key', async () => {
      await expect(service.create(input, '   ')).rejects.toThrow('Idempotency-Key is required.');
      expect(prisma.booking.create).not.toHaveBeenCalled();
    });

    it('rejects oversubscription without writing', async () => {
      prisma.bookingItem.findMany.mockResolvedValue([
        { stayDate: new Date('2099-10-01T00:00:00.000Z'), quantity: 4 },
        { stayDate: new Date('2099-10-02T00:00:00.000Z'), quantity: 4 },
      ]);

      await expect(service.create(input, 'key-1')).rejects.toThrow('inventory is unavailable');
      expect(prisma.booking.create).not.toHaveBeenCalled();
    });
  });

  describe('lifecycle', () => {
    it('transitions paid -> confirmed -> completed and releases holds on confirm', async () => {
      prisma.booking.findUnique.mockResolvedValueOnce(bookingRow());
      prisma.booking.update.mockResolvedValueOnce(bookingRow({ status: 'PAID' }));
      expect((await service.markPaid('booking-1')).status).toBe('PAID');

      prisma.booking.findUnique.mockResolvedValueOnce(bookingRow({ status: 'PAID' }));
      prisma.booking.update.mockResolvedValueOnce(
        bookingRow({ status: 'CONFIRMED', confirmedAt: new Date('2099-10-01T01:00:00.000Z') })
      );
      const confirmed = await service.confirm('booking-1');
      expect(confirmed.status).toBe('CONFIRMED');
      expect(prisma.inventoryHold.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { bookingId: 'booking-1', releasedAt: null },
          data: { releasedAt: expect.any(Date) },
        })
      );

      prisma.booking.findUnique.mockResolvedValueOnce(bookingRow({ status: 'CONFIRMED' }));
      prisma.booking.update.mockResolvedValueOnce(bookingRow({ status: 'COMPLETED' }));
      expect((await service.complete('booking-1')).status).toBe('COMPLETED');

      prisma.booking.findUnique.mockResolvedValueOnce(bookingRow({ status: 'COMPLETED' }));
      await expect(service.confirm('booking-1')).rejects.toThrow(ConflictException);
    });

    it('records non-uuid actors in event metadata', async () => {
      prisma.booking.findUnique.mockResolvedValueOnce(bookingRow());
      prisma.booking.update.mockResolvedValueOnce(bookingRow({ status: 'PAID' }));

      await service.markPaid('booking-1');

      expect(prisma.bookingStatusEvent.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            fromStatus: 'PENDING_PAYMENT',
            toStatus: 'PAID',
            actorType: 'WEBHOOK',
            actorId: null,
            metadata: { actorRef: 'payment-webhook' },
          }),
        })
      );
    });

    describe('expiry scheduler', () => {
      afterEach(() => {
        jest.useRealTimers();
      });

      it('is skipped under test and sweeps without overlap or throwing', async () => {
        jest.useFakeTimers();
        service.onModuleInit();
        const spy = jest.spyOn(service, 'expirePending').mockResolvedValue(0);
        await jest.advanceTimersByTimeAsync(120_000);
        expect(spy).not.toHaveBeenCalled(); // test env: no timer

        let release: () => void = () => undefined;
        spy.mockImplementationOnce(() => new Promise<number>((r) => (release = () => r(1))));
        const first = service.runExpirySweep();
        await service.runExpirySweep(); // overlapping call returns immediately
        expect(spy).toHaveBeenCalledTimes(1);
        release();
        await first;

        spy.mockRejectedValueOnce(new Error('db down'));
        await expect(service.runExpirySweep()).resolves.toBeUndefined();
        service.onModuleDestroy();
      });

      it('schedules a 60s interval outside the test env', async () => {
        jest.useFakeTimers();
        const saved = process.env.JEST_WORKER_ID;
        const savedEnv = process.env.NODE_ENV;
        delete process.env.JEST_WORKER_ID;
        process.env.NODE_ENV = 'development';
        const spy = jest.spyOn(service, 'expirePending').mockResolvedValue(0);
        try {
          service.onModuleInit();
          await jest.advanceTimersByTimeAsync(60_000);
          expect(spy).toHaveBeenCalledTimes(1);
          service.onModuleDestroy();
          await jest.advanceTimersByTimeAsync(120_000);
          expect(spy).toHaveBeenCalledTimes(1);
        } finally {
          process.env.JEST_WORKER_ID = saved;
          process.env.NODE_ENV = savedEnv;
        }
      });
    });

    it('expires overdue pending bookings', async () => {
      prisma.booking.findMany.mockResolvedValue([bookingRow()]);
      prisma.booking.update.mockResolvedValue(bookingRow({ status: 'EXPIRED' }));

      const count = await service.expirePending(new Date('2099-10-02T00:00:00.000Z'));

      expect(count).toBe(1);
      expect(prisma.booking.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            status: 'PENDING_PAYMENT',
            expiresAt: { lte: new Date('2099-10-02T00:00:00.000Z') },
          },
        })
      );
    });
  });

  describe('ownership and reads', () => {
    it('hides another user\u2019s booking behind not-found', async () => {
      prisma.booking.findUnique.mockResolvedValue(bookingRow());

      await expect(service.get('booking-1', 'other-user')).rejects.toThrow('Booking not found.');
      await expect(service.requestCancel('booking-1', 'other-user', 'x')).rejects.toThrow(
        'Booking not found.'
      );
    });

    it('cancels immediately while pending payment and stores the reason', async () => {
      prisma.booking.findUnique.mockResolvedValueOnce(bookingRow());
      prisma.booking.update.mockResolvedValueOnce(
        bookingRow({ status: 'CANCELLED', cancelReason: 'Changed plan' })
      );

      const cancelled = await service.requestCancel('booking-1', USER_ID, 'Changed plan');

      expect(cancelled.status).toBe('CANCELLED');
      expect(prisma.booking.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ status: 'CANCELLED', cancelReason: 'Changed plan' }),
        })
      );
    });

    it('scopes list() to the owner and returns the persisted timeline', async () => {
      prisma.booking.findMany.mockResolvedValue([bookingRow()]);
      expect(await service.list(USER_ID)).toHaveLength(1);
      expect(prisma.booking.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { userId: USER_ID }, orderBy: { createdAt: 'desc' } })
      );

      prisma.booking.findUnique.mockResolvedValue(
        bookingRow({
          statusEvents: [
            {
              id: 'evt-1',
              bookingId: 'booking-1',
              fromStatus: null,
              toStatus: 'PENDING_PAYMENT',
              actorType: 'USER',
              actorId: USER_ID,
              reason: 'Booking created',
              metadata: null,
              createdAt: new Date('2099-10-01T00:00:00.000Z'),
            },
          ],
        })
      );
      const timeline = await service.timeline('booking-1', USER_ID);
      expect(timeline).toHaveLength(1);
      expect(timeline[0]).toMatchObject({
        toStatus: 'PENDING_PAYMENT',
        actorType: 'USER',
        actorId: USER_ID,
      });
    });
  });

  describe('admin and partner reads', () => {
    const PARTNER_ID = '44444444-4444-4444-8444-444444444444';

    it('lists every booking for the admin scope without an owner filter', async () => {
      prisma.booking.findMany.mockResolvedValue([bookingRow()]);

      expect(await service.listAll()).toHaveLength(1);
      expect(prisma.booking.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ orderBy: { createdAt: 'desc' } })
      );
      expect(prisma.booking.findMany.mock.calls[0][0]).not.toHaveProperty('where');
    });

    it('scopes the partner list to the accommodation owned by the resolved profile', async () => {
      prisma.partnerProfile.findUnique.mockResolvedValue({ id: PARTNER_ID });
      prisma.booking.findMany.mockResolvedValue([bookingRow()]);

      expect(await service.listForPartner(USER_ID)).toHaveLength(1);
      expect(prisma.partnerProfile.findUnique).toHaveBeenCalledWith(
        expect.objectContaining({ where: { userId: USER_ID } })
      );
      expect(prisma.booking.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { accommodation: { partnerId: PARTNER_ID } } })
      );
    });

    it('returns an empty partner list when the actor has no partner profile', async () => {
      prisma.partnerProfile.findUnique.mockResolvedValue(null);

      expect(await service.listForPartner(USER_ID)).toEqual([]);
      expect(prisma.booking.findMany).not.toHaveBeenCalled();
    });

    it('hides a booking outside the partner scope behind not-found', async () => {
      prisma.partnerProfile.findUnique.mockResolvedValue({ id: PARTNER_ID });
      prisma.booking.findFirst.mockResolvedValue(null);

      await expect(service.getForPartner('booking-1', USER_ID)).rejects.toThrow(NotFoundException);
      expect(prisma.booking.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'booking-1', accommodation: { partnerId: PARTNER_ID } },
        })
      );
    });

    it('records an admin reconcile as an ADMIN booking event', async () => {
      prisma.booking.findUnique.mockResolvedValueOnce(bookingRow());
      prisma.booking.update.mockResolvedValueOnce(bookingRow({ status: 'PAID' }));

      await service.markPaid('booking-1', USER_ID, 'ADMIN');

      expect(prisma.bookingStatusEvent.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ toStatus: 'PAID', actorType: 'ADMIN', actorId: USER_ID }),
        })
      );
    });
  });
});
