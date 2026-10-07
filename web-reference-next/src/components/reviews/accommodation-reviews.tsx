'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { apiClient } from '@/lib/api-client';
import { formatRelativeTime } from '@/lib/utils';
import { StarRating } from './star-rating';

type ReviewAuthor = { id: string; displayName: string | null; avatarUrl: string | null };

type Review = {
  id: string;
  rating: number;
  title: string | null;
  body: string | null;
  status: string;
  isVerifiedStay: boolean;
  author: ReviewAuthor;
  createdAt: string;
};

type ReviewListResult = {
  data: Review[];
  summary: { avg: number; count: number };
};

/** Stable, non-fabricated handle derived from the author id. */
function handleLabel(author: ReviewAuthor) {
  return author.displayName?.trim() || `@${author.id.slice(0, 8)}`;
}

/**
 * Public review list for one accommodation (`GET /v1/accommodations/:id/reviews`).
 * Only reviews the backend has published are returned, so nothing here needs client-side filtering.
 */
export default function AccommodationReviews({ accommodationId }: { accommodationId: string }) {
  const [result, setResult] = useState<ReviewListResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await apiClient.get<{ data: ReviewListResult }>(
        `/accommodations/${encodeURIComponent(accommodationId)}/reviews`,
        { skipAuth: true, params: { limit: '20' } }
      );
      setResult(response.data);
    } catch {
      setError('Không thể tải đánh giá từ backend local.');
    } finally {
      setLoading(false);
    }
  }, [accommodationId]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <section className="mt-4" aria-label="Đánh giá từ khách đã ở">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-vivugo-neutral-500">
          {result && result.summary.count > 0 ? (
            <>
              <StarRating value={result.summary.avg} className="mr-2 align-middle" />
              từ {result.summary.count} đánh giá đã công khai
            </>
          ) : (
            'Đánh giá chỉ hiển thị sau khi được VivuGo kiểm duyệt.'
          )}
        </p>
        <Link href="/reviews" className="btn-secondary px-4 py-2 text-sm">
          Viết đánh giá
        </Link>
      </div>

      {error && (
        <div
          className="mt-4 rounded-lg bg-vivugo-red-50 p-3 text-sm text-vivugo-red-700"
          role="alert"
        >
          <p>{error}</p>
          <button type="button" className="btn-secondary mt-3 px-4 py-2 text-sm" onClick={load}>
            Thử lại
          </button>
        </div>
      )}

      {loading ? (
        <p className="mt-4 text-sm text-vivugo-neutral-500" role="status">
          Đang tải đánh giá…
        </p>
      ) : error ? null : result && result.data.length > 0 ? (
        <ul className="mt-4 space-y-3">
          {result.data.map((review) => (
            <li key={review.id} className="rounded-xl bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-vivugo-neutral-900">
                    {handleLabel(review.author)}
                  </span>
                  {review.isVerifiedStay && <span className="badge badge-success">Đã ở thực tế</span>}
                </div>
                <StarRating value={review.rating} />
              </div>
              {review.title && (
                <h3 className="mt-2 text-sm font-semibold text-vivugo-neutral-900">
                  {review.title}
                </h3>
              )}
              {review.body && (
                <p className="mt-1 whitespace-pre-line text-sm leading-6 text-vivugo-neutral-700">
                  {review.body}
                </p>
              )}
              <p className="mt-2 text-xs text-vivugo-neutral-500">
                {formatRelativeTime(review.createdAt)}
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 rounded-xl border border-dashed border-vivugo-neutral-300 p-5 text-sm text-vivugo-neutral-500">
          Chưa có đánh giá nào được công khai cho nơi lưu trú này.
        </p>
      )}
    </section>
  );
}
