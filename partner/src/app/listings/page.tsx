'use client';

/**
 * VivuGo Partner — My accommodation (PA-09 · PA-11 · PA-12 · PA-13 · PA-18).
 *
 * The listing index, readiness checklist, room types, activate/suspend and policy setup are all
 * read from / written to the backend through the authenticated apiClient:
 *   GET  /v1/partner/accommodations
 *   GET  /v1/partner/accommodations/:id/readiness
 *   GET  /v1/partner/accommodations/:id/room-types
 *   POST /v1/partner/accommodations/:id/activate
 *   POST /v1/partner/accommodations/:id/suspend
 *   POST /v1/partner/accommodations/:id/policies
 *
 * A listing can also be deep-linked with `?id=`; if the index is empty or unavailable the page
 * falls back to entering the Listing ID directly.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ApiError,
  apiClient,
  cloudinaryUpload,
  isAuthRequiredError,
  SignedUploadTicket,
  UploadProgress,
} from '@/lib/api-client';

type ReadinessRuleKey =
  'PROFILE' | 'MEDIA' | 'ROOM' | 'FUTURE_INVENTORY' | 'PRICE' | 'POLICY' | 'VERIFIED_PARTNER';

type ReadinessResult = {
  listingId: string;
  passed: boolean;
  failedRules: Array<{ key: ReadinessRuleKey; label: string; message: string }>;
  checkedAt: string;
};

type ListingSummary = {
  id: string;
  name: string;
  status: string;
  verificationStatus: string;
};

type RoomType = {
  id: string;
  listingId: string;
  name: string;
  description: string;
  maxOccupancy: number;
  maxAdults: number;
  maxChildren: number;
  totalUnits: number;
  archived: boolean;
};

type GalleryAsset = {
  id: string;
  ownerId: string;
  url: string;
  width: number | null;
  height: number | null;
  sortOrder: number;
  isCover: boolean;
  moderationState: 'PENDING' | 'APPROVED' | 'REJECTED' | 'NONE';
  rejectionReason: string | null;
  createdAt: string;
};

type UploadItem = { id: string; file: File; progress: UploadProgress | null; error: string };

const STATUS_LABEL: Record<GalleryAsset['moderationState'], string> = {
  PENDING: 'Đang chờ duyệt',
  APPROVED: 'Đã duyệt',
  REJECTED: 'Cần thay ảnh',
  NONE: 'Đã xuất bản',
};

const RULE_LABELS: Record<ReadinessRuleKey, string> = {
  PROFILE: 'Hồ sơ lưu trú',
  MEDIA: 'Ảnh lưu trú',
  ROOM: 'Loại phòng',
  FUTURE_INVENTORY: 'Inventory tương lai',
  PRICE: 'Giá phòng',
  POLICY: 'Chính sách',
  VERIFIED_PARTNER: 'Partner đã xác minh',
};

const RULE_ORDER = Object.keys(RULE_LABELS) as ReadinessRuleKey[];

function describeError(caught: unknown, fallback: string): string {
  if (caught instanceof ApiError) {
    if (caught.status === 401) return 'Phiên Partner đã hết hạn. Hãy đăng nhập lại.';
    if (caught.status === 403) return 'Tài khoản Partner chưa có quyền quản lý lưu trú này.';
    if (caught.status === 409 || caught.status === 422) return caught.message;
    if (isAuthRequiredError(caught)) return fallback;
    return caught.message || fallback;
  }
  return fallback;
}

export default function ListingsPage() {
  const [listings, setListings] = useState<ListingSummary[]>([]);
  const [listingsError, setListingsError] = useState('');
  const [listingId, setListingId] = useState('');
  const [activeId, setActiveId] = useState('');
  const [readiness, setReadiness] = useState<ReadinessResult | null>(null);
  const [rooms, setRooms] = useState<RoomType[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [policyOpen, setPolicyOpen] = useState(false);
  const [policyTitle, setPolicyTitle] = useState('Chính sách trẻ em');
  const [policyDescription, setPolicyDescription] = useState('');
  const [gallery, setGallery] = useState<GalleryAsset[]>([]);
  const [galleryLoading, setGalleryLoading] = useState(false);
  const [galleryError, setGalleryError] = useState('');
  const [uploads, setUploads] = useState<UploadItem[]>([]);

  const loadGallery = useCallback(async (id: string) => {
    setGalleryLoading(true);
    setGalleryError('');
    try {
      const response = await apiClient.get<{ data: GalleryAsset[] }>(
        `/media/partner/accommodations/${id}`
      );
      setGallery(response.data);
    } catch (caught) {
      setGallery([]);
      setGalleryError(describeError(caught, 'Không tải được thư viện ảnh của listing.'));
    } finally {
      setGalleryLoading(false);
    }
  }, []);

  const load = useCallback(async (id: string) => {
    setLoading(true);
    setError('');
    try {
      const [readinessResponse, roomsResponse] = await Promise.all([
        apiClient.get<{ data: ReadinessResult }>(`/partner/accommodations/${id}/readiness`),
        apiClient.get<{ data: RoomType[] }>(`/partner/accommodations/${id}/room-types`),
      ]);
      setReadiness(readinessResponse.data);
      setRooms(roomsResponse.data);
      await loadGallery(id);
    } catch (caught) {
      setReadiness(null);
      setRooms([]);
      setError(describeError(caught, 'Không tải được readiness của listing.'));
    } finally {
      setLoading(false);
    }
  }, [loadGallery]);

  // The index is scoped to the signed-in partner by the backend.
  const loadListings = useCallback(async () => {
    setListingsError('');
    try {
      const response = await apiClient.get<{ data: ListingSummary[] }>('/partner/accommodations');
      setListings(response.data);
      setActiveId((current) => current || (response.data[0]?.id ?? ''));
    } catch (caught) {
      setListings([]);
      setListingsError(describeError(caught, 'Không tải được danh sách lưu trú của partner.'));
    }
  }, []);

  // A listing id can be deep-linked; otherwise the partner picks from the index below.
  useEffect(() => {
    const param = new URLSearchParams(window.location.search).get('id');
    if (param?.trim()) {
      setListingId(param.trim());
      setActiveId(param.trim());
    }
    void loadListings();
  }, [loadListings]);

  useEffect(() => {
    if (activeId) void load(activeId);
  }, [activeId, load]);

  const failedKeys = useMemo(
    () => new Set(readiness?.failedRules.map((rule) => rule.key) ?? []),
    [readiness]
  );
  const passedCount = readiness ? RULE_ORDER.length - readiness.failedRules.length : 0;
  const ready = readiness?.passed ?? false;

  async function activate() {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await apiClient.post(`/partner/accommodations/${activeId}/activate`);
      setNotice(
        'Listing đã được activate. Backend đã kiểm tra readiness lại trước khi đổi trạng thái.'
      );
      await load(activeId);
    } catch (caught) {
      setError(describeError(caught, 'Không thể activate listing.'));
    } finally {
      setBusy(false);
    }
  }

  async function suspend() {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await apiClient.post(`/partner/accommodations/${activeId}/suspend`);
      setNotice('Listing đã được tạm dừng (SUSPENDED).');
      await load(activeId);
    } catch (caught) {
      setError(describeError(caught, 'Không thể tạm dừng listing.'));
    } finally {
      setBusy(false);
    }
  }

  async function uploadFiles(files: FileList | File[]) {
    if (!activeId) return;
    const selected = Array.from(files).filter((file) => file.type.startsWith('image/'));
    if (selected.length === 0) {
      setGalleryError('Chỉ có thể tải lên tệp ảnh hợp lệ.');
      return;
    }
    const items = selected.map((file) => ({ id: `${file.name}-${file.lastModified}-${Math.random()}`, file, progress: null, error: '' }));
    setUploads((current) => [...current, ...items]);
    for (const item of items) {
      try {
        const ticketResponse = await apiClient.post<{ data: SignedUploadTicket }>('/media/sign', {
          owner_type: 'ACCOMMODATION',
          owner_id: activeId,
          resource_type: 'image',
        });
        const result = await cloudinaryUpload(ticketResponse.data, item.file, {
          onProgress: (progress) => setUploads((current) => current.map((entry) => entry.id === item.id ? { ...entry, progress } : entry)),
        });
        await apiClient.post('/media/confirm', {
          owner_type: 'ACCOMMODATION',
          owner_id: activeId,
          public_id: result.public_id,
          secure_url: result.secure_url,
          resource_type: result.resource_type,
          format: result.format,
          width: result.width,
          height: result.height,
          bytes: result.bytes,
          sort_order: gallery.length,
        });
        setUploads((current) => current.filter((entry) => entry.id !== item.id));
        await loadGallery(activeId);
      } catch (caught) {
        setUploads((current) => current.map((entry) => entry.id === item.id ? { ...entry, error: describeError(caught, 'Upload thất bại. Hãy thử lại.') } : entry));
      }
    }
  }

  async function archiveMedia(id: string) {
    if (!activeId) return;
    try {
      await apiClient.delete(`/media/${id}`);
      await loadGallery(activeId);
    } catch (caught) {
      setGalleryError(describeError(caught, 'Không thể lưu trữ ảnh.'));
    }
  }

  async function setCover(id: string) {
    if (!activeId) return;
    try {
      await apiClient.patch(`/media/${id}/cover`);
      await loadGallery(activeId);
    } catch (caught) {
      setGalleryError(describeError(caught, 'Không thể chọn ảnh bìa.'));
    }
  }

  async function moveMedia(id: string, delta: number) {
    if (!activeId) return;
    const index = gallery.findIndex((asset) => asset.id === id);
    const nextIndex = index + delta;
    if (index < 0 || nextIndex < 0 || nextIndex >= gallery.length) return;
    const neighbor = gallery[nextIndex];
    const current = gallery[index];
    try {
      // The API stores a numeric rank, not a swap. Normalize the visible gallery after
      // moving the chosen asset so neighboring items cannot retain the same rank.
      const reordered = [...gallery];
      reordered.splice(index, 1);
      reordered.splice(nextIndex, 0, current);
      await Promise.all(reordered.map((asset, position) =>
        asset.sortOrder === position ? Promise.resolve() : apiClient.patch(`/media/${asset.id}/order`, { sort_order: position })
      ));
      await loadGallery(activeId);
    } catch (caught) {
      setGalleryError(describeError(caught, `Không thể đổi vị trí với ảnh ${neighbor.id}. Hãy tải lại gallery.`));
      await loadGallery(activeId);
    }
  }

  async function createPolicy() {
    if (!policyTitle.trim() || !policyDescription.trim()) {
      setError('Cần nhập tiêu đề và mô tả chính sách.');
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await apiClient.post(`/partner/accommodations/${activeId}/policies`, {
        type: 'CHILDREN',
        title: policyTitle.trim(),
        description: policyDescription.trim(),
      });
      setNotice('Đã lưu chính sách. Readiness sẽ được backend tính lại.');
      setPolicyOpen(false);
      setPolicyDescription('');
      await load(activeId);
    } catch (caught) {
      setError(describeError(caught, 'Không thể lưu chính sách.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-vivugo-teal-700">
            PA-09 · PA-11 · PA-12 · PA-13 · PA-18
          </p>
          <h1 className="mt-2 text-2xl font-bold text-vivugo-neutral-900">Lưu trú của tôi</h1>
          <p className="mt-1 text-sm text-vivugo-neutral-500">
            Readiness, phòng và chính sách đọc trực tiếp từ backend. Chỉ listing đạt readiness mới
            được nhận booking.
          </p>
        </div>
        {readiness && (
          <span
            className={`rounded-full px-3 py-2 text-sm font-semibold ${
              ready
                ? 'bg-vivugo-mint-50 text-vivugo-mint-700'
                : 'bg-vivugo-amber-50 text-vivugo-amber-700'
            }`}
          >
            {ready ? 'Sẵn sàng bookable' : 'Đang hoàn thiện'}
          </span>
        )}
      </header>

      <section className="card p-5" aria-labelledby="listing-lookup-heading">
        <h2 id="listing-lookup-heading" className="font-semibold text-vivugo-neutral-900">
          Chọn listing
        </h2>
        <p className="mt-1 text-sm text-vivugo-neutral-500">
          Danh sách lưu trú đọc từ backend theo tài khoản đang đăng nhập. Bạn cũng có thể mở trang
          với <code className="font-mono text-xs">?id=&lt;listingId&gt;</code>.
        </p>

        {listings.length > 0 ? (
          <div className="mt-4">
            <label className="sr-only" htmlFor="listing-select">
              Listing
            </label>
            <select
              id="listing-select"
              className="input-field sm:max-w-md"
              value={activeId}
              onChange={(event) => {
                setListingId(event.target.value);
                setActiveId(event.target.value);
              }}
            >
              {listings.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name} · {item.status}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="btn-secondary mt-3 text-sm"
              disabled={loading || !activeId}
              onClick={() => void load(activeId)}
            >
              {loading ? 'Đang tải…' : 'Tải lại readiness'}
            </button>
          </div>
        ) : (
          <form
            className="mt-4 flex flex-col gap-3 sm:flex-row"
            onSubmit={(event) => {
              event.preventDefault();
              const next = listingId.trim();
              if (!next) {
                setError('Hãy nhập Listing ID trước khi tải readiness.');
                return;
              }
              setActiveId(next);
            }}
          >
            <label className="sr-only" htmlFor="listing-id">
              Listing ID
            </label>
            <input
              id="listing-id"
              className="input-field sm:max-w-md"
              placeholder="Listing ID (uuid)"
              value={listingId}
              onChange={(event) => setListingId(event.target.value)}
            />
            <button type="submit" className="btn-primary" disabled={loading}>
              {loading ? 'Đang tải…' : 'Tải readiness'}
            </button>
          </form>
        )}

        {listingsError && (
          <p role="alert" className="mt-3 text-xs text-vivugo-red-700">
            {listingsError}
          </p>
        )}
      </section>

      {notice && (
        <p
          role="status"
          className="rounded-lg border border-vivugo-mint-200 bg-vivugo-mint-50 px-4 py-3 text-sm text-vivugo-mint-700"
        >
          {notice}
        </p>
      )}
      {error && (
        <div
          role="alert"
          className="rounded-lg border border-vivugo-red-100 bg-vivugo-red-50 px-4 py-3 text-sm text-vivugo-red-700"
        >
          <p>{error}</p>
          {activeId && (
            <button
              type="button"
              className="btn-secondary mt-3 text-sm"
              onClick={() => void load(activeId)}
            >
              Thử lại
            </button>
          )}
        </div>
      )}

      {!activeId ? (
        <section className="card p-8 text-center" role="status">
          <h2 className="text-xl font-semibold text-vivugo-neutral-900">Chưa chọn listing</h2>
          <p className="mt-2 text-sm text-vivugo-neutral-500">
            Chọn một listing ở trên (hoặc nhập Listing ID) để xem readiness checklist, loại phòng và
            trạng thái bookable.
          </p>
        </section>
      ) : loading && !readiness ? (
        <p role="status" className="text-sm text-vivugo-neutral-500">
          Đang tải readiness…
        </p>
      ) : readiness ? (
        <>
          <section className="card p-5 sm:p-6" aria-labelledby="readiness-summary-heading">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2
                  id="readiness-summary-heading"
                  className="text-lg font-semibold text-vivugo-neutral-900"
                >
                  Listing <span className="font-mono text-sm">{readiness.listingId}</span>
                </h2>
                <p className="mt-1 text-sm text-vivugo-neutral-500">
                  Readiness tính lúc {new Date(readiness.checkedAt).toLocaleString('vi-VN')} ·
                  verification tách biệt với listing readiness
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={!ready || busy}
                  onClick={() => void activate()}
                  className="btn-primary disabled:cursor-not-allowed"
                >
                  {ready ? 'Activate listing' : 'Chưa thể activate'}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void suspend()}
                  className="btn-secondary"
                >
                  Tạm dừng
                </button>
              </div>
            </div>
            <div className="mt-5 h-2 overflow-hidden rounded-full bg-vivugo-neutral-100">
              <div
                className="h-full rounded-full bg-vivugo-teal-600 transition-[width] duration-300"
                style={{ width: `${(passedCount / RULE_ORDER.length) * 100}%` }}
              />
            </div>
            <p className="mt-2 text-xs text-vivugo-neutral-500">
              {passedCount}/{RULE_ORDER.length} điều kiện đã đạt ·{' '}
              {ready ? 'Có thể gửi activate.' : 'Hoàn thành các mục còn thiếu.'}
            </p>
          </section>

          <section className="card p-5 sm:p-6" aria-labelledby="gallery-heading">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <h2 id="gallery-heading" className="text-lg font-semibold text-vivugo-neutral-900">Thư viện ảnh lưu trú</h2>
                <p className="mt-1 max-w-2xl text-sm text-vivugo-neutral-500">Ảnh được tải trực tiếp lên Cloudinary bằng ticket ký bởi backend, sau đó chờ Admin duyệt. Không có ảnh thật thì listing chưa đạt readiness.</p>
              </div>
              <label className="btn-primary cursor-pointer text-sm">
                Thêm ảnh
                <input className="sr-only" type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={(event) => { if (event.target.files) void uploadFiles(event.target.files); event.currentTarget.value = ''; }} />
              </label>
            </div>
            {galleryError && <div role="alert" className="mt-4 rounded-lg border border-vivugo-red-100 bg-vivugo-red-50 px-4 py-3 text-sm text-vivugo-red-700"><p>{galleryError}</p><button type="button" className="btn-secondary mt-2 text-xs" onClick={() => void loadGallery(activeId)}>Thử lại</button></div>}
            {uploads.length > 0 && <div className="mt-4 space-y-2">{uploads.map((item) => <div key={item.id} className="rounded-lg border border-vivugo-sky-200 bg-vivugo-sky-50 p-3 text-sm"><div className="flex justify-between gap-3"><span className="truncate text-vivugo-neutral-700">{item.file.name}</span><span className="text-vivugo-sky-700">{item.error || `${item.progress?.percent ?? 0}%`}</span></div><div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white"><div className="h-full bg-vivugo-sky-500 transition-[width]" style={{ width: `${item.progress?.percent ?? 0}%` }} /></div></div>)}</div>}
            {galleryLoading ? <p role="status" className="mt-5 text-sm text-vivugo-neutral-500">Đang tải gallery…</p> : gallery.length === 0 ? <div className="mt-5 rounded-xl border border-dashed border-vivugo-neutral-300 p-8 text-center"><p className="font-medium text-vivugo-neutral-800">Chưa có ảnh đã xác nhận</p><p className="mt-1 text-sm text-vivugo-neutral-500">Thêm ảnh thật của lưu trú để bắt đầu quy trình duyệt.</p></div> : <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{gallery.map((asset, index) => <article key={asset.id} className="overflow-hidden rounded-xl border border-vivugo-neutral-200 bg-white"><div className="aspect-[4/3] bg-vivugo-neutral-100"> <img src={asset.url} alt={`${readiness.listingId} — ảnh ${index + 1}`} className="h-full w-full object-cover" /></div><div className="space-y-2 p-3"><div className="flex items-center justify-between gap-2"><span className={`rounded-full px-2 py-1 text-[11px] font-semibold ${asset.moderationState === 'APPROVED' || asset.moderationState === 'NONE' ? 'bg-vivugo-mint-50 text-vivugo-mint-700' : asset.moderationState === 'REJECTED' ? 'bg-vivugo-red-50 text-vivugo-red-700' : 'bg-vivugo-amber-50 text-vivugo-amber-700'}`}>{STATUS_LABEL[asset.moderationState]}</span>{asset.isCover && <span className="text-xs font-semibold text-vivugo-teal-700">Ảnh bìa</span>}</div>{asset.rejectionReason && <p className="text-xs text-vivugo-red-700">{asset.rejectionReason}</p>}<div className="flex flex-wrap gap-2"><button type="button" className="btn-secondary text-xs" onClick={() => void setCover(asset.id)} disabled={asset.isCover}>Chọn bìa</button><button type="button" className="btn-secondary text-xs" onClick={() => void moveMedia(asset.id, -1)} disabled={index === 0}>Lên</button><button type="button" className="btn-secondary text-xs" onClick={() => void moveMedia(asset.id, 1)} disabled={index === gallery.length - 1}>Xuống</button><button type="button" className="text-xs font-semibold text-vivugo-red-700 hover:underline" onClick={() => void archiveMedia(asset.id)}>Lưu trữ</button></div></div></article>)}</div>}
          </section>

          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
            <section className="card p-5 sm:p-6" aria-labelledby="checklist-heading">
              <div className="flex items-center justify-between">
                <h2 id="checklist-heading" className="font-semibold text-vivugo-neutral-900">
                  Readiness checklist
                </h2>
                <span className="text-xs text-vivugo-neutral-400">Backend computed</span>
              </div>
              <div className="mt-5 space-y-3">
                {RULE_ORDER.map((key) => {
                  const done = !failedKeys.has(key);
                  const failure = readiness.failedRules.find((rule) => rule.key === key);
                  return (
                    <div
                      key={key}
                      className={`flex items-start gap-3 rounded-xl border p-4 ${
                        done
                          ? 'border-vivugo-mint-200 bg-vivugo-mint-50/50'
                          : 'border-vivugo-amber-200 bg-vivugo-amber-50/50'
                      }`}
                    >
                      <div
                        className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white ${
                          done ? 'bg-vivugo-mint-500' : 'bg-vivugo-amber-500'
                        }`}
                      >
                        {done ? '✓' : '!'}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="font-medium text-vivugo-neutral-800">{RULE_LABELS[key]}</p>
                        <p className="mt-1 text-sm text-vivugo-neutral-500">
                          {done ? 'Đã đạt.' : (failure?.message ?? 'Cần hoàn thiện.')}
                        </p>
                      </div>
                      {key === 'POLICY' && !done && (
                        <button
                          type="button"
                          onClick={() => {
                            setPolicyOpen(true);
                            setError('');
                          }}
                          className="btn-secondary shrink-0 text-xs"
                        >
                          Thiết lập
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              {policyOpen && (
                <div className="mt-5 rounded-xl border border-vivugo-neutral-200 p-4">
                  <h3 className="font-semibold text-vivugo-neutral-900">Thêm chính sách trẻ em</h3>
                  <label className="mt-3 block text-sm font-medium text-vivugo-neutral-700">
                    Tiêu đề
                    <input
                      className="input-field mt-2"
                      value={policyTitle}
                      onChange={(event) => setPolicyTitle(event.target.value)}
                    />
                  </label>
                  <label className="mt-3 block text-sm font-medium text-vivugo-neutral-700">
                    Mô tả
                    <textarea
                      rows={3}
                      className="input-field mt-2 resize-none"
                      value={policyDescription}
                      onChange={(event) => setPolicyDescription(event.target.value)}
                    />
                  </label>
                  <div className="mt-4 flex gap-3">
                    <button
                      type="button"
                      className="btn-primary"
                      disabled={busy}
                      onClick={() => void createPolicy()}
                    >
                      {busy ? 'Đang lưu…' : 'Lưu chính sách'}
                    </button>
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => setPolicyOpen(false)}
                    >
                      Huỷ
                    </button>
                  </div>
                </div>
              )}
            </section>

            <aside className="space-y-6">
              <div className="card p-5" aria-labelledby="rooms-heading">
                <h2 id="rooms-heading" className="font-semibold text-vivugo-neutral-900">
                  Loại phòng
                </h2>
                {rooms.length === 0 ? (
                  <p className="mt-4 rounded-lg bg-vivugo-amber-50 p-3 text-sm text-vivugo-amber-700">
                    Chưa có loại phòng nào. Backend yêu cầu ít nhất một phòng để đạt readiness.
                  </p>
                ) : (
                  <ul className="mt-4 space-y-2">
                    {rooms.map((room) => (
                      <li
                        key={room.id}
                        className="rounded-lg border border-vivugo-neutral-200 p-3 text-sm"
                      >
                        <p className="font-medium text-vivugo-neutral-800">{room.name}</p>
                        <p className="mt-1 text-xs text-vivugo-neutral-500">
                          Tối đa {room.maxOccupancy} khách · {room.totalUnits} phòng
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="rounded-xl border border-vivugo-sky-200 bg-vivugo-sky-50 p-5">
                <p className="text-sm font-semibold text-vivugo-sky-800">Quy tắc an toàn</p>
                <p className="mt-2 text-sm leading-6 text-vivugo-sky-700">
                  Approved partner chưa đồng nghĩa với bookable. Listing chỉ nhận booking sau khi
                  verification, profile, phòng, giá, inventory và policy đều đạt.
                </p>
              </div>
            </aside>
          </div>
        </>
      ) : null}
    </div>
  );
}
