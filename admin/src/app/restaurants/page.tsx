'use client';

/**
 * VivuGo Admin — Partner restaurants & table reservations.
 * `GET /v1/admin/restaurants`, `GET /v1/admin/restaurants/:id`, `POST /v1/admin/restaurants/:id/{approve,reject,suspend,reopen}`,
 * `GET /v1/admin/reservations`. Approval is blocked until every check passes (incl. an approved photo).
 */

import { useCallback, useEffect, useState } from 'react';
import { ArrowSquareOut, CheckCircle, Clock, ForkKnife, MagnifyingGlass, Prohibit, SealCheck, X, XCircle } from '@phosphor-icons/react';
import { ApiError, apiClient, isAuthRequiredError } from '@/lib/api-client';
import { WEB_URL } from '@/lib/nav';
import { EmptyState, PageHeader, Skeleton, StatCard, timeAgo } from '@/components/ui/admin-ui';

type Status = 'DRAFT' | 'PENDING_REVIEW' | 'ACTIVE' | 'REJECTED' | 'SUSPENDED';
type Row = {
  id: string;
  slug: string;
  name: string;
  description: string;
  cuisineTypes: string[];
  priceRange: string;
  address: string;
  city: string;
  phone: string;
  openingHours: string;
  status: Status;
  reviewReason: string | null;
  reservationSettings: { enabled: boolean; slots: string[]; seatsPerSlot: number; maxPartySize: number; daysAhead: number; minNoticeHours: number };
  updatedAt: string;
  partnerName: string | null;
  photos?: number;
  coverUrl?: string;
};
type Detail = Row & { media: Array<{ id: string; url: string; moderationState: string; isCover: boolean }>; checks: Array<{ key: string; label: string; passed: boolean }> };
type Reservation = { id: string; code: string; restaurantName: string; date: string; time: string; partySize: number; guestName: string; guestPhone: string; status: string; createdAt: string };

const STATUS: Record<Status, { text: string; badge: string }> = {
  DRAFT: { text: 'Nháp', badge: 'badge-slate' },
  PENDING_REVIEW: { text: 'Chờ duyệt', badge: 'badge-amber' },
  ACTIVE: { text: 'Đang nhận khách', badge: 'badge-green' },
  REJECTED: { text: 'Bị từ chối', badge: 'badge-red' },
  SUSPENDED: { text: 'Tạm ngưng', badge: 'badge-slate' },
};
const RES: Record<string, { text: string; badge: string }> = {
  PENDING: { text: 'Chờ nhà hàng', badge: 'badge-amber' },
  CONFIRMED: { text: 'Đã xác nhận', badge: 'badge-green' },
  DECLINED: { text: 'Bị từ chối', badge: 'badge-red' },
  CANCELLED: { text: 'Khách huỷ', badge: 'badge-slate' },
  COMPLETED: { text: 'Đã phục vụ', badge: 'badge-sky' },
  NO_SHOW: { text: 'Không đến', badge: 'badge-slate' },
};

function describe(caught: unknown, fallback: string) {
  if (caught instanceof ApiError) {
    if (isAuthRequiredError(caught)) return 'Tài khoản chưa có quyền duyệt nhà hàng.';
    return caught.message || fallback;
  }
  return fallback;
}

export default function AdminRestaurantsPage() {
  const [view, setView] = useState<'restaurants' | 'reservations'>('restaurants');
  const [status, setStatus] = useState<Status | ''>('PENDING_REVIEW');
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const [data, setData] = useState<{ data: Row[]; counts: Record<string, number> } | null>(null);
  const [reservations, setReservations] = useState<Reservation[] | null>(null);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    try {
      const res = await apiClient.get<{ data: { data: Row[]; counts: Record<string, number> } }>('/admin/restaurants', { params: { status: status || undefined, q: query || undefined } });
      setData(res.data);
      setError('');
    } catch (caught) {
      setData({ data: [], counts: {} });
      setError(describe(caught, 'Không tải được danh sách nhà hàng.'));
    }
  }, [status, query]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    apiClient
      .get<{ data: Reservation[] }>('/admin/reservations')
      .then((r) => setReservations(r.data))
      .catch(() => {
        setReservations([]);
      });
  }, []);

  const open = async (id: string) => {
    setReason('');
    setError('');
    try {
      setDetail((await apiClient.get<{ data: Detail }>(`/admin/restaurants/${id}`)).data);
    } catch (caught) {
      setError(describe(caught, 'Không tải được chi tiết.'));
    }
  };

  const decide = async (action: 'approve' | 'reject' | 'suspend' | 'reopen') => {
    if (!detail) return;
    setBusy(true);
    setError('');
    try {
      const res = await apiClient.post<{ data: Detail }>(`/admin/restaurants/${detail.id}/${action}`, { reason: reason.trim() || undefined });
      setDetail(res.data);
      setReason('');
      setNotice(action === 'approve' ? `Đã duyệt ${detail.name} — nhà hàng bắt đầu nhận đặt bàn.` : action === 'reject' ? 'Đã từ chối, đối tác sẽ thấy lý do.' : action === 'suspend' ? 'Đã tạm ngưng nhận đặt bàn.' : 'Đã mở lại để đối tác chỉnh sửa.');
      await load();
    } catch (caught) {
      setError(describe(caught, 'Thao tác thất bại.'));
    } finally {
      setBusy(false);
    }
  };

  const moderate = async (ids: string[], action: 'APPROVED' | 'REJECTED', why?: string) => {
    if (!detail) return;
    setBusy(true);
    try {
      await Promise.all(ids.map((id) => apiClient.post(`/media/admin/${id}/moderate`, { action, reason: why?.trim() || undefined })));
      await open(detail.id);
    } catch (caught) {
      setError(describe(caught, 'Không kiểm duyệt được ảnh.'));
    } finally {
      setBusy(false);
    }
  };

  const counts = data?.counts ?? {};
  const failed = detail?.checks.filter((c) => !c.passed) ?? [];

  return (
    <div className="space-y-6">
      <PageHeader title="Nhà hàng & đặt bàn" subtitle="Duyệt nhà hàng đối tác trước khi họ nhận đặt bàn, và theo dõi mọi yêu cầu đặt bàn." />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Chờ duyệt" value={data ? (counts.PENDING_REVIEW ?? 0) : '—'} icon={<Clock size={18} weight="fill" />} tone="amber" onClick={() => { setView('restaurants'); setStatus('PENDING_REVIEW'); }} active={view === 'restaurants' && status === 'PENDING_REVIEW'} />
        <StatCard label="Đang nhận khách" value={data ? (counts.ACTIVE ?? 0) : '—'} icon={<SealCheck size={18} weight="fill" />} tone="green" onClick={() => { setView('restaurants'); setStatus('ACTIVE'); }} active={view === 'restaurants' && status === 'ACTIVE'} />
        <StatCard label="Nháp / từ chối" value={data ? (counts.DRAFT ?? 0) + (counts.REJECTED ?? 0) : '—'} icon={<Prohibit size={18} weight="bold" />} tone="slate" onClick={() => { setView('restaurants'); setStatus((counts.DRAFT ?? 0) > 0 || (counts.REJECTED ?? 0) === 0 ? 'DRAFT' : 'REJECTED'); }} active={view === 'restaurants' && (status === 'DRAFT' || status === 'REJECTED')} />
        <StatCard label="Đơn đặt bàn" value={reservations ? reservations.length : '—'} icon={<ForkKnife size={18} weight="fill" />} tone="violet" onClick={() => setView('reservations')} active={view === 'reservations'} />
      </div>

      <div className="tab-bar" role="tablist">
        <button type="button" role="tab" className="tab" aria-selected={view === 'restaurants'} onClick={() => setView('restaurants')}>Nhà hàng đối tác</button>
        <button type="button" role="tab" className="tab" aria-selected={view === 'reservations'} onClick={() => setView('reservations')}>Đơn đặt bàn</button>
      </div>

      {notice && <div className="alert alert-ok">{notice}</div>}
      {error && !detail && <div className="alert alert-error">{error}</div>}

      {view === 'restaurants' ? (
        <>
          <section className="card flex flex-wrap items-center gap-3 p-4">
            <div className="seg">
              <button type="button" className="seg-item" aria-pressed={status === ''} onClick={() => setStatus('')}>Tất cả</button>
              {(['PENDING_REVIEW', 'ACTIVE', 'DRAFT', 'REJECTED', 'SUSPENDED'] as Status[]).map((s) => <button key={s} type="button" className="seg-item" aria-pressed={status === s} onClick={() => setStatus(s)}>{STATUS[s].text}</button>)}
            </div>
            <form className="relative min-w-0 flex-1 sm:min-w-[240px]" onSubmit={(e) => { e.preventDefault(); setQuery(q.trim()); }}>
              <MagnifyingGlass size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-vivugo-neutral-400" />
              <input className="input-field pl-10" placeholder="Tên nhà hàng hoặc thành phố… (Enter)" value={q} onChange={(e) => setQ(e.target.value)} />
            </form>
          </section>
          {!data ? (
            <Skeleton className="h-72" />
          ) : data.data.length === 0 ? (
            <EmptyState icon={<ForkKnife size={26} weight="duotone" />} title="Không có nhà hàng nào ở trạng thái này" text="Khi đối tác bấm “Gửi duyệt” trong cổng đối tác, nhà hàng xuất hiện ở hàng chờ." />
          ) : (
            <div className="card overflow-x-auto">
              <table className="table-admin min-w-[900px]">
                <thead><tr><th>Nhà hàng</th><th>Đối tác</th><th>Ẩm thực</th><th>Ảnh</th><th>Trạng thái</th><th>Cập nhật</th><th className="text-right">Thao tác</th></tr></thead>
                <tbody>
                  {data.data.map((r) => (
                    <tr key={r.id}>
                      <td>
                        <div className="flex items-center gap-3">
                          {r.coverUrl ? <img src={r.coverUrl} alt="" className="h-10 w-10 rounded-xl object-cover" /> : <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-vivugo-amber-50 text-lg">🍽️</span>}
                          <div className="min-w-0"><p className="font-bold text-vivugo-neutral-900">{r.name}</p><p className="text-xs text-vivugo-neutral-500">{r.city}</p></div>
                        </div>
                      </td>
                      <td className="text-xs">{r.partnerName ?? '—'}</td>
                      <td className="text-xs">{r.cuisineTypes.slice(0, 2).join(', ') || '—'}</td>
                      <td className="text-xs">{r.photos ?? 0}</td>
                      <td><span className={`badge badge-dot ${STATUS[r.status]?.badge ?? 'badge-slate'}`}>{STATUS[r.status]?.text ?? r.status}</span></td>
                      <td className="text-xs text-vivugo-neutral-500">{timeAgo(r.updatedAt)}</td>
                      <td className="text-right"><button type="button" className="btn-secondary whitespace-nowrap text-xs" onClick={() => void open(r.id)}>Kiểm tra & duyệt</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      ) : reservations === null ? (
        <Skeleton className="h-72" />
      ) : reservations.length === 0 ? (
        <EmptyState icon={<ForkKnife size={26} weight="duotone" />} title="Chưa có đơn đặt bàn" />
      ) : (
        <div className="card overflow-x-auto">
          <table className="table-admin min-w-[900px]">
            <thead><tr><th>Mã</th><th>Nhà hàng</th><th>Khách</th><th>Thời gian</th><th>Số khách</th><th>Trạng thái</th><th>Tạo lúc</th></tr></thead>
            <tbody>
              {reservations.map((r) => (
                <tr key={r.id}>
                  <td className="font-mono text-xs font-bold">{r.code}</td>
                  <td className="text-xs">{r.restaurantName}</td>
                  <td><p className="font-semibold text-vivugo-neutral-900">{r.guestName}</p><p className="text-xs text-vivugo-neutral-500">{r.guestPhone}</p></td>
                  <td className="text-xs">{r.date} · {r.time}</td>
                  <td>{r.partySize}</td>
                  <td><span className={`badge ${RES[r.status]?.badge ?? 'badge-slate'}`}>{RES[r.status]?.text ?? r.status}</span></td>
                  <td className="text-xs text-vivugo-neutral-500">{timeAgo(r.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {detail && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/50 backdrop-blur-sm" role="dialog" aria-modal="true" onClick={() => setDetail(null)}>
          <aside className="h-full w-full max-w-3xl overflow-y-auto bg-white shadow-2xl animate-fade-up" onClick={(e) => e.stopPropagation()}>
            <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-vivugo-neutral-100 bg-white/95 p-6 backdrop-blur">
              <div>
                <span className={`badge badge-dot ${STATUS[detail.status].badge}`}>{STATUS[detail.status].text}</span>
                <h2 className="mt-2 text-2xl font-extrabold text-vivugo-neutral-900">{detail.name}</h2>
                <p className="text-sm text-vivugo-neutral-500">{detail.address}, {detail.city} · {detail.phone || 'chưa có SĐT'} · đối tác {detail.partnerName}</p>
              </div>
              <div className="flex gap-2">
                {detail.status === 'ACTIVE' && <a className="btn-icon" href={`${WEB_URL}/catalog/${detail.slug}`} target="_blank" rel="noreferrer" aria-label="Xem trên web"><ArrowSquareOut size={16} /></a>}
                <button type="button" className="btn-icon" onClick={() => setDetail(null)} aria-label="Đóng"><X size={16} /></button>
              </div>
            </div>
            <div className="space-y-6 p-6">
              {error && <div className="alert alert-error">{error}</div>}
              <section>
                <p className="label mb-3">Điều kiện duyệt</p>
                <ul className="grid gap-2 sm:grid-cols-2">
                  {detail.checks.map((c) => <li key={c.key} className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-sm ${c.passed ? 'border-vivugo-mint-100 bg-vivugo-mint-50 text-vivugo-mint-700' : 'border-vivugo-red-100 bg-vivugo-red-50 text-vivugo-red-700'}`}>{c.passed ? <CheckCircle size={16} weight="fill" /> : <XCircle size={16} weight="fill" />} {c.label}</li>)}
                </ul>
              </section>
              <section>
                <div className="mb-3 flex items-center justify-between">
                  <p className="label">Ảnh ({detail.media.length})</p>
                  {detail.media.some((m) => m.moderationState === 'PENDING') && <button type="button" className="btn-secondary text-xs" disabled={busy} onClick={() => void moderate(detail.media.filter((m) => m.moderationState === 'PENDING').map((m) => m.id), 'APPROVED')}><CheckCircle size={14} weight="fill" /> Duyệt tất cả ảnh chờ</button>}
                </div>
                {detail.media.length === 0 ? <p className="rounded-2xl border border-dashed border-vivugo-neutral-300 p-6 text-center text-sm text-vivugo-neutral-500">Chưa có ảnh</p> : (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-3">
                    {detail.media.map((m) => (
                      <div key={m.id} className="relative aspect-[4/3] overflow-hidden rounded-xl bg-vivugo-neutral-100">
                        <img src={m.url} alt="" className="h-full w-full object-cover" />
                        <span className={`badge absolute left-2 top-2 ${m.moderationState === 'APPROVED' || m.moderationState === 'NONE' ? 'badge-green' : m.moderationState === 'REJECTED' ? 'badge-red' : 'badge-amber'}`}>{m.moderationState === 'APPROVED' || m.moderationState === 'NONE' ? 'Đã duyệt' : m.moderationState === 'REJECTED' ? 'Từ chối' : 'Chờ duyệt'}</span>
                        {m.moderationState === 'PENDING' && (
                          <div className="absolute inset-x-2 bottom-2 flex gap-1">
                            <button type="button" className="flex-1 rounded-lg bg-white/95 py-1 text-[11px] font-bold text-vivugo-mint-700 shadow" disabled={busy} onClick={() => void moderate([m.id], 'APPROVED')}>Duyệt</button>
                            <button type="button" className="flex-1 rounded-lg bg-white/95 py-1 text-[11px] font-bold text-vivugo-red-600 shadow" disabled={busy} onClick={() => { const why = window.prompt('Lý do từ chối ảnh:', 'Ảnh mờ hoặc không phải ảnh thật của nhà hàng'); if (why !== null) void moderate([m.id], 'REJECTED', why); }}>Từ chối</button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>
              <section className="grid gap-4 md:grid-cols-2">
                <div>
                  <p className="label mb-2">Đặt bàn</p>
                  <p className="text-sm text-vivugo-neutral-700">{detail.reservationSettings.enabled ? 'Đang bật' : 'Đang tắt'} · {detail.reservationSettings.seatsPerSlot} chỗ/khung · tối đa {detail.reservationSettings.maxPartySize} người/bàn</p>
                  <p className="mt-1 text-xs text-vivugo-neutral-500">{detail.reservationSettings.slots.join(' · ')}</p>
                </div>
                <div>
                  <p className="label mb-2">Thông tin</p>
                  <p className="text-sm text-vivugo-neutral-700">{detail.cuisineTypes.join(', ') || '—'} · {detail.priceRange || 'chưa có mức giá'}</p>
                  <p className="mt-1 text-xs text-vivugo-neutral-500">{detail.openingHours}</p>
                </div>
              </section>
              <section><p className="label mb-2">Giới thiệu</p><p className="whitespace-pre-line text-sm text-vivugo-neutral-700">{detail.description || '—'}</p></section>
              <section className="rounded-2xl border border-vivugo-neutral-200 p-5">
                <p className="font-bold text-vivugo-neutral-900">Quyết định</p>
                {detail.reviewReason && <p className="mt-1 text-xs text-vivugo-neutral-500">Ghi chú gần nhất: {detail.reviewReason}</p>}
                {failed.length > 0 && detail.status !== 'ACTIVE' && <p className="alert alert-warn mt-3">Chưa thể duyệt — còn {failed.length} điều kiện chưa đạt.</p>}
                <textarea className="input-field mt-3" rows={2} placeholder="Lý do (bắt buộc khi từ chối hoặc tạm ngưng)" value={reason} onChange={(e) => setReason(e.target.value)} />
                <div className="mt-3 flex flex-wrap gap-2">
                  {detail.status !== 'ACTIVE' && <button type="button" className="btn-violet" disabled={busy || failed.length > 0} onClick={() => void decide('approve')}>Duyệt & mở đặt bàn</button>}
                  {detail.status === 'PENDING_REVIEW' && <button type="button" className="btn-danger" disabled={busy} onClick={() => void decide('reject')}>Từ chối</button>}
                  {detail.status === 'ACTIVE' && <button type="button" className="btn-danger" disabled={busy} onClick={() => void decide('suspend')}>Tạm ngưng</button>}
                  {(detail.status === 'REJECTED' || detail.status === 'SUSPENDED') && <button type="button" className="btn-secondary" disabled={busy} onClick={() => void decide('reopen')}>Mở lại để sửa</button>}
                </div>
              </section>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
