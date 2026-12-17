'use client';

/**
 * VivuGo Admin — destinations (Place) CRUD.
 * `GET/POST /v1/admin/places`, `GET/PATCH/DELETE /v1/admin/places/:id`. Delete is a soft delete.
 */

import { useCallback, useEffect, useState } from 'react';
import { MagnifyingGlass, MapTrifold, PencilSimple, Plus, Trash, X } from '@phosphor-icons/react';
import { ApiError, apiClient } from '@/lib/api-client';
import { EmptyState, PageHeader, Skeleton, timeAgo } from '@/components/ui/admin-ui';

type Place = { id: string; slug: string; name: string; category: string | null; description: string | null; addressLine: string | null; city: string | null; lat: number | null; lng: number | null; status: 'ACTIVE' | 'INACTIVE'; imageUrls: string[]; updatedAt: string };
type Form = { name: string; category: string; description: string; addressLine: string; city: string; lat: string; lng: string; status: 'ACTIVE' | 'INACTIVE'; images: string };

const EMPTY: Form = { name: '', category: '', description: '', addressLine: '', city: '', lat: '', lng: '', status: 'ACTIVE', images: '' };
const msg = (caught: unknown, fallback: string) => (caught instanceof ApiError && caught.message ? caught.message : fallback);
const toForm = (p: Place): Form => ({ name: p.name, category: p.category ?? '', description: p.description ?? '', addressLine: p.addressLine ?? '', city: p.city ?? '', lat: p.lat?.toString() ?? '', lng: p.lng?.toString() ?? '', status: p.status, images: p.imageUrls.join('\n') });

function validate(f: Form): string {
  if (f.name.trim().length < 2) return 'Tên điểm đến cần ít nhất 2 ký tự.';
  const lat = f.lat.trim();
  const lng = f.lng.trim();
  if ((lat === '') !== (lng === '')) return 'Cần nhập đủ cả vĩ độ và kinh độ.';
  if (lat && (!Number.isFinite(Number(lat)) || Math.abs(Number(lat)) > 90)) return 'Vĩ độ phải nằm trong khoảng -90 đến 90.';
  if (lng && (!Number.isFinite(Number(lng)) || Math.abs(Number(lng)) > 180)) return 'Kinh độ phải nằm trong khoảng -180 đến 180.';
  const urls = f.images.split('\n').map((u) => u.trim()).filter(Boolean);
  if (urls.length > 8) return 'Tối đa 8 ảnh.';
  if (urls.some((u) => !/^https:\/\//i.test(u))) return 'Mỗi ảnh phải là đường dẫn bắt đầu bằng https://';
  return '';
}

export default function AdminDestinationsPage() {
  const [status, setStatus] = useState<'' | 'ACTIVE' | 'INACTIVE'>('');
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const [city, setCity] = useState('');
  const [data, setData] = useState<{ total: number; items: Place[] } | null>(null);
  const [editing, setEditing] = useState<{ id: string | null; form: Form } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [formError, setFormError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    try {
      const res = await apiClient.get<{ data: { total: number; items: Place[] } }>('/admin/places', { params: { status: status || undefined, q: query || undefined, city: city.trim() || undefined } });
      setData(res.data);
      setError('');
    } catch (caught) {
      setData({ total: 0, items: [] });
      setError(msg(caught, 'Không tải được danh sách điểm đến.'));
    }
  }, [status, query, city]);
  useEffect(() => { void load(); }, [load]);

  const save = async () => {
    if (!editing) return;
    const problem = validate(editing.form);
    if (problem) return setFormError(problem);
    const f = editing.form;
    const body = {
      name: f.name.trim(), category: f.category.trim(), description: f.description.trim(), addressLine: f.addressLine.trim(), city: f.city.trim(),
      lat: f.lat.trim() === '' ? null : Number(f.lat), lng: f.lng.trim() === '' ? null : Number(f.lng), status: f.status,
      imageUrls: f.images.split('\n').map((u) => u.trim()).filter(Boolean),
    };
    setBusy(true);
    setFormError('');
    try {
      if (editing.id) await apiClient.patch(`/admin/places/${editing.id}`, body);
      else await apiClient.post('/admin/places', body);
      setNotice(editing.id ? 'Đã cập nhật điểm đến.' : 'Đã tạo điểm đến.');
      setEditing(null);
      await load();
    } catch (caught) {
      setFormError(msg(caught, 'Không lưu được điểm đến.'));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (place: Place) => {
    if (!window.confirm(`Xoá điểm đến “${place.name}”? Điểm đến sẽ bị ẩn khỏi website.`)) return;
    setBusy(true);
    try {
      await apiClient.delete(`/admin/places/${place.id}`);
      setNotice('Đã xoá điểm đến.');
      await load();
    } catch (caught) {
      setError(msg(caught, 'Không xoá được điểm đến.'));
    } finally {
      setBusy(false);
    }
  };

  const set = (patch: Partial<Form>) => setEditing((cur) => (cur ? { ...cur, form: { ...cur.form, ...patch } } : cur));

  return (
    <div className="space-y-6">
      <PageHeader title="Điểm đến" subtitle="Quản lý các điểm đến hiển thị trong danh mục. Đường dẫn (slug) được tạo tự động từ tên." actions={<button type="button" className="btn-primary" onClick={() => { setFormError(''); setEditing({ id: null, form: EMPTY }); }}><Plus size={16} weight="bold" /> Thêm điểm đến</button>} />
      {notice && <div className="alert alert-ok">{notice}</div>}
      {error && <div className="alert alert-error">{error}</div>}

      <section className="card flex flex-wrap items-center gap-3 p-4">
        <div className="seg">
          {([['', 'Tất cả'], ['ACTIVE', 'Đang hiển thị'], ['INACTIVE', 'Đã ẩn']] as const).map(([value, label]) => <button key={value} type="button" className="seg-item" aria-pressed={status === value} onClick={() => setStatus(value)}>{label}</button>)}
        </div>
        <input className="input-field w-full sm:w-44" placeholder="Thành phố" value={city} onChange={(e) => setCity(e.target.value)} />
        <form className="relative min-w-0 flex-1 sm:min-w-[240px]" onSubmit={(e) => { e.preventDefault(); setQuery(q.trim()); }}>
          <MagnifyingGlass size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-vivugo-neutral-400" />
          <input className="input-field pl-10" placeholder="Tên hoặc địa chỉ… (Enter)" value={q} onChange={(e) => setQ(e.target.value)} />
        </form>
      </section>

      {!data ? <Skeleton className="h-72" /> : data.items.length === 0 ? (
        <EmptyState icon={<MapTrifold size={26} weight="duotone" />} title="Không có điểm đến nào" text="Thử đổi bộ lọc hoặc thêm điểm đến mới." />
      ) : (
        <div className="card overflow-x-auto">
          <table className="table-admin min-w-[800px]">
            <thead><tr><th>Điểm đến</th><th>Danh mục</th><th>Thành phố</th><th>Trạng thái</th><th>Cập nhật</th><th className="text-right">Thao tác</th></tr></thead>
            <tbody>
              {data.items.map((p) => (
                <tr key={p.id}>
                  <td>
                    <div className="flex items-center gap-3">
                      {p.imageUrls[0] ? <img src={p.imageUrls[0]} alt="" className="h-10 w-10 rounded-xl object-cover" /> : <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-vivugo-neutral-100">📍</span>}
                      <div className="min-w-0"><p className="font-bold text-vivugo-neutral-900">{p.name}</p><p className="text-xs text-vivugo-neutral-500">{p.slug}</p></div>
                    </div>
                  </td>
                  <td className="text-xs">{p.category ?? '—'}</td>
                  <td className="text-xs">{p.city ?? '—'}</td>
                  <td><span className={`badge badge-dot ${p.status === 'ACTIVE' ? 'badge-green' : 'badge-slate'}`}>{p.status === 'ACTIVE' ? 'Hiển thị' : 'Đã ẩn'}</span></td>
                  <td className="text-xs text-vivugo-neutral-500">{timeAgo(p.updatedAt)}</td>
                  <td className="text-right">
                    <div className="inline-flex gap-2">
                      <button type="button" className="btn-icon" aria-label="Sửa" onClick={() => { setFormError(''); setEditing({ id: p.id, form: toForm(p) }); }}><PencilSimple size={16} /></button>
                      <button type="button" className="btn-icon danger" aria-label="Xoá" disabled={busy} onClick={() => void remove(p)}><Trash size={16} /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="px-4 py-3 text-xs text-vivugo-neutral-500">{data.total} điểm đến</p>
        </div>
      )}

      {editing && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/50 backdrop-blur-sm" role="dialog" aria-modal="true" onClick={() => setEditing(null)}>
          <aside className="h-full w-full max-w-xl overflow-y-auto bg-white shadow-2xl dark:bg-slate-900" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-vivugo-neutral-100 p-5">
              <h2 className="text-xl font-extrabold">{editing.id ? 'Sửa điểm đến' : 'Thêm điểm đến'}</h2>
              <button type="button" className="btn-icon" onClick={() => setEditing(null)} aria-label="Đóng"><X size={16} /></button>
            </div>
            <form className="space-y-4 p-5" onSubmit={(e) => { e.preventDefault(); void save(); }}>
              {formError && <div className="alert alert-error">{formError}</div>}
              <div><label className="field-label" htmlFor="d-name">Tên điểm đến *</label><input id="d-name" className="input-field" maxLength={160} value={editing.form.name} onChange={(e) => set({ name: e.target.value })} /></div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="field-label" htmlFor="d-cat">Danh mục</label><input id="d-cat" className="input-field" maxLength={80} placeholder="Di tích, bãi biển…" value={editing.form.category} onChange={(e) => set({ category: e.target.value })} /></div>
                <div><label className="field-label" htmlFor="d-city">Thành phố</label><input id="d-city" className="input-field" maxLength={80} value={editing.form.city} onChange={(e) => set({ city: e.target.value })} /></div>
              </div>
              <div><label className="field-label" htmlFor="d-addr">Địa chỉ</label><input id="d-addr" className="input-field" maxLength={240} value={editing.form.addressLine} onChange={(e) => set({ addressLine: e.target.value })} /></div>
              <div><label className="field-label" htmlFor="d-desc">Mô tả</label><textarea id="d-desc" className="input-field min-h-[120px]" maxLength={5000} value={editing.form.description} onChange={(e) => set({ description: e.target.value })} /></div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="field-label" htmlFor="d-lat">Vĩ độ</label><input id="d-lat" className="input-field" inputMode="decimal" placeholder="16.4637" value={editing.form.lat} onChange={(e) => set({ lat: e.target.value })} /></div>
                <div><label className="field-label" htmlFor="d-lng">Kinh độ</label><input id="d-lng" className="input-field" inputMode="decimal" placeholder="107.5909" value={editing.form.lng} onChange={(e) => set({ lng: e.target.value })} /></div>
              </div>
              <div><label className="field-label" htmlFor="d-img">Ảnh (mỗi dòng một đường dẫn https, ảnh đầu tiên là ảnh bìa)</label><textarea id="d-img" className="input-field min-h-[90px] font-mono text-xs" value={editing.form.images} onChange={(e) => set({ images: e.target.value })} /></div>
              <div><label className="field-label" htmlFor="d-status">Trạng thái</label>
                <select id="d-status" className="input-field" value={editing.form.status} onChange={(e) => set({ status: e.target.value as Form['status'] })}><option value="ACTIVE">Hiển thị</option><option value="INACTIVE">Ẩn</option></select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" className="btn-secondary" onClick={() => setEditing(null)}>Huỷ</button>
                <button type="submit" className="btn-primary" disabled={busy}>{busy ? 'Đang lưu…' : 'Lưu'}</button>
              </div>
            </form>
          </aside>
        </div>
      )}
    </div>
  );
}
