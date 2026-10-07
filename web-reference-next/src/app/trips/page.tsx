'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ApiError, apiClient } from '@/lib/api-client';

type TripStatus = 'DRAFT' | 'PLANNED' | 'UPCOMING' | 'IN_PROGRESS' | 'COMPLETED' | 'ARCHIVED';
type TripItem = { id: string; date?: string };
type Trip = {
  id: string;
  title: string;
  destination: string;
  status: TripStatus;
  visibility: 'PRIVATE' | 'UNLISTED' | 'PUBLIC';
  items: TripItem[];
};

const labels: Record<TripStatus, string> = {
  DRAFT: 'Bản nháp',
  PLANNED: 'Đã lên kế hoạch',
  UPCOMING: 'Sắp đi',
  IN_PROGRESS: 'Đang đi',
  COMPLETED: 'Đã hoàn thành',
  ARCHIVED: 'Đã lưu trữ',
};

function dateLabel(items: TripItem[]) {
  const dates = items
    .map((item) => item.date)
    .filter(Boolean)
    .sort() as string[];
  if (dates.length === 0) return 'Chưa chọn ngày';
  return dates[0] === dates.at(-1) ? dates[0] : `${dates[0]} → ${dates.at(-1)}`;
}

export default function TripsPage() {
  const [trips, setTrips] = useState<Trip[]>([]);
  const [filter, setFilter] = useState<'ALL' | TripStatus>('ALL');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const loadTrips = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await apiClient.get<{ data: Trip[] }>('/trips');
      setTrips(response.data);
    } catch (caught) {
      setError(
        caught instanceof ApiError && (caught.status === 401 || caught.status === 404)
          ? 'Hãy đăng nhập để xem các chuyến đi của bạn.'
          : 'Không thể tải chuyến đi. Hãy kiểm tra backend local.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTrips();
  }, [loadTrips]);

  const visible = useMemo(
    () => trips.filter((trip) => filter === 'ALL' || trip.status === filter),
    [filter, trips]
  );

  async function updateStatus(id: string, status: TripStatus) {
    setNotice('');
    setError('');
    try {
      const response = await apiClient.patch<{ data: Trip }>(`/trips/${id}/status`, {
        status,
      });
      setTrips((current) => current.map((trip) => (trip.id === id ? response.data : trip)));
      setNotice(`Đã cập nhật trạng thái thành “${labels[status]}”.`);
    } catch {
      setError('Không thể cập nhật trạng thái chuyến đi.');
    }
  }

  return (
    <div className="section-container py-10">
      <header className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-semibold text-vivugo-purple-600">TRIPS HUB</p>
          <h1 className="mt-2 text-3xl font-bold text-vivugo-neutral-900">
            Những chuyến đi của bạn
          </h1>
          <p className="mt-2 max-w-xl text-vivugo-neutral-500">
            Các thay đổi ở đây được gửi tới backend theo đúng tài khoản Firebase đang đăng nhập.
          </p>
        </div>
        <Link href="/planner" className="btn-primary">
          Tạo chuyến đi mới
        </Link>
      </header>

      <div className="mt-8 flex flex-wrap gap-2" role="group" aria-label="Lọc chuyến đi">
        {(['ALL', 'DRAFT', 'UPCOMING', 'IN_PROGRESS', 'COMPLETED'] as const).map((value) => (
          <button
            key={value}
            type="button"
            onClick={() => setFilter(value)}
            className={`rounded-full px-4 py-2 text-sm font-medium transition-colors ${
              filter === value
                ? 'bg-vivugo-teal-700 text-white'
                : 'bg-white text-vivugo-neutral-700 ring-1 ring-vivugo-neutral-200 hover:bg-vivugo-neutral-100'
            }`}
          >
            {value === 'ALL' ? 'Tất cả' : labels[value]}
          </button>
        ))}
      </div>

      {notice && (
        <p
          className="mt-4 rounded-lg bg-vivugo-teal-50 p-3 text-sm text-vivugo-teal-800"
          role="status"
        >
          {notice}
        </p>
      )}
      {error && (
        <div className="mt-5 rounded-xl border border-vivugo-red-100 bg-vivugo-red-50 p-4 text-sm text-vivugo-red-700">
          <p>{error}</p>
          <div className="mt-3 flex gap-3">
            <button type="button" className="btn-secondary text-sm" onClick={loadTrips}>
              Thử lại
            </button>
            <Link href="/auth/login" className="btn-primary text-sm">
              Đăng nhập
            </Link>
          </div>
        </div>
      )}

      {loading ? (
        <p className="mt-8 text-sm text-vivugo-neutral-500" role="status">
          Đang tải chuyến đi…
        </p>
      ) : !error && visible.length === 0 ? (
        <div className="card mt-8 p-8 text-center">
          <h2 className="text-xl font-semibold">Chưa có chuyến đi phù hợp</h2>
          <p className="mt-2 text-sm text-vivugo-neutral-500">
            Tạo lịch trình bằng AI Planner rồi lưu vào tài khoản của bạn.
          </p>
        </div>
      ) : (
        <section
          className="mt-6 grid gap-5 md:grid-cols-2 xl:grid-cols-3"
          aria-label="Danh sách chuyến đi"
        >
          {visible.map((trip) => (
            <article className="card flex flex-col p-5" key={trip.id}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold tracking-wide text-vivugo-neutral-500">
                    {trip.destination}
                  </p>
                  <h2 className="mt-2 text-xl font-semibold text-vivugo-neutral-900">
                    {trip.title}
                  </h2>
                </div>
                <span className="shrink-0 rounded-full bg-vivugo-sky-50 px-2.5 py-1 text-xs font-semibold text-vivugo-sky-700">
                  {labels[trip.status]}
                </span>
              </div>
              <div className="mt-6 space-y-2 text-sm text-vivugo-neutral-600">
                <p>{dateLabel(trip.items)}</p>
                <p>
                  {trip.items.length} điểm ·{' '}
                  {trip.visibility === 'PRIVATE' ? 'Riêng tư' : 'Đã chia sẻ'}
                </p>
              </div>
              <div className="mt-6 flex flex-wrap gap-2 border-t border-vivugo-neutral-200 pt-4">
                {trip.status === 'DRAFT' && (
                  <button
                    className="btn-primary text-sm"
                    type="button"
                    onClick={() => updateStatus(trip.id, 'PLANNED')}
                  >
                    Hoàn tất kế hoạch
                  </button>
                )}
                {trip.status === 'PLANNED' && (
                  <button
                    className="btn-primary text-sm"
                    type="button"
                    onClick={() => updateStatus(trip.id, 'UPCOMING')}
                  >
                    Đánh dấu sắp đi
                  </button>
                )}
              </div>
            </article>
          ))}
        </section>
      )}
    </div>
  );
}
