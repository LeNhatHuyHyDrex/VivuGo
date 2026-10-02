import { Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Notification, NotificationListResponse } from './notification.types';

@Injectable()
export class NotificationService {
  private readonly notifications = new Map<string, Notification[]>();

  list(userId: string, limit = 20, cursor?: string): NotificationListResponse {
    const safeLimit = Math.min(Math.max(limit || 20, 1), 100);
    const items = this.notifications.get(userId) ?? [];
    const start = cursor ? Math.max(items.findIndex((item) => item.id === cursor) + 1, 0) : 0;
    const data = items.slice(start, start + safeLimit);
    const hasMore = start + safeLimit < items.length;
    return { data, page: { limit: safeLimit, next_cursor: hasMore ? data[data.length - 1].id : null, has_more: hasMore } };
  }

  markRead(userId: string, id: string): Notification {
    const notification = (this.notifications.get(userId) ?? []).find((item) => item.id === id);
    if (!notification) throw new NotFoundException('Notification not found.');
    notification.readAt = notification.readAt ?? new Date().toISOString();
    return notification;
  }

  add(userId: string, title: string, body: string): Notification {
    const notification: Notification = { id: randomUUID(), userId, channel: 'IN_APP', title, body, readAt: null, createdAt: new Date().toISOString() };
    this.notifications.set(userId, [notification, ...(this.notifications.get(userId) ?? [])]);
    return notification;
  }
}
