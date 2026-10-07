'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ApiError, apiClient, isAuthRequiredError } from '@/lib/api-client';

type MediaAsset = {
  id: string;
  ownerId: string;
  url: string;
  sortOrder: number;
  isCover: boolean;
  moderationState: 'PENDING' | 'APPROVED' | 'REJECTED' | 'NONE';
  rejectionReason: string | null;
  uploadedBy: string | null;
  uploaderName: string | null;
  createdAt: string;
};

function describeError(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 401) return 'Phiên Admin đã hết hạn. Hãy đăng nhập lại.';
    if (isAuthRequiredError(error)) return 'Tài khoản Admin chưa có quyền duyệt media.';
    return error.message || 'Không tải được hàng đợi media.';
  }
  return 'Không tải được hàng đợi media.';
}

export default function AdminMediaPage() {
  const [items, setItems] = useState<MediaAsset[]>([]);
  const [filter, setFilter] = useState<'ALL' | MediaAsset['moderationState']>('PENDING');
  const [ownerId, setOwnerId] = useState('');
  const [selected, setSelected] = useState<MediaAsset | null>(null);
  const [reason, setReason] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await apiClient.get<{ data: MediaAsset[] }>('/media/admin/moderation', {
        params: ownerId.trim() ? { owner_id: ownerId.trim() } : undefined,
      });
      setItems(response.data);
    } catch (caught) {
      setItems([]);
      setError(describeError(caught));
    } finally {
      setLoading(false);
    }
  }, [ownerId]);

  useEffect(() => { void load(); }, [load]);

  const visible = useMemo(() => filter === 'ALL' ? items : items.filter((item) => item.moderationState === filter), [filter, items]);

  async function moderate(action: 'APPROVED' | 'REJECTED') {
    if (!selected) return;
    if (action === 'REJECTED' && reason.trim().length < 10) {
      setError('Lý do từ chối phải có ít nhất 10 ký tự.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const response = await apiClient.post<{ data: MediaAsset }>(`/media/admin/${selected.id}/moderate`, { action, reason: reason.trim() || undefined });
      setItems((current) => current.map((item) => item.id === response.data.id ? response.data : item));
      setSelected(null);
      setReason('');
      setNotice(action === 'APPROVED' ? 'Đã duyệt ảnh. Ảnh đủ điều kiện xuất hiện trong catalog theo policy public media.' : 'Đã từ chối ảnh và lưu lý do trên backend.');
    } catch (caught) {
      setError(describeError(caught));
    } finally {
      setSubmitting(false);
    }
  }

  return <div className="space-y-6">
    <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-vivugo-purple-600">AC-MEDIA-MODERATION</p><h1 className="mt-2 text-2xl font-bold text-vivugo-neutral-900">Duyệt thư viện ảnh</h1><p className="mt-1 max-w-2xl text-sm text-vivugo-neutral-500">Kiểm tra ảnh thật do Partner upload. Mọi quyết định được bảo vệ bởi Firebase/RBAC và lưu trạng thái trong backend.</p></div>
      <button type="button" className="btn-secondary text-sm" disabled={loading} onClick={() => void load()}>{loading ? 'Đang tải…' : 'Tải lại hàng đợi'}</button>
    </header>
    {notice && <div role="status" className="rounded-lg border border-vivugo-mint-200 bg-vivugo-mint-50 px-4 py-3 text-sm text-vivugo-mint-700">{notice}</div>}
    {error && <div role="alert" className="rounded-lg border border-vivugo-red-100 bg-vivugo-red-50 px-4 py-3 text-sm text-vivugo-red-700"><p>{error}</p><button type="button" className="btn-secondary mt-3 text-xs" onClick={() => void load()}>Thử lại</button></div>}
    <section className="card p-4"><div className="flex flex-col gap-3 sm:flex-row"><select className="input-field sm:max-w-xs" value={filter} onChange={(event) => setFilter(event.target.value as typeof filter)}><option value="PENDING">Chờ duyệt</option><option value="APPROVED">Đã duyệt</option><option value="REJECTED">Đã từ chối</option><option value="ALL">Tất cả</option></select><input className="input-field sm:max-w-sm" value={ownerId} onChange={(event) => setOwnerId(event.target.value)} placeholder="Lọc theo Accommodation ID" /><button type="button" className="btn-secondary" onClick={() => void load()}>Áp dụng</button></div></section>
    {loading && items.length === 0 ? <p role="status" className="text-sm text-vivugo-neutral-500">Đang tải media queue…</p> : visible.length === 0 ? <section className="card p-8 text-center"><h2 className="text-xl font-semibold text-vivugo-neutral-900">Không có media phù hợp</h2><p className="mt-2 text-sm text-vivugo-neutral-500">Queue trống hoặc bộ lọc hiện tại không có kết quả.</p></section> : <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{visible.map((item) => <article key={item.id} className="overflow-hidden rounded-xl border border-vivugo-neutral-200 bg-white"><button type="button" className="block aspect-[4/3] w-full bg-vivugo-neutral-100" onClick={() => setSelected(item)}><img src={item.url} alt={`Media ${item.id}`} className="h-full w-full object-cover" /></button><div className="space-y-2 p-4"><div className="flex items-center justify-between gap-2"><span className="rounded-full bg-vivugo-amber-50 px-2 py-1 text-xs font-semibold text-vivugo-amber-700">{item.moderationState}</span>{item.isCover && <span className="text-xs font-semibold text-vivugo-teal-700">Ảnh bìa</span>}</div><p className="truncate font-mono text-xs text-vivugo-neutral-500">{item.ownerId}</p><p className="text-xs text-vivugo-neutral-500">{item.uploaderName || item.uploadedBy || 'Không rõ người tải'} · {new Date(item.createdAt).toLocaleString('vi-VN')}</p><button type="button" className="btn-secondary w-full text-sm" onClick={() => setSelected(item)}>Mở kiểm duyệt</button></div></article>)}</div>}
    {selected && <div className="fixed inset-0 z-50 flex items-center justify-center bg-vivugo-neutral-900/60 p-4" role="dialog" aria-modal="true" aria-labelledby="moderation-dialog-title"><div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white p-5 shadow-xl"><div className="flex items-start justify-between gap-4"><div><h2 id="moderation-dialog-title" className="text-xl font-semibold text-vivugo-neutral-900">Kiểm duyệt media</h2><p className="mt-1 text-xs text-vivugo-neutral-500">{selected.ownerId} · thứ tự {selected.sortOrder}{selected.isCover ? ' · ảnh bìa' : ''}</p></div><button type="button" className="btn-secondary text-sm" onClick={() => setSelected(null)}>Đóng</button></div><img src={selected.url} alt="Preview media cần kiểm duyệt" className="mt-5 max-h-[52vh] w-full rounded-xl bg-vivugo-neutral-100 object-contain" /><label className="mt-5 block text-sm font-medium text-vivugo-neutral-700">Lý do từ chối <textarea className="input-field mt-2 resize-none" rows={3} value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Bắt buộc khi từ chối, tối thiểu 10 ký tự" /></label><div className="mt-5 flex flex-wrap justify-end gap-3"><button type="button" className="btn-secondary" disabled={submitting} onClick={() => void moderate('REJECTED')}>Từ chối</button><button type="button" className="btn-primary" disabled={submitting} onClick={() => void moderate('APPROVED')}>{submitting ? 'Đang lưu…' : 'Duyệt ảnh'}</button></div></div></div>}
  </div>;
}
