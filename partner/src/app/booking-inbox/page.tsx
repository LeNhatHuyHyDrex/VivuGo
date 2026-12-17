'use client';

/**
 * Partner booking inbox (PA-14 · PA-15). Read-only by contract: payment and booking transitions
 * are owned by the backend, so this page never flips a status locally.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowClockwise, CalendarCheck, EnvelopeSimple, MagnifyingGlass, Moon, Users } from '@phosphor-icons/react';
import { BOOKING_STATUS, describeError, partnerApi, todayIso, type BookingStatus, type Listing, type PartnerBooking } from '@/lib/partner-api';
import { EmptyState, PageHeader, Skeleton, StatCard, formatVnd } from '@/components/ui';

const FILTERS: Array<{ key: 'ALL' | 'UPCOMING' | BookingStatus; label: string }> = [
  { key: 'ALL', label: 'Tất cả' },
  { key: 'UPCOMING', label: 'Sắp đến' },
  { key: 'PENDING_PAYMENT', label: 'Chờ thanh toán' },
  { key: 'CONFIRMED', label: 'Đã xác nhận' },
  { key: 'CANCEL_REQUESTED', label: 'Yêu cầu huỷ' },
  { key: 'CANCELLED', label: 'Đã huỷ' },
];

const fmtDate = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString('vi-VN', { weekday: 'short', day: '2-digit', month: '2-digit' });

export default function BookingInboxPage() {
  const [bookings, setBookings] = useState<PartnerBooking[] | null>(null);
  const [listings, setListings] = useState<Listing[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [filter, setFilter] = useState<(typeof FILTERS)[number]['key']>('ALL');
  const [listingFilter, setListingFilter] = useState('ALL');
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const [b, l] = await Promise.all([partnerApi.bookings(), partnerApi.listings().catch(() => [] as Listing[])]);
      setBookings(b);
      setListings(l);
      setSelectedId((current) => (b.some((x) => x.id === current) ? current : (b[0]?.id ?? '')));
    } catch (caught) {
      setBookings([]);
      setError(describeError(caught, 'Không tải được đơn đặt phòng.'));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const names = useMemo(() => new Map(listings.map((l) => [l.id, l.name])), [listings]);
  const today = todayIso();
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (bookings ?? []).filter((b) => {
      if (listingFilter !== 'ALL' && b.accommodationId !== listingFilter) return false;
      if (filter === 'UPCOMING' && !(b.checkInDate >= today && (b.status === 'CONFIRMED' || b.status === 'PAID'))) return false;
      if (filter !== 'ALL' && filter !== 'UPCOMING' && b.status !== filter) return false;
      return !q || (b.guestName ?? '').toLowerCase().includes(q) || (b.bookingCode ?? '').toLowerCase().includes(q);
    });
  }, [bookings, filter, listingFilter, query, today]);
  const selected = visible.find((b) => b.id === selectedId) ?? visible[0] ?? null;

  const all = bookings ?? [];
  const upcoming = all.filter((b) => b.checkInDate >= today && (b.status === 'CONFIRMED' || b.status === 'PAID')).length;
  const nights = all.filter((b) => b.status === 'CONFIRMED' || b.status === 'COMPLETED' || b.status === 'PAID').reduce((s, b) => s + b.nights * b.roomsCount, 0);
  const revenue = all.filter((b) => !b.demoPayment && (b.status === 'CONFIRMED' || b.status === 'COMPLETED' || b.status === 'PAID')).reduce((s, b) => s + b.totalMinor, 0);

  return (
    <div>
      <PageHeader title="Đơn đặt phòng" subtitle="Đơn tại các cơ sở của bạn. Trạng thái thanh toán do VivuGo xác minh." actions={<button type="button" className="btn-secondary" onClick={() => void load()}><ArrowClockwise size={16} /> Tải lại</button>} />

      <div className="mb-6 grid gap-5 sm:grid-cols-3">
        <StatCard label="Khách sắp đến" value={bookings === null || error ? '—' : upcoming} icon={<CalendarCheck size={20} />} tone="sky" />
        <StatCard label="Đêm phòng đã bán" value={bookings === null || error ? '—' : nights} icon={<Moon size={20} />} />
        <StatCard label="Doanh thu" value={bookings === null || error ? '—' : formatVnd(revenue)} icon={<span className="text-sm font-black">₫</span>} tone="green" />
      </div>

      {error && <p role="alert" className="alert alert-error mb-6">{error}</p>}

      {bookings === null ? (
        <Skeleton className="h-96" />
      ) : error && bookings.length === 0 ? null : bookings.length === 0 ? (
        <EmptyState icon={<CalendarCheck size={26} />} title="Chưa có đơn đặt phòng" text="Khi khách đặt phòng tại cơ sở đang mở bán của bạn, đơn sẽ xuất hiện ở đây." />
      ) : (
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
          <section className="card">
            <div className="flex flex-col gap-3 border-b border-vivugo-neutral-100 p-4">
              <div className="seg" role="group">
                {FILTERS.map((f) => (
                  <button key={f.key} type="button" className="seg-item" aria-pressed={filter === f.key} onClick={() => setFilter(f.key)}>{f.label}</button>
                ))}
              </div>
              <div className="flex flex-col gap-2 sm:flex-row">
                <select className="input-field sm:max-w-[220px]" value={listingFilter} onChange={(e) => setListingFilter(e.target.value)} aria-label="Lọc theo cơ sở">
                  <option value="ALL">Mọi cơ sở</option>
                  {listings.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                </select>
                <label className="relative min-w-0 flex-1">
                  <MagnifyingGlass size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-vivugo-neutral-500" />
                  <input className="input-field pl-8" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Tên khách hoặc mã đơn" />
                </label>
              </div>
            </div>
            {visible.length === 0 ? (
              <p className="p-8 text-center text-sm text-vivugo-neutral-500">Không có đơn nào khớp bộ lọc.</p>
            ) : (
              <ul className="divide-y divide-vivugo-neutral-100">
                {visible.map((b) => {
                  const s = BOOKING_STATUS[b.status] ?? { label: b.status, tone: 'badge-slate' };
                  return (
                    <li key={b.id}>
                      <button type="button" onClick={() => setSelectedId(b.id)} className={`flex w-full items-center gap-4 px-5 py-4 text-left transition hover:bg-vivugo-neutral-50 ${selected?.id === b.id ? 'bg-vivugo-teal-50/60' : ''}`}>
                        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-vivugo-teal-50 text-sm font-black text-vivugo-teal-700">{(b.guestName || 'K').trim()[0]?.toUpperCase()}</span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-bold text-vivugo-neutral-900">{b.guestName || 'Khách'}</p>
                          <p className="truncate text-xs text-vivugo-neutral-500">{names.get(b.accommodationId) ?? 'Cơ sở'} · {fmtDate(b.checkInDate)} → {fmtDate(b.checkOutDate)} · {b.nights} đêm</p>
                        </div>
                        <div className="hidden shrink-0 text-right sm:block">
                          <p className="text-sm font-extrabold text-vivugo-neutral-900">{formatVnd(b.totalMinor)}</p>
                          <p className="font-mono text-[11px] text-vivugo-neutral-500">{b.bookingCode}{b.demoPayment ? ' · demo' : ''}</p>
                        </div>
                        <span className={`badge shrink-0 ${s.tone}`}>{s.label}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {selected && (
            <aside className="card h-fit p-6 xl:sticky xl:top-24">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="label">Chi tiết đơn</p>
                  <h2 className="mt-1 truncate text-xl font-extrabold text-vivugo-neutral-900">{selected.guestName || 'Khách'}</h2>
                  <p className="font-mono text-xs text-vivugo-neutral-500">{selected.bookingCode}</p>
                </div>
                <span className={`badge ${BOOKING_STATUS[selected.status]?.tone ?? 'badge-slate'}`}>{BOOKING_STATUS[selected.status]?.label ?? selected.status}</span>
              </div>
              <div className="mt-5 grid grid-cols-2 gap-3">
                <div className="rounded-2xl bg-vivugo-neutral-50 p-3">
                  <p className="label">Nhận phòng</p>
                  <p className="mt-1 font-extrabold text-vivugo-neutral-900">{fmtDate(selected.checkInDate)}</p>
                </div>
                <div className="rounded-2xl bg-vivugo-neutral-50 p-3">
                  <p className="label">Trả phòng</p>
                  <p className="mt-1 font-extrabold text-vivugo-neutral-900">{fmtDate(selected.checkOutDate)}</p>
                </div>
              </div>
              <dl className="mt-5 space-y-3 text-sm">
                <div className="flex justify-between gap-3"><dt className="text-vivugo-neutral-500">Cơ sở</dt><dd className="truncate text-right font-semibold">{names.get(selected.accommodationId) ?? '—'}</dd></div>
                <div className="flex justify-between gap-3"><dt className="text-vivugo-neutral-500">Số đêm · số phòng</dt><dd className="font-semibold">{selected.nights} đêm · {selected.roomsCount} phòng</dd></div>
                {(selected.adults != null || selected.children != null) && (
                  <div className="flex justify-between gap-3"><dt className="inline-flex items-center gap-1 text-vivugo-neutral-500"><Users size={14} /> Khách</dt><dd className="font-semibold">{selected.adults ?? 0} người lớn{selected.children ? `, ${selected.children} trẻ em` : ''}</dd></div>
                )}
                {selected.guestEmail && <div className="flex justify-between gap-3"><dt className="inline-flex items-center gap-1 text-vivugo-neutral-500"><EnvelopeSimple size={14} /> Email</dt><dd className="truncate font-semibold"><a className="text-vivugo-teal-700 hover:underline" href={`mailto:${selected.guestEmail}`}>{selected.guestEmail}</a></dd></div>}
                <div className="flex justify-between gap-3 border-t border-vivugo-neutral-100 pt-3"><dt className="font-bold text-vivugo-neutral-700">Tổng tiền</dt><dd className="text-lg font-extrabold text-vivugo-teal-700">{formatVnd(selected.totalMinor)}</dd></div>
              </dl>
              {selected.specialRequest && <p className="alert alert-warn mt-5"><span><strong>Yêu cầu đặc biệt:</strong> {selected.specialRequest}</span></p>}
              {selected.cancelReason && <p className="alert alert-error mt-3"><span><strong>Lý do huỷ:</strong> {selected.cancelReason}</span></p>}
              <p className="mt-5 text-xs leading-5 text-vivugo-neutral-500">Thanh toán, xác nhận và huỷ đơn do VivuGo xử lý tự động. Cần hỗ trợ một đơn cụ thể? Liên hệ VivuGo kèm mã đơn.</p>
            </aside>
          )}
        </div>
      )}
    </div>
  );
}
