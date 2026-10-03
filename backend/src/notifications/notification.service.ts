import { Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../database/prisma.service';
import { Notification, NotificationListResponse } from './notification.types';

@Injectable()
export class NotificationService {
  private readonly notifications = new Map<string, Notification[]>();

  constructor(private readonly prisma?: PrismaService) {}

  async list(
    userId: string,
    limit = 20,
    cursor?: string,
  ): Promise<NotificationListResponse> {
    const safeLimit = Math.min(Math.max(limit || 20, 1), 100);

    if (this.prisma) {
      try {
        const rows = await this.prisma.notification.findMany({
          where: { userId },
          orderBy: { createdAt: 'desc' },
          take: safeLimit + 1,
          select: {
            id: true,
            userId: true,
            channel: true,
            title: true,
            body: true,
            readAt: true,
            createdAt: true,
          },
        });
        const data = rows.slice(0, safeLimit).map((row) => ({
          ...row,
          channel: row.channel as Notification['channel'],
          title: row.title ?? '',
          body: row.body ?? '',
          readAt: row.readAt?.toISOString() ?? null,
          createdAt: row.createdAt.toISOString(),
        }));
        return {
          data,
          page: {
            limit: safeLimit,
            next_cursor:
              rows.length > safeLimit ? data[data.length - 1]?.id ?? null : null,
            has_more: rows.length > safeLimit,
          },
        };
      } catch {
        // Local/demo fallback keeps the API available when the database is down.
      }
    }

    const items = this.notifications.get(userId) ?? [];
    const cursorIndex = cursor
      ? items.findIndex((item) => item.id === cursor)
      : -1;
    const start = cursorIndex >= 0 ? cursorIndex + 1 : 0;
    const data = items.slice(start, start + safeLimit);
    const hasMore = start + safeLimit < items.length;
    return {
      data,
      page: {
        limit: safeLimit,
        next_cursor: hasMore ? data[data.length - 1]?.id ?? null : null,
        has_more: hasMore,
      },
    };
  }

  async markRead(userId: string, id: string): Promise<Notification> {
    if (this.prisma) {
      try {
        const result = await this.prisma.notification.updateMany({
          where: { id, userId },
          data: { readAt: new Date(), status: 'READ' },
        });
        if (result.count === 1) {
          const row = await this.prisma.notification.findFirstOrThrow({
            where: { id, userId },
            select: {
              id: true,
              userId: true,
              channel: true,
              title: true,
              body: true,
              readAt: true,
              createdAt: true,
            },
          });
          return {
            ...row,
            channel: row.channel as Notification['channel'],
            title: row.title ?? '',
            body: row.body ?? '',
            readAt: row.readAt?.toISOString() ?? null,
            createdAt: row.createdAt.toISOString(),
          };
        }
      } catch {
        // Fall through to the local/demo store.
      }
    }

    const notification = (this.notifications.get(userId) ?? []).find(
      (item) => item.id === id,
    );
    if (!notification) throw new NotFoundException('Notification not found.');
    notification.readAt = notification.readAt ?? new Date().toISOString();
    return notification;
  }

  add(userId: string, title: string, body: string): Notification {
    const notification: Notification = {
      id: randomUUID(),
      userId,
      channel: 'IN_APP',
      title,
      body,
      readAt: null,
      createdAt: new Date().toISOString(),
    };
    this.notifications.set(userId, [
      notification,
      ...(this.notifications.get(userId) ?? []),
    ]);
    return notification;
  }
}
