'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { ApiError, apiClient, isAuthRequiredError } from '@/lib/api-client';

type NotificationStatus = 'QUEUED' | 'SENT' | 'FAILED' | 'READ';

type InAppNotification = {
  id: string;
  type: string;
  title: string | null;
  body: string | null;
  deepLink: string | null;
  status: NotificationStatus;
  readAt: string | null;
  createdAt: string;
};

type NotificationMeta = {
  limit: number;
  nextCursor: string | null;
  unreadCount: number;
  generatedAt: string;
};

function formatTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString('vi-VN');
}

/**
 * In-app notification inbox (API_CONTRACT §2.1).
 *
 * Reads only the signed-in account's notifications — the backend derives the user from the bearer
 * token, so no id is ever sent from here. Pagination follows the backend keyset cursor.
 */
export default function NotificationsPage() {
  const [items, setItems] = useState<InAppNotification[]>([]);
  const [meta, setMeta] = useState<NotificationMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [markingId, setMarkingId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [authRequired, setAuthRequired] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await apiClient.get<{ data: InAppNotification[]; meta: NotificationMeta }>(
        '/me/notifications',
        { params: { limit: '20' } }
      );
      setItems(response.data);
      setMeta(response.meta);
      setAuthRequired(false);
    } catch (caught) {
      setAuthRequired(isAuthRequiredError(caught));
      setError(
        isAuthRequiredError(caught)
          ? 'Hãy đăng nhập để xem thông báo của bạn.'
          : 'Không thể tải thông báo từ backend local.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  const loadMore = useCallback(async () => {
    if (!meta?.nextCursor || loadingMore) return;
    setLoadingMore(true);
    setError('');
    try {
      const response = await apiClient.get<{ data: InAppNotification[]; meta: NotificationMeta }>(
        '/me/notifications',
        { params: { limit: '20', cursor: meta.nextCursor } }
      );
      setItems((current) => [...current, ...response.data]);
      setMeta(response.meta);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Không thể tải thêm thông báo.');
    } finally {
      setLoadingMore(false);
    }
  }, [meta?.nextCursor, loadingMore]);

  useEffect(() => {
    void load();
  }, [load]);

  async function markRead(id: string) {
    setMarkingId(id);
    setError('');
    try {
      await apiClient.post<{ data: { id: string; status: NotificationStatus; readAt: string } }>(
        `/me/notifications/${id}/read`
      );
      setItems((current) =>
        current.map((item) =>
          item.id === id ? { ...item, status: 'READ', readAt: new Date().toISOString() } : item
        )
      );
      setMeta((current) =>
        current ? { ...current, unreadCount: Math.max(0, current.unreadCount - 1) } : current
      );
    } catch (caught) {
      if (isAuthRequiredError(caught)) {
        setAuthRequired(true);
        setError('Hãy đăng nhập để cập nhật thông báo.');
      } else {
        setError(caught instanceof ApiError ? caught.message : 'Không thể đánh dấu đã đọc.');
      }
    } finally {
      setMarkingId(null);
    }
  }

  if (loading) {
    return (
      <main className="section-container max-w-3xl py-10">
        <p className="text-sm text-vivugo-neutral-500" role="status">
          Đang tải thông báo…
        </p>
      </main>
    );
  }

  return (
    <main className="section-container max-w-3xl py-10">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.15em] text-vivugo-teal-700">
            THÔNG BÁO
          </p>
          <h1 className="mt-2 text-3xl font-bold text-vivugo-neutral-900">Hộp thư của bạn</h1>
          <p className="mt-2 text-vivugo-neutral-500">
            Cập nhật về booking, chuyến đi và tài khoản của bạn.
          </p>
        </div>
        {meta && (
          <span className="rounded-full bg-vivugo-teal-50 px-3 py-1 text-sm font-semibold text-vivugo-teal-800">
            {meta.unreadCount} chưa đọc
          </span>
        )}
      </header>

      {error && (
        <div
          role="alert"
          className="mt-6 rounded-xl bg-vivugo-red-50 p-4 text-sm text-vivugo-red-700"
        >
          <p>{error}</p>
          <div className="mt-3 flex flex-wrap gap-3">
            <button type="button" className="btn-secondary px-4 py-2 text-sm" onClick={load}>
              Thử lại
            </button>
            {authRequired && (
              <Link href="/auth/login" className="btn-primary px-4 py-2 text-sm">
                Đăng nhập
              </Link>
            )}
          </div>
        </div>
      )}

      {!error && items.length === 0 && (
        <div className="card mt-8 p-8 text-center">
          <p className="text-lg font-semibold text-vivugo-neutral-900">Chưa có thông báo nào</p>
          <p className="mt-2 text-sm text-vivugo-neutral-500">
            Khi có cập nhật mới, chúng sẽ xuất hiện ở đây.
          </p>
        </div>
      )}

      {items.length > 0 && (
        <ul className="mt-8 space-y-3" aria-label="Danh sách thông báo">
          {items.map((item) => {
            const unread = !item.readAt && item.status !== 'READ';
            return (
              <li
                key={item.id}
                className={`card p-5 ${unread ? 'border-l-4 border-vivugo-teal-600' : ''}`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-base font-semibold text-vivugo-neutral-900">
                      {item.title ?? item.type}
                    </p>
                    {item.body && (
                      <p className="mt-1 text-sm leading-6 text-vivugo-neutral-600">{item.body}</p>
                    )}
                    <p className="mt-2 text-xs text-vivugo-neutral-400">
                      {formatTime(item.createdAt)}
                      {unread ? ' · Chưa đọc' : ' · Đã đọc'}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {item.deepLink && (
                      <Link
                        href={item.deepLink}
                        className="btn-ghost px-3 py-1.5 text-sm"
                        onClick={() => {
                          if (unread) void markRead(item.id);
                        }}
                      >
                        Mở
                      </Link>
                    )}
                    {unread && (
                      <button
                        type="button"
                        className="btn-secondary px-3 py-1.5 text-sm"
                        disabled={markingId === item.id}
                        onClick={() => void markRead(item.id)}
                      >
                        {markingId === item.id ? 'Đang lưu…' : 'Đánh dấu đã đọc'}
                      </button>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {meta?.nextCursor && (
        <div className="mt-6 flex justify-center">
          <button
            type="button"
            className="btn-secondary px-5 py-2 text-sm"
            disabled={loadingMore}
            onClick={() => void loadMore()}
          >
            {loadingMore ? 'Đang tải…' : 'Tải thêm'}
          </button>
        </div>
      )}
    </main>
  );
}
