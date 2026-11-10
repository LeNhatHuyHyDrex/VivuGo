import { Injectable, Logger, NotFoundException, Optional } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../database/prisma.service';
import { FcmPushSender } from './push-sender';
import {
  ListNotificationsOptions,
  MarkNotificationReadResult,
  NotificationChannel,
  NotificationListResult,
  NotificationStatus,
  NotificationView,
} from './notification.types';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 50;

/** Columns needed to map a row back to `NotificationView`. */
const NOTIFICATION_SELECT = {
  id: true,
  type: true,
  title: true,
  body: true,
  deepLink: true,
  payload: true,
  status: true,
  channel: true,
  readAt: true,
  createdAt: true,
} satisfies Prisma.NotificationSelect;

type NotificationRow = Prisma.NotificationGetPayload<{ select: typeof NOTIFICATION_SELECT }>;

/** Opaque keyset cursor: the last row's `createdAt` plus `id` tiebreaker, base64url encoded. */
type NotificationCursor = { createdAt: Date; id: string };

/**
 * In-app notification inbox (API_CONTRACT §2.1).
 *
 * Every read and write is scoped by the caller's own user id and the `IN_APP` channel, so a user
 * can never page through another account's notifications or flip an email/push row to read.
 */
@Injectable()
export class NotificationService {
  private readonly logger = new Logger(NotificationService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly push?: FcmPushSender,
  ) {}

  /**
   * Creates an in-app notification and pushes it to the user's devices. Never throws: a notification
   * problem must not fail the booking/reservation/moderation flow that triggered it.
   */
  async notify(
    userId: string,
    input: { type: string; title: string; body?: string; deepLink?: string; payload?: Prisma.InputJsonValue },
  ): Promise<void> {
    try {
      const row = await this.prisma.notification.create({
        data: {
          userId,
          channel: 'IN_APP',
          status: 'SENT',
          type: input.type,
          title: input.title,
          body: input.body ?? null,
          deepLink: input.deepLink ?? null,
          payload: input.payload ?? undefined,
          sentAt: new Date(),
        },
        select: { id: true },
      });
      if (!this.push) return;
      const tokens = await this.prisma.pushToken.findMany({
        where: { userId, isActive: true },
        select: { token: true },
      });
      if (tokens.length === 0) return;
      const dead = await this.push.send(
        tokens.map((t) => t.token),
        {
          title: input.title,
          body: input.body,
          deepLink: input.deepLink,
          data: { notificationId: row.id, type: input.type },
        },
      );
      if (dead.length > 0) {
        await this.prisma.pushToken.updateMany({ where: { token: { in: dead } }, data: { isActive: false } });
      }
    } catch (error) {
      this.logger.warn(`notify(${input.type}) failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /** A device token belongs to whoever registered it last (shared phones, re-login). */
  async registerPushToken(userId: string, input: { token: string; platform: string; deviceId?: string }): Promise<void> {
    const now = new Date();
    await this.prisma.pushToken.upsert({
      where: { token: input.token },
      create: { userId, token: input.token, platform: input.platform, deviceId: input.deviceId ?? null, isActive: true, lastSeenAt: now },
      update: { userId, platform: input.platform, deviceId: input.deviceId ?? null, isActive: true, lastSeenAt: now },
    });
  }

  async removePushToken(userId: string, token: string): Promise<void> {
    await this.prisma.pushToken.updateMany({ where: { userId, token }, data: { isActive: false } });
  }

  /**
   * Newest-first keyset pagination. `nextCursor` is only emitted when another page exists, and the
   * unread count always reflects the whole inbox (not just the current page) so a badge stays correct.
   */
  async list(
    userId: string,
    options: ListNotificationsOptions = {}
  ): Promise<NotificationListResult> {
    const take = this.normalizeLimit(options.limit);
    const cursor = this.decodeCursor(options.cursor);

    const where: Prisma.NotificationWhereInput = {
      userId,
      channel: 'IN_APP',
      ...(options.unreadOnly ? { readAt: null } : {}),
    };
    if (cursor) {
      where.AND = [
        {
          OR: [
            { createdAt: { lt: cursor.createdAt } },
            { createdAt: cursor.createdAt, id: { lt: cursor.id } },
          ],
        },
      ];
    }

    const [rows, unreadCount] = await Promise.all([
      this.prisma.notification.findMany({
        where,
        select: NOTIFICATION_SELECT,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        // Fetch one extra row to detect whether a further page exists.
        take: take + 1,
      }),
      this.prisma.notification.count({ where: { userId, channel: 'IN_APP', readAt: null } }),
    ]);

    const hasMore = rows.length > take;
    const page = hasMore ? rows.slice(0, take) : rows;
    const last = page[page.length - 1];

    return {
      data: page.map((row) => this.toView(row)),
      meta: {
        limit: take,
        nextCursor: hasMore && last ? this.encodeCursor(last) : null,
        unreadCount,
        generatedAt: new Date().toISOString(),
      },
    };
  }

  /**
   * Marks one of the caller's own in-app notifications as read. Idempotent, and a foreign or
   * non-existent id returns 404 rather than 403 so ids cannot be probed (RBAC §3).
   */
  async markRead(userId: string, id: string): Promise<MarkNotificationReadResult> {
    if (!UUID_PATTERN.test(id)) throw new NotFoundException('Notification not found.');

    const existing = await this.prisma.notification.findFirst({
      where: { id, userId, channel: 'IN_APP' },
      select: { id: true, status: true, readAt: true },
    });
    if (!existing) throw new NotFoundException('Notification not found.');

    if (existing.readAt) {
      return {
        id: existing.id,
        status: existing.status as NotificationStatus,
        readAt: existing.readAt.toISOString(),
      };
    }

    const updated = await this.prisma.notification.update({
      where: { id: existing.id },
      data: { readAt: new Date(), status: 'READ' },
      select: { id: true, status: true, readAt: true },
    });
    return {
      id: updated.id,
      status: updated.status as NotificationStatus,
      readAt: (updated.readAt ?? new Date()).toISOString(),
    };
  }

  // ─── Pagination helpers ───

  private normalizeLimit(limit?: number): number {
    if (limit === undefined) return DEFAULT_LIMIT;
    if (!Number.isInteger(limit) || limit < 1) return DEFAULT_LIMIT;
    return Math.min(limit, MAX_LIMIT);
  }

  private encodeCursor(row: { createdAt: Date; id: string }): string {
    return Buffer.from(`${row.createdAt.toISOString()}|${row.id}`, 'utf8').toString('base64url');
  }

  private decodeCursor(cursor?: string): NotificationCursor | null {
    if (!cursor) return null;
    try {
      const decoded = Buffer.from(cursor, 'base64url').toString('utf8');
      const separator = decoded.lastIndexOf('|');
      if (separator <= 0) return null;
      const createdAt = new Date(decoded.slice(0, separator));
      const id = decoded.slice(separator + 1);
      if (Number.isNaN(createdAt.getTime()) || !UUID_PATTERN.test(id)) return null;
      return { createdAt, id };
    } catch {
      // A malformed cursor is treated as "start from the beginning" instead of failing the read.
      return null;
    }
  }

  private toView(row: NotificationRow): NotificationView {
    return {
      id: row.id,
      type: row.type,
      title: row.title,
      body: row.body,
      deepLink: row.deepLink,
      payload: row.payload,
      status: row.status as NotificationStatus,
      channel: row.channel as NotificationChannel,
      readAt: row.readAt?.toISOString() ?? null,
      createdAt: row.createdAt.toISOString(),
    };
  }
}
