'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useRef, useState } from 'react';
import { ApiError, apiClient, isAuthRequiredError } from '@/lib/api-client';
import { firebaseAuth } from '@/lib/firebase';

type Money = { amountMinor: number; formatted: string };
type AvailabilityDay = {
  stayDate: string;
  availableUnits: number;
  price: Money;
  status: string;
};
type Availability = {
  available: boolean;
  nights: number;
  roomsRequested: number;
  subtotal: Money;
  days: AvailabilityDay[];
};
type Booking = {
  id: string;
  bookingCode: string;
  status: string;
  checkInDate: string;
  checkOutDate: string;
  nights: number;
  roomsCount: number;
  totalMinor: number;
  guestName: string;
  expiresAt: string;
};
type Payment = {
  id: string;
  bookingId: string;
  provider: 'PAYOS' | 'MOCK';
  status: string;
  amountMinor: number;
  qrPayload?: string;
  checkoutUrl?: string;
  expiresAt: string;
};
type CatalogItem = { id: string; name: string };

function futureDate(offset: number) {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  return date.toISOString().slice(0, 10);
}

function formatMoney(value: number) {
  return `${new Intl.NumberFormat('vi-VN').format(value)} ₫`;
}

function CheckoutContent() {
  const search = useSearchParams();
  const accommodationId = search.get('accommodation')?.trim() ?? '';
  const roomTypeId = search.get('room')?.trim() ?? '';
  const idempotencyKey = useRef(crypto.randomUUID());
  const [accommodationName, setAccommodationName] = useState('');
  const [checkIn, setCheckIn] = useState(() => futureDate(30));
  const [checkOut, setCheckOut] = useState(() => futureDate(32));
  const [rooms, setRooms] = useState(1);
  const [guestName, setGuestName] = useState('');
  const [guestEmail, setGuestEmail] = useState('');
  const [availability, setAvailability] = useState<Availability | null>(null);
  const [booking, setBooking] = useState<Booking | null>(null);
  const [payment, setPayment] = useState<Payment | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [authRequired, setAuthRequired] = useState(false);

  useEffect(() => {
    const user = firebaseAuth.currentUser;
    setGuestName(user?.displayName ?? '');
    setGuestEmail(user?.email ?? '');
  }, []);

  // Resolve the persisted accommodation name from the public catalog.
  useEffect(() => {
    if (!accommodationId) return;
    let active = true;
    async function loadName() {
      try {
        const response = await apiClient.get<{ data: CatalogItem[] }>('/catalog/items', {
          skipAuth: true,
          params: { type: 'ACCOMMODATION', limit: '50' },
        });
        if (!active) return;
        const match = response.data.find((item) => item.id === accommodationId);
        setAccommodationName(match?.name ?? '');
      } catch {
        /* Name is cosmetic; checkout still works with the id. */
      }
    }
    void loadName();
    return () => {
      active = false;
    };
  }, [accommodationId]);

  function handleRequestError(caught: unknown, fallback: string) {
    if (isAuthRequiredError(caught)) {
      setAuthRequired(true);
      setError('Bạn cần đăng nhập để tiếp tục đặt phòng.');
      return;
    }
    setError(caught instanceof ApiError || caught instanceof Error ? caught.message : fallback);
  }

  async function checkAvailability() {
    setBusy(true);
    setError('');
    setNotice('');
    setAuthRequired(false);
    setAvailability(null);
    try {
      const response = await apiClient.get<{ data: Availability }>(
        `/accommodations/${roomTypeId}/availability`,
        {
          skipAuth: true,
          params: { check_in: checkIn, check_out: checkOut, rooms: String(rooms) },
        }
      );
      setAvailability(response.data);
    } catch {
      setError('Không thể kiểm tra phòng. Hãy kiểm tra ngày ở và backend local.');
    } finally {
      setBusy(false);
    }
  }

  async function createBooking() {
    setBusy(true);
    setError('');
    setNotice('');
    setAuthRequired(false);
    try {
      const response = await apiClient.post<{ data: Booking }>(
        '/bookings',
        {
          accommodation_id: accommodationId,
          room_type_id: roomTypeId,
          check_in: checkIn,
          check_out: checkOut,
          adults: 2,
          children: 0,
          rooms_count: rooms,
          guest_name: guestName.trim(),
          guest_email: guestEmail.trim(),
        },
        { headers: { 'Idempotency-Key': idempotencyKey.current } }
      );
      setBooking(response.data);
      setNotice('Booking đã được lưu trên backend. Hoàn tất thanh toán để xác nhận.');
    } catch (caught) {
      handleRequestError(caught, 'Không thể tạo booking.');
    } finally {
      setBusy(false);
    }
  }

  async function createPayment() {
    if (!booking) return;
    setBusy(true);
    setError('');
    setAuthRequired(false);
    try {
      const response = await apiClient.post<{ data: Payment }>(
        '/payments',
        { booking_id: booking.id, provider: 'MOCK' },
        { headers: { 'Idempotency-Key': `payment-${booking.id}` } }
      );
      setPayment(response.data);
    } catch (caught) {
      handleRequestError(caught, 'Không thể tạo thanh toán.');
    } finally {
      setBusy(false);
    }
  }

  async function completeSandboxPayment() {
    if (!payment || !booking) return;
    setBusy(true);
    setError('');
    setAuthRequired(false);
    try {
      await apiClient.post(`/payments/${payment.id}/simulate-success`);
      const confirmed = await apiClient.post<{ data: Booking }>(`/bookings/${booking.id}/confirm`);
      setBooking(confirmed.data);
      setPayment((current) => (current ? { ...current, status: 'SUCCESS' } : current));
      setNotice(`Booking ${confirmed.data.bookingCode} đã được xác nhận.`);
    } catch (caught) {
      handleRequestError(caught, 'Không thể xác nhận thanh toán sandbox.');
    } finally {
      setBusy(false);
    }
  }

  if (!accommodationId || !roomTypeId) {
    return (
      <main className="section-container max-w-3xl py-16">
        <div className="card p-8 text-center">
          <h1 className="text-2xl font-bold">Chưa chọn nơi lưu trú</h1>
          <p className="mt-2 text-vivugo-neutral-500">
            Checkout cần biết nơi lưu trú và loại phòng. Hãy chọn từ catalog backend trước.
          </p>
          <Link href="/explore?type=ACCOMMODATION" className="btn-primary mt-6">
            Chọn nơi lưu trú
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="section-container max-w-5xl py-10">
      <header className="rounded-[1.5rem] border border-vivugo-teal-100 bg-[linear-gradient(135deg,#F1FAF6,#F7F7F5)] p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm font-semibold uppercase tracking-[0.15em] text-vivugo-purple-600">
            BOOKING · LOCAL CHECKOUT
          </p>
          <span className="rounded-full bg-white/80 px-3 py-1 text-xs font-semibold text-vivugo-teal-700">Dữ liệu backend</span>
        </div>
        <h1 className="mt-3 text-3xl font-bold tracking-tight text-vivugo-neutral-900 sm:text-4xl">
          Đặt {accommodationName || 'nơi lưu trú'}
        </h1>
        <p className="mt-3 max-w-2xl text-vivugo-neutral-600">
          Chọn ngày và số phòng. Giá, tồn phòng và trạng thái đơn được xác nhận từ backend trước khi tạo đơn.
        </p>
      </header>

      {notice && (
        <p role="status" className="mt-6 rounded-xl bg-vivugo-mint-50 p-4 text-sm text-vivugo-mint-700">
          {notice}
        </p>
      )}
      {error && (
        <div role="alert" className="mt-6 rounded-xl bg-vivugo-red-50 p-4 text-sm text-vivugo-red-700">
          <p>{error}</p>
          {authRequired && (
            <Link href="/auth/login" className="mt-3 inline-block font-semibold underline">
              Mở trang đăng nhập
            </Link>
          )}
        </div>
      )}

      <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <section className="card space-y-5 p-5 sm:p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-vivugo-teal-700">Bước 1</p>
              <h2 className="mt-1 text-xl font-semibold">Thông tin lưu trú</h2>
            </div>
            <span className="rounded-full bg-vivugo-neutral-100 px-3 py-1 text-xs text-vivugo-neutral-600">Chưa giữ phòng</span>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-medium">
              Nhận phòng
              <input
                className="input-field mt-2"
                type="date"
                value={checkIn}
                min={futureDate(1)}
                onChange={(event) => {
                  setCheckIn(event.target.value);
                  setAvailability(null);
                }}
                disabled={Boolean(booking)}
              />
            </label>
            <label className="text-sm font-medium">
              Trả phòng
              <input
                className="input-field mt-2"
                type="date"
                value={checkOut}
                min={checkIn}
                onChange={(event) => {
                  setCheckOut(event.target.value);
                  setAvailability(null);
                }}
                disabled={Boolean(booking)}
              />
            </label>
            <label className="text-sm font-medium">
              Số phòng
              <input
                className="input-field mt-2"
                type="number"
                min={1}
                max={4}
                value={rooms}
                onChange={(event) => {
                  setRooms(Number(event.target.value));
                  setAvailability(null);
                }}
                disabled={Boolean(booking)}
              />
            </label>
            <label className="text-sm font-medium">
              Họ tên khách
              <input
                className="input-field mt-2"
                value={guestName}
                onChange={(event) => setGuestName(event.target.value)}
                disabled={Boolean(booking)}
                required
              />
            </label>
            <label className="text-sm font-medium sm:col-span-2">
              Email nhận xác nhận
              <input
                className="input-field mt-2"
                type="email"
                value={guestEmail}
                onChange={(event) => setGuestEmail(event.target.value)}
                disabled={Boolean(booking)}
                required
              />
            </label>
          </div>

          {!booking && (
            <button type="button" className="btn-secondary" onClick={checkAvailability} disabled={busy}>
              {busy ? 'Đang kiểm tra…' : 'Kiểm tra phòng trống'}
            </button>
          )}

          {availability && (
            <div
              role="status"
              className={`rounded-xl border p-4 text-sm ${
                availability.available
                  ? 'bg-vivugo-mint-50 text-vivugo-mint-700'
                  : 'bg-vivugo-red-50 text-vivugo-red-700'
              }`}
            >
              <p>
                {availability.available
                  ? `Còn phòng cho ${availability.nights} đêm. Tạm tính ${availability.subtotal.formatted}.`
                  : 'Không đủ phòng cho khoảng ngày đã chọn.'}
              </p>
              <ul className="mt-3 space-y-1 text-xs">
                {availability.days.map((day) => (
                  <li key={day.stayDate} className="flex justify-between gap-3">
                    <span>
                      {day.stayDate} · còn {day.availableUnits} phòng
                    </span>
                    <span>{day.price.formatted}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>

        <aside className="card h-fit border-vivugo-teal-100 p-5 shadow-vivugo-sm sm:p-6">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-vivugo-teal-700">Bước 2</p>
          <h2 className="mt-1 font-semibold">Tóm tắt đặt phòng</h2>
          <dl className="mt-4 space-y-3 text-sm">
            <div className="flex justify-between gap-3">
              <dt>{accommodationName || 'Nơi lưu trú'}</dt>
              <dd>{rooms} phòng</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt>Thời gian</dt>
              <dd className="text-right">{checkIn} → {checkOut}</dd>
            </div>
            <div className="flex justify-between gap-3 border-t border-vivugo-neutral-200 pt-3 font-semibold">
              <dt>{booking || availability?.available ? 'Tổng cộng' : 'Tạm tính'}</dt>
              <dd className="text-vivugo-teal-700">
                {booking || availability?.available ? formatMoney(booking?.totalMinor ?? availability?.subtotal.amountMinor ?? 0) : 'Chưa có giá'}
              </dd>
            </div>
          </dl>

          {!booking && (
            <button
              type="button"
              className="btn-primary mt-6 w-full"
              disabled={!availability?.available || !guestName.trim() || !guestEmail.trim() || busy}
              onClick={createBooking}
            >
              {busy ? 'Đang tạo booking…' : 'Tạo booking'}
            </button>
          )}

          {booking && (
            <p className="mt-4 rounded-lg bg-vivugo-neutral-50 p-3 text-xs text-vivugo-neutral-600">
              Mã booking <strong>{booking.bookingCode}</strong> · {booking.status}
              {booking.status === 'PENDING_PAYMENT' && booking.expiresAt && (
                <span className="mt-1 block">
                  Giữ phòng đến {new Date(booking.expiresAt).toLocaleString('vi-VN')}
                </span>
              )}
            </p>
          )}

          {booking && !payment && (
            <button
              type="button"
              className="btn-primary mt-4 w-full"
              disabled={busy}
              onClick={createPayment}
            >
              {busy ? 'Đang tạo thanh toán…' : 'Tạo mã thanh toán sandbox'}
            </button>
          )}

          {payment && booking?.status !== 'CONFIRMED' && (
            <div className="mt-4">
              <div className="rounded-lg border border-vivugo-amber-200 bg-vivugo-amber-50 p-3 text-xs text-vivugo-amber-800">
                <strong>Sandbox local.</strong> Thanh toán mô phỏng chỉ hoạt động khi backend đặt
                <code className="mx-1 rounded bg-white/70 px-1">PAYMENT_ENVIRONMENT=mock</code>.
                Không dùng cho giao dịch thật.
              </div>
              {payment.provider === 'MOCK' ? (
                <>
                  <p className="mt-3 break-all rounded-lg bg-vivugo-neutral-50 p-3 text-xs">
                    {payment.qrPayload || 'Payment sandbox đã được tạo.'}
                  </p>
                  <button
                    type="button"
                    className="btn-primary mt-3 w-full"
                    disabled={busy}
                    onClick={completeSandboxPayment}
                  >
                    {busy ? 'Đang xác nhận…' : 'Xác nhận thanh toán mô phỏng'}
                  </button>
                </>
              ) : payment.checkoutUrl ? (
                <a
                  href={payment.checkoutUrl}
                  className="btn-primary mt-3 block w-full text-center"
                  target="_blank"
                  rel="noreferrer"
                >
                  Mở trang thanh toán
                </a>
              ) : (
                <p className="mt-3 text-xs text-vivugo-neutral-500">
                  Nhà cung cấp {payment.provider} chưa trả về liên kết thanh toán.
                </p>
              )}
            </div>
          )}

          {booking?.status === 'CONFIRMED' && (
            <div className="mt-4 rounded-xl bg-vivugo-mint-50 p-4 text-sm text-vivugo-mint-700">
              <strong>Booking {booking.bookingCode} đã xác nhận.</strong>
              <Link href="/bookings" className="mt-3 block font-semibold underline">
                Xem booking của tôi
              </Link>
            </div>
          )}
        </aside>
      </div>
    </main>
  );
}

export default function CheckoutPage() {
  return (
    <Suspense fallback={<p className="section-container py-12">Đang mở checkout…</p>}>
      <CheckoutContent />
    </Suspense>
  );
}
