'use client';

/**
 * VivuGo Admin — sample itineraries (“Lịch trình mẫu”).
 * Policy: if at least one visible pinned trip exists the web shows ONLY pinned trips, otherwise all approved public trips.
 * `GET /v1/admin/sample-trips?filter=pinned|candidates`, `POST .../:id/pin|unpin`, `PATCH .../:id {hidden}`, `PUT .../order`.
 */

import { useCallback, useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Eye, EyeSlash, MagnifyingGlass, Path, PushPin, PushPinSlash } from '@phosphor-icons/react';
import { ApiError, apiClient } from '@/lib/api-client';
import { EmptyState, PageHeader, Skeleton, timeAgo } from '@/components/ui/admin-ui';

type Trip = { id: string; title: string; destination: string; ownerName: string | null; days: number; likeCount: number; publishedAt: string | null; isSample: boolean; sampleOrder: number | null; sampleHidden: boolean };
const msg = (caught: unknown, fallback: string) => (caught instanceof ApiError && caught.message ? caught.message : fallback);

export default function AdminSampleItinerariesPage() {
  const [filter, setFilter] = useState<'pinned' | 'candidates'>('pinned');
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const [rows, setRows] = useState<Trip[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    try {
      const res = await apiClient.get<{ data: Trip[] }>('/admin/sample-trips', { params: { filter, q: query || undefined } });
      setRows(res.data);
      setError('');
    } catch (caught) {
      setRows([]);
      setError(msg(caught, 'Không tải được danh sách lịch trình.'));
    }
  }, [filter, query]);
  useEffect(() => { setRows(null); void load(); }, [load]);

  const run = async (job: () => Promise<unknown>, done: string) => {
    setBusy(true);
    setError('');
    try {
      await job();
      setNotice(done);
      await load();
    } catch (caught) {
      setError(msg(caught, 'Thao tác thất bại.'));
    } finally {
      setBusy(false);
    }
  };

  const move = (index: number, delta: number) => {
    if (!rows) return;
    const target = index + delta;
    if (target < 0 || target >= rows.length) return;
    const next = [...rows];
    [next[index], next[target]] = [next[target], next[index]];
    setRows(next);
    void run(() => apiClient.put('/admin/sample-trips/order', { ids: next.map((row) => row.id) }), 'Đã lưu thứ tự.');
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Lịch trình mẫu" subtitle="Khi có ít nhất một lịch trình được ghim và đang hiển thị, trang “Lịch trình mẫu” chỉ hiện các lịch trình đó; nếu không, hiện mọi lịch trình công khai đã duyệt." />
      {notice && <div className="alert alert-ok">{notice}</div>}
      {error && <div className="alert alert-error">{error}</div>}

      <section className="card flex flex-wrap items-center gap-3 p-4">
        <div className="seg">
          <button type="button" className="seg-item" aria-pressed={filter === 'pinned'} onClick={() => setFilter('pinned')}>Đã ghim</button>
          <button type="button" className="seg-item" aria-pressed={filter === 'candidates'} onClick={() => setFilter('candidates')}>Có thể ghim</button>
        </div>
        <form className="relative min-w-0 flex-1 sm:min-w-[240px]" onSubmit={(e) => { e.preventDefault(); setQuery(q.trim()); }}>
          <MagnifyingGlass size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-vivugo-neutral-400" />
          <input className="input-field pl-10" placeholder="Tên lịch trình hoặc điểm đến… (Enter)" value={q} onChange={(e) => setQ(e.target.value)} />
        </form>
      </section>

      {!rows ? <Skeleton className="h-60" /> : rows.length === 0 ? (
        <EmptyState icon={<Path size={26} weight="duotone" />} title={filter === 'pinned' ? 'Chưa ghim lịch trình nào' : 'Không có lịch trình công khai nào để ghim'} text="Chỉ lịch trình công khai đã được duyệt trong mục Duyệt cộng đồng mới ghim được." />
      ) : (
        <ul className="space-y-2">
          {rows.map((row, index) => (
            <li key={row.id} className={`card flex flex-wrap items-center gap-3 p-3 ${row.sampleHidden ? 'opacity-60' : ''}`}>
              {row.isSample && <span className="w-6 text-center text-sm font-extrabold text-vivugo-neutral-400">{index + 1}</span>}
              <div className="min-w-0 flex-1">
                <p className="truncate font-bold text-vivugo-neutral-900">{row.title}</p>
                <p className="text-xs text-vivugo-neutral-500">{row.destination || '—'} · {row.days} ngày · {row.likeCount} thích · bởi {row.ownerName ?? 'ẩn danh'}{row.publishedAt ? ` · ${timeAgo(row.publishedAt)}` : ''}</p>
              </div>
              {row.sampleHidden && <span className="badge badge-slate">Đang ẩn</span>}
              {row.isSample ? (
                <>
                  <button type="button" className="btn-icon" aria-label="Lên" disabled={busy || index === 0} onClick={() => move(index, -1)}><ArrowUp size={16} /></button>
                  <button type="button" className="btn-icon" aria-label="Xuống" disabled={busy || index === rows.length - 1} onClick={() => move(index, 1)}><ArrowDown size={16} /></button>
                  <button type="button" className="btn-secondary text-xs" disabled={busy} onClick={() => void run(() => apiClient.patch(`/admin/sample-trips/${row.id}`, { hidden: !row.sampleHidden }), row.sampleHidden ? 'Đã hiện lại.' : 'Đã ẩn khỏi trang mẫu.')}>
                    {row.sampleHidden ? <><Eye size={14} /> Hiện</> : <><EyeSlash size={14} /> Ẩn</>}
                  </button>
                  <button type="button" className="btn-secondary text-xs" disabled={busy} onClick={() => void run(() => apiClient.post(`/admin/sample-trips/${row.id}/unpin`), 'Đã bỏ ghim.')}><PushPinSlash size={14} /> Bỏ ghim</button>
                </>
              ) : (
                <button type="button" className="btn-primary text-xs" disabled={busy} onClick={() => void run(() => apiClient.post(`/admin/sample-trips/${row.id}/pin`), 'Đã ghim làm lịch trình mẫu.')}><PushPin size={14} /> Ghim</button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
