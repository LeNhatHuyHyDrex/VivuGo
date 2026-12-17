'use client';

import { useSearchParams } from 'next/navigation';
import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowClockwise, Check, ForkKnife, NotePencil, Phone, Users, X } from '@phosphor-icons/react';
import { RESERVATION_STATUS, describeError, partnerApi, todayIso, type ReservationStatus, type Restaurant, type TableReservation } from '@/lib/partner-api';
import { EmptyState, PageHeader, Skeleton, StatCard } from '@/components/ui';

const FILTERS: Array<{ key: 'UPCOMING' | 'ALL' | ReservationStatus; label: string }> = [
  { key: 'UPCOMING', label: 'Sắp tới' },
  { key: 'PENDING', label: 'Chờ xác nhận' },
  { key: 'CONFIRMED', label: 'Đã xác nhận' },
  { key: 'ALL', label: 'Tất cả' },
];

const fmtDate = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit' });

function Inbox() {
  const search = useSearchParams();
  const [rows, setRows] = useState<TableReservation[] | null>(null);
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]['key']>('UPCOMING');
  const [restaurantId, setRestaurantId] = useState(search.get('restaurant') ?? '');
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const [res, rs] = await Promise.all([partnerApi.reservations({ restaurant_id: restaurantId || undefined }), partnerApi.restaurants().catch(() => [] as Restaurant[])]);
      setRows(res);
      setRestaurants(rs);
    } catch (caught) {
      setRows([]);
      setError(describeError(caught, 'Không tải được yêu cầu đặt bàn.'));
    }
  }, [restaurantId]);

  useEffect(() => {
    void load();
  }, [load]);

  const today = todayIso();
  const all = rows ?? [];
  const visible = useMemo(
    () => all.filter((r) => (filter === 'ALL' ? true : filter === 'UPCOMING' ? r.date >= today && (r.status === 'PENDING' || r.status === 'CONFIRMED') : r.status === filter)),
    [all, filter, today]
  );
  const groups = useMemo(() => {
    const map = new Map<string, TableReservation[]>();
    for (const r of visible) map.set(r.date, [...(map.get(r.date) ?? []), r]);
    return [...map.entries()];
  }, [visible]);

  async function act(r: TableReservation, action: 'confirm' | 'decline' | 'complete' | 'no-show') {
    let note: string | undefined;
    if (action === 'decline') {
      const why = window.prompt('Lý do từ chối (khách sẽ thấy):', 'Rất tiếc nhà hàng đã kín chỗ khung giờ này.');
      if (why === null) return;
      note = why;
    }
    setBusyId(r.id);
    setError('');
    try {
      const updated = await partnerApi.decideReservation(r.id, action, note);
      setRows((cur) => (cur ?? []).map((x) => (x.id === updated.id ? updated : x)));
    } catch (caught) {
      setError(describeError(caught, 'Thao tác chưa thành công.'));
    } finally {
      setBusyId('');
    }
  }

  return (
    <div>
      <PageHeader title="Yêu cầu đặt bàn" subtitle="Xác nhận sớm để khách yên tâm — khách nhận thông báo ngay trên VivuGo." actions={<button type="button" className="btn-secondary" onClick={() => void load()}><ArrowClockwise size={16} /> Tải lại</button>} />
      <div className="mb-6 grid gap-5 sm:grid-cols-3">
        <StatCard label="Chờ xác nhận" value={rows && !error ? all.filter((r) => r.status === 'PENDING').length : '—'} icon={<NotePencil size={20} />} tone="amber" />
        <StatCard label="Hôm nay" value={rows && !error ? all.filter((r) => r.date === today && (r.status === 'CONFIRMED' || r.status === 'PENDING')).length : '—'} icon={<ForkKnife size={20} />} />
        <StatCard label="Khách hôm nay" value={rows && !error ? all.filter((r) => r.date === today && r.status === 'CONFIRMED').reduce((s, r) => s + r.partySize, 0) : '—'} icon={<Users size={20} />} tone="sky" />
      </div>

      <div className="mb-6 flex flex-wrap items-center gap-3">
        <div className="seg">{FILTERS.map((f) => <button key={f.key} type="button" className="seg-item" aria-pressed={filter === f.key} onClick={() => setFilter(f.key)}>{f.label}</button>)}</div>
        {restaurants.length > 1 && (
          <select className="input-field max-w-xs" value={restaurantId} onChange={(e) => setRestaurantId(e.target.value)} aria-label="Lọc theo nhà hàng">
            <option value="">Mọi nhà hàng</option>
            {restaurants.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
        )}
      </div>

      {error && <p role="alert" className="alert alert-error mb-6">{error}</p>}

      {rows === null ? (
        <Skeleton className="h-72" />
      ) : error && rows.length === 0 ? null : visible.length === 0 ? (
        <EmptyState icon={<ForkKnife size={26} />} title="Không có yêu cầu nào" text={restaurants.length === 0 ? 'Thêm nhà hàng và chờ được duyệt để bắt đầu nhận đặt bàn.' : 'Yêu cầu đặt bàn mới sẽ hiện ở đây.'} />
      ) : (
        <div className="space-y-8">
          {groups.map(([date, items]) => (
            <section key={date}>
              <p className="label mb-3">{date === today ? 'Hôm nay · ' : ''}{fmtDate(date)} · {items.reduce((s, r) => s + r.partySize, 0)} khách</p>
              <ul className="space-y-3">
                {items.map((r) => {
                  const st = RESERVATION_STATUS[r.status] ?? { label: r.status, tone: 'badge-slate' };
                  return (
                    <li key={r.id} className="card flex flex-col gap-4 p-5 md:flex-row md:items-center">
                      <div className="flex h-14 w-16 shrink-0 flex-col items-center justify-center rounded-2xl bg-vivugo-teal-50 text-vivugo-teal-800">
                        <span className="text-lg font-black leading-none">{r.time}</span>
                        <span className="mt-1 text-[10px] font-bold">{r.partySize} khách</span>
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-extrabold text-vivugo-neutral-900">{r.guestName}</p>
                          <span className={`badge ${st.tone}`}>{st.label}</span>
                          <span className="font-mono text-[11px] text-vivugo-neutral-500">{r.code}</span>
                        </div>
                        <p className="mt-1 flex flex-wrap items-center gap-3 text-xs text-vivugo-neutral-500">
                          <a className="inline-flex items-center gap-1 font-semibold text-vivugo-teal-700 hover:underline" href={`tel:${r.guestPhone}`}><Phone size={12} /> {r.guestPhone}</a>
                          <span>{r.restaurantName}</span>
                        </p>
                        {r.note && <p className="mt-2 break-words rounded-xl bg-vivugo-amber-50 px-3 py-2 text-xs text-vivugo-amber-700">“{r.note}”</p>}
                        {r.partnerNote && <p className="mt-2 text-xs text-vivugo-neutral-500">Ghi chú của bạn: {r.partnerNote}</p>}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {r.status === 'PENDING' && (
                          <>
                            <button type="button" className="btn-primary btn-sm" disabled={busyId === r.id} onClick={() => void act(r, 'confirm')}><Check size={14} weight="bold" /> Xác nhận</button>
                            <button type="button" className="btn-secondary btn-sm" disabled={busyId === r.id} onClick={() => void act(r, 'decline')}><X size={14} /> Từ chối</button>
                          </>
                        )}
                        {r.status === 'CONFIRMED' && (
                          <>
                            <button type="button" className="btn-secondary btn-sm" disabled={busyId === r.id} onClick={() => void act(r, 'complete')}>Đã phục vụ</button>
                            <button type="button" className="btn-secondary btn-sm" disabled={busyId === r.id} onClick={() => void act(r, 'no-show')}>Khách không đến</button>
                            <button type="button" className="btn-secondary btn-sm hover:!text-vivugo-red-600" disabled={busyId === r.id} onClick={() => void act(r, 'decline')}>Huỷ</button>
                          </>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

export default function ReservationsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-72" />}>
      <Inbox />
    </Suspense>
  );
}
