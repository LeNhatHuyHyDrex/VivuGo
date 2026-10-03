import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { NotificationItem, NotificationList } from './notification.types';
@Injectable()
export class NotificationService {
  constructor(private readonly prisma: PrismaService) {}
  async listForUser(userId: string, page = 1, limit = 20): Promise<NotificationList> {
    const safePage = Math.max(1, Math.trunc(page));
    const safeLimit = Math.min(50, Math.max(1, Math.trunc(limit)));
    const rows = await this.prisma.notification.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      skip: (safePage - 1) * safeLimit,
      take: safeLimit + 1,
      select: {
        id: true,
        channel: true,
        status: true,
        type: true,
        title: true,
        body: true,
        deepLink: true,
        payload: true,
        readAt: true,
        createdAt: true,
      },
    });
    return {
      items: rows.slice(0, safeLimit),
      meta: { page: safePage, limit: safeLimit, hasNextPage: rows.length > safeLimit },
    };
  }
  async markRead(userId: string, notificationId: string): Promise<NotificationItem> {
    const result = await this.prisma.notification.updateMany({
      where: { id: notificationId, userId },
      data: { readAt: new Date(), status: 'READ' },
    });
    if (result.count !== 1) throw new NotFoundException('Notification not found.');
    return this.prisma.notification.findFirstOrThrow({
      where: { id: notificationId, userId },
      select: {
        id: true,
        channel: true,
        status: true,
        type: true,
        title: true,
        body: true,
        deepLink: true,
        payload: true,
        readAt: true,
        createdAt: true,
      },
    });
  }
}
