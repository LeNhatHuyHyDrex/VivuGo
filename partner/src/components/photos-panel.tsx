'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, CloudArrowUp, Star, Trash } from '@phosphor-icons/react';
import { describeError, partnerApi, type GalleryOwner, type MediaAsset } from '@/lib/partner-api';
import type { UploadProgress } from '@/lib/api-client';
import { EmptyState, Panel, Skeleton } from '@/components/ui';

type UploadItem = { id: string; name: string; preview: string; progress: number; error: string };

const MODERATION: Record<MediaAsset['moderationState'], { label: string; tone: string }> = {
  PENDING: { label: 'Chờ kiểm duyệt', tone: 'badge-amber' },
  APPROVED: { label: 'Đã duyệt', tone: 'badge-green' },
  REJECTED: { label: 'Cần thay', tone: 'badge-red' },
  NONE: { label: 'Đã đăng', tone: 'badge-green' },
};

export default function PhotosPanel({ listingId, onChanged, onNext, nextLabel = 'Tiếp: Phòng & giá', ownerType = 'ACCOMMODATION' }: { listingId: string; onChanged: () => Promise<void>; onNext: () => void; nextLabel?: string; ownerType?: GalleryOwner }) {
  const [gallery, setGallery] = useState<MediaAsset[] | null>(null);
  const [uploads, setUploads] = useState<UploadItem[]>([]);
  const [error, setError] = useState('');
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    setError('');
    try {
      setGallery(await partnerApi.media(listingId, ownerType));
    } catch (caught) {
      setGallery([]);
      setError(describeError(caught, 'Không tải được thư viện ảnh.'));
    }
  }, [listingId, ownerType]);

  useEffect(() => {
    void load();
  }, [load]);

  async function upload(files: FileList | File[]) {
    const selected = Array.from(files).filter((f) => f.type.startsWith('image/'));
    if (selected.length === 0) {
      setError('Chỉ nhận tệp ảnh (JPG, PNG, WebP).');
      return;
    }
    setError('');
    const items = selected.map((file) => ({ file, item: { id: `${file.name}-${file.lastModified}-${Math.random()}`, name: file.name, preview: URL.createObjectURL(file), progress: 0, error: '' } }));
    setUploads((current) => [...current, ...items.map((i) => i.item)]);
    let order = gallery?.length ?? 0;
    for (const { file, item } of items) {
      try {
        await partnerApi.uploadPhoto(listingId, file, order++, (p: UploadProgress) => setUploads((cur) => cur.map((u) => (u.id === item.id ? { ...u, progress: p.percent } : u))), ownerType);
        setUploads((cur) => cur.filter((u) => u.id !== item.id));
        URL.revokeObjectURL(item.preview);
        await load();
      } catch (caught) {
        setUploads((cur) => cur.map((u) => (u.id === item.id ? { ...u, error: describeError(caught, 'Tải lên thất bại.') } : u)));
      }
    }
    await onChanged();
  }

  async function act(fn: () => Promise<unknown>, fallback: string) {
    try {
      await fn();
      await load();
      await onChanged();
    } catch (caught) {
      setError(describeError(caught, fallback));
    }
  }

  async function move(index: number, delta: number) {
    if (!gallery) return;
    const next = index + delta;
    if (next < 0 || next >= gallery.length) return;
    const reordered = [...gallery];
    const [item] = reordered.splice(index, 1);
    reordered.splice(next, 0, item);
    setGallery(reordered);
    await act(() => Promise.all(reordered.map((a, pos) => (a.sortOrder === pos ? Promise.resolve() : partnerApi.reorderMedia(a.id, pos)))), 'Không đổi được thứ tự ảnh.');
  }

  return (
    <div className="space-y-6">
      <Panel
        title={ownerType === 'RESTAURANT' ? 'Ảnh nhà hàng' : 'Ảnh cơ sở'}
        subtitle="Ảnh đầu tiên (hoặc ảnh được đánh dấu bìa) hiển thị trên kết quả tìm kiếm. Kéo thả nhiều ảnh cùng lúc."
        actions={<button type="button" className="btn-primary" onClick={onNext}>{nextLabel} <ArrowRight size={16} /></button>}
      >
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            void upload(e.dataTransfer.files);
          }}
          className={`flex flex-col items-center justify-center rounded-3xl border-2 border-dashed px-6 py-10 text-center transition ${dragging ? 'border-vivugo-teal-500 bg-vivugo-teal-50' : 'border-vivugo-neutral-300 bg-vivugo-neutral-50'}`}
        >
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white text-vivugo-teal-600 shadow-sm"><CloudArrowUp size={28} /></span>
          <p className="mt-3 font-bold text-vivugo-neutral-900">Kéo thả ảnh vào đây</p>
          <p className="text-xs text-vivugo-neutral-500">JPG, PNG, WebP · ảnh thật của cơ sở · tối đa theo giới hạn hệ thống</p>
          <button type="button" className="btn-secondary mt-4" onClick={() => inputRef.current?.click()}>Chọn ảnh từ máy</button>
          <input
            ref={inputRef}
            className="sr-only"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            onChange={(e) => {
              if (e.target.files) void upload(e.target.files);
              e.currentTarget.value = '';
            }}
          />
        </div>

        {error && (
          <div role="alert" className="alert alert-error mt-5 items-center justify-between">
            <span>{error}</span>
            <button type="button" className="btn-secondary btn-sm shrink-0" onClick={() => void load()}>Thử lại</button>
          </div>
        )}

        {uploads.length > 0 && (
          <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
            {uploads.map((u) => (
              <div key={u.id} className="relative overflow-hidden rounded-2xl border border-vivugo-neutral-200">
                <img src={u.preview} alt="" className="aspect-[4/3] w-full object-cover opacity-60" />
                <div className="absolute inset-x-0 bottom-0 bg-white/95 p-2">
                  {u.error ? (
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-[11px] font-semibold text-vivugo-red-700">{u.error}</p>
                      <button
                        type="button"
                        className="shrink-0 text-[11px] font-bold text-vivugo-neutral-600 hover:underline"
                        onClick={() => {
                          URL.revokeObjectURL(u.preview);
                          setUploads((cur) => cur.filter((x) => x.id !== u.id));
                        }}
                      >
                        Đóng
                      </button>
                    </div>
                  ) : (
                    <div className="h-1.5 overflow-hidden rounded-full bg-vivugo-neutral-200"><div className="h-full bg-vivugo-teal-500 transition-[width]" style={{ width: `${u.progress}%` }} /></div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="mt-6">
          {gallery === null ? (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="aspect-[4/3]" />)}</div>
          ) : error && gallery.length === 0 && uploads.length === 0 ? null : gallery.length === 0 && uploads.length === 0 ? (
            <EmptyState title="Chưa có ảnh nào" text={ownerType === 'RESTAURANT' ? 'Cần ít nhất 1 ảnh để gửi duyệt. Nên có ảnh mặt tiền, không gian, món đặc trưng và thực đơn.' : 'Cơ sở cần ít nhất 1 ảnh để gửi duyệt. Nên có 5 ảnh trở lên: mặt tiền, sảnh, phòng ngủ, phòng tắm, tiện ích.'} />
          ) : (
            <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
              {gallery.map((asset, index) => {
                const mod = MODERATION[asset.moderationState] ?? { label: asset.moderationState, tone: 'badge-slate' };
                return (
                  <li key={asset.id} className="group overflow-hidden rounded-2xl border border-vivugo-neutral-200 bg-white">
                    <div className="relative aspect-[4/3] bg-vivugo-neutral-100">
                      <img src={asset.url} alt={`Ảnh ${index + 1}`} className="h-full w-full object-cover" />
                      {asset.isCover && <span className="badge badge-teal absolute bottom-2 left-2 bg-white/95">★ Ảnh bìa</span>}
                      <span className={`badge absolute right-2 top-2 ${mod.tone}`}>{mod.label}</span>
                    </div>
                    {asset.rejectionReason && <p className="px-3 pt-2 text-xs text-vivugo-red-700">{asset.rejectionReason}</p>}
                    <div className="flex items-center justify-between gap-1 p-2">
                      <div className="flex gap-1">
                        <button type="button" className="btn-icon h-8 w-8" disabled={index === 0} onClick={() => void move(index, -1)} aria-label="Đưa lên trước"><ArrowLeft size={14} /></button>
                        <button type="button" className="btn-icon h-8 w-8" disabled={index === gallery.length - 1} onClick={() => void move(index, 1)} aria-label="Đưa ra sau"><ArrowRight size={14} /></button>
                      </div>
                      <div className="flex gap-1">
                        <button type="button" className="btn-icon h-8 w-8" disabled={asset.isCover} onClick={() => void act(() => partnerApi.setCover(asset.id), 'Không đặt được ảnh bìa.')} aria-label="Đặt làm ảnh bìa" title="Đặt làm ảnh bìa"><Star size={14} weight={asset.isCover ? 'fill' : 'regular'} /></button>
                        <button
                          type="button"
                          className="btn-icon h-8 w-8 hover:!border-vivugo-red-200 hover:!text-vivugo-red-500"
                          onClick={() => {
                            if (window.confirm('Xoá ảnh này khỏi cơ sở?')) void act(() => partnerApi.removeMedia(asset.id), 'Không xoá được ảnh.');
                          }}
                          aria-label="Xoá ảnh"
                          title="Xoá ảnh"
                        >
                          <Trash size={14} />
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </Panel>
    </div>
  );
}
