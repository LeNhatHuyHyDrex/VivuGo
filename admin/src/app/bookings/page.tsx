'use client';

/**
 * VivuGo Admin — Bookings & payments (AD-14).
 *
 * Reads `GET /v1/admin/bookings` + `GET /v1/admin/payments`; the only write is
 * `POST /v1/admin/payments/:id/reconcile`, which records an audited manual decision and never
 * replaces the payment provider's signature verification.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowClockwise, CalendarCheck, CheckCircle, Clock, Coins, MagnifyingGlass, Receipt, Warning, X } from '@phosphor-icons/react';
import { ApiError, apiClient, isAuthRequiredError } from '@/lib/api-client';
import { EmptyState, PageHeader, Skeleton, StatCard, formatVnd, timeAgo } from '@/components/ui/admin-ui';

type BookingStatus = 'PENDING_PAYMENT' | 'PAID' | 'CONFIRMED' | 'COMPLETED' | 'EXPIRED' | 'PAYMENT_FAILED' | 'CANCEL_REQUESTED' | 'CANCELLED';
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
  adults?: number;
  children?: number;
  totalMinor: number;
  guestName: string;
  guestEmail?: string;
  specialRequest?: string;
  createdAt?: string;
  expiresAt?: string;
  cancelReason?: string;
};

type AdminPayment = {
  id: string;
  bookingId: string;
  provider: string;
  status: PaymentStatus;
  amountMinor: number;
  providerOrderCode: string;
  paidAt?: string;
  failureReason?: string;
  updatedAt: string;
};

const BOOKING: Record<BookingStatus, { text: string; badge: string }> = {
  PENDING_PAYMENT: { text: 'Chờ thanh toán', badge: 'badge-amber' },
  PAID: { text: 'Đã thanh toán', badge: 'badge-sky' },
  CONFIRMED: { text: 'Đã xác nhận', badge: 'badge-green' },
  COMPLETED: { text: 'Hoàn thành', badge: 'badge-slate' },
  EXPIRED: { text: 'Hết hạn', badge: 'badge-slate' },
  PAYMENT_FAILED: { text: 'Thanh toán lỗi', badge: 'badge-red' },
  CANCEL_REQUESTED: { text: 'Yêu cầu huỷ', badge: 'badge-red' },
  CANCELLED: { text: 'Đã huỷ', badge: 'badge-slate' },
};
const PAYMENT: Record<PaymentStatus, { text: string; badge: string }> = {
  SUCCESS: { text: 'Thành công', badge: 'badge-green' },
  PENDING: { text: 'Đang chờ', badge: 'badge-amber' },
  PROCESSING: { text: 'Đang xử lý', badge: 'badge-sky' },
  FAILED: { text: 'Thất bại', badge: 'badge-red' },
  EXPIRED: { text: 'Hết hạn', badge: 'badge-slate' },
};
const PAID = new Set<BookingStatus>(['PAID', 'CONFIRMED', 'COMPLETED']);

function describe(caught: unknown, fallback: string) {
  if (caught instanceof ApiError) {
    if (isAuthRequiredError(caught)) return 'Tài khoản chưa có quyền xem đặt phòng/thanh toán toàn hệ thống.';
    return caught.message || fallback;
  }
  return fallback;
}

export default function AdminBookingsPage() {
  const [bookings, setBookings] = useState<AdminBooking[] | null>(null);
  const [payments, setPayments] = useState<AdminPayment[]>([]);
  const [names, setNames] = useState<Map<string, string>>(new Map());
  const [filter, setFilter] = useState<'ALL' | BookingStatus>('ALL');
  const [q, setQ] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setError('');
    const [b, p, l] = await Promise.allSettled([
      apiClient.get<{ data: AdminBooking[] }>('/admin/bookings'),
      apiClient.get<{ data: AdminPayment[] }>('/admin/payments'),
      apiClient.get<{ data: { data: Array<{ id: string; name: string }> } }>('/admin/listings', { params: { limit: 500 } }),
    ]);
    if (b.status === 'fulfilled') setBookings(b.value.data);
    else {
      setBookings([]);
      setError(describe(b.reason, 'Không tải được đơn đặt phòng.'));
    }
    if (p.status === 'fulfilled') setPayments(p.value.data);
    if (l.status === 'fulfilled') setNames(new Map(l.value.data.data.map((r) => [r.id, r.name])));
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const all = bookings ?? [];
  const payBy = useMemo(() => new Map(payments.map((p) => [p.bookingId, p])), [payments]);
  const stats = useMemo(
    () => ({
      total: all.length,
      paid: all.filter((b) => PAID.has(b.status)).length,
      pending: all.filter((b) => b.status === 'PENDING_PAYMENT').length,
      issues: all.filter((b) => b.status === 'PAYMENT_FAILED' || b.status === 'CANCEL_REQUESTED').length,
      revenue: all.filter((b) => PAID.has(b.status)).reduce((s, b) => s + b.totalMinor, 0),
    }),
    [all]
  );
  const query = q.trim().toLowerCase();
  const visible = all.filter((b) => (filter === 'ALL' || b.status === filter) && (!query || b.bookingCode.toLowerCase().includes(query) || b.guestName.toLowerCase().includes(query) || (names.get(b.accommodationId) ?? '').toLowerCase().includes(query)));
  const selected = all.find((b) => b.id === selectedId) ?? null;
  const payment = selected ? payBy.get(selected.id) ?? null : null;

  async function reconcile() {
    if (!payment) return;
    const reason = window.prompt('Ghi chú đối soát (lưu vào nhật ký kiểm toán):', 'Đã đối chiếu sao kê ngân hàng');
    if (reason === null) return;
    setBusy(true);
    setError('');
    try {
      const res = await apiClient.post<{ data: AdminPayment }>(`/admin/payments/${payment.id}/reconcile`, { reason: reason.trim() || undefined });
      setPayments((cur) => cur.map((p) => (p.id === res.data.id ? res.data : p)));
      setNotice('Đã ghi nhận đối soát thủ công vào nhật ký kiểm toán.');
      await load();
    } catch (caught) {
      setError(describe(caught, 'Không ghi nhận được đối soát.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Đặt phòng & thanh toán" subtitle="Theo dõi mọi đơn trên hệ thống và đối soát giao dịch. Trạng thái thanh toán do cổng thanh toán xác minh." actions={<button type="button" className="btn-secondary" onClick={() => void load()}><ArrowClockwise size={16} /> Tải lại</button>} />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Tổng đơn" value={bookings ? stats.total : '—'} icon={<CalendarCheck size={18} weight="fill" />} onClick={() => setFilter('ALL')} active={filter === 'ALL'} />
        <StatCard label="Chờ thanh toán" value={bookings ? stats.pending : '—'} icon={<Clock size={18} weight="fill" />} tone="amber" onClick={() => setFilter('PENDING_PAYMENT')} active={filter === 'PENDING_PAYMENT'} />
        <StatCard label="Cần xử lý" value={bookings ? stats.issues : '—'} icon={<Warning size={18} weight="fill" />} tone="red" hint="Lỗi thanh toán / yêu cầu huỷ" onClick={() => setFilter('CANCEL_REQUESTED')} active={filter === 'CANCEL_REQUESTED'} />
        <StatCard label="Doanh thu đã thu" value={formatVnd(stats.revenue)} icon={<Coins size={18} weight="fill" />} tone="green" hint={`${stats.paid} đơn đã thanh toán`} />
      </div>

      <section className="card flex flex-wrap items-center gap-3 p-4">
        <div className="seg">
          <button type="button" className="seg-item" aria-pressed={filter === 'ALL'} onClick={() => setFilter('ALL')}>Tất cả</button>
          {(['PENDING_PAYMENT', 'PAID', 'CONFIRMED', 'COMPLETED', 'PAYMENT_FAILED', 'CANCEL_REQUESTED', 'CANCELLED', 'EXPIRED'] as BookingStatus[]).map((s) => (
            <button key={s} type="button" className="seg-item" aria-pressed={filter === s} onClick={() => setFilter(s)}>{BOOKING[s].text}</button>
          ))}
        </div>
        <label className="relative min-w-[240px] flex-1">
          <MagnifyingGlass size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-vivugo-neutral-400" />
          <input className="input-field pl-10" placeholder="Mã đơn, tên khách hoặc cơ sở…" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
      </section>

      {notice && <div className="alert alert-ok" role="status">{notice}</div>}
      {error && <div className="alert alert-error" role="alert">{error}</div>}

      {bookings === null ? (
        <Skeleton className="h-80" />
      ) : visible.length === 0 ? (
        <EmptyState icon={<Receipt size={26} weight="duotone" />} title={all.length === 0 ? 'Chưa có đơn đặt phòng nào' : 'Không có đơn phù hợp'} text={all.length === 0 ? 'Khi du khách đặt phòng ở một cơ sở đang mở bán, đơn sẽ xuất hiện ở đây.' : 'Thử bộ lọc khác.'} />
      ) : (
        <div className="card overflow-x-auto">
          <table className="table-admin min-w-[980px]">
            <thead>
              <tr>
                <th>Mã đơn</th>
                <th>Khách</th>
                <th>Cơ sở</th>
                <th>Lưu trú</th>
                <th>Tổng tiền</th>
                <th>Đơn</th>
                <th>Thanh toán</th>
                <th className="text-right"> </th>
              </tr>
            </thead>
            <tbody>
              {visible.map((b) => {
                const p = payBy.get(b.id);
                return (
                  <tr key={b.id}>
                    <td className="font-mono text-xs font-bold text-vivugo-neutral-800">{b.bookingCode}</td>
                    <td><p className="font-semibold text-vivugo-neutral-900">{b.guestName || '—'}</p>{b.createdAt && <p className="text-[11px] text-vivugo-neutral-400">{timeAgo(b.createdAt)}</p>}</td>
                    <td className="max-w-[220px] truncate text-xs">{names.get(b.accommodationId) ?? '—'}</td>
                    <td className="text-xs">{b.checkInDate} → {b.checkOutDate}<br /><span className="text-vivugo-neutral-400">{b.nights} đêm · {b.roomsCount} phòng</span></td>
                    <td className="font-bold text-vivugo-neutral-900">{formatVnd(b.totalMinor)}</td>
                    <td><span className={`badge badge-dot ${BOOKING[b.status]?.badge ?? 'badge-slate'}`}>{BOOKING[b.status]?.text ?? b.status}</span></td>
                    <td>{p ? <span className={`badge ${PAYMENT[p.status]?.badge ?? 'badge-slate'}`}>{PAYMENT[p.status]?.text ?? p.status}</span> : <span className="text-xs text-vivugo-neutral-400">—</span>}</td>
                    <td className="text-right"><button type="button" className="btn-secondary text-xs" onClick={() => { setSelectedId(b.id); setNotice(''); }}>Chi tiết</button></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {selected && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/50 backdrop-blur-sm" role="dialog" aria-modal="true" onClick={() => setSelectedId(null)}>
          <aside className="h-full w-full max-w-lg overflow-y-auto bg-white shadow-2xl animate-fade-up" onClick={(e) => e.stopPropagation()}>
            <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-vivugo-neutral-100 bg-white/95 p-6 backdrop-blur">
              <div>
                <span className={`badge badge-dot ${BOOKING[selected.status]?.badge ?? 'badge-slate'}`}>{BOOKING[selected.status]?.text ?? selected.status}</span>
                <h2 className="mt-2 font-mono text-xl font-extrabold text-vivugo-neutral-900">{selected.bookingCode}</h2>
                <p className="text-sm text-vivugo-neutral-500">{names.get(selected.accommodationId) ?? selected.accommodationId}</p>
              </div>
              <button type="button" className="btn-icon" onClick={() => setSelectedId(null)} aria-label="Đóng"><X size={16} /></button>
            </div>
            <div className="space-y-6 p-6">
              <section className="grid grid-cols-2 gap-3 text-sm">
                <div className="rounded-2xl bg-vivugo-neutral-50 p-4"><p className="label">Nhận phòng</p><p className="mt-1 font-bold">{selected.checkInDate}</p></div>
                <div className="rounded-2xl bg-vivugo-neutral-50 p-4"><p className="label">Trả phòng</p><p className="mt-1 font-bold">{selected.checkOutDate}</p></div>
              </section>
              <dl className="space-y-3 text-sm">
                <div className="flex justify-between gap-3"><dt className="text-vivugo-neutral-500">Khách</dt><dd className="font-semibold">{selected.guestName || '—'}</dd></div>
                {selected.guestEmail && <div className="flex justify-between gap-3"><dt className="text-vivugo-neutral-500">Email</dt><dd className="font-semibold">{selected.guestEmail}</dd></div>}
                <div className="flex justify-between gap-3"><dt className="text-vivugo-neutral-500">Số đêm · phòng</dt><dd className="font-semibold">{selected.nights} đêm · {selected.roomsCount} phòng</dd></div>
                {selected.adults != null && <div className="flex justify-between gap-3"><dt className="text-vivugo-neutral-500">Số khách</dt><dd className="font-semibold">{selected.adults} người lớn{selected.children ? `, ${selected.children} trẻ em` : ''}</dd></div>}
                <div className="flex justify-between gap-3 border-t border-vivugo-neutral-100 pt-3"><dt className="font-bold">Tổng tiền</dt><dd className="text-lg font-extrabold text-vivugo-purple-700">{formatVnd(selected.totalMinor)}</dd></div>
              </dl>
              {selected.specialRequest && <p className="alert alert-warn">Yêu cầu: {selected.specialRequest}</p>}
              {selected.cancelReason && <p className="alert alert-error">Lý do huỷ: {selected.cancelReason}</p>}

              <section className="rounded-2xl border border-vivugo-neutral-200 p-5">
                <p className="label mb-3">Thanh toán</p>
                {payment ? (
                  <>
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="font-bold text-vivugo-neutral-900">{payment.provider} · {formatVnd(payment.amountMinor)}</p>
                        <p className="font-mono text-xs text-vivugo-neutral-500">Mã GD {payment.providerOrderCode}</p>
                      </div>
                      <span className={`badge ${PAYMENT[payment.status]?.badge ?? 'badge-slate'}`}>{PAYMENT[payment.status]?.text ?? payment.status}</span>
                    </div>
                    {payment.paidAt && <p className="mt-2 text-xs text-vivugo-neutral-500">Thanh toán lúc {new Date(payment.paidAt).toLocaleString('vi-VN')}</p>}
                    {payment.failureReason && <p className="alert alert-error mt-3">{payment.failureReason}</p>}
                    <button type="button" className="btn-secondary mt-4 w-full" disabled={busy} onClick={() => void reconcile()}><CheckCircle size={16} /> Ghi nhận đối soát thủ công</button>
                    <p className="mt-2 text-[11px] leading-4 text-vivugo-neutral-400">Chỉ lưu quyết định có kiểm toán; không thay thế xác minh chữ ký của cổng thanh toán.</p>
                  </>
                ) : (
                  <p className="text-sm text-vivugo-neutral-500">Chưa có giao dịch thanh toán cho đơn này.</p>
                )}
              </section>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
