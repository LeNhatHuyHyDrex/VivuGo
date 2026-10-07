import { NotFoundException } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { NotificationService } from './notification.service';

const USER_ID = '11111111-1111-4111-8111-111111111111';
const OTHER_USER_ID = '22222222-2222-4222-8222-222222222222';
const NOTIFICATION_ID = '33333333-3333-4333-8333-333333333333';
const SECOND_ID = '44444444-4444-4444-8444-444444444444';
const NOW = new Date('2026-09-20T10:00:00.000Z');

function notificationRow(over: Record<string, unknown> = {}) {
  return {
    id: NOTIFICATION_ID,
    type: 'BOOKING_CONFIRMED',
    title: 'Booking đã xác nhận',
    body: 'Đà Nẵng · 2 đêm',
    deepLink: '/bookings/1',
    payload: { bookingId: 'booking-1' },
    status: 'SENT',
    channel: 'IN_APP',
    readAt: null,
    createdAt: NOW,
    ...over,
  };
}

function createPrismaMock() {
  return {
    notification: {
      findMany: jest.fn(),
      count: jest.fn(),
      findFirst: jest.fn(),
      update: jest.fn(),
    },
  };
}

describe('NotificationService', () => {
  let prisma: Record<string, any>;
  let service: NotificationService;

  beforeEach(() => {
    prisma = createPrismaMock();
    service = new NotificationService(prisma as unknown as PrismaService);
  });

  describe('list', () => {
    it('maps rows, reports the unread count, and omits a cursor on the last page', async () => {
      prisma.notification.findMany.mockResolvedValue([notificationRow()]);
      prisma.notification.count.mockResolvedValue(1);

      const result = await service.list(USER_ID);

      expect(result.data).toEqual([
        {
          id: NOTIFICATION_ID,
          type: 'BOOKING_CONFIRMED',
          title: 'Booking đã xác nhận',
          body: 'Đà Nẵng · 2 đêm',
          deepLink: '/bookings/1',
          payload: { bookingId: 'booking-1' },
          status: 'SENT',
          channel: 'IN_APP',
          readAt: null,
          createdAt: NOW.toISOString(),
        },
      ]);
      expect(result.meta).toMatchObject({ limit: 20, nextCursor: null, unreadCount: 1 });
      expect(typeof result.meta.generatedAt).toBe('string');

      const where = prisma.notification.findMany.mock.calls[0][0].where;
      expect(where).toMatchObject({ userId: USER_ID, channel: 'IN_APP' });
    });

    it('emits a keyset cursor and trims the probe row when another page exists', async () => {
      prisma.notification.findMany.mockResolvedValue([
        notificationRow({ id: NOTIFICATION_ID, createdAt: NOW }),
        notificationRow({ id: SECOND_ID, createdAt: new Date('2026-09-19T10:00:00.000Z') }),
      ]);
      prisma.notification.count.mockResolvedValue(0);

      const result = await service.list(USER_ID, { limit: 1 });

      expect(result.data).toHaveLength(1);
      expect(result.data[0].id).toBe(NOTIFICATION_ID);
      expect(result.meta.limit).toBe(1);
      const decoded = Buffer.from(result.meta.nextCursor as string, 'base64url').toString('utf8');
      expect(decoded).toBe(`${NOW.toISOString()}|${NOTIFICATION_ID}`);
    });

    it('adds a keyset condition for a valid cursor and ignores a malformed one', async () => {
      prisma.notification.findMany.mockResolvedValue([]);
      prisma.notification.count.mockResolvedValue(0);

      const cursor = Buffer.from(`${NOW.toISOString()}|${NOTIFICATION_ID}`).toString('base64url');
      await service.list(USER_ID, { cursor });
      const cursorWhere = prisma.notification.findMany.mock.calls[0][0].where;
      expect(cursorWhere.AND).toEqual([
        {
          OR: [{ createdAt: { lt: NOW } }, { createdAt: NOW, id: { lt: NOTIFICATION_ID } }],
        },
      ]);

      await service.list(USER_ID, { cursor: 'not-a-cursor' });
      const malformedWhere = prisma.notification.findMany.mock.calls[1][0].where;
      expect(malformedWhere.AND).toBeUndefined();
    });

    it('filters unread-only and clamps the page size', async () => {
      prisma.notification.findMany.mockResolvedValue([]);
      prisma.notification.count.mockResolvedValue(0);

      await service.list(USER_ID, { unreadOnly: true, limit: 999 });

      const args = prisma.notification.findMany.mock.calls[0][0];
      expect(args.where).toMatchObject({ userId: USER_ID, channel: 'IN_APP', readAt: null });
      expect(args.take).toBe(51);
    });
  });

  describe('markRead', () => {
    it('404s on a non-uuid id without touching the database', async () => {
      await expect(service.markRead(USER_ID, 'not-a-uuid')).rejects.toThrow(NotFoundException);
      expect(prisma.notification.findFirst).not.toHaveBeenCalled();
    });

    it('404s when the notification is missing or owned by someone else', async () => {
      prisma.notification.findFirst.mockResolvedValue(null);

      await expect(service.markRead(USER_ID, NOTIFICATION_ID)).rejects.toThrow(NotFoundException);
      const where = prisma.notification.findFirst.mock.calls[0][0].where;
      expect(where).toMatchObject({ id: NOTIFICATION_ID, userId: USER_ID, channel: 'IN_APP' });
      expect(where.userId).not.toBe(OTHER_USER_ID);
    });

    it('is idempotent for an already-read notification', async () => {
      const readAt = new Date('2026-09-20T11:00:00.000Z');
      prisma.notification.findFirst.mockResolvedValue({
        id: NOTIFICATION_ID,
        status: 'READ',
        readAt,
      });

      await expect(service.markRead(USER_ID, NOTIFICATION_ID)).resolves.toEqual({
        id: NOTIFICATION_ID,
        status: 'READ',
        readAt: readAt.toISOString(),
      });
      expect(prisma.notification.update).not.toHaveBeenCalled();
    });

    it('sets readAt and READ status for an unread notification', async () => {
      prisma.notification.findFirst.mockResolvedValue({
        id: NOTIFICATION_ID,
        status: 'SENT',
        readAt: null,
      });
      prisma.notification.update.mockResolvedValue({
        id: NOTIFICATION_ID,
        status: 'READ',
        readAt: NOW,
      });

      const result = await service.markRead(USER_ID, NOTIFICATION_ID);

      expect(prisma.notification.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: NOTIFICATION_ID },
          data: expect.objectContaining({ status: 'READ' }),
        })
      );
      expect(result).toEqual({ id: NOTIFICATION_ID, status: 'READ', readAt: NOW.toISOString() });
    });
  });
});
