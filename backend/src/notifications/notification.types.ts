export type NotificationChannel = 'IN_APP' | 'EMAIL' | 'PUSH';

export interface Notification {
  id: string;
  userId: string;
  channel: NotificationChannel;
  title: string;
  body: string;
  readAt: string | null;
  createdAt: string;
}

export interface NotificationListResponse {
  data: Notification[];
  page: { limit: number; next_cursor: string | null; has_more: boolean };
}
