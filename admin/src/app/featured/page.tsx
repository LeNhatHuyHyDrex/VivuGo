'use client';

/**
 * VivuGo Admin — curated “Gợi ý nổi bật” list on the home page.
 * `GET/PUT /v1/admin/featured`, `/search`, `/order`, `/settings`, `PATCH|DELETE /v1/admin/featured/:id`.
 * When the list has no active, available item the web falls back to its automatic list.
 */

import { useCallback, useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, MagnifyingGlass, Plus, Star, Trash } from '@phosphor-icons/react';
import { ApiError, apiClient } from '@/lib/api-client';
import { EmptyState, PageHeader, Skeleton, Toggle } from '@/components/ui/admin-ui';

type Row = { id: string; entityType: string; entityId: string; sortOrder: number; active: boolean; available: boolean; name: string | null; city: string | null; imageUrl: string | null };
type Hit = { entityType: string; entityId: string; name: string; city: string; imageUrl: string | null };

const TYPE_LABEL: Record<string, string> = { PLACE: 'Điểm đến', RESTAURANT: 'Nhà hàng', ACCOMMODATION: 'Lưu trú' };
const msg = (caught: unknown, fallback: string) => (caught instanceof ApiError && caught.message ? caught.message : fallback);

export default function AdminFeaturedPage() {
  const [items, setItems] = useState<Row[] | null>(null);
  const [max, setMax] = useState(8);
  const [maxDraft, setMaxDraft] = useState('8');
  const [q, setQ] = useState('');
  const [type, setType] = useState('');
  const [city, setCity] = useState('');
  const [hits, setHits] = useState<Hit[] | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    try {
      const res = await apiClient.get<{ data: { maxItems: number; items: Row[] } }>('/admin/featured');
      setItems(res.data.items);
      setMax(res.data.maxItems);
      setMaxDraft(String(res.data.maxItems));
      setError('');
    } catch (caught) {
      setItems([]);
      setError(msg(caught, 'Không tải được danh sách gợi ý.'));
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const run = async (job: () => Promise<unknown>, done: string, fail: string) => {
    setBusy(true);
    setError('');
    try {
      await job();
      setNotice(done);
      await load();
    } catch (caught) {
      setError(msg(caught, fail));
    } finally {
      setBusy(false);
    }
  };

  const search = async () => {
    try {
      const res = await apiClient.get<{ data: Hit[] }>('/admin/featured/search', { params: { q: q || undefined, type: type || undefined, city: city || undefined } });
      setHits(res.data);
      setError('');
    } catch (caught) {
      setError(msg(caught, 'Không tìm được địa điểm.'));
    }
  };

  const saveOrder = (next: Row[]) => {
    setItems(next);
    return run(() => apiClient.put('/admin/featured/order', { ids: next.map((row) => row.id) }), 'Đã lưu thứ tự.', 'Không lưu được thứ tự.');
  };
  const move = (index: number, delta: number) => {
    if (!items) return;
    const target = index + delta;
    if (target < 0 || target >= items.length) return;
    const next = [...items];
    [next[index], next[target]] = [next[target], next[index]];
    void saveOrder(next);
  };
  const drop = (overId: string) => {
    if (!items || !dragId || dragId === overId) return;
    const from = items.findIndex((row) => row.id === dragId);
    const to = items.findIndex((row) => row.id === overId);
    if (from < 0 || to < 0) return;
    const next = [...items];
    next.splice(to, 0, next.splice(from, 1)[0]);
    setDragId(null);
    void saveOrder(next);
  };

  const saveMax = () => {
    const value = Number(maxDraft);
    if (!Number.isInteger(value) || value < 1 || value > 24) return setError('Số lượng hiển thị phải từ 1 đến 24.');
    void run(() => apiClient.put('/admin/featured/settings', { maxItems: value }), 'Đã lưu số lượng hiển thị.', 'Không lưu được số lượng.');
  };

  const taken = new Set((items ?? []).map((row) => `${row.entityType}:${row.entityId}`));
  const shown = (items ?? []).filter((row) => row.active && row.available).length;

  return (
    <div className="space-y-6">
      <PageHeader title="Gợi ý trang chủ" subtitle="Chọn địa điểm cho mục “Gợi ý nổi bật” ở trang chủ. Nếu danh sách trống, trang chủ tự chọn như trước." />
      {notice && <div className="alert alert-ok">{notice}</div>}
      {error && <div className="alert alert-error">{error}</div>}

      <section className="card flex flex-wrap items-end gap-4 p-4">
        <div>
          <label className="field-label" htmlFor="max">Hiển thị tối đa (1–24)</label>
          <input id="max" type="number" min={1} max={24} className="input-field w-28" value={maxDraft} onChange={(e) => setMaxDraft(e.target.value)} />
        </div>
        <button type="button" className="btn-primary" disabled={busy || Number(maxDraft) === max} onClick={saveMax}>Lưu</button>
        <p className="text-sm text-vivugo-neutral-500">Đang hiển thị công khai: <b>{Math.min(shown, max)}</b> / {items?.length ?? 0} mục</p>
      </section>

      <section className="space-y-3">
        <p className="label">Danh sách đã chọn</p>
        {!items ? <Skeleton className="h-48" /> : items.length === 0 ? (
          <EmptyState icon={<Star size={26} weight="duotone" />} title="Chưa chọn địa điểm nào" text="Tìm và thêm địa điểm ở bên dưới. Khi chưa có mục nào, trang chủ dùng danh sách tự động." />
        ) : (
          <ul className="space-y-2">
            {items.map((row, index) => (
              <li key={row.id} draggable onDragStart={() => setDragId(row.id)} onDragOver={(e) => e.preventDefault()} onDrop={() => drop(row.id)} className={`card flex flex-wrap items-center gap-3 p-3 ${row.active && row.available ? '' : 'opacity-60'}`}>
                <span className="w-6 text-center text-sm font-extrabold text-vivugo-neutral-400">{index + 1}</span>
                {row.imageUrl ? <img src={row.imageUrl} alt="" className="h-12 w-12 rounded-xl object-cover" /> : <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-vivugo-neutral-100">📍</span>}
                <div className="min-w-0 flex-1">
                  <p className="truncate font-bold text-vivugo-neutral-900">{row.name ?? 'Không còn khả dụng'}</p>
                  <p className="text-xs text-vivugo-neutral-500">{TYPE_LABEL[row.entityType] ?? row.entityType}{row.city ? ` · ${row.city}` : ''}{!row.available && ' · đã xoá hoặc ngừng hoạt động, sẽ bị bỏ qua'}</p>
                </div>
                <Toggle checked={row.active} disabled={busy} label="Hiển thị" onChange={(next) => void run(() => apiClient.patch(`/admin/featured/${row.id}`, { active: next }), next ? 'Đã bật hiển thị.' : 'Đã tắt hiển thị.', 'Không cập nhật được.')} />
                <button type="button" className="btn-icon" aria-label="Lên" disabled={busy || index === 0} onClick={() => move(index, -1)}><ArrowUp size={16} /></button>
                <button type="button" className="btn-icon" aria-label="Xuống" disabled={busy || index === items.length - 1} onClick={() => move(index, 1)}><ArrowDown size={16} /></button>
                <button type="button" className="btn-icon danger" aria-label="Xoá khỏi danh sách" disabled={busy} onClick={() => void run(() => apiClient.delete(`/admin/featured/${row.id}`), 'Đã xoá khỏi danh sách.', 'Không xoá được.')}><Trash size={16} /></button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card space-y-4 p-4">
        <p className="label">Thêm địa điểm</p>
        <form className="flex flex-wrap gap-3" onSubmit={(e) => { e.preventDefault(); void search(); }}>
          <div className="relative min-w-0 flex-1 sm:min-w-[220px]">
            <MagnifyingGlass size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-vivugo-neutral-400" />
            <input className="input-field pl-10" placeholder="Tên địa điểm…" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <select className="input-field w-full sm:w-44" value={type} onChange={(e) => setType(e.target.value)} aria-label="Loại">
            <option value="">Mọi loại</option>
            {Object.entries(TYPE_LABEL).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
          <input className="input-field w-full sm:w-44" placeholder="Thành phố" value={city} onChange={(e) => setCity(e.target.value)} />
          <button type="submit" className="btn-secondary">Tìm</button>
        </form>
        {hits && (hits.length === 0 ? <p className="text-sm text-vivugo-neutral-500">Không có kết quả.</p> : (
          <ul className="grid gap-2 md:grid-cols-2">
            {hits.map((hit) => {
              const added = taken.has(`${hit.entityType}:${hit.entityId}`);
              return (
                <li key={`${hit.entityType}:${hit.entityId}`} className="flex items-center gap-3 rounded-2xl border border-vivugo-neutral-200 p-2.5">
                  {hit.imageUrl ? <img src={hit.imageUrl} alt="" className="h-10 w-10 rounded-xl object-cover" /> : <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-vivugo-neutral-100">📍</span>}
                  <div className="min-w-0 flex-1"><p className="truncate text-sm font-bold">{hit.name}</p><p className="text-xs text-vivugo-neutral-500">{TYPE_LABEL[hit.entityType]}{hit.city ? ` · ${hit.city}` : ''}</p></div>
                  <button type="button" className="btn-secondary text-xs" disabled={busy || added} onClick={() => void run(() => apiClient.post('/admin/featured', { entityType: hit.entityType, entityId: hit.entityId }), `Đã thêm ${hit.name}.`, 'Không thêm được.')}>
                    <Plus size={14} weight="bold" /> {added ? 'Đã thêm' : 'Thêm'}
                  </button>
                </li>
              );
            })}
          </ul>
        ))}
      </section>
    </div>
  );
}
