/** Notification lifecycle — mirrors the Prisma enums (ERD §9). */
export type NotificationChannel = 'IN_APP' | 'EMAIL' | 'PUSH';
export type NotificationStatus = 'QUEUED' | 'SENT' | 'FAILED' | 'READ';

/** One in-app notification as exposed to its owner (API_CONTRACT §2.1). */
export interface NotificationView {
  id: string;
  type: string;
  title: string | null;
  body: string | null;
  deepLink: string | null;
  payload: unknown;
  status: NotificationStatus;
  channel: NotificationChannel;
  readAt: string | null;
  createdAt: string;
}

/** Cursor-paginated in-app notification list plus the owner's unread badge count. */
export interface NotificationListResult {
  data: NotificationView[];
  meta: {
    limit: number;
    nextCursor: string | null;
    unreadCount: number;
    generatedAt: string;
  };
}

/** Result of marking one notification as read. */
export interface MarkNotificationReadResult {
  id: string;
  status: NotificationStatus;
  readAt: string;
}

export interface ListNotificationsOptions {
  limit?: number;
  cursor?: string;
  unreadOnly?: boolean;
}
