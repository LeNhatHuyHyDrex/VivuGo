'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, apiClient, isAuthRequiredError } from '@/lib/api-client';
import { Skeleton } from '@/components/ui/admin-ui';

type Tab = 'trips' | 'stays' | 'site';

type TripRow = {
  trip: {
    id: string;
    title: string;
    destination: string;
    travelers?: number;
    moderation: string;
    visibility: string;
    items: Array<{ id: string; title: string; kind: string; date?: string }>;
  };
  ownerName: string | null;
  publishedAt: string | null;
};

type ReviewRow = {
  id: string;
  rating: number;
  title?: string | null;
  body: string | null;
  status: string;
  author: { displayName: string | null };
  accommodationName?: string | null;
  moderationNote?: string | null;
  createdAt: string;
};

function describe(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 401) return 'Phiên Admin đã hết hạn. Hãy đăng nhập lại.';
    if (isAuthRequiredError(error)) return 'Tài khoản Admin chưa có quyền kiểm duyệt mục này.';
    return error.message || 'Có lỗi xảy ra.';
  }
  return 'Có lỗi xảy ra.';
}

const STATUS_LABEL: Record<string, string> = {
  PENDING: 'Chờ duyệt',
  APPROVED: 'Đã duyệt',
  REJECTED: 'Đã từ chối',
  HIDDEN: 'Đã ẩn',
  PUBLISHED: 'Đang hiển thị',
  REMOVED: 'Đã gỡ',
};

const Stars = ({ value }: { value: number }) => {
  const n = Math.max(0, Math.min(5, Math.round(value || 0)));
  return <span className="text-amber-500" aria-label={`${n}/5`}>{'★'.repeat(n)}{'☆'.repeat(5 - n)}</span>;
};

export default function CommunityModerationPage() {
  const [tab, setTab] = useState<Tab>('trips');
  const [tripState, setTripState] = useState('PENDING');
  const [reviewStatus, setReviewStatus] = useState('PENDING');
  const [feedbackStatus, setFeedbackStatus] = useState('PUBLISHED');
  const [trips, setTrips] = useState<TripRow[]>([]);
  const [reviews, setReviews] = useState<ReviewRow[]>([]);
  const [feedback, setFeedback] = useState<ReviewRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const loadSeq = useRef(0);

  useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get('tab');
    if (requested === 'trips' || requested === 'stays' || requested === 'site') {
      setTab(requested);
    } else if (requested === 'reports') {
      setTab('site');
    }
  }, []);

  const load = useCallback(async () => {
    const seq = ++loadSeq.current;
    setLoading(true);
    setError('');
    try {
      if (tab === 'trips') {
        const res = await apiClient.get<{ data: TripRow[] }>('/admin/trips', { params: { state: tripState } });
        if (seq === loadSeq.current) setTrips(res.data);
      } else if (tab === 'stays') {
        const res = await apiClient.get<{ data: ReviewRow[] }>('/admin/reviews', { params: { status: reviewStatus || undefined } });
        if (seq === loadSeq.current) setReviews(res.data);
      } else {
        const res = await apiClient.get<{ data: ReviewRow[] }>('/admin/feedback', { params: { status: feedbackStatus || undefined } });
        if (seq === loadSeq.current) setFeedback(res.data);
      }
    } catch (caught) {
      if (seq === loadSeq.current) setError(describe(caught));
    } finally {
      if (seq === loadSeq.current) setLoading(false);
    }
  }, [tab, tripState, reviewStatus, feedbackStatus]);

  useEffect(() => { void load(); }, [load]);

  async function run(id: string, request: () => Promise<unknown>, done: string) {
    setBusyId(id);
    setError('');
    try {
      await request();
      setNotice(done);
      await load();
    } catch (caught) {
      setError(describe(caught));
    } finally {
      setBusyId('');
    }
  }

  const askNote = (message: string): string | null => {
    const note = window.prompt(message);
    if (note === null) return null;
    if (note.trim().length < 5) {
      setError('Cần ghi lý do (ít nhất 5 ký tự).');
      return null;
    }
    return note.trim();
  };

  const tabButton = (id: Tab, label: string) => (
    <button type="button" className={tab === id ? 'btn-primary text-sm' : 'btn-secondary text-sm'} onClick={() => { setNotice(''); setTab(id); }}>{label}</button>
  );

  return <div className="space-y-6">
    <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-vivugo-teal-700">Cộng đồng</p>
        <h1 className="mt-2 text-2xl font-bold text-vivugo-neutral-900">Duyệt nội dung cộng đồng</h1>
        <p className="mt-1 max-w-2xl text-sm text-vivugo-neutral-500">Chuyến đi do người dùng chia sẻ chỉ hiện trên web sau khi được duyệt. Đánh giá chỗ ở cũng chờ duyệt; phản hồi website hiện ngay và có thể ẩn.</p>
      </div>
      <button type="button" className="btn-secondary text-sm" disabled={loading} onClick={() => void load()}>{loading ? 'Đang tải…' : 'Tải lại'}</button>
    </header>

    <div className="flex flex-wrap gap-2">
      {tabButton('trips', 'Chuyến đi chia sẻ')}
      {tabButton('stays', 'Đánh giá chỗ ở')}
      {tabButton('site', 'Phản hồi website')}
    </div>

    {notice && <div role="status" className="alert alert-ok">{notice}</div>}
    {error && <div role="alert" className="alert alert-error">{error}</div>}

    {tab === 'trips' && <section className="space-y-4">
      <select className="input-field sm:max-w-xs" value={tripState} onChange={(e) => setTripState(e.target.value)}>
        <option value="PENDING">Chờ duyệt</option><option value="APPROVED">Đang hiển thị</option><option value="REJECTED">Đã từ chối</option><option value="HIDDEN">Đã ẩn</option>
      </select>
      {loading && trips.length === 0 && <Skeleton className="h-48" />}
      {trips.length === 0 && !loading && <section className="card p-8 text-center text-sm text-vivugo-neutral-500">Không có chuyến đi nào ở trạng thái này.</section>}
      {trips.map(({ trip, ownerName, publishedAt }) => <article key={trip.id} className="card space-y-3 p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-vivugo-neutral-900">{trip.title}</h2>
            <p className="text-sm text-vivugo-neutral-500">{trip.destination || 'Chưa rõ điểm đến'} · {trip.items.length} mục{trip.travelers ? ` · ${trip.travelers} người` : ''} · bởi {ownerName || 'không rõ'}{publishedAt ? ` · gửi ${new Date(publishedAt).toLocaleString('vi-VN')}` : ''}</p>
          </div>
          <span className="rounded-full bg-vivugo-amber-50 px-2 py-1 text-xs font-semibold text-vivugo-amber-700">{STATUS_LABEL[trip.moderation] ?? trip.moderation}</span>
        </div>
        <ul className="list-disc pl-5 text-sm text-vivugo-neutral-700">
          {trip.items.slice(0, 6).map((item) => <li key={item.id}>{item.date ? `${item.date} · ` : ''}{item.title}</li>)}
          {trip.items.length > 6 && <li>… và {trip.items.length - 6} mục khác</li>}
        </ul>
        <div className="flex flex-wrap gap-2">
          {trip.moderation !== 'APPROVED' && <button type="button" className="btn-primary text-sm" disabled={busyId === trip.id} onClick={() => void run(trip.id, () => apiClient.post(`/admin/trips/${trip.id}/moderate`, { action: 'APPROVE' }), 'Đã duyệt: chuyến đi hiện trên cộng đồng.')}>Duyệt</button>}
          {trip.moderation === 'PENDING' && <button type="button" className="btn-secondary text-sm" disabled={busyId === trip.id} onClick={() => void run(trip.id, () => apiClient.post(`/admin/trips/${trip.id}/moderate`, { action: 'REJECT' }), 'Đã từ chối chuyến đi.')}>Từ chối</button>}
          {trip.moderation === 'APPROVED' && <button type="button" className="btn-secondary text-sm" disabled={busyId === trip.id} onClick={() => void run(trip.id, () => apiClient.post(`/admin/trips/${trip.id}/moderate`, { action: 'HIDE' }), 'Đã ẩn chuyến đi khỏi cộng đồng.')}>Ẩn</button>}
        </div>
      </article>)}
    </section>}

    {tab === 'stays' && <ReviewList
      rows={reviews}
      loading={loading}
      busyId={busyId}
      status={reviewStatus}
      onStatus={setReviewStatus}
      statuses={['PENDING', 'PUBLISHED', 'HIDDEN', 'REMOVED']}
      showAccommodation
      onPublish={(row) => void run(row.id, () => apiClient.post(`/admin/reviews/${row.id}/moderate`, { action: 'PUBLISH' }), 'Đã duyệt đánh giá.')}
      onHide={(row) => { const note = askNote('Lý do ẩn đánh giá:'); if (note) void run(row.id, () => apiClient.post(`/admin/reviews/${row.id}/moderate`, { action: 'HIDE', note }), 'Đã ẩn đánh giá.'); }}
    />}

    {tab === 'site' && <ReviewList
      rows={feedback}
      loading={loading}
      busyId={busyId}
      status={feedbackStatus}
      onStatus={setFeedbackStatus}
      statuses={['PUBLISHED', 'HIDDEN']}
      onPublish={(row) => void run(row.id, () => apiClient.post(`/admin/feedback/${row.id}/moderate`, { action: 'PUBLISH' }), 'Đã hiển thị lại phản hồi.')}
      onHide={(row) => { const note = askNote('Lý do ẩn phản hồi:'); if (note) void run(row.id, () => apiClient.post(`/admin/feedback/${row.id}/moderate`, { action: 'HIDE', note }), 'Đã ẩn phản hồi.'); }}
    />}
  </div>;
}

function ReviewList(props: {
  rows: ReviewRow[];
  loading: boolean;
  busyId: string;
  status: string;
  statuses: string[];
  showAccommodation?: boolean;
  onStatus: (value: string) => void;
  onPublish: (row: ReviewRow) => void;
  onHide: (row: ReviewRow) => void;
}) {
  return <section className="space-y-4">
    <select className="input-field sm:max-w-xs" value={props.status} onChange={(e) => props.onStatus(e.target.value)}>
      {props.statuses.map((value) => <option key={value} value={value}>{STATUS_LABEL[value] ?? value}</option>)}
      <option value="">Tất cả</option>
    </select>
    {props.loading && props.rows.length === 0 && <Skeleton className="h-48" />}
    {props.rows.length === 0 && !props.loading && <section className="card p-8 text-center text-sm text-vivugo-neutral-500">Không có nội dung nào ở trạng thái này.</section>}
    {props.rows.map((row) => <article key={row.id} className="card space-y-2 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-semibold text-vivugo-neutral-900">{row.author.displayName || 'Người dùng'} <Stars value={row.rating} /></p>
          <p className="text-xs text-vivugo-neutral-500">{props.showAccommodation && row.accommodationName ? `${row.accommodationName} · ` : ''}{new Date(row.createdAt).toLocaleString('vi-VN')}</p>
        </div>
        <span className="rounded-full bg-vivugo-neutral-100 px-2 py-1 text-xs font-semibold text-vivugo-neutral-700">{STATUS_LABEL[row.status] ?? row.status}</span>
      </div>
      {row.title && <p className="text-sm font-medium text-vivugo-neutral-800">{row.title}</p>}
      {row.body && <p className="whitespace-pre-wrap text-sm text-vivugo-neutral-700">{row.body}</p>}
      {row.moderationNote && <p className="text-xs text-vivugo-neutral-500">Ghi chú duyệt: {row.moderationNote}</p>}
      <div className="flex gap-2">
        {row.status !== 'PUBLISHED' && row.status !== 'REMOVED' && <button type="button" className="btn-primary text-sm" disabled={props.busyId === row.id} onClick={() => props.onPublish(row)}>{row.status === 'PENDING' ? 'Duyệt' : 'Hiện lại'}</button>}
        {row.status !== 'HIDDEN' && row.status !== 'REMOVED' && <button type="button" className="btn-secondary text-sm" disabled={props.busyId === row.id} onClick={() => props.onHide(row)}>Ẩn</button>}
      </div>
    </article>)}
  </section>;
}
