'use client';

/**
 * VivuGo Admin — Photo moderation (AC-MEDIA-MODERATION).
 * Queue: `GET /v1/media/admin/moderation`; decision: `POST /v1/media/admin/:id/moderate`.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowClockwise, Check, CheckCircle, Clock, Images, MagnifyingGlass, Prohibit, X } from '@phosphor-icons/react';
import { ApiError, apiClient, isAuthRequiredError } from '@/lib/api-client';
import { EmptyState, PageHeader, Skeleton, StatCard, timeAgo } from '@/components/ui/admin-ui';

type State = 'PENDING' | 'APPROVED' | 'REJECTED' | 'NONE';
type MediaAsset = {
  id: string;
  ownerId: string;
  url: string;
  sortOrder: number;
  isCover: boolean;
  moderationState: State;
  rejectionReason: string | null;
  uploadedBy: string | null;
  uploaderName: string | null;
  createdAt: string;
};

const STATE: Record<State, { text: string; badge: string }> = {
  PENDING: { text: 'Chờ duyệt', badge: 'badge-amber' },
  APPROVED: { text: 'Đã duyệt', badge: 'badge-green' },
  REJECTED: { text: 'Từ chối', badge: 'badge-red' },
  NONE: { text: 'Đã đăng', badge: 'badge-green' },
};
const REASONS = ['Ảnh mờ, thiếu sáng hoặc độ phân giải thấp', 'Không phải ảnh thật của cơ sở', 'Có chữ, logo, số điện thoại hoặc watermark', 'Nội dung không phù hợp'];

function describe(caught: unknown) {
  if (caught instanceof ApiError) {
    if (isAuthRequiredError(caught)) return 'Tài khoản chưa có quyền kiểm duyệt ảnh.';
    return caught.message || 'Thao tác thất bại.';
  }
  return 'Thao tác thất bại.';
}

export default function AdminMediaPage() {
  const [items, setItems] = useState<MediaAsset[] | null>(null);
  const [names, setNames] = useState<Map<string, string>>(new Map());
  const [filter, setFilter] = useState<'ALL' | State>('PENDING');
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [selected, setSelected] = useState<MediaAsset | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setError('');
    const [m, l, r] = await Promise.allSettled([
      apiClient.get<{ data: MediaAsset[] }>('/media/admin/moderation'),
      apiClient.get<{ data: { data: Array<{ id: string; name: string }> } }>('/admin/listings'),
      apiClient.get<{ data: { data: Array<{ id: string; name: string }> } }>('/admin/restaurants'),
    ]);
    if (m.status === 'fulfilled') setItems(m.value.data);
    else {
      setItems([]);
      setError(describe(m.reason));
    }
    const owners = [...(l.status === 'fulfilled' ? l.value.data.data : []), ...(r.status === 'fulfilled' ? r.value.data.data.map((x) => ({ ...x, name: `🍽️ ${x.name}` })) : [])];
    setNames(new Map(owners.map((o) => [o.id, o.name])));
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const all = items ?? [];
  const query = q.trim().toLowerCase();
  const visible = useMemo(
    () => all.filter((i) => (filter === 'ALL' || i.moderationState === filter) && (!query || (names.get(i.ownerId) ?? '').toLowerCase().includes(query) || (i.uploaderName ?? '').toLowerCase().includes(query))),
    [all, filter, query, names]
  );

  async function moderate(ids: string[], action: 'APPROVED' | 'REJECTED', why?: string) {
    if (action === 'REJECTED' && (why ?? '').trim().length < 10) {
      setError('Lý do từ chối cần ít nhất 10 ký tự.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const results = await Promise.all(ids.map((id) => apiClient.post<{ data: MediaAsset }>(`/media/admin/${id}/moderate`, { action, reason: why?.trim() || undefined })));
      const byId = new Map(results.map((r) => [r.data.id, r.data]));
      setItems((cur) => (cur ?? []).map((i) => byId.get(i.id) ?? i));
      setPicked(new Set());
      setSelected(null);
      setReason('');
      setNotice(action === 'APPROVED' ? `Đã duyệt ${ids.length} ảnh.` : `Đã từ chối ${ids.length} ảnh — đối tác sẽ thấy lý do.`);
    } catch (caught) {
      setError(describe(caught));
    } finally {
      setBusy(false);
    }
  }

  const toggle = (id: string) => setPicked((cur) => { const next = new Set(cur); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  const pendingVisible = visible.filter((i) => i.moderationState === 'PENDING');

  return (
    <div className="space-y-6">
      <PageHeader title="Duyệt ảnh" subtitle="Ảnh đối tác tải lên chỉ hiển thị công khai sau khi được duyệt." actions={<button type="button" className="btn-secondary" onClick={() => void load()}><ArrowClockwise size={16} /> Tải lại</button>} />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Chờ duyệt" value={items ? all.filter((i) => i.moderationState === 'PENDING').length : '—'} icon={<Clock size={18} weight="fill" />} tone="amber" onClick={() => setFilter('PENDING')} active={filter === 'PENDING'} />
        <StatCard label="Đã duyệt" value={items ? all.filter((i) => i.moderationState === 'APPROVED' || i.moderationState === 'NONE').length : '—'} icon={<CheckCircle size={18} weight="fill" />} tone="green" onClick={() => setFilter('APPROVED')} active={filter === 'APPROVED'} />
        <StatCard label="Từ chối" value={items ? all.filter((i) => i.moderationState === 'REJECTED').length : '—'} icon={<Prohibit size={18} weight="bold" />} tone="red" onClick={() => setFilter('REJECTED')} active={filter === 'REJECTED'} />
      </div>

      <section className="card flex flex-wrap items-center gap-3 p-4">
        <div className="seg">
          {(['PENDING', 'APPROVED', 'REJECTED', 'ALL'] as const).map((f) => (
            <button key={f} type="button" className="seg-item" aria-pressed={filter === f} onClick={() => { setFilter(f); setPicked(new Set()); }}>{f === 'ALL' ? 'Tất cả' : STATE[f].text}</button>
          ))}
        </div>
        <label className="relative min-w-0 flex-1 sm:min-w-[220px]">
          <MagnifyingGlass size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-vivugo-neutral-400" />
          <input className="input-field pl-10" placeholder="Tên cơ sở hoặc người tải lên…" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        {pendingVisible.length > 0 && (
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-secondary text-xs" onClick={() => setPicked(picked.size === pendingVisible.length ? new Set() : new Set(pendingVisible.map((i) => i.id)))}>{picked.size === pendingVisible.length ? 'Bỏ chọn' : 'Chọn tất cả chờ duyệt'}</button>
            <button type="button" className="btn-violet text-xs" disabled={busy || picked.size === 0} onClick={() => void moderate([...picked], 'APPROVED')}><Check size={14} weight="bold" /> Duyệt {picked.size || ''}</button>
          </div>
        )}
      </section>

      {notice && <div className="alert alert-ok" role="status">{notice}</div>}
      {error && !selected && <div className="alert alert-error" role="alert">{error}</div>}

      {items === null ? (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="aspect-[4/3]" />)}</div>
      ) : visible.length === 0 ? (
        <EmptyState icon={<Images size={26} weight="duotone" />} title={filter === 'PENDING' ? 'Không còn ảnh chờ duyệt' : 'Không có ảnh phù hợp'} text="Ảnh mới từ cổng đối tác sẽ xuất hiện ở đây." />
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
          {visible.map((i) => (
            <article key={i.id} className={`card group ${picked.has(i.id) ? 'ring-2 ring-vivugo-purple-400' : ''}`}>
              <div className="relative aspect-[4/3] bg-vivugo-neutral-100">
                <button type="button" className="block h-full w-full" onClick={() => { setSelected(i); setReason(''); setError(''); }}>
                  <img src={i.url} alt="" className="h-full w-full object-cover" />
                </button>
                <span className={`badge absolute right-2 top-2 ${STATE[i.moderationState].badge}`}>{STATE[i.moderationState].text}</span>
                {i.moderationState === 'PENDING' && (
                  <label className="absolute left-2 top-2 flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg bg-white/95 shadow">
                    <input type="checkbox" className="h-4 w-4 accent-[#0F9D94]" checked={picked.has(i.id)} onChange={() => toggle(i.id)} aria-label="Chọn ảnh" />
                  </label>
                )}
              </div>
              <div className="space-y-1 p-4">
                <p className="truncate text-sm font-bold text-vivugo-neutral-900">{names.get(i.ownerId) ?? 'Cơ sở lưu trú'}</p>
                <p className="truncate text-xs text-vivugo-neutral-500">{i.uploaderName || 'Đối tác'} · {timeAgo(i.createdAt)}{i.isCover ? ' · ảnh bìa' : ''}</p>
                {i.rejectionReason && <p className="text-xs text-vivugo-red-600">{i.rejectionReason}</p>}
                {i.moderationState === 'PENDING' && (
                  <div className="flex gap-2 pt-2">
                    <button type="button" className="btn-secondary flex-1 text-xs" disabled={busy} onClick={() => void moderate([i.id], 'APPROVED')}><Check size={14} /> Duyệt</button>
                    <button type="button" className="btn-secondary flex-1 text-xs hover:!text-vivugo-red-600" onClick={() => { setSelected(i); setReason(''); setError(''); }}><X size={14} /> Từ chối</button>
                  </div>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-4" role="dialog" aria-modal="true" onClick={() => setSelected(null)}>
          <div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-3xl bg-white shadow-2xl animate-fade-up" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-3 border-b border-vivugo-neutral-100 p-5">
              <div>
                <span className={`badge ${STATE[selected.moderationState].badge}`}>{STATE[selected.moderationState].text}</span>
                <h2 className="mt-1 text-lg font-extrabold text-vivugo-neutral-900">{names.get(selected.ownerId) ?? 'Cơ sở lưu trú'}</h2>
                <p className="text-xs text-vivugo-neutral-500">{selected.uploaderName || 'Đối tác'} · {new Date(selected.createdAt).toLocaleString('vi-VN')}</p>
              </div>
              <button type="button" className="btn-icon" onClick={() => setSelected(null)} aria-label="Đóng"><X size={16} /></button>
            </div>
            <img src={selected.url} alt="" className="max-h-[52vh] w-full bg-slate-950 object-contain" />
            <div className="space-y-4 p-5">
              <div>
                <p className="field-label">Lý do từ chối</p>
                <div className="mb-2 flex flex-wrap gap-2">
                  {REASONS.map((r) => <button key={r} type="button" className="seg-item border border-vivugo-neutral-200" aria-pressed={reason === r} onClick={() => setReason(r)}>{r}</button>)}
                </div>
                <textarea className="input-field" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Bắt buộc khi từ chối (ít nhất 10 ký tự)" />
              </div>
              {error && <p className="alert alert-error">{error}</p>}
              <div className="flex flex-wrap justify-end gap-3">
                <button type="button" className="btn-danger" disabled={busy} onClick={() => void moderate([selected.id], 'REJECTED', reason)}>Từ chối</button>
                <button type="button" className="btn-violet" disabled={busy} onClick={() => void moderate([selected.id], 'APPROVED')}>Duyệt ảnh</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
