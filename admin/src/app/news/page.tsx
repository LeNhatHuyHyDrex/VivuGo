'use client';

import { useCallback, useEffect, useState } from 'react';
import { ApiError, apiClient, isAuthRequiredError } from '@/lib/api-client';
import { Skeleton } from '@/components/ui/admin-ui';

type Status = 'PENDING' | 'PUBLISHED' | 'REJECTED' | 'HIDDEN';
type AuthorType = 'EDITORIAL' | 'USER' | 'PARTNER';

type Article = {
  id: number;
  title: string;
  excerpt: string;
  content: string;
  image: string | null;
  category: string;
  destination: string | null;
  isFeatured: boolean;
  authorType: AuthorType;
  author: { type: AuthorType; name: string; avatarUrl: string | null };
  viewCount: number;
  likeCount: number;
  status: Status;
  moderationNote: string | null;
  listing: { kind: 'ACCOMMODATION' | 'RESTAURANT'; name: string; city: string | null } | null;
  attachedTrips: Array<{ id: string; title: string; destinationSummary: string | null }>;
  submittedAt: string | null;
  publishedAt: string | null;
  createdAt: string;
};

type Page = { content: Article[]; page: { totalElements: number; totalPages: number; number: number } };

const TABS: Array<{ id: Status; label: string }> = [
  { id: 'PENDING', label: 'Chờ duyệt' },
  { id: 'PUBLISHED', label: 'Đã đăng' },
  { id: 'REJECTED', label: 'Từ chối' },
  { id: 'HIDDEN', label: 'Ẩn' },
];

const TYPE_LABEL: Record<AuthorType, string> = { EDITORIAL: 'VivuGo', USER: 'Người dùng', PARTNER: 'Đối tác' };
const TYPE_TONE: Record<AuthorType, string> = {
  EDITORIAL: 'bg-vivugo-teal-50 text-vivugo-teal-700',
  USER: 'bg-vivugo-neutral-100 text-vivugo-neutral-700',
  PARTNER: 'bg-vivugo-amber-50 text-vivugo-amber-700',
};
const CATEGORIES = ['Điểm đến', 'Ẩm thực', 'Mẹo du lịch', 'Sự kiện', 'Cảm hứng'];

function describe(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 401) return 'Phiên Admin đã hết hạn. Hãy đăng nhập lại.';
    if (isAuthRequiredError(error)) return 'Tài khoản Admin chưa có quyền quản lý tin tức.';
    return error.message || 'Có lỗi xảy ra.';
  }
  return 'Có lỗi xảy ra.';
}

type Draft = { id?: number; title: string; image: string; category: string; destination: string; content: string; excerpt: string; isFeatured: boolean };
const emptyDraft: Draft = { title: '', image: '', category: CATEGORIES[0], destination: '', content: '', excerpt: '', isFeatured: false };

export default function NewsModerationPage() {
  const [status, setStatus] = useState<Status>('PENDING');
  const [rows, setRows] = useState<Article[]>([]);
  const [counts, setCounts] = useState<Record<Status, number> | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [preview, setPreview] = useState<Article | null>(null);
  const [rejecting, setRejecting] = useState<Article | null>(null);
  const [reason, setReason] = useState('');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get('status');
    const match = TABS.find((tab) => tab.id === requested);
    if (match) setStatus(match.id);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [list, count] = await Promise.all([
        apiClient.get<{ data: Page }>('/admin/news', { params: { status, size: 50 } }),
        apiClient.get<{ data: Record<Status, number> }>('/admin/news/counts'),
      ]);
      setRows(list.data.content);
      setCounts(count.data);
    } catch (caught) {
      setError(describe(caught));
    } finally {
      setLoading(false);
    }
  }, [status]);

  useEffect(() => { void load(); }, [load]);

  async function run(id: number, request: () => Promise<{ data: Article }>, done: string) {
    setBusyId(id);
    setError('');
    try {
      const res = await request();
      setNotice(done);
      setPreview((cur) => (cur && cur.id === id ? res.data : cur));
      await load();
      return true;
    } catch (caught) {
      setError(describe(caught));
      return false;
    } finally {
      setBusyId(null);
    }
  }

  const approve = (a: Article) => run(a.id, () => apiClient.post(`/admin/news/${a.id}/approve`), 'Đã duyệt: bài viết hiện trên trang Tin tức.');
  const hide = (a: Article) => {
    const note = window.prompt('Lý do ẩn bài (không bắt buộc):');
    if (note === null) return;
    return run(a.id, () => apiClient.post(`/admin/news/${a.id}/hide`, { reason: note.trim() || undefined }), 'Đã ẩn bài viết.');
  };
  const feature = (a: Article) => run(a.id, () => apiClient.post(`/admin/news/${a.id}/feature`, { featured: !a.isFeatured }), a.isFeatured ? 'Đã bỏ nổi bật.' : 'Đã đặt làm bài nổi bật.');

  async function confirmReject() {
    if (!rejecting) return;
    if (reason.trim().length < 5) {
      setError('Lý do từ chối cần ít nhất 5 ký tự.');
      return;
    }
    const ok = await run(rejecting.id, () => apiClient.post(`/admin/news/${rejecting.id}/reject`, { reason: reason.trim() }), 'Đã từ chối. Tác giả sẽ thấy lý do.');
    if (ok) {
      setRejecting(null);
      setReason('');
    }
  }

  async function saveDraft() {
    if (!draft) return;
    setSaving(true);
    setError('');
    try {
      const body = {
        title: draft.title,
        image: draft.image.trim() || undefined,
        category: draft.category,
        destination: draft.destination.trim() || undefined,
        content: draft.content,
        excerpt: draft.excerpt.trim() || undefined,
      };
      if (draft.id) await apiClient.patch(`/admin/news/${draft.id}`, body);
      else await apiClient.post('/admin/news', { ...body, isFeatured: draft.isFeatured });
      setNotice(draft.id ? 'Đã lưu chỉnh sửa.' : 'Đã đăng bài biên soạn.');
      setDraft(null);
      if (!draft.id) setStatus('PUBLISHED');
      await load();
    } catch (caught) {
      setError(describe(caught));
    } finally {
      setSaving(false);
    }
  }

  const editFrom = (a: Article) =>
    setDraft({ id: a.id, title: a.title, image: a.image ?? '', category: a.category, destination: a.destination ?? '', content: a.content, excerpt: a.excerpt, isFeatured: a.isFeatured });

  return <div className="space-y-6">
    <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-vivugo-teal-700">Nội dung</p>
        <h1 className="mt-2 text-2xl font-bold text-vivugo-neutral-900">Tin tức &amp; bài viết</h1>
        <p className="mt-1 max-w-2xl text-sm text-vivugo-neutral-500">Bài của người dùng và đối tác chỉ hiện trên web sau khi được duyệt. Bạn cũng có thể biên soạn bài VivuGo và đặt bài nổi bật.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-secondary text-sm" disabled={loading} onClick={() => void load()}>{loading ? 'Đang tải…' : 'Tải lại'}</button>
        <button type="button" className="btn-primary text-sm" onClick={() => setDraft({ ...emptyDraft })}>Viết bài VivuGo</button>
      </div>
    </header>

    <div className="flex flex-wrap gap-2" role="tablist" aria-label="Trạng thái bài viết">
      {TABS.map((tab) => <button key={tab.id} type="button" role="tab" aria-selected={status === tab.id} className={status === tab.id ? 'btn-primary text-sm' : 'btn-secondary text-sm'} onClick={() => { setNotice(''); setStatus(tab.id); }}>
        {tab.label}{counts ? ` (${counts[tab.id]})` : ''}
      </button>)}
    </div>

    {notice && <div role="status" className="alert alert-ok">{notice}</div>}
    {error && !preview && !rejecting && !draft && <div role="alert" className="alert alert-error">{error}</div>}

    {loading && rows.length === 0 && <Skeleton className="h-48" />}
    {rows.length === 0 && !loading && <section className="card p-8 text-center text-sm text-vivugo-neutral-500">Không có bài viết nào ở trạng thái này.</section>}

    <div className="space-y-3">
      {rows.map((a) => <article key={a.id} className="card flex flex-col gap-3 p-5 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${TYPE_TONE[a.authorType]}`}>{TYPE_LABEL[a.authorType]}</span>
            {a.isFeatured && <span className="rounded-full bg-vivugo-amber-50 px-2 py-0.5 text-xs font-semibold text-vivugo-amber-700">Nổi bật</span>}
            <span className="text-xs text-vivugo-neutral-500">{a.category}{a.destination ? ` · ${a.destination}` : ''}</span>
          </div>
          <button type="button" className="block max-w-full truncate text-left text-base font-semibold text-vivugo-neutral-900 hover:underline" onClick={() => setPreview(a)}>{a.title}</button>
          <p className="text-xs text-vivugo-neutral-500">
            {a.author.name} · {new Date(a.submittedAt ?? a.createdAt).toLocaleString('vi-VN')}
            {a.status === 'PUBLISHED' ? ` · ${a.viewCount} lượt xem · ${a.likeCount} thích` : ''}
            {a.listing ? ` · gắn với ${a.listing.name}` : ''}
          </p>
          {a.moderationNote && <p className="text-xs text-vivugo-neutral-500">Ghi chú: {a.moderationNote}</p>}
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <button type="button" className="btn-secondary text-sm" onClick={() => setPreview(a)}>Xem</button>
          {a.status !== 'PUBLISHED' && <button type="button" className="btn-primary text-sm" disabled={busyId === a.id} onClick={() => void approve(a)}>{a.status === 'PENDING' ? 'Duyệt' : 'Đăng lại'}</button>}
          {a.status === 'PENDING' && <button type="button" className="btn-secondary text-sm" disabled={busyId === a.id} onClick={() => { setRejecting(a); setReason(''); setError(''); }}>Từ chối</button>}
          {a.status === 'PUBLISHED' && <button type="button" className="btn-secondary text-sm" disabled={busyId === a.id} onClick={() => void hide(a)}>Ẩn</button>}
          {a.status === 'PUBLISHED' && <button type="button" className="btn-secondary text-sm" disabled={busyId === a.id} onClick={() => void feature(a)}>{a.isFeatured ? 'Bỏ nổi bật' : 'Nổi bật'}</button>}
        </div>
      </article>)}
    </div>

    {preview && <div className="fixed inset-0 z-50 flex justify-end bg-black/40" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && setPreview(null)}>
      <aside className="flex h-full w-full max-w-xl flex-col overflow-y-auto bg-vivugo-neutral-0 p-6 shadow-xl" role="dialog" aria-modal="true" aria-label="Xem trước bài viết">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${TYPE_TONE[preview.authorType]}`}>{TYPE_LABEL[preview.authorType]}</span>
            <h2 className="mt-2 text-xl font-bold text-vivugo-neutral-900">{preview.title}</h2>
            <p className="mt-1 text-xs text-vivugo-neutral-500">{preview.author.name} · {preview.category}{preview.destination ? ` · ${preview.destination}` : ''}</p>
          </div>
          <button type="button" className="btn-secondary text-sm" onClick={() => setPreview(null)}>Đóng</button>
        </div>
        {preview.image && <img src={preview.image} alt="" className="mt-4 max-h-56 w-full rounded-xl object-cover" />}
        <p className="mt-4 text-sm font-medium text-vivugo-neutral-700">{preview.excerpt}</p>
        <div className="mt-3 whitespace-pre-wrap break-words text-sm text-vivugo-neutral-700">{preview.content}</div>
        {preview.listing && <p className="mt-4 rounded-lg bg-vivugo-amber-50 px-3 py-2 text-sm text-vivugo-amber-700">Gắn với {preview.listing.kind === 'RESTAURANT' ? 'nhà hàng' : 'cơ sở lưu trú'}: <strong>{preview.listing.name}</strong>{preview.listing.city ? ` (${preview.listing.city})` : ''}</p>}
        {preview.attachedTrips.length > 0 && <div className="mt-4">
          <p className="text-sm font-semibold text-vivugo-neutral-800">Lịch trình đính kèm</p>
          <ul className="mt-1 list-disc pl-5 text-sm text-vivugo-neutral-700">{preview.attachedTrips.map((t) => <li key={t.id}>{t.title}{t.destinationSummary ? ` · ${t.destinationSummary}` : ''}</li>)}</ul>
        </div>}
        {preview.moderationNote && <p className="mt-4 text-sm text-vivugo-neutral-500">Ghi chú duyệt: {preview.moderationNote}</p>}
        {error && <p role="alert" className="alert alert-error mt-4">{error}</p>}
        <div className="mt-6 flex flex-wrap gap-2 border-t border-vivugo-neutral-200 pt-4">
          {preview.status !== 'PUBLISHED' && <button type="button" className="btn-primary text-sm" disabled={busyId === preview.id} onClick={() => void approve(preview)}>{preview.status === 'PENDING' ? 'Duyệt' : 'Đăng lại'}</button>}
          {preview.status === 'PENDING' && <button type="button" className="btn-secondary text-sm" onClick={() => { setRejecting(preview); setReason(''); }}>Từ chối</button>}
          {preview.status === 'PUBLISHED' && <button type="button" className="btn-secondary text-sm" disabled={busyId === preview.id} onClick={() => void hide(preview)}>Ẩn</button>}
          {preview.status === 'PUBLISHED' && <button type="button" className="btn-secondary text-sm" disabled={busyId === preview.id} onClick={() => void feature(preview)}>{preview.isFeatured ? 'Bỏ nổi bật' : 'Nổi bật'}</button>}
          <button type="button" className="btn-secondary text-sm" onClick={() => { editFrom(preview); setPreview(null); }}>Chỉnh sửa</button>
        </div>
      </aside>
    </div>}

    {rejecting && <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4" role="presentation">
      <div className="card w-full max-w-md space-y-3 p-6" role="dialog" aria-modal="true" aria-label="Từ chối bài viết">
        <h2 className="text-lg font-semibold text-vivugo-neutral-900">Từ chối “{rejecting.title}”</h2>
        <p className="text-sm text-vivugo-neutral-500">Lý do sẽ hiển thị cho tác giả để họ chỉnh sửa và gửi lại.</p>
        <textarea className="input-field min-h-28 w-full" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ít nhất 5 ký tự" maxLength={1000} autoFocus />
        {error && <p role="alert" className="text-sm text-vivugo-red-700">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-secondary text-sm" onClick={() => { setRejecting(null); setError(''); }}>Hủy</button>
          <button type="button" className="btn-primary text-sm" disabled={busyId === rejecting.id} onClick={() => void confirmReject()}>Từ chối bài</button>
        </div>
      </div>
    </div>}

    {draft && <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4" role="presentation">
      <div className="card flex max-h-[92vh] w-full max-w-2xl flex-col gap-3 overflow-y-auto p-6" role="dialog" aria-modal="true" aria-label="Soạn bài">
        <h2 className="text-lg font-semibold text-vivugo-neutral-900">{draft.id ? 'Chỉnh sửa bài viết' : 'Viết bài VivuGo'}</h2>
        <label className="space-y-1 text-sm font-medium text-vivugo-neutral-700">Tiêu đề
          <input className="input-field mt-1 w-full" value={draft.title} maxLength={150} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-1 text-sm font-medium text-vivugo-neutral-700">Chuyên mục
            <select className="input-field mt-1 w-full" value={draft.category} onChange={(e) => setDraft({ ...draft, category: e.target.value })}>
              {[...new Set([draft.category, ...CATEGORIES])].map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
          <label className="space-y-1 text-sm font-medium text-vivugo-neutral-700">Điểm đến
            <input className="input-field mt-1 w-full" value={draft.destination} maxLength={100} onChange={(e) => setDraft({ ...draft, destination: e.target.value })} />
          </label>
        </div>
        <label className="space-y-1 text-sm font-medium text-vivugo-neutral-700">Ảnh bìa (http/https)
          <input className="input-field mt-1 w-full" value={draft.image} placeholder="https://…" onChange={(e) => setDraft({ ...draft, image: e.target.value })} />
        </label>
        <label className="space-y-1 text-sm font-medium text-vivugo-neutral-700">Tóm tắt (để trống sẽ tự tạo)
          <input className="input-field mt-1 w-full" value={draft.excerpt} maxLength={300} onChange={(e) => setDraft({ ...draft, excerpt: e.target.value })} />
        </label>
        <label className="space-y-1 text-sm font-medium text-vivugo-neutral-700">Nội dung (văn bản thuần, 50–20000 ký tự)
          <textarea className="input-field mt-1 min-h-56 w-full" value={draft.content} maxLength={20000} onChange={(e) => setDraft({ ...draft, content: e.target.value })} />
        </label>
        {!draft.id && <label className="flex items-center gap-2 text-sm text-vivugo-neutral-700">
          <input type="checkbox" checked={draft.isFeatured} onChange={(e) => setDraft({ ...draft, isFeatured: e.target.checked })} /> Đặt làm bài nổi bật
        </label>}
        {error && <p role="alert" className="text-sm text-vivugo-red-700">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-secondary text-sm" onClick={() => { setDraft(null); setError(''); }}>Hủy</button>
          <button type="button" className="btn-primary text-sm" disabled={saving} onClick={() => void saveDraft()}>{saving ? 'Đang lưu…' : draft.id ? 'Lưu' : 'Đăng bài'}</button>
        </div>
      </div>
    </div>}
  </div>;
}
