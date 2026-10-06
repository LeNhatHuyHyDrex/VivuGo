'use client';

/**
 * VivuGo Admin — Booking & payment operations (AD-14).
 *
 * Reads `GET /v1/admin/bookings` and `GET /v1/admin/payments`, and writes a
 * manual reconciliation through `POST /v1/admin/payments/:id/reconcile`.
 * Reconcile only records an audit decision — it never replaces provider
 * signature verification, so the copy stays explicit about that.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ApiError, apiClient, isAuthRequiredError } from '@/lib/api-client';

type BookingStatus =
  | 'PENDING_PAYMENT'
  | 'PAID'
  | 'CONFIRMED'
  | 'COMPLETED'
  | 'EXPIRED'
  | 'PAYMENT_FAILED'
  | 'CANCEL_REQUESTED'
  | 'CANCELLED';

type PaymentStatus = 'PENDING' | 'PROCESSING' | 'SUCCESS' | 'FAILED' | 'EXPIRED';

type AdminBooking = {
  id: string;
  bookingCode: string;
  accommodationId: string;
  status: BookingStatus;
  checkInDate: string;
  checkOutDate: string;
  nights: number;
  roomsCount: number;
  totalMinor: number;
  guestName: string;
  createdAt: string;
};

type AdminPayment = {
  id: string;
  bookingId: string;
  provider: 'PAYOS' | 'MOCK';
  status: PaymentStatus;
  amountMinor: number;
  providerOrderCode: string;
  paidAt?: string;
  failureReason?: string;
  updatedAt: string;
};

const BOOKINGS_ENDPOINT = '/admin/bookings';
const PAYMENTS_ENDPOINT = '/admin/payments';

const bookingStatusLabels: Record<BookingStatus, string> = {
  PENDING_PAYMENT: 'Chờ thanh toán',
  PAID: 'Đã thanh toán',
  CONFIRMED: 'Đã xác nhận',
  COMPLETED: 'Đã hoàn thành',
  EXPIRED: 'Hết hạn',
  PAYMENT_FAILED: 'Thanh toán lỗi',
  CANCEL_REQUESTED: 'Chờ xử lý huỷ',
  CANCELLED: 'Đã huỷ',
};

const paymentTone: Record<PaymentStatus, string> = {
  SUCCESS: 'bg-vivugo-mint-50 text-vivugo-mint-700',
  PENDING: 'bg-vivugo-amber-50 text-vivugo-amber-700',
  PROCESSING: 'bg-vivugo-sky-50 text-vivugo-sky-700',
  FAILED: 'bg-vivugo-red-50 text-vivugo-red-700',
  EXPIRED: 'bg-vivugo-neutral-100 text-vivugo-neutral-500',
};

function formatMoney(value: number): string {
  return `${new Intl.NumberFormat('vi-VN').format(value)} ₫`;
}

function describeError(caught: unknown, fallback: string): string {
  if (caught instanceof ApiError) {
    if (caught.status === 401) return 'Phiên Admin đã hết hạn. Hãy đăng nhập lại.';
    if (caught.status === 403)
      return 'Tài khoản Admin chưa có quyền đọc booking/payment toàn hệ thống.';
    if (caught.status === 409 || caught.status === 422) return caught.message;
    if (isAuthRequiredError(caught)) return fallback;
    return caught.message || fallback;
  }
  return fallback;
}

export default function AdminBookingsPage() {
  const [bookings, setBookings] = useState<AdminBooking[]>([]);
  const [payments, setPayments] = useState<AdminPayment[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    const [bookingsResult, paymentsResult] = await Promise.allSettled([
      apiClient.get<{ data: AdminBooking[] }>(BOOKINGS_ENDPOINT),
      apiClient.get<{ data: AdminPayment[] }>(PAYMENTS_ENDPOINT),
    ]);

    if (bookingsResult.status === 'fulfilled') {
      setBookings(bookingsResult.value.data);
      setSelectedId((current) =>
        bookingsResult.value.data.some((item) => item.id === current)
          ? current
          : (bookingsResult.value.data[0]?.id ?? '')
      );
    } else {
      setBookings([]);
      setSelectedId('');
      setError(describeError(bookingsResult.reason, 'Không tải được booking từ backend.'));
    }

    if (paymentsResult.status === 'fulfilled') {
      setPayments(paymentsResult.value.data);
    } else if (bookingsResult.status === 'fulfilled') {
      // Bookings loaded but payments did not — surface it without hiding the list.
      setPayments([]);
      setError(describeError(paymentsResult.reason, 'Không tải được payment từ backend.'));
    }

    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const selected = bookings.find((item) => item.id === selectedId) ?? null;
  const selectedPayment = selected
    ? (payments.find((payment) => payment.bookingId === selected.id) ?? null)
    : null;

  const summary = useMemo(
    () => ({
      total: bookings.length,
      paid: bookings.filter((item) => ['PAID', 'CONFIRMED', 'COMPLETED'].includes(item.status))
        .length,
      pending: bookings.filter((item) => item.status === 'PENDING_PAYMENT').length,
    }),
    [bookings]
  );

  async function reconcile() {
    if (!selectedPayment) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const response = await apiClient.post<{ data: AdminPayment }>(
        `${PAYMENTS_ENDPOINT}/${selectedPayment.id}/reconcile`
      );
      setPayments((current) =>
        current.map((payment) => (payment.id === response.data.id ? response.data : payment))
      );
      setNotice('Đã ghi nhận reconcile thủ công và tạo audit record ở backend.');
    } catch (caught) {
      setError(describeError(caught, 'Không thể ghi nhận reconcile.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-vivugo-purple-600">
            AD-14 · PAYMENTS
          </p>
          <h1 className="mt-2 text-2xl font-bold text-vivugo-neutral-900">
            Booking &amp; payment operations
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-vivugo-neutral-500">
            Quan sát booking và reconciliation. Admin không thay thế signature verification bằng
            thao tác UI.
          </p>
        </div>
        <button
          type="button"
          className="btn-secondary text-sm"
          disabled={loading}
          onClick={() => void load()}
        >
          {loading ? 'Đang tải…' : 'Tải lại'}
        </button>
      </header>

      {notice && (
        <p role="status" className="rounded-xl bg-vivugo-mint-50 p-4 text-sm text-vivugo-mint-700">
          {notice}
        </p>
      )}
      {error && (
        <div role="alert" className="rounded-xl bg-vivugo-red-50 p-4 text-sm text-vivugo-red-700">
          <p>{error}</p>
          <button type="button" className="btn-secondary mt-3 text-sm" onClick={() => void load()}>
            Thử lại
          </button>
        </div>
      )}

      {loading && bookings.length === 0 ? (
        <p role="status" className="text-sm text-vivugo-neutral-500">
          Đang tải booking &amp; payment…
        </p>
      ) : !error && bookings.length === 0 ? (
        <section className="card p-8 text-center" role="status">
          <h2 className="text-xl font-semibold text-vivugo-neutral-900">Chưa có booking</h2>
          <p className="mt-2 text-sm text-vivugo-neutral-500">
            Khi có booking từ traveler, danh sách và trạng thái payment sẽ hiển thị tại đây.
          </p>
        </section>
      ) : bookings.length > 0 ? (
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
          <section className="card overflow-hidden" aria-label="Booking list">
            <div className="grid grid-cols-3 border-b border-vivugo-neutral-200 text-center">
              {[
                ['Booking', summary.total],
                ['Đã thanh toán', summary.paid],
                ['Chờ thanh toán', summary.pending],
              ].map(([label, value]) => (
                <div key={String(label)} className="p-4">
                  <p className="text-xs text-vivugo-neutral-500">{label}</p>
                  <p className="mt-1 text-xl font-bold text-vivugo-neutral-900">{value}</p>
                </div>
              ))}
            </div>
            <div className="divide-y divide-vivugo-neutral-200">
              {bookings.map((item) => {
                const payment = payments.find((entry) => entry.bookingId === item.id);
                return (
                  <button
                    type="button"
                    key={item.id}
                    onClick={() => {
                      setSelectedId(item.id);
                      setNotice('');
                    }}
                    className={`w-full p-4 text-left hover:bg-vivugo-neutral-50 ${
                      selected?.id === item.id
                        ? 'border-l-4 border-vivugo-purple-500 bg-vivugo-purple-50'
                        : 'border-l-4 border-transparent'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-semibold text-vivugo-neutral-900">{item.bookingCode}</p>
                        <p className="mt-1 text-sm text-vivugo-neutral-500">{item.guestName}</p>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2 py-1 text-[11px] font-semibold ${
                          payment
                            ? paymentTone[payment.status]
                            : 'bg-vivugo-neutral-100 text-vivugo-neutral-500'
                        }`}
                      >
                        {payment?.status ?? 'NO PAYMENT'}
                      </span>
                    </div>
                    <div className="mt-3 flex justify-between text-xs text-vivugo-neutral-500">
                      <span>{bookingStatusLabels[item.status] ?? item.status}</span>
                      <strong className="text-vivugo-neutral-800">
                        {formatMoney(item.totalMinor)}
                      </strong>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {selected && (
            <aside className="card p-5" aria-label="Payment detail">
              <p className="text-xs text-vivugo-neutral-400">Payment detail</p>
              <h2 className="mt-1 text-lg font-bold text-vivugo-neutral-900">
                {selected.bookingCode}
              </h2>
              <dl className="mt-5 space-y-3 text-sm">
                <div className="flex justify-between gap-3">
                  <dt className="text-vivugo-neutral-500">Guest</dt>
                  <dd className="font-medium">{selected.guestName}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-vivugo-neutral-500">Booking</dt>
                  <dd className="font-semibold">
                    {bookingStatusLabels[selected.status] ?? selected.status}
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-vivugo-neutral-500">Lưu trú</dt>
                  <dd className="font-medium">
                    {selected.checkInDate} → {selected.checkOutDate} · {selected.nights} đêm
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-vivugo-neutral-500">Payment</dt>
                  <dd className="font-semibold">
                    {selectedPayment ? selectedPayment.status : 'Chưa có'}
                  </dd>
                </div>
                <div className="border-t border-vivugo-neutral-200 pt-3">
                  <dt className="text-vivugo-neutral-500">Provider order</dt>
                  <dd className="mt-1 font-mono text-xs text-vivugo-neutral-700">
                    {selectedPayment
                      ? `${selectedPayment.provider} · ${selectedPayment.providerOrderCode}`
                      : 'Chưa có payment record'}
                  </dd>
                </div>
              </dl>

              {selectedPayment && selectedPayment.status !== 'SUCCESS' && (
                <>
                  <div className="mt-5 rounded-lg bg-vivugo-amber-50 p-3 text-sm text-vivugo-amber-700">
                    Chưa được tự động xác nhận. Kiểm tra provider dashboard trước khi reconcile.
                  </div>
                  <button
                    type="button"
                    onClick={() => void reconcile()}
                    disabled={busy}
                    className="btn-secondary mt-4 w-full"
                  >
                    {busy ? 'Đang ghi nhận…' : 'Ghi nhận reconcile thủ công'}
                  </button>
                </>
              )}
              {selectedPayment?.failureReason && (
                <p className="mt-4 text-xs text-vivugo-red-700">
                  Lý do lỗi provider: {selectedPayment.failureReason}
                </p>
              )}

              <p className="mt-5 text-xs leading-5 text-vivugo-neutral-400">
                Reconcile tạo audit record; không sửa raw provider payload và không bỏ qua kiểm tra
                chữ ký.
              </p>
            </aside>
          )}
        </div>
      ) : null}
    </div>
  );
}
