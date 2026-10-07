'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { ApiError, apiClient, isAuthRequiredError } from '@/lib/api-client';
import { StarRating, StarRatingInput } from '@/components/reviews/star-rating';

type Review = {
  id: string;
  rating: number;
  title: string | null;
  body: string | null;
  status: string;
  isVerifiedStay: boolean;
};

type Eligibility = {
  bookingId: string;
  bookingCode: string;
  accommodationId: string | null;
  accommodationName: string | null;
  checkOutDate: string;
  completedAt: string | null;
  canReview: boolean;
  reason?: 'ALREADY_REVIEWED' | 'OWN_PROPERTY';
  existingReview: Review | null;
};

const statusLabels: Record<string, string> = {
  PENDING: 'Chờ kiểm duyệt',
  PUBLISHED: 'Đã công khai',
  HIDDEN: 'Đã ẩn',
  REMOVED: 'Đã gỡ',
};

const statusTones: Record<string, string> = {
  PENDING: 'bg-vivugo-amber-50 text-vivugo-amber-700',
  PUBLISHED: 'bg-vivugo-mint-50 text-vivugo-mint-700',
  HIDDEN: 'bg-vivugo-neutral-100 text-vivugo-neutral-700',
  REMOVED: 'bg-vivugo-red-50 text-vivugo-red-700',
};

const reasonLabels: Record<string, string> = {
  ALREADY_REVIEWED: 'Bạn đã đánh giá chuyến này.',
  OWN_PROPERTY: 'Bạn là đối tác của nơi lưu trú này nên không thể tự đánh giá.',
};

const MAX_TITLE = 120;
const MAX_BODY = 4000;

/**
 * Review & rating flow (API_CONTRACT §2.3).
 *
 * Eligibility is server-decided: only stays with a `COMPLETED` booking that the caller has not
 * already reviewed (and does not own as a partner) can be submitted. New and edited reviews enter
 * the moderation queue, which the UI states explicitly.
 */
export default function ReviewsPage() {
  const [items, setItems] = useState<Eligibility[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [authRequired, setAuthRequired] = useState(false);

  const [active, setActive] = useState<Eligibility | null>(null);
  const [editing, setEditing] = useState<Review | null>(null);
  const [rating, setRating] = useState(5);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await apiClient.get<{ data: Eligibility[] }>('/me/reviews/eligibility');
      setItems(response.data);
      setAuthRequired(false);
    } catch (caught) {
      setAuthRequired(isAuthRequiredError(caught));
      setError(
        isAuthRequiredError(caught)
          ? 'Hãy đăng nhập để xem các chuyến đi có thể đánh giá.'
          : 'Không thể tải danh sách đánh giá từ backend local.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function resetForm() {
    setActive(null);
    setEditing(null);
    setRating(5);
    setTitle('');
    setBody('');
    setFormError('');
  }

  function openCreate(item: Eligibility) {
    setNotice('');
    setError('');
    setActive(item);
    setEditing(null);
    setRating(5);
    setTitle('');
    setBody('');
    setFormError('');
  }

  function openEdit(item: Eligibility) {
    if (!item.existingReview) return;
    setNotice('');
    setError('');
    setActive(item);
    setEditing(item.existingReview);
    setRating(item.existingReview.rating);
    setTitle(item.existingReview.title ?? '');
    setBody(item.existingReview.body ?? '');
    setFormError('');
  }

  async function submit() {
    if (!active) return;
    if (title.trim().length > MAX_TITLE) {
      setFormError(`Tiêu đề tối đa ${MAX_TITLE} ký tự.`);
      return;
    }
    if (body.trim().length > MAX_BODY) {
      setFormError(`Nội dung tối đa ${MAX_BODY} ký tự.`);
      return;
    }

    setSubmitting(true);
    setFormError('');
    setNotice('');
    try {
      const payload = { rating, title: title.trim(), body: body.trim() };
      if (editing) {
        await apiClient.patch(`/reviews/${editing.id}`, payload);
        setNotice('Đã cập nhật đánh giá. Nội dung sẽ được kiểm duyệt lại trước khi công khai.');
      } else {
        await apiClient.post('/reviews', { booking_id: active.bookingId, ...payload });
        setNotice('Đã gửi đánh giá. VivuGo sẽ kiểm duyệt trước khi công khai.');
      }
      resetForm();
      await load();
    } catch (caught) {
      if (isAuthRequiredError(caught)) {
        setAuthRequired(true);
        setFormError('Hãy đăng nhập để gửi đánh giá.');
      } else {
        setFormError(caught instanceof ApiError ? caught.message : 'Không thể gửi đánh giá.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="section-container max-w-5xl py-10">
      <header>
        <p className="text-sm font-semibold uppercase tracking-[0.15em] text-vivugo-teal-700">
          ĐÁNH GIÁ
        </p>
        <h1 className="mt-2 text-3xl font-bold text-vivugo-neutral-900">Đánh giá chuyến đi của bạn</h1>
        <p className="mt-2 max-w-2xl text-vivugo-neutral-500">
          Chỉ những booking đã hoàn thành mới có thể đánh giá. Đánh giá mới và nội dung chỉnh sửa đều
          được VivuGo kiểm duyệt trước khi hiển thị công khai.
        </p>
      </header>

      {notice && (
        <p role="status" className="mt-6 rounded-xl bg-vivugo-mint-50 p-4 text-sm text-vivugo-mint-700">
          {notice}
        </p>
      )}
      {error && (
        <div role="alert" className="mt-6 rounded-xl bg-vivugo-red-50 p-4 text-sm text-vivugo-red-700">
          <p>{error}</p>
          <div className="mt-3 flex flex-wrap gap-3">
            <button type="button" className="btn-secondary px-4 py-2 text-sm" onClick={load}>
              Thử lại
            </button>
            {authRequired && (
              <Link href="/auth/login" className="btn-primary px-4 py-2 text-sm">
                Đăng nhập
              </Link>
            )}
          </div>
        </div>
      )}

      {active && (
        <section
          className="card mt-6 p-6"
          aria-labelledby="review-form-title"
          aria-live="polite"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 id="review-form-title" className="text-xl font-semibold text-vivugo-neutral-900">
                {editing ? 'Chỉnh sửa đánh giá' : 'Viết đánh giá'}
              </h2>
              <p className="mt-1 text-sm text-vivugo-neutral-500">
                {active.accommodationName ?? 'Nơi lưu trú'} · {active.bookingCode} · trả phòng{' '}
                {active.checkOutDate}
              </p>
            </div>
            <button type="button" className="btn-ghost px-3 text-sm" onClick={resetForm}>
              Đóng
            </button>
          </div>

          <div className="mt-5">
            <span className="block text-sm font-semibold text-vivugo-neutral-700">Điểm đánh giá</span>
            <div className="mt-2">
              <StarRatingInput value={rating} onChange={setRating} disabled={submitting} />
            </div>
          </div>

          <div className="mt-5">
            <label htmlFor="review-title" className="block text-sm font-semibold text-vivugo-neutral-700">
              Tiêu đề (tùy chọn)
            </label>
            <input
              id="review-title"
              type="text"
              value={title}
              maxLength={MAX_TITLE}
              disabled={submitting}
              onChange={(event) => setTitle(event.target.value)}
              className="input-field mt-2"
              placeholder="Ví dụ: Phòng sạch, gần biển"
            />
          </div>

          <div className="mt-5">
            <label htmlFor="review-body" className="block text-sm font-semibold text-vivugo-neutral-700">
              Nội dung
            </label>
            <textarea
              id="review-body"
              value={body}
              maxLength={MAX_BODY}
              disabled={submitting}
              onChange={(event) => setBody(event.target.value)}
              className="input-field mt-2 min-h-32 resize-y"
              placeholder="Chia sẻ trải nghiệm thực tế của bạn để người đi sau tham khảo."
            />
            <p className="mt-1 text-xs text-vivugo-neutral-500">
              {body.trim().length}/{MAX_BODY} ký tự
            </p>
          </div>

          {formError && (
            <p role="alert" className="mt-4 rounded-lg bg-vivugo-red-50 p-3 text-sm text-vivugo-red-700">
              {formError}{' '}
              {authRequired && (
                <Link href="/auth/login" className="font-semibold underline">
                  Đăng nhập
                </Link>
              )}
            </p>
          )}

          <div className="mt-5 flex justify-end gap-3">
            <button type="button" className="btn-secondary" disabled={submitting} onClick={resetForm}>
              Hủy
            </button>
            <button type="button" className="btn-primary" disabled={submitting} onClick={submit}>
              {submitting ? 'Đang gửi…' : editing ? 'Lưu thay đổi' : 'Gửi đánh giá'}
            </button>
          </div>
        </section>
      )}

      {loading ? (
        <p className="mt-8 text-sm text-vivugo-neutral-500" role="status">
          Đang tải danh sách chuyến đi…
        </p>
      ) : !error && items.length === 0 ? (
        <section className="card mt-8 p-8 text-center">
          <h2 className="text-xl font-semibold">Chưa có chuyến đi nào đã hoàn thành</h2>
          <p className="mt-2 text-sm text-vivugo-neutral-500">
            Đánh giá sẽ mở sau khi booking của bạn được xác nhận hoàn thành.
          </p>
          <Link href="/bookings" className="btn-primary mt-5">
            Xem booking của tôi
          </Link>
        </section>
      ) : (
        <section className="mt-8 space-y-5" aria-label="Chuyến đi có thể đánh giá">
          {items.map((item) => {
            const existing = item.existingReview;
            const editable = Boolean(existing && existing.status !== 'REMOVED');
            return (
              <article key={item.bookingId} className="card p-6">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <p className="text-xs font-semibold text-vivugo-neutral-500">{item.bookingCode}</p>
                    <h2 className="mt-1 text-xl font-semibold">
                      {item.accommodationName ?? 'Nơi lưu trú'}
                    </h2>
                    <p className="mt-1 text-sm text-vivugo-neutral-500">
                      Trả phòng {item.checkOutDate}
                      {item.completedAt
                        ? ` · hoàn thành ${new Date(item.completedAt).toLocaleDateString('vi-VN')}`
                        : ''}
                    </p>
                  </div>
                  {existing ? (
                    <div className="flex flex-col items-start gap-2 sm:items-end">
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-semibold ${
                          statusTones[existing.status] ?? 'bg-vivugo-neutral-100 text-vivugo-neutral-700'
                        }`}
                      >
                        {statusLabels[existing.status] ?? existing.status}
                      </span>
                      <StarRating value={existing.rating} />
                    </div>
                  ) : (
                    <span className="w-fit rounded-full bg-vivugo-sky-50 px-3 py-1 text-xs font-semibold text-vivugo-sky-700">
                      Có thể đánh giá
                    </span>
                  )}
                </div>

                {existing && (existing.title || existing.body) && (
                  <div className="mt-4 rounded-xl bg-vivugo-neutral-50 p-4">
                    {existing.title && (
                      <p className="text-sm font-semibold text-vivugo-neutral-900">{existing.title}</p>
                    )}
                    {existing.body && (
                      <p className="mt-1 whitespace-pre-line text-sm leading-6 text-vivugo-neutral-700">
                        {existing.body}
                      </p>
                    )}
                  </div>
                )}

                {!existing && item.reason && (
                  <p className="mt-4 rounded-lg bg-vivugo-amber-50 p-3 text-sm text-vivugo-amber-700">
                    {reasonLabels[item.reason] ?? 'Chuyến đi này không thể đánh giá.'}
                  </p>
                )}

                <div className="mt-5 flex flex-wrap justify-end gap-3 border-t border-vivugo-neutral-200 pt-4">
                  {item.canReview && (
                    <button
                      type="button"
                      className="btn-primary px-4 py-2 text-sm"
                      onClick={() => openCreate(item)}
                    >
                      Viết đánh giá
                    </button>
                  )}
                  {editable && (
                    <button
                      type="button"
                      className="btn-secondary px-4 py-2 text-sm"
                      onClick={() => openEdit(item)}
                    >
                      Sửa đánh giá
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </section>
      )}
    </main>
  );
}
