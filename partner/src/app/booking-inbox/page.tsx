'use client';

/**
 * VivuGo Partner — Booking inbox (PA-14 · PA-15).
 *
 * Reads the partner-scoped booking list from `GET /v1/partner/bookings`.
 * The API contract only defines read endpoints for partner bookings, so the
 * page is read-only: it no longer flips status in local state, because the
 * backend owns payment verification and booking transitions.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ApiError, apiClient, isAuthRequiredError } from '@/lib/api-client';

type Status =
  | 'PENDING_PAYMENT'
  | 'PAID'
  | 'CONFIRMED'
  | 'COMPLETED'
  | 'EXPIRED'
  | 'PAYMENT_FAILED'
  | 'CANCEL_REQUESTED'
  | 'CANCELLED';

type PartnerBooking = {
  id: string;
  bookingCode: string;
  accommodationId: string;
  roomTypeId: string;
  status: Status;
  checkInDate: string;
  checkOutDate: string;
  nights: number;
  roomsCount: number;
  totalMinor: number;
  guestName: string;
  specialRequest?: string;
};

const ENDPOINT = '/partner/bookings';

const labels: Record<Status, string> = {
  PENDING_PAYMENT: 'Chờ thanh toán',
  PAID: 'Đã thanh toán',
  CONFIRMED: 'Đã xác nhận',
  COMPLETED: 'Đã hoàn thành',
  EXPIRED: 'Hết hạn',
  PAYMENT_FAILED: 'Thanh toán lỗi',
  CANCEL_REQUESTED: 'Chờ xử lý huỷ',
  CANCELLED: 'Đã huỷ',
};

const tones: Record<Status, string> = {
  PENDING_PAYMENT: 'bg-vivugo-amber-50 text-vivugo-amber-700',
  PAID: 'bg-vivugo-sky-50 text-vivugo-sky-700',
  CONFIRMED: 'bg-vivugo-mint-50 text-vivugo-mint-700',
  COMPLETED: 'bg-vivugo-neutral-100 text-vivugo-neutral-700',
  EXPIRED: 'bg-vivugo-neutral-100 text-vivugo-neutral-500',
  PAYMENT_FAILED: 'bg-vivugo-red-50 text-vivugo-red-700',
  CANCEL_REQUESTED: 'bg-vivugo-red-50 text-vivugo-red-700',
  CANCELLED: 'bg-vivugo-neutral-100 text-vivugo-neutral-500',
};

function formatMoney(value: number): string {
  return `${new Intl.NumberFormat('vi-VN').format(value)} ₫`;
}

function describeError(caught: unknown, fallback: string): string {
  if (caught instanceof ApiError) {
    if (caught.status === 401) return 'Phiên Partner đã hết hạn. Hãy đăng nhập lại.';
    if (caught.status === 403) return 'Tài khoản Partner chưa có quyền đọc booking của property.';
    if (isAuthRequiredError(caught)) return fallback;
    return caught.message || fallback;
  }
  return fallback;
}

export default function BookingInboxPage() {
  const [bookings, setBookings] = useState<PartnerBooking[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [filter, setFilter] = useState<'ALL' | Status>('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await apiClient.get<{ data: PartnerBooking[] }>(ENDPOINT);
      setBookings(response.data);
      setSelectedId((current) =>
        response.data.some((booking) => booking.id === current)
          ? current
          : (response.data[0]?.id ?? '')
      );
    } catch (caught) {
      setBookings([]);
      setSelectedId('');
      setError(describeError(caught, 'Không tải được hộp thư đặt phòng từ backend.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const visible = useMemo(
    () => bookings.filter((booking) => filter === 'ALL' || booking.status === filter),
    [bookings, filter]
  );
  const selected = bookings.find((booking) => booking.id === selectedId) ?? null;
  const arrivingSoon = bookings.filter((booking) => booking.status === 'CONFIRMED').length;

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-vivugo-teal-700">
            PA-14 · PA-15
          </p>
          <h1 className="mt-2 text-2xl font-bold text-vivugo-neutral-900">Hộp thư đặt phòng</h1>
          <p className="mt-1 text-sm text-vivugo-neutral-500">
            Chỉ hiển thị booking thuộc property của partner. Payment status do backend xác minh.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <span className="rounded-full bg-vivugo-teal-50 px-3 py-2 text-sm font-semibold text-vivugo-teal-700">
            {arrivingSoon} sắp đón khách
          </span>
          <button
            type="button"
            className="btn-secondary text-sm"
            disabled={loading}
            onClick={() => void load()}
          >
            {loading ? 'Đang tải…' : 'Tải lại'}
          </button>
        </div>
      </header>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-vivugo-red-100 bg-vivugo-red-50 px-4 py-3 text-sm text-vivugo-red-700"
        >
          <p>{error}</p>
          <button type="button" className="btn-secondary mt-3 text-sm" onClick={() => void load()}>
            Thử lại
          </button>
        </div>
      )}

      {loading && bookings.length === 0 ? (
        <p role="status" className="text-sm text-vivugo-neutral-500">
          Đang tải hộp thư đặt phòng…
        </p>
      ) : !error && bookings.length === 0 ? (
        <section className="card p-8 text-center" role="status">
          <h2 className="text-xl font-semibold text-vivugo-neutral-900">Chưa có booking</h2>
          <p className="mt-2 text-sm text-vivugo-neutral-500">
            Booking thuộc property của bạn sẽ xuất hiện tại đây ngay khi traveler đặt phòng.
          </p>
        </section>
      ) : bookings.length > 0 ? (
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
          <section className="card overflow-hidden" aria-label="Booking list">
            <div className="border-b border-vivugo-neutral-200 p-4">
              <label htmlFor="status-filter" className="sr-only">
                Lọc trạng thái booking
              </label>
              <select
                id="status-filter"
                value={filter}
                onChange={(event) => setFilter(event.target.value as typeof filter)}
                className="input-field"
              >
                <option value="ALL">Tất cả booking</option>
                {Object.entries(labels).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div className="divide-y divide-vivugo-neutral-200">
              {visible.length === 0 ? (
                <p className="p-4 text-sm text-vivugo-neutral-500">
                  Không có booking nào khớp bộ lọc.
                </p>
              ) : (
                visible.map((booking) => (
                  <button
                    type="button"
                    key={booking.id}
                    onClick={() => setSelectedId(booking.id)}
                    className={`w-full p-4 text-left hover:bg-vivugo-neutral-50 ${
                      selected?.id === booking.id
                        ? 'border-l-4 border-vivugo-teal-700 bg-vivugo-teal-50'
                        : 'border-l-4 border-transparent'
                    }`}
                  >
                    <div className="flex justify-between gap-3">
                      <div>
                        <p className="font-semibold text-vivugo-neutral-900">{booking.guestName}</p>
                        <p className="mt-1 font-mono text-xs text-vivugo-neutral-400">
                          {booking.bookingCode}
                        </p>
                      </div>
                      <span
                        className={`rounded-full px-2 py-1 text-[11px] font-semibold ${tones[booking.status]}`}
                      >
                        {labels[booking.status] ?? booking.status}
                      </span>
                    </div>
                    <div className="mt-3 flex justify-between text-xs text-vivugo-neutral-500">
                      <span>
                        {booking.checkInDate} → {booking.checkOutDate} · {booking.nights} đêm
                      </span>
                      <strong className="text-vivugo-neutral-700">
                        {formatMoney(booking.totalMinor)}
                      </strong>
                    </div>
                  </button>
                ))
              )}
            </div>
          </section>

          {selected && (
            <aside className="card p-5" aria-label="Booking detail">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs text-vivugo-neutral-400">Booking detail</p>
                  <h2 className="mt-1 text-lg font-bold text-vivugo-neutral-900">
                    {selected.guestName}
                  </h2>
                  <p className="mt-1 font-mono text-xs text-vivugo-neutral-500">
                    {selected.bookingCode}
                  </p>
                </div>
                <span
                  className={`rounded-full px-2 py-1 text-xs font-semibold ${tones[selected.status]}`}
                >
                  {labels[selected.status] ?? selected.status}
                </span>
              </div>
              <dl className="mt-6 space-y-3 text-sm">
                <div className="flex justify-between gap-3">
                  <dt className="text-vivugo-neutral-500">Ngày</dt>
                  <dd className="font-medium">
                    {selected.checkInDate} → {selected.checkOutDate}
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-vivugo-neutral-500">Số đêm</dt>
                  <dd className="font-medium">{selected.nights}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-vivugo-neutral-500">Số phòng</dt>
                  <dd className="font-medium">{selected.roomsCount}</dd>
                </div>
                <div className="flex justify-between gap-3 border-t border-vivugo-neutral-200 pt-3">
                  <dt className="text-vivugo-neutral-500">Tổng</dt>
                  <dd className="font-bold text-vivugo-teal-700">
                    {formatMoney(selected.totalMinor)}
                  </dd>
                </div>
              </dl>
              {selected.specialRequest && (
                <div className="mt-5 rounded-lg bg-vivugo-amber-50 p-3 text-sm text-vivugo-amber-700">
                  {selected.specialRequest}
                </div>
              )}
              <p className="mt-6 text-xs leading-5 text-vivugo-neutral-400">
                Thay đổi trạng thái booking (xác nhận chuẩn bị phòng, xử lý huỷ) cần endpoint
                partner ghi tương ứng — hiện contract chỉ định nghĩa endpoint đọc cho partner, nên
                trang này không tự đổi trạng thái cục bộ.
              </p>
            </aside>
          )}
        </div>
      ) : null}
    </div>
  );
}
