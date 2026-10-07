'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { ApiError, apiClient, isAuthRequiredError } from '@/lib/api-client';

type Booking = {
  id: string;
  bookingCode: string;
  accommodationId: string;
  roomTypeId: string;
  status: string;
  checkInDate: string;
  checkOutDate: string;
  nights: number;
  roomsCount: number;
  adults: number;
  children: number;
  totalMinor: number;
  guestName: string;
  expiresAt: string;
};

type CatalogItem = { id: string; name: string };

const statusLabels: Record<string, string> = {
  PENDING_PAYMENT: 'Chờ thanh toán',
  PAID: 'Đã thanh toán',
  CONFIRMED: 'Đã xác nhận',
  COMPLETED: 'Đã hoàn thành',
  EXPIRED: 'Đã hết hạn',
  PAYMENT_FAILED: 'Thanh toán thất bại',
  CANCEL_REQUESTED: 'Đang yêu cầu huỷ',
  CANCELLED: 'Đã huỷ',
};

const statusTones: Record<string, string> = {
  PENDING_PAYMENT: 'bg-vivugo-amber-50 text-vivugo-amber-700',
  PAID: 'bg-vivugo-sky-50 text-vivugo-sky-700',
  CONFIRMED: 'bg-vivugo-mint-50 text-vivugo-mint-700',
  COMPLETED: 'bg-vivugo-neutral-100 text-vivugo-neutral-700',
  EXPIRED: 'bg-vivugo-neutral-100 text-vivugo-neutral-500',
  PAYMENT_FAILED: 'bg-vivugo-red-50 text-vivugo-red-700',
  CANCEL_REQUESTED: 'bg-vivugo-amber-50 text-vivugo-amber-700',
  CANCELLED: 'bg-vivugo-red-50 text-vivugo-red-700',
};

function formatMoney(value: number) {
  return `${new Intl.NumberFormat('vi-VN').format(value)} ₫`;
}

export default function BookingsPage() {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [accommodationNames, setAccommodationNames] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [authRequired, setAuthRequired] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await apiClient.get<{ data: Booking[] }>('/bookings');
      setBookings(response.data);
    } catch (caught) {
      setAuthRequired(isAuthRequiredError(caught));
      setError(
        isAuthRequiredError(caught)
          ? 'Hãy đăng nhập để xem booking của bạn.'
          : 'Không thể tải booking từ backend local.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // Accommodation names live in the public catalog; resolve them for display only.
  useEffect(() => {
    let active = true;
    async function loadNames() {
      try {
        const response = await apiClient.get<{ data: CatalogItem[] }>('/catalog/items', {
          skipAuth: true,
          params: { type: 'ACCOMMODATION', limit: '50' },
        });
        if (!active) return;
        setAccommodationNames(
          Object.fromEntries(response.data.map((item) => [item.id, item.name]))
        );
      } catch {
        /* Names are cosmetic; the booking list still renders without them. */
      }
    }
    void loadNames();
    return () => {
      active = false;
    };
  }, []);

  async function cancelBooking(id: string) {
    setError('');
    setNotice('');
    setBusyId(id);
    try {
      const response = await apiClient.post<{ data: Booking }>(`/bookings/${id}/cancel`, {
        reason: 'Người dùng yêu cầu huỷ từ web VivuGo.',
      });
      setBookings((current) =>
        current.map((booking) => (booking.id === id ? response.data : booking))
      );
      setNotice('Yêu cầu huỷ đã được backend ghi nhận.');
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Không thể yêu cầu huỷ booking.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <main className="section-container max-w-5xl py-10 sm:py-12">
      <header className="rounded-[1.5rem] border border-vivugo-neutral-200 bg-white p-6 shadow-vivugo-sm sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm font-semibold uppercase tracking-[0.15em] text-vivugo-teal-700">
            MY BOOKINGS
          </p>
          <Link href="/explore?type=ACCOMMODATION" className="btn-secondary text-sm">Tìm nơi lưu trú</Link>
        </div>
        <h1 className="mt-3 text-3xl font-bold tracking-tight text-vivugo-neutral-900">Booking của bạn</h1>
        <p className="mt-2 max-w-2xl text-vivugo-neutral-500">
          Theo dõi giữ phòng, thanh toán và xác nhận từ dữ liệu backend của phiên local hiện tại.
        </p>
      </header>

      {notice && (
        <p
          role="status"
          className="mt-6 rounded-xl bg-vivugo-mint-50 p-4 text-sm text-vivugo-mint-700"
        >
          {notice}
        </p>
      )}
      {error && (
        <div
          role="alert"
          className="mt-6 rounded-xl bg-vivugo-red-50 p-4 text-sm text-vivugo-red-700"
        >
          <p>{error}</p>
          <div className="mt-3 flex flex-wrap gap-3">
            <button type="button" className="btn-secondary text-sm" onClick={load}>
              Thử lại
            </button>
            {authRequired && (
              <Link href="/auth/login" className="btn-primary text-sm">
                Đăng nhập
              </Link>
            )}
          </div>
        </div>
      )}

      {loading ? (
        <p className="mt-8 text-sm text-vivugo-neutral-500" role="status">
          Đang tải booking…
        </p>
      ) : !error && bookings.length === 0 ? (
        <section className="card mt-8 p-8 text-center">
          <h2 className="text-xl font-semibold">Bạn chưa có booking</h2>
          <p className="mt-2 text-sm text-vivugo-neutral-500">
            Chọn một nơi lưu trú có inventory để bắt đầu.
          </p>
          <Link href="/explore?type=ACCOMMODATION" className="btn-primary mt-5">
            Tìm nơi lưu trú
          </Link>
        </section>
      ) : (
        <section className="mt-8 space-y-5" aria-label="Danh sách booking">
          {bookings.map((booking) => (
            <article key={booking.id} className="card border-vivugo-neutral-200 p-5 transition-colors hover:border-vivugo-teal-200 sm:p-6">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-xs font-semibold text-vivugo-neutral-500">
                      {booking.bookingCode}
                    </p>
                    <span className="text-xs text-vivugo-neutral-400">· dữ liệu backend</span>
                  </div>
                  <h2 className="mt-1 text-xl font-semibold">
                    {accommodationNames[booking.accommodationId] ?? 'Nơi lưu trú'}
                  </h2>
                  <p className="mt-2 text-sm text-vivugo-neutral-500">
                    {booking.checkInDate} → {booking.checkOutDate} · {booking.nights} đêm ·{' '}
                    {booking.roomsCount} phòng · {booking.adults + booking.children} khách
                  </p>
                  {booking.status === 'PENDING_PAYMENT' && booking.expiresAt && (
                    <p className="mt-1 text-xs text-vivugo-amber-700">
                      Giữ phòng đến {new Date(booking.expiresAt).toLocaleString('vi-VN')}
                    </p>
                  )}
                </div>
                <span
                  className={`w-fit rounded-full px-3 py-1 text-xs font-semibold ${
                    statusTones[booking.status] ?? 'bg-vivugo-neutral-100 text-vivugo-neutral-700'
                  }`}
                >
                  {statusLabels[booking.status] ?? booking.status}
                </span>
              </div>
              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-vivugo-neutral-200 pt-4">
                <strong className="text-vivugo-teal-700">{formatMoney(booking.totalMinor)}</strong>
                {['PENDING_PAYMENT', 'PAID', 'CONFIRMED'].includes(booking.status) && (
                  <button
                    type="button"
                    className="btn-secondary text-sm"
                    disabled={busyId === booking.id}
                    onClick={() => cancelBooking(booking.id)}
                  >
                    {busyId === booking.id ? 'Đang gửi yêu cầu…' : 'Yêu cầu huỷ'}
                  </button>
                )}
                {booking.status === 'COMPLETED' && (
                  <Link href="/reviews" className="btn-secondary text-sm">
                    Viết đánh giá
                  </Link>
                )}
              </div>
            </article>
          ))}
        </section>
      )}
    </main>
  );
}
