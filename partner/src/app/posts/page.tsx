'use client';

import { useCallback, useEffect, useState } from 'react';
import { ArrowClockwise, Newspaper, PencilSimpleLine } from '@phosphor-icons/react';
import { describeError, partnerApi, type PartnerPost, type PostListing } from '@/lib/partner-api';
import { EmptyState, Modal, PageHeader, Skeleton, Spinner } from '@/components/ui';

const STATUS: Record<PartnerPost['status'], { label: string; tone: string }> = {
  PENDING: { label: 'Đang chờ duyệt', tone: 'bg-amber-50 text-amber-700' },
  PUBLISHED: { label: 'Đã đăng', tone: 'bg-emerald-50 text-emerald-700' },
  REJECTED: { label: 'Bị từ chối', tone: 'bg-red-50 text-red-700' },
  HIDDEN: { label: 'Đã ẩn', tone: 'bg-slate-100 text-slate-600' },
};

const CATEGORIES = ['Điểm đến', 'Ẩm thực', 'Mẹo du lịch', 'Sự kiện', 'Cảm hứng'];

type Form = { listing: string; title: string; image: string; category: string; destination: string; content: string };
const blank: Form = { listing: '', title: '', image: '', category: 'Cảm hứng', destination: '', content: '' };

export default function PostsPage() {
  const [posts, setPosts] = useState<PartnerPost[] | null>(null);
  const [listings, setListings] = useState<PostListing[]>([]);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<Form>(blank);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [formError, setFormError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const [p, l] = await Promise.all([partnerApi.posts(), partnerApi.postListings()]);
      setPosts(p);
      setListings(l);
    } catch (caught) {
      setPosts([]);
      setError(describeError(caught, 'Không tải được bài viết.'));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function uploadCover(file: File | undefined) {
    if (!file) return;
    setFormError('');
    setUploading(true);
    try {
      const url = await partnerApi.uploadImage(file);
      setForm((current) => ({ ...current, image: url }));
    } catch (caught) {
      setFormError(describeError(caught, 'Không tải được ảnh bìa.'));
    } finally {
      setUploading(false);
    }
  }

  async function submit() {
    setFormError('');
    const target = listings.find((l) => `${l.kind}:${l.id}` === form.listing);
    if (!target) return setFormError('Hãy chọn cơ sở bạn muốn quảng bá.');
    if (form.title.trim().length < 5) return setFormError('Tiêu đề cần ít nhất 5 ký tự.');
    if (form.image.trim() && !/^https?:\/\//i.test(form.image.trim())) return setFormError('Đường dẫn ảnh bìa phải bắt đầu bằng http:// hoặc https://.');
    if (form.content.trim().length < 50) return setFormError('Nội dung cần ít nhất 50 ký tự.');
    setSaving(true);
    try {
      await partnerApi.createPost({
        title: form.title.trim(),
        content: form.content.trim(),
        image: form.image.trim() || undefined,
        category: form.category,
        destination: form.destination.trim() || target.city || undefined,
        ...(target.kind === 'ACCOMMODATION' ? { accommodationId: target.id } : { restaurantId: target.id }),
      });
      setNotice('Đã gửi bài. Quản trị viên sẽ duyệt trước khi hiển thị trên web.');
      setOpen(false);
      setForm(blank);
      await load();
    } catch (caught) {
      setFormError(describeError(caught, 'Không gửi được bài viết.'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Quảng bá"
        title="Bài viết quảng bá"
        subtitle="Giới thiệu cơ sở đang hoạt động của bạn trên trang Tin tức & Cảm hứng. Bài sẽ được duyệt trước khi đăng, kèm nút “Xem phòng & đặt ngay”."
        icon={<Newspaper size={26} weight="duotone" />}
        actions={
          <>
            <button type="button" className="btn-secondary" onClick={() => void load()}>
              <ArrowClockwise size={16} /> Tải lại
            </button>
            <button type="button" className="btn-primary" onClick={() => { setForm(blank); setFormError(''); setOpen(true); }} disabled={listings.length === 0} title={listings.length === 0 ? 'Cần ít nhất một cơ sở đang hoạt động để viết bài' : undefined}>
              <PencilSimpleLine size={16} weight="bold" /> Viết bài
            </button>
          </>
        }
      />

      {notice && (
        <div role="status" className="alert alert-ok">
          <span className="flex-1">{notice}</span>
          <button type="button" className="text-xs font-bold" onClick={() => setNotice('')}>Đóng</button>
        </div>
      )}
      {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

      {posts === null ? (
        <div className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-24" />)}</div>
      ) : error && posts.length === 0 ? null : posts.length === 0 ? (
        <EmptyState
          icon={<Newspaper size={28} weight="duotone" />}
          title="Chưa có bài viết nào"
          text={listings.length === 0 ? 'Bạn cần ít nhất một cơ sở đang hoạt động để đăng bài quảng bá.' : 'Viết bài đầu tiên để tiếp cận du khách đang tìm cảm hứng.'}
        />
      ) : (
        <div className="space-y-3">
          {posts.map((post) => {
            const status = STATUS[post.status] ?? { label: post.status, tone: 'bg-slate-100 text-slate-600' };
            return (
              <article key={post.id} className="rounded-2xl border border-vivugo-neutral-200 bg-white p-5 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="text-base font-bold text-vivugo-neutral-900">{post.title}</h2>
                    <p className="mt-1 text-xs text-vivugo-neutral-500">
                      {post.listing ? `Gắn với ${post.listing.name}` : 'Chưa gắn cơ sở'} · {new Date(post.createdAt).toLocaleDateString('vi-VN')}
                      {post.status === 'PUBLISHED' ? ` · ${post.viewCount} lượt xem · ${post.likeCount} thích` : ''}
                    </p>
                  </div>
                  <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold ${status.tone}`}>{status.label}</span>
                </div>
                {post.status === 'REJECTED' && post.moderationNote && (
                  <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">Lý do từ chối: {post.moderationNote}</p>
                )}
              </article>
            );
          })}
        </div>
      )}

      {open && (
        <Modal
          title="Viết bài quảng bá"
          wide
          onClose={() => setOpen(false)}
          footer={
            <>
              <button type="button" className="btn-secondary" onClick={() => setOpen(false)}>Hủy</button>
              <button type="button" className="btn-primary" disabled={saving || uploading} onClick={() => void submit()}>
                {saving ? <Spinner /> : null} Gửi duyệt
              </button>
            </>
          }
        >
          <div className="space-y-4">
            <label className="block text-sm font-semibold text-vivugo-neutral-700">
              Cơ sở được quảng bá
              <select className="input-field mt-1 w-full" value={form.listing} onChange={(e) => setForm({ ...form, listing: e.target.value })}>
                <option value="">Chọn cơ sở của bạn…</option>
                {listings.map((l) => (
                  <option key={`${l.kind}:${l.id}`} value={`${l.kind}:${l.id}`}>
                    {l.kind === 'RESTAURANT' ? 'Nhà hàng' : 'Lưu trú'} · {l.name}{l.city ? ` (${l.city})` : ''}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm font-semibold text-vivugo-neutral-700">
              Tiêu đề
              <input className="input-field mt-1 w-full" value={form.title} maxLength={150} onChange={(e) => setForm({ ...form, title: e.target.value })} />
            </label>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-sm font-semibold text-vivugo-neutral-700">
                Chuyên mục
                <select className="input-field mt-1 w-full" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                  {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
                </select>
              </label>
              <label className="block text-sm font-semibold text-vivugo-neutral-700">
                Điểm đến
                <input className="input-field mt-1 w-full" value={form.destination} maxLength={100} placeholder="Mặc định theo thành phố của cơ sở" onChange={(e) => setForm({ ...form, destination: e.target.value })} />
              </label>
            </div>
            <div className="text-sm font-semibold text-vivugo-neutral-700">
              Ảnh bìa
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                aria-label="Tải ảnh bìa từ máy"
                disabled={uploading}
                onChange={(e) => {
                  void uploadCover(e.target.files?.[0]);
                  e.target.value = '';
                }}
                className="mt-1 block w-full text-sm font-normal text-vivugo-neutral-600 file:mr-3 file:rounded-lg file:border-0 file:bg-vivugo-teal-50 file:px-3 file:py-2 file:font-semibold file:text-vivugo-teal-700"
              />
              {uploading && <p className="mt-2 flex items-center gap-2 text-xs font-normal"><Spinner /> Đang tải ảnh…</p>}
              <input className="input-field mt-2 w-full" aria-label="Đường dẫn ảnh bìa" value={form.image} placeholder="Hoặc dán đường dẫn ảnh https://…" onChange={(e) => setForm({ ...form, image: e.target.value })} />
              {/^https?:\/\//i.test(form.image.trim()) && (
                <div className="mt-2">
                  {/* A broken link shows its alt text, so the partner notices before sending. */}
                  <img src={form.image.trim()} alt="Không xem trước được ảnh bìa" className="max-h-48 w-full rounded-xl border border-vivugo-neutral-200 object-cover" />
                  <button type="button" className="mt-1 text-xs font-bold text-red-700" onClick={() => setForm({ ...form, image: '' })}>Bỏ ảnh</button>
                </div>
              )}
            </div>
            <label className="block text-sm font-semibold text-vivugo-neutral-700">
              Nội dung
              <textarea className="input-field mt-1 min-h-48 w-full" value={form.content} maxLength={20000} onChange={(e) => setForm({ ...form, content: e.target.value })} />
              <span className="text-xs font-normal text-vivugo-neutral-500">{form.content.trim().length}/20000 ký tự · tối thiểu 50</span>
            </label>
            {formError && <p role="alert" className="text-sm font-semibold text-red-700">{formError}</p>}
          </div>
        </Modal>
      )}
    </div>
  );
}
