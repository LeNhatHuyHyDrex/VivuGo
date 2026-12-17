'use client';

/**
 * Cơ sở lưu trú — partner listings: the admin is the only one who can make a listing
 * VERIFIED + bookable. Approval is blocked until every check (photos, rooms, prices,
 * availability, policy, approved partner) passes.
 */

import { Suspense, useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Bed, CheckCircle, Clock, ImageSquare, MagnifyingGlass, MapPin, Prohibit, SealCheck, X, XCircle, ArrowSquareOut } from '@phosphor-icons/react';
import { ApiError, apiClient, isAuthRequiredError } from '@/lib/api-client';
import { EmptyState, Skeleton, StatCard, formatVnd, timeAgo } from '@/components/ui/admin-ui';
import { WEB_URL } from '@/lib/nav';

type Status = 'DRAFT' | 'PENDING_REVIEW' | 'ACTIVE' | 'SUSPENDED' | 'REJECTED' | 'ARCHIVED';
type Row = {
  id: string;
  slug: string;
  name: string;
  type: string;
  city: string | null;
  addressLine: string | null;
  status: Status;
  verificationStatus: string;
  bookability: string;
  partner: { id: string; businessName: string; status: string } | null;
  rooms: number;
  priceFromMinor: number | null;
  photos: number;
  isDemo: boolean;
  lastEvent: { action: string; reason: string | null; createdAt: string } | null;
  updatedAt: string;
};
type Detail = {
  id: string;
  slug: string;
  name: string;
  type: string;
  description: string | null;
  city: string | null;
  addressLine: string | null;
  status: Status;
  verificationStatus: string;
  bookability: string;
  amenities: string[];
  checkInTime: string | null;
  checkOutTime: string | null;
  partner: { id: string; businessName: string; status: string; contactPhone: string | null; contactEmail: string | null } | null;
  rooms: Array<{ id: string; name: string; maxOccupancy: number; totalUnits: number; basePriceMinor: number; status: string }>;
  policies: Array<{ type: string; title: string; description: string | null }>;
  media: Array<{ id: string; url: string; moderationState: string; isCover: boolean }>;
  futureRates: number;
  futureInventory: number;
  checks: Array<{ key: string; label: string; passed: boolean }>;
  events: Array<{ action: string; reason: string | null; createdAt: string }>;
};

const STATUS: Record<Status, { text: string; badge: string }> = {
  DRAFT: { text: 'Nháp', badge: 'badge-slate' },
  PENDING_REVIEW: { text: 'Chờ duyệt', badge: 'badge-amber' },
  ACTIVE: { text: 'Đang mở bán', badge: 'badge-green' },
  SUSPENDED: { text: 'Tạm ngưng', badge: 'badge-slate' },
  REJECTED: { text: 'Bị từ chối', badge: 'badge-red' },
  ARCHIVED: { text: 'Lưu trữ', badge: 'badge-slate' },
};
const TYPE: Record<string, string> = { HOTEL: 'Khách sạn', HOMESTAY: 'Homestay', VILLA: 'Villa', RESORT: 'Resort', HOSTEL: 'Hostel', APARTMENT: 'Căn hộ', GUESTHOUSE: 'Nhà nghỉ' };
const EVENT: Record<string, string> = { SUBMITTED: 'Đối tác gửi duyệt', APPROVED: 'Đã duyệt', REJECTED: 'Từ chối', SUSPENDED: 'Tạm ngưng', REOPENED: 'Mở lại để chỉnh sửa' };

function describe(caught: unknown, fallback: string) {
  if (caught instanceof ApiError) {
    if (isAuthRequiredError(caught)) return 'Tài khoản chưa có quyền duyệt cơ sở lưu trú.';
    return caught.message || fallback;
  }
  return fallback;
}

export default function ListingsPage() {
  // useSearchParams needs a Suspense boundary for static rendering.
  return (
    <Suspense fallback={<Skeleton className="h-72" />}>
      <ListingsView />
    </Suspense>
  );
}

function ListingsView() {
  const params = useSearchParams();
  const [status, setStatus] = useState<Status | ''>(params.get('q') ? '' : 'PENDING_REVIEW');
  const [q, setQ] = useState(params.get('q') ?? '');
  const [query, setQuery] = useState(params.get('q') ?? '');
  const [data, setData] = useState<{ data: Row[]; counts: Record<string, number> } | null>(null);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    try {
      const res = await apiClient.get<{ data: { data: Row[]; counts: Record<string, number> } }>('/admin/listings', { params: { status: status || undefined, q: query || undefined } });
      setData(res.data);
      setError('');
    } catch (caught) {
      setData({ data: [], counts: {} });
      setError(describe(caught, 'Không tải được danh sách cơ sở.'));
    }
  }, [status, query]);

  useEffect(() => {
    void load();
  }, [load]);

  const open = async (id: string) => {
    setReason('');
    setError('');
    try {
      const res = await apiClient.get<{ data: Detail }>(`/admin/listings/${id}`);
      setDetail(res.data);
    } catch (caught) {
      setError(describe(caught, 'Không tải được chi tiết.'));
    }
  };

  const decide = async (action: 'approve' | 'reject' | 'suspend' | 'reopen') => {
    if (!detail) return;
    setBusy(true);
    setError('');
    try {
      const res = await apiClient.post<{ data: Detail }>(`/admin/listings/${detail.id}/${action}`, { reason: reason.trim() || undefined });
      setDetail(res.data);
      setReason('');
      setNotice(action === 'approve' ? `Đã duyệt ${detail.name} — cơ sở đã mở đặt phòng trên web.` : action === 'reject' ? 'Đã từ chối, đối tác sẽ thấy lý do.' : action === 'suspend' ? 'Đã tạm ngưng nhận đặt phòng.' : 'Đã mở lại để đối tác chỉnh sửa.');
      await load();
    } catch (caught) {
      setError(describe(caught, 'Thao tác thất bại.'));
    } finally {
      setBusy(false);
    }
  };

  const moderateMedia = async (ids: string[], action: 'APPROVED' | 'REJECTED', why?: string) => {
    if (!detail) return;
    setBusy(true);
    setError('');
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
  const list = data?.data ?? [];
  const failed = detail?.checks.filter((c) => !c.passed) ?? [];

  return (
    <div className="space-y-6">
      <header>
        <h1 className="page-title">Cơ sở lưu trú của đối tác</h1>
        <p className="page-subtitle">Chỉ cơ sở được duyệt mới hiện nút “Đặt phòng” trên web.</p>
      </header>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Chờ duyệt" value={data ? (counts.PENDING_REVIEW ?? 0) : '—'} icon={<Clock size={18} weight="fill" />} tone="amber" onClick={() => setStatus('PENDING_REVIEW')} active={status === 'PENDING_REVIEW'} />
        <StatCard label="Đang mở bán" value={data ? (counts.ACTIVE ?? 0) : '—'} icon={<SealCheck size={18} weight="fill" />} tone="green" onClick={() => setStatus('ACTIVE')} active={status === 'ACTIVE'} />
        <StatCard label="Nháp của đối tác" value={data ? (counts.DRAFT ?? 0) : '—'} icon={<Bed size={18} weight="fill" />} tone="sky" onClick={() => setStatus('DRAFT')} active={status === 'DRAFT'} />
        <StatCard label="Từ chối / tạm ngưng" value={data ? (counts.REJECTED ?? 0) + (counts.SUSPENDED ?? 0) : '—'} icon={<Prohibit size={18} weight="bold" />} tone="red" onClick={() => setStatus((counts.SUSPENDED ?? 0) > 0 || (counts.REJECTED ?? 0) === 0 ? 'SUSPENDED' : 'REJECTED')} active={status === 'SUSPENDED' || status === 'REJECTED'} />
      </div>

      <section className="card flex flex-wrap items-center gap-3 p-4">
        <div className="seg">
          <button type="button" className="seg-item" aria-pressed={status === ''} onClick={() => setStatus('')}>Tất cả</button>
          {(['PENDING_REVIEW', 'ACTIVE', 'DRAFT', 'REJECTED', 'SUSPENDED'] as Status[]).map((s) => (
            <button key={s} type="button" className="seg-item" aria-pressed={status === s} onClick={() => setStatus(s)}>{STATUS[s].text}</button>
          ))}
        </div>
        <form className="relative min-w-0 flex-1 sm:min-w-[240px]" onSubmit={(e) => { e.preventDefault(); setQuery(q.trim()); }}>
          <MagnifyingGlass size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-vivugo-neutral-400" />
          <input className="input-field pl-10" placeholder="Tìm theo tên cơ sở hoặc thành phố… (Enter)" value={q} onChange={(e) => setQ(e.target.value)} />
        </form>
      </section>

      {notice && <div className="alert alert-ok">{notice}</div>}
      {error && !detail && <div className="alert alert-error">{error}</div>}

      {!data ? (
        <Skeleton className="h-72" />
      ) : list.length === 0 ? (
        <EmptyState icon={<Bed size={26} weight="duotone" />} title="Không có cơ sở nào ở trạng thái này" text="Khi đối tác bấm “Gửi duyệt” trong cổng đối tác, cơ sở sẽ xuất hiện ở hàng chờ." />
      ) : (
        <div className="card overflow-x-auto">
          <table className="table-admin min-w-[980px]">
            <thead>
              <tr>
                <th>Cơ sở</th>
                <th>Đối tác</th>
                <th>Phòng · giá từ</th>
                <th>Ảnh</th>
                <th>Trạng thái</th>
                <th>Cập nhật</th>
                <th className="text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {list.map((r) => (
                <tr key={r.id}>
                  <td>
                    <p className="font-bold text-vivugo-neutral-900">{r.name} {r.isDemo && <span className="badge badge-slate ml-1">Dữ liệu mẫu</span>}</p>
                    <p className="flex items-center gap-1 text-xs text-vivugo-neutral-500"><MapPin size={12} /> {TYPE[r.type] ?? r.type} · {r.city ?? '—'}</p>
                  </td>
                  <td className="text-xs">{r.partner?.businessName ?? '—'}</td>
                  <td className="text-xs">{r.rooms} loại phòng{r.priceFromMinor ? ` · từ ${formatVnd(r.priceFromMinor)}` : ''}</td>
                  <td className="text-xs">{r.photos}</td>
                  <td><span className={`badge badge-dot ${STATUS[r.status]?.badge ?? 'badge-slate'}`}>{STATUS[r.status]?.text ?? r.status}</span></td>
                  <td className="text-xs text-vivugo-neutral-500">{timeAgo(r.updatedAt)}</td>
                  <td className="text-right"><button type="button" className="btn-secondary text-xs" onClick={() => void open(r.id)}>Kiểm tra & duyệt</button></td>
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
                <p className="text-sm text-vivugo-neutral-500">
                  {[TYPE[detail.type] ?? detail.type, [detail.addressLine, detail.city].filter(Boolean).join(', '), detail.partner?.businessName ? `đối tác ${detail.partner.businessName}` : ''].filter(Boolean).join(' · ')}
                </p>
              </div>
              <div className="flex gap-2">
                {detail.status === 'ACTIVE' && <a className="btn-icon" href={`${WEB_URL}/catalog/${detail.slug}`} target="_blank" rel="noreferrer" aria-label="Xem trên web"><ArrowSquareOut size={16} /></a>}
                <button type="button" className="btn-icon" onClick={() => setDetail(null)} aria-label="Đóng"><X size={16} /></button>
              </div>
            </div>

            <div className="space-y-6 p-6">
              {error && <div className="alert alert-error" role="alert">{error}</div>}
              <section>
                <p className="label mb-3">Điều kiện duyệt</p>
                <ul className="grid gap-2 sm:grid-cols-2">
                  {detail.checks.map((c) => (
                    <li key={c.key} className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-sm ${c.passed ? 'border-vivugo-mint-100 bg-vivugo-mint-50 text-vivugo-mint-700' : 'border-vivugo-red-100 bg-vivugo-red-50 text-vivugo-red-700'}`}>
                      {c.passed ? <CheckCircle size={16} weight="fill" /> : <XCircle size={16} weight="fill" />} {c.label}
                    </li>
                  ))}
                </ul>
              </section>

              <section>
                <div className="mb-3 flex items-center justify-between gap-3">
                  <p className="label">Ảnh ({detail.media.length})</p>
                  {detail.media.some((m) => m.moderationState === 'PENDING') && (
                    <button type="button" className="btn-secondary text-xs" disabled={busy} onClick={() => void moderateMedia(detail.media.filter((m) => m.moderationState === 'PENDING').map((m) => m.id), 'APPROVED')}>
                      <CheckCircle size={14} weight="fill" /> Duyệt tất cả ảnh chờ
                    </button>
                  )}
                </div>
                {detail.media.length === 0 ? (
                  <p className="rounded-2xl border border-dashed border-vivugo-neutral-300 p-6 text-center text-sm text-vivugo-neutral-500"><ImageSquare size={22} className="mx-auto mb-1" /> Chưa có ảnh</p>
                ) : (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-3">
                    {detail.media.map((m) => (
                      <div key={m.id} className="relative aspect-[4/3] overflow-hidden rounded-xl bg-vivugo-neutral-100">
                        <img src={m.url} alt="" className="h-full w-full object-cover" />
                        <span className={`badge absolute left-2 top-2 ${m.moderationState === 'APPROVED' || m.moderationState === 'NONE' ? 'badge-green' : m.moderationState === 'REJECTED' ? 'badge-red' : 'badge-amber'}`}>{m.moderationState === 'APPROVED' || m.moderationState === 'NONE' ? 'Đã duyệt' : m.moderationState === 'REJECTED' ? 'Bị từ chối' : 'Chờ duyệt'}</span>
                        {m.moderationState === 'PENDING' && (
                          <div className="absolute inset-x-2 bottom-2 flex gap-1">
                            <button type="button" className="flex-1 rounded-lg bg-white/95 py-1 text-[11px] font-bold text-vivugo-mint-700 shadow" disabled={busy} onClick={() => void moderateMedia([m.id], 'APPROVED')}>Duyệt</button>
                            <button type="button" className="flex-1 rounded-lg bg-white/95 py-1 text-[11px] font-bold text-vivugo-red-600 shadow" disabled={busy} onClick={() => { const why = window.prompt('Lý do từ chối ảnh (đối tác sẽ thấy):', 'Ảnh mờ hoặc không phải ảnh thật của cơ sở'); if (why !== null) void moderateMedia([m.id], 'REJECTED', why); }}>Từ chối</button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="grid gap-4 md:grid-cols-2">
                <div>
                  <p className="label mb-2">Loại phòng</p>
                  {detail.rooms.length === 0 ? <p className="text-sm text-vivugo-neutral-500">Chưa có.</p> : (
                    <ul className="space-y-2">
                      {detail.rooms.map((r) => (
                        <li key={r.id} className="rounded-xl border border-vivugo-neutral-200 p-3 text-sm">
                          <p className="font-bold text-vivugo-neutral-800">{r.name}</p>
                          <p className="text-xs text-vivugo-neutral-500">{r.maxOccupancy} khách · {r.totalUnits} phòng · {formatVnd(r.basePriceMinor)}/đêm</p>
                        </li>
                      ))}
                    </ul>
                  )}
                  <p className="mt-2 text-xs text-vivugo-neutral-500">{detail.futureRates} ngày có giá · {detail.futureInventory} ngày còn phòng</p>
                </div>
                <div>
                  <p className="label mb-2">Chính sách</p>
                  {detail.policies.length === 0 ? <p className="text-sm text-vivugo-neutral-500">Chưa có.</p> : (
                    <ul className="space-y-2">
                      {detail.policies.map((p, i) => (
                        <li key={i} className="rounded-xl border border-vivugo-neutral-200 p-3 text-xs"><p className="font-bold text-vivugo-neutral-800">{p.title}</p><p className="text-vivugo-neutral-600">{p.description}</p></li>
                      ))}
                    </ul>
                  )}
                </div>
              </section>

              {detail.description && (
                <section>
                  <p className="label mb-2">Mô tả</p>
                  <p className="whitespace-pre-wrap text-sm text-vivugo-neutral-700">{detail.description}</p>
                </section>
              )}

              <section className="rounded-2xl border border-vivugo-neutral-200 p-5">
                <p className="text-sm font-bold text-vivugo-neutral-800">Quyết định</p>
                {detail.status === 'PENDING_REVIEW' && failed.length > 0 && <p className="alert alert-warn mt-2">Chưa thể duyệt — còn {failed.length} điều kiện chưa đạt. Hãy từ chối kèm hướng dẫn để đối tác bổ sung.</p>}
                <textarea className="input-field mt-3 min-h-[80px]" placeholder="Lý do / hướng dẫn cho đối tác (bắt buộc khi từ chối hoặc tạm ngưng)" value={reason} onChange={(e) => setReason(e.target.value)} />
                <div className="mt-4 flex flex-wrap justify-end gap-2">
                  {['PENDING_REVIEW', 'SUSPENDED', 'REJECTED', 'DRAFT'].includes(detail.status) && (
                    <button type="button" className="btn-primary" disabled={busy || failed.length > 0} onClick={() => void decide('approve')}><SealCheck size={16} weight="fill" /> Duyệt & mở bán</button>
                  )}
                  {detail.status === 'PENDING_REVIEW' && <button type="button" className="btn-secondary" disabled={busy} onClick={() => void decide('reject')}>Từ chối</button>}
                  {detail.status === 'ACTIVE' && <button type="button" className="btn-danger" disabled={busy} onClick={() => void decide('suspend')}><Prohibit size={16} /> Tạm ngưng</button>}
                  {(detail.status === 'REJECTED' || detail.status === 'SUSPENDED') && <button type="button" className="btn-secondary" disabled={busy} onClick={() => void decide('reopen')}>Mở lại cho đối tác sửa</button>}
                </div>
              </section>

              {detail.events.length > 0 && (
                <section>
                  <p className="label mb-3">Lịch sử duyệt</p>
                  <ol className="space-y-2 border-l-2 border-vivugo-neutral-200 pl-4">
                    {detail.events.map((e, i) => (
                      <li key={i} className="text-sm">
                        <span className="font-bold text-vivugo-neutral-800">{EVENT[e.action] ?? e.action}</span>
                        <span className="ml-2 text-xs text-vivugo-neutral-400">{new Date(e.createdAt).toLocaleString('vi-VN')}</span>
                        {e.reason && <p className="text-xs text-vivugo-neutral-600">{e.reason}</p>}
                      </li>
                    ))}
                  </ol>
                </section>
              )}
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
