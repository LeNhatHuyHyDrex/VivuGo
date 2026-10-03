import { NotificationChannel, NotificationStatus, Prisma } from '@prisma/client';
export type NotificationItem = {
  id: string;
  channel: NotificationChannel;
  status: NotificationStatus;
  type: string;
  title: string | null;
  body: string | null;
  deepLink: string | null;
  payload: Prisma.JsonValue | null;
  readAt: Date | null;
  createdAt: Date;
};
export type NotificationList = {
  items: NotificationItem[];
  meta: { page: number; limit: number; hasNextPage: boolean };
};
