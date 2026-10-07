'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ApiError, apiClient, isAuthRequiredError } from '@/lib/api-client';

type TripItem = {
  id: string;
  kind: string;
  title: string;
  date: string;
  startTime?: string;
  note?: string;
  source: string;
};

type Trip = {
  id: string;
  ownerId: string;
  title: string;
  destination: string;
  status: string;
  visibility: string;
  moderation: string;
  items: TripItem[];
  createdAt: string;
  updatedAt: string;
};

type CommunityEntry = {
  trip: Trip;
  likeCount: number;
  commentCount: number;
  followerCount: number;
  viewerLiked: boolean;
  viewerFollowing: boolean;
  averageRating?: number;
};

type CommunityComment = {
  id: string;
  tripId: string;
  authorId: string;
  body: string;
  createdAt: string;
  hidden: boolean;
};

function PinIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4 fill-none stroke-current stroke-2">
      <path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z" />
      <circle cx="12" cy="10" r="2.5" />
    </svg>
  );
}
function HeartIcon({ filled }: { filled: boolean }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className={`h-5 w-5 ${filled ? 'fill-current' : 'fill-none'} stroke-current stroke-2`}
    >
      <path d="M20.8 8.7c0 5.5-8.8 10.3-8.8 10.3S3.2 14.2 3.2 8.7A4.7 4.7 0 0 1 12 6.2a4.7 4.7 0 0 1 8.8 2.5Z" />
    </svg>
  );
}
function StarIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4 fill-current">
      <path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9L12 3Z" />
    </svg>
  );
}

/** Stable, non-fabricated handle derived from the trip owner id. */
function handleLabel(ownerId: string) {
  return `@${ownerId.slice(0, 8)}`;
}

function dateRange(items: TripItem[]) {
  const dates = items
    .map((item) => item.date)
    .filter(Boolean)
    .sort();
  if (dates.length === 0) return 'Chưa chọn ngày';
  return dates[0] === dates.at(-1) ? dates[0] : `${dates[0]} → ${dates.at(-1)}`;
}

export default function CommunityPage() {
  const [entries, setEntries] = useState<CommunityEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [authRequired, setAuthRequired] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [detail, setDetail] = useState<CommunityEntry | null>(null);
  const [detailComments, setDetailComments] = useState<CommunityComment[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');
  const [detailNotice, setDetailNotice] = useState('');
  const [commentDraft, setCommentDraft] = useState('');

  const [reporting, setReporting] = useState<CommunityEntry | null>(null);
  const [reportReason, setReportReason] = useState('');
  const [reportBusy, setReportBusy] = useState(false);
  const [reportError, setReportError] = useState('');

  const loadFeed = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await apiClient.get<{ data: CommunityEntry[] }>('/community/feed');
      setEntries(response.data);
    } catch {
      setError('Không thể tải cộng đồng. Hãy kiểm tra backend local và thử lại.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadFeed();
  }, [loadFeed]);

  /** Replace one entry everywhere it is rendered (feed + open detail). */
  const applyEntry = useCallback((updated: CommunityEntry) => {
    setEntries((current) => current.map((entry) => (entry.trip.id === updated.trip.id ? updated : entry)));
    setDetail((current) => (current && current.trip.id === updated.trip.id ? updated : current));
  }, []);

  function handleActionError(caught: unknown, fallback: string) {
    if (isAuthRequiredError(caught)) {
      setAuthRequired(true);
      setNotice('Hãy đăng nhập để tương tác với cộng đồng.');
      return;
    }
    setError(caught instanceof ApiError ? caught.message : fallback);
  }

  /** Errors raised from inside the detail dialog must render inside it, not behind it. */
  function handleDetailError(caught: unknown, fallback: string) {
    if (isAuthRequiredError(caught)) {
      setAuthRequired(true);
      setDetailError('Hãy đăng nhập để tương tác với cộng đồng.');
      return;
    }
    setDetailError(caught instanceof ApiError ? caught.message : fallback);
  }

  async function toggleLike(entry: CommunityEntry) {
    setNotice('');
    setError('');
    setAuthRequired(false);
    setBusyId(entry.trip.id);
    try {
      const response = await apiClient.post<{ data: CommunityEntry }>(
        `/community/${entry.trip.id}/like`
      );
      applyEntry(response.data);
    } catch (caught) {
      handleActionError(caught, 'Không thể cập nhật lượt thích.');
    } finally {
      setBusyId(null);
    }
  }

  async function toggleFollow(entry: CommunityEntry) {
    setNotice('');
    setError('');
    setAuthRequired(false);
    setBusyId(entry.trip.id);
    try {
      const response = await apiClient.post<{ data: CommunityEntry }>(
        `/community/${entry.trip.id}/follow`
      );
      applyEntry(response.data);
    } catch (caught) {
      handleActionError(caught, 'Không thể cập nhật theo dõi.');
    } finally {
      setBusyId(null);
    }
  }

  async function rate(entry: CommunityEntry, score: number) {
    setDetailError('');
    setDetailNotice('');
    setAuthRequired(false);
    setBusyId(entry.trip.id);
    try {
      const response = await apiClient.post<{ data: CommunityEntry }>(
        `/community/${entry.trip.id}/rate`,
        { score }
      );
      applyEntry(response.data);
      setDetailNotice(`Đã gửi đánh giá ${score}/5 cho hành trình.`);
    } catch (caught) {
      handleDetailError(caught, 'Không thể gửi đánh giá.');
    } finally {
      setBusyId(null);
    }
  }

  async function openDetail(entry: CommunityEntry) {
    setDetail(entry);
    setDetailComments([]);
    setDetailError('');
    setDetailNotice('');
    setAuthRequired(false);
    setCommentDraft('');
    setDetailLoading(true);
    try {
      const [detailResponse, commentsResponse] = await Promise.all([
        apiClient.get<{ data: CommunityEntry }>(`/community/${entry.trip.id}`),
        apiClient.get<{ data: CommunityComment[] }>(`/community/${entry.trip.id}/comments`),
      ]);
      applyEntry(detailResponse.data);
      setDetailComments(commentsResponse.data);
    } catch {
      setDetailError('Không thể tải chi tiết hành trình.');
    } finally {
      setDetailLoading(false);
    }
  }

  async function submitComment() {
    if (!detail) return;
    const body = commentDraft.trim();
    if (!body) {
      setDetailError('Nội dung bình luận không được để trống.');
      return;
    }
    setDetailError('');
    setDetailNotice('');
    setAuthRequired(false);
    setBusyId(detail.trip.id);
    try {
      const response = await apiClient.post<{ data: CommunityComment }>(
        `/community/${detail.trip.id}/comments`,
        { body }
      );
      setDetailComments((current) => [...current, response.data]);
      applyEntry({ ...detail, commentCount: detail.commentCount + 1 });
      setCommentDraft('');
      setDetailNotice('Bình luận đã được gửi.');
    } catch (caught) {
      handleDetailError(caught, 'Không thể gửi bình luận.');
    } finally {
      setBusyId(null);
    }
  }

  function openReport(entry: CommunityEntry) {
    setReporting(entry);
    setReportReason('');
    setReportError('');
    setNotice('');
    setError('');
    setAuthRequired(false);
  }

  async function submitReport() {
    if (!reporting) return;
    const reason = reportReason.trim();
    if (reason.length < 10) {
      setReportError('Vui lòng nhập ít nhất 10 ký tự để báo cáo có thể được xử lý.');
      return;
    }
    setReportBusy(true);
    setReportError('');
    setAuthRequired(false);
    try {
      await apiClient.post('/community/reports', {
        target: 'TRIP',
        targetId: reporting.trip.id,
        reason,
      });
      setNotice('Báo cáo đã được ghi nhận. Cảm ơn bạn đã giúp cộng đồng an toàn hơn.');
      setReporting(null);
      setReportReason('');
    } catch (caught) {
      if (isAuthRequiredError(caught)) {
        setAuthRequired(true);
        setReportError('Hãy đăng nhập để gửi báo cáo.');
      } else {
        setReportError(caught instanceof ApiError ? caught.message : 'Không thể gửi báo cáo.');
      }
    } finally {
      setReportBusy(false);
    }
  }

  const detailDays = useMemo(() => {
    if (!detail) return [];
    const byDate = new Map<string, TripItem[]>();
    for (const item of detail.trip.items) {
      const key = item.date || 'Chưa xếp ngày';
      const existing = byDate.get(key);
      if (existing) existing.push(item);
      else byDate.set(key, [item]);
    }
    return [...byDate.entries()];
  }, [detail]);

  return (
    <main className="section-container py-10 sm:py-14">
      <header className="relative overflow-hidden rounded-2xl bg-vivugo-teal-700 px-6 py-9 text-white shadow-vivugo-md sm:px-10 sm:py-12">
        <div className="relative z-10 max-w-2xl">
          <p className="text-sm font-semibold tracking-[0.18em] text-vivugo-teal-100">VIVUGO COMMUNITY</p>
          <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-5xl">Đi đâu cũng có người đi trước.</h1>
          <p className="mt-4 max-w-xl text-base leading-7 text-vivugo-teal-100 sm:text-lg">Khám phá những lịch trình đã được cộng đồng chia sẻ, rồi biến hành trình phù hợp thành chuyến đi của riêng bạn.</p>
          <div className="mt-7 flex flex-wrap gap-3"><Link href="/planner" className="rounded-lg bg-white px-5 py-3 text-sm font-semibold text-vivugo-teal-700 transition hover:bg-vivugo-teal-50">Tạo chuyến đi của tôi</Link><a href="#feed" className="rounded-lg border border-vivugo-teal-300 px-5 py-3 text-sm font-semibold text-white transition hover:bg-vivugo-teal-600">Xem hành trình</a></div>
        </div>
        <div aria-hidden="true" className="absolute -right-16 -top-20 h-64 w-64 rounded-full border-[32px] border-vivugo-teal-500/40" />
        <div aria-hidden="true" className="absolute -bottom-24 right-24 h-44 w-44 rounded-full bg-vivugo-purple-500/40" />
      </header>

      <section id="feed" className="mt-10" aria-labelledby="feed-title">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm font-semibold text-vivugo-purple-600">ĐÃ ĐƯỢC DUYỆT</p>
            <h2 id="feed-title" className="mt-1 text-2xl font-bold text-vivugo-neutral-900">Hành trình đáng lưu</h2>
          </div>
          <p className="text-sm text-vivugo-neutral-500">Chia sẻ công khai sẽ qua bước kiểm duyệt trước khi xuất hiện.</p>
        </div>

        {notice && (
          <p className="mt-4 rounded-lg bg-vivugo-teal-50 p-3 text-sm text-vivugo-teal-800" role="status">
            {notice}{' '}
            {authRequired && (
              <Link href="/auth/login" className="font-semibold underline">
                Đăng nhập
              </Link>
            )}
          </p>
        )}
        {error && (
          <div className="mt-4 rounded-lg bg-vivugo-red-50 p-3 text-sm text-vivugo-red-700" role="alert">
            <p>{error}</p>
            <button type="button" className="btn-secondary mt-3 text-sm" onClick={loadFeed}>
              Thử lại
            </button>
          </div>
        )}

        {loading ? (
          <p className="mt-8 text-sm text-vivugo-neutral-500" role="status">
            Đang tải hành trình cộng đồng…
          </p>
        ) : entries.length === 0 ? (
          <div className="card mt-8 p-8 text-center">
            <h3 className="text-xl font-semibold">Chưa có hành trình công khai</h3>
            <p className="mt-2 text-sm text-vivugo-neutral-500">
              Các chuyến đi được chia sẻ sẽ xuất hiện sau khi vượt qua bước kiểm duyệt.
            </p>
            <Link href="/planner" className="btn-primary mt-5">
              Tạo hành trình đầu tiên
            </Link>
          </div>
        ) : (
          <div className="mt-6 grid gap-5 lg:grid-cols-3">
            {entries.map((entry) => {
              const busy = busyId === entry.trip.id;
              return (
                <article key={entry.trip.id} className="card flex flex-col p-5">
                  <div className={`flex h-36 items-end rounded-xl p-4 ${entry.viewerLiked ? 'bg-vivugo-purple-100' : 'bg-vivugo-sky-100'}`}>
                    <div>
                      <span className="badge badge-info bg-white/80">
                        <PinIcon />
                        {entry.trip.destination}
                      </span>
                      <h3 className="mt-2 text-xl font-bold text-vivugo-neutral-900">{entry.trip.title}</h3>
                    </div>
                  </div>
                  <div className="mt-4 flex items-center justify-between text-sm">
                    <div>
                      <p className="font-semibold text-vivugo-neutral-900">{handleLabel(entry.trip.ownerId)}</p>
                      <p className="text-vivugo-neutral-500">
                        {dateRange(entry.trip.items)} · {entry.trip.items.length} điểm
                      </p>
                    </div>
                    <div className="flex items-center gap-1 text-vivugo-gold-700">
                      <StarIcon />
                      <span className="font-semibold">{entry.averageRating ?? 'Mới'}</span>
                    </div>
                  </div>
                  <div className="mt-5 flex items-center gap-2 border-t border-vivugo-neutral-200 pt-4">
                    <button
                      type="button"
                      aria-pressed={entry.viewerLiked}
                      aria-label={`Thích hành trình (${entry.likeCount} lượt thích)`}
                      disabled={busy}
                      onClick={() => toggleLike(entry)}
                      className={`flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg px-3 text-sm font-semibold transition disabled:opacity-60 ${entry.viewerLiked ? 'bg-vivugo-red-50 text-vivugo-red-700' : 'bg-vivugo-neutral-100 text-vivugo-neutral-700 hover:bg-vivugo-red-50 hover:text-vivugo-red-700'}`}
                    >
                      <HeartIcon filled={entry.viewerLiked} />
                      {entry.likeCount}
                    </button>
                    <button
                      type="button"
                      aria-pressed={entry.viewerFollowing}
                      disabled={busy}
                      onClick={() => toggleFollow(entry)}
                      className={`min-h-11 flex-1 rounded-lg px-3 text-sm font-semibold transition disabled:opacity-60 ${entry.viewerFollowing ? 'bg-vivugo-teal-50 text-vivugo-teal-700' : 'bg-vivugo-neutral-100 text-vivugo-neutral-700 hover:bg-vivugo-teal-50 hover:text-vivugo-teal-700'}`}
                    >
                      {entry.viewerFollowing ? 'Đang theo dõi' : 'Theo dõi'}{' '}
                      <span className="font-normal">· {entry.followerCount}</span>
                    </button>
                  </div>
                  <div className="mt-2 flex items-center justify-between">
                    <button type="button" className="btn-ghost px-2 text-sm" onClick={() => openDetail(entry)}>
                      Xem chi tiết
                    </button>
                    <div className="flex items-center gap-2 text-xs text-vivugo-neutral-500">
                      <span>{entry.commentCount} bình luận</span>
                      <button type="button" className="btn-ghost px-2 text-sm" onClick={() => openReport(entry)}>
                        Báo cáo
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {detail && (
        <div
          className="fixed inset-0 z-20 flex items-center justify-center bg-vivugo-neutral-900/40 p-4"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setDetail(null);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="detail-title"
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-vivugo-lg"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-sm font-semibold text-vivugo-teal-700">{detail.trip.destination}</p>
                <h2 id="detail-title" className="mt-1 text-xl font-bold text-vivugo-neutral-900">
                  {detail.trip.title}
                </h2>
                <p className="mt-1 text-sm text-vivugo-neutral-500">
                  {handleLabel(detail.trip.ownerId)} · {dateRange(detail.trip.items)} ·{' '}
                  {detail.trip.items.length} điểm
                </p>
              </div>
              <button type="button" className="btn-ghost px-2" aria-label="Đóng hộp thoại" onClick={() => setDetail(null)}>
                Đóng
              </button>
            </div>

            {detailLoading ? (
              <p className="mt-6 text-sm text-vivugo-neutral-500" role="status">
                Đang tải chi tiết…
              </p>
            ) : (
              <>
                {detailError && (
                  <p className="mt-4 rounded-lg bg-vivugo-red-50 p-3 text-sm text-vivugo-red-700" role="alert">
                    {detailError}{' '}
                    {authRequired && (
                      <Link href="/auth/login" className="font-semibold underline">
                        Đăng nhập
                      </Link>
                    )}
                  </p>
                )}
                {detailNotice && (
                  <p className="mt-4 rounded-lg bg-vivugo-mint-50 p-3 text-sm text-vivugo-mint-700" role="status">
                    {detailNotice}
                  </p>
                )}
                <div className="mt-5 space-y-4">
                  {detailDays.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-vivugo-neutral-300 p-5 text-sm text-vivugo-neutral-500">
                      Hành trình này chưa có điểm nào.
                    </p>
                  ) : (
                    detailDays.map(([date, items]) => (
                      <div key={date}>
                        <h3 className="text-sm font-semibold text-vivugo-neutral-700">{date}</h3>
                        <ul className="mt-2 space-y-2">
                          {items.map((item) => (
                            <li key={item.id} className="rounded-xl border border-vivugo-neutral-200 p-3 text-sm">
                              <p className="font-semibold text-vivugo-neutral-900">{item.title}</p>
                              <p className="mt-1 text-vivugo-neutral-500">
                                {item.startTime ?? '—'} · {item.kind}
                              </p>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))
                  )}
                </div>

                <div className="mt-6 border-t border-vivugo-neutral-200 pt-4">
                  <h3 className="text-sm font-semibold text-vivugo-neutral-700">Đánh giá hành trình</h3>
                  <div className="mt-2 flex items-center gap-2">
                    {[1, 2, 3, 4, 5].map((score) => (
                      <button
                        key={score}
                        type="button"
                        className="rounded-lg bg-vivugo-neutral-100 px-3 py-2 text-sm font-semibold hover:bg-vivugo-gold-50"
                        disabled={busyId === detail.trip.id}
                        onClick={() => rate(detail, score)}
                      >
                        {score}★
                      </button>
                    ))}
                    {detail.averageRating !== undefined && (
                      <span className="ml-2 text-sm text-vivugo-neutral-500">
                        Trung bình {detail.averageRating}/5
                      </span>
                    )}
                  </div>
                </div>

                <div className="mt-6 border-t border-vivugo-neutral-200 pt-4">
                  <h3 className="text-sm font-semibold text-vivugo-neutral-700">
                    Bình luận ({detailComments.length})
                  </h3>
                  {detailComments.length === 0 ? (
                    <p className="mt-2 text-sm text-vivugo-neutral-500">Chưa có bình luận nào.</p>
                  ) : (
                    <ul className="mt-3 space-y-3">
                      {detailComments.map((comment) => (
                        <li key={comment.id} className="rounded-xl bg-vivugo-neutral-50 p-3 text-sm">
                          <p className="text-xs font-semibold text-vivugo-neutral-500">
                            {handleLabel(comment.authorId)}
                          </p>
                          <p className="mt-1 text-vivugo-neutral-800">{comment.body}</p>
                        </li>
                      ))}
                    </ul>
                  )}
                  <label htmlFor="comment-body" className="mt-4 block text-sm font-semibold text-vivugo-neutral-700">
                    Viết bình luận
                  </label>
                  <textarea
                    id="comment-body"
                    value={commentDraft}
                    onChange={(event) => setCommentDraft(event.target.value)}
                    className="input-field mt-2 min-h-20 resize-y"
                    maxLength={2000}
                    placeholder="Chia sẻ cảm nhận hoặc câu hỏi của bạn"
                  />
                  <div className="mt-3 flex justify-end">
                    <button
                      type="button"
                      className="btn-primary text-sm"
                      disabled={busyId === detail.trip.id}
                      onClick={submitComment}
                    >
                      {busyId === detail.trip.id ? 'Đang gửi…' : 'Gửi bình luận'}
                    </button>
                  </div>
                </div>
              </>
            )}
          </section>
        </div>
      )}

      {reporting && (
        <div
          className="fixed inset-0 z-20 flex items-center justify-center bg-vivugo-neutral-900/40 p-4"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setReporting(null);
          }}
        >
          <section role="dialog" aria-modal="true" aria-labelledby="report-title" className="w-full max-w-md rounded-2xl bg-white p-6 shadow-vivugo-lg">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-sm font-semibold text-vivugo-red-700">AN TOÀN CỘNG ĐỒNG</p>
                <h2 id="report-title" className="mt-1 text-xl font-bold text-vivugo-neutral-900">Báo cáo nội dung</h2>
                <p className="mt-1 text-sm text-vivugo-neutral-500">{reporting.trip.title}</p>
              </div>
              <button type="button" className="btn-ghost px-2" aria-label="Đóng hộp thoại" onClick={() => setReporting(null)}>Đóng</button>
            </div>
            <label htmlFor="report-reason" className="mt-5 block text-sm font-semibold text-vivugo-neutral-700">Lý do báo cáo</label>
            <textarea
              id="report-reason"
              value={reportReason}
              onChange={(event) => setReportReason(event.target.value)}
              className="input-field mt-2 min-h-28 resize-y"
              placeholder="Mô tả điều cần được kiểm tra (ít nhất 10 ký tự)"
            />
            <p className="mt-2 text-xs text-vivugo-neutral-500">{reportReason.trim().length}/10 ký tự tối thiểu</p>
            {reportError && (
              <p className="mt-2 rounded-lg bg-vivugo-red-50 p-3 text-sm text-vivugo-red-700" role="alert">
                {reportError}{' '}
                {authRequired && (
                  <Link href="/auth/login" className="font-semibold underline">
                    Đăng nhập
                  </Link>
                )}
              </p>
            )}
            <div className="mt-5 flex justify-end gap-3">
              <button type="button" className="btn-secondary" onClick={() => setReporting(null)}>Hủy</button>
              <button type="button" className="btn-danger" disabled={reportBusy} onClick={submitReport}>
                {reportBusy ? 'Đang gửi…' : 'Gửi báo cáo'}
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
