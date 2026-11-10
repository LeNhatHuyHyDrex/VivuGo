'use client';
import { useCallback, useEffect, useState } from 'react';
import apiClient from '../../lib/api-client';

type Stats = { total: number; distinctUsers: number; byEvent: { event: string; count: number }[]; byDay: { day: string; count: number }[] };
type Model = { version: string | null; trained_at: string | null; enabled: boolean; metrics_summary: Record<string, unknown>; data_summary: Record<string, unknown>; feature_order: { feature: string; coefficient: number }[]; interaction_stats: Stats };
const display = (v: unknown): string => typeof v === 'number' ? new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 4 }).format(v) : typeof v === 'string' ? v : '—';
function metricRows(value: unknown, path = ''): { name: string; value: string }[] {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return [];
  const object = value as Record<string, unknown>;
  if (typeof object.value === 'number') return [{ name: path, value: `${display(object.value)}${Array.isArray(object.ci95) ? ` (KTC 95%: ${object.ci95.map(display).join(' – ')})` : ''}` }];
  return Object.entries(object).flatMap(([key, child]) => metricRows(child, path ? `${path} / ${key}` : key));
}
export default function PersonalizationPage() {
  const [model, setModel] = useState<Model | null>(null); const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  const load = useCallback(async () => { try { setError(''); const result = await apiClient.get<{ data: Model }>('/admin/personalization/model'); setModel(result.data); } catch { setError('Không tải được thông tin mô hình.'); } }, []);
  useEffect(() => { void load(); }, [load]);
  const toggle = async () => { if (!model) return; setBusy(true); try { await apiClient.patch('/ai/control/features/personalization.ranker', { enabled: !model.enabled }); await load(); } catch { setError('Không cập nhật được công tắc mô hình.'); } finally { setBusy(false); } };
  if (!model) return <div className="card p-6">{error || 'Đang tải mô hình…'} {error && <button className="btn-secondary" onClick={() => void load()}>Thử lại</button>}</div>;
  const coeff = [...model.feature_order].sort((a,b) => b.coefficient - a.coefficient); const selected = [...coeff.slice(0,10), ...coeff.slice(-10).filter(x => !coeff.slice(0,10).includes(x))]; const max = Math.max(...selected.map(x => Math.abs(x.coefficient)), 1e-10); const dayMax = Math.max(...model.interaction_stats.byDay.map(x => x.count), 1);
  return <div className="space-y-6">{error && <div role="alert" className="alert alert-warn">{error}</div>}<section className="card p-6"><div className="flex flex-wrap items-center justify-between gap-4"><div><h1 className="text-xl font-bold">Mô hình gợi ý</h1><p>Phiên bản: {model.version ?? 'Chưa có'} · Huấn luyện: {model.trained_at ? new Date(model.trained_at).toLocaleDateString('vi-VN') : 'Chưa có'}</p></div><button type="button" role="switch" aria-checked={model.enabled} disabled={busy} className="btn-secondary" onClick={() => void toggle()}>{model.enabled ? 'Đang bật' : 'Đang tắt'}</button></div></section>
  <section className="card p-6"><h2 className="text-lg font-bold">Chỉ số đánh giá</h2><div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr><th>Chỉ số / mô hình</th><th>Kết quả và khoảng tin cậy</th></tr></thead><tbody>{metricRows(model.metrics_summary).map(row => <tr key={row.name}><td className="py-2">{row.name}</td><td>{row.value}</td></tr>)}</tbody></table></div>{metricRows(model.metrics_summary).length === 0 && <p>Chưa có chỉ số.</p>}</section>
  <section className="card p-6"><h2 className="text-lg font-bold">Dữ liệu huấn luyện</h2><dl>{Object.entries(model.data_summary).filter(([,v]) => typeof v === 'number' || typeof v === 'string').map(([key,value]) => <div key={key} className="flex justify-between gap-4 py-1"><dt>{key}</dt><dd>{display(value)}</dd></div>)}</dl></section>
  <section className="card p-6"><h2 className="text-lg font-bold">Hệ số nổi bật</h2>{selected.map(x => <div key={x.feature} className="my-2"><div className="flex justify-between gap-2 text-sm"><span>{x.feature}</span><span>{display(x.coefficient)}</span></div><div className="h-2 rounded bg-vivugo-neutral-100"><div className={`h-2 rounded ${x.coefficient < 0 ? 'bg-vivugo-sky-600' : 'bg-vivugo-purple-600'}`} style={{width: `${Math.abs(x.coefficient)/max*100}%`}} /></div></div>)}</section>
  <section className="card p-6"><h2 className="text-lg font-bold">Tương tác</h2><p>Tổng: {display(model.interaction_stats.total)} · Người dùng: {display(model.interaction_stats.distinctUsers)}</p><ul>{model.interaction_stats.byEvent.map(x => <li key={x.event}>{x.event}: {display(x.count)}</li>)}</ul><h3 className="mt-4 font-bold">30 ngày gần đây</h3><div className="flex h-24 items-end gap-1" aria-label="Tương tác theo ngày">{model.interaction_stats.byDay.map(x => <div key={x.day} title={`${x.day}: ${x.count}`} className="min-w-2 flex-1 bg-vivugo-purple-600" style={{height: `${x.count/dayMax*100}%`}} />)}</div>{model.interaction_stats.byDay.length === 0 && <p>Chưa có tương tác.</p>}</section>
  <section className="card p-6"><h2 className="text-lg font-bold">Huấn luyện lại</h2><p>Chạy lệnh sau, sau đó khởi động lại backend:</p><code>cd ml &amp;&amp; python -m vivugo_ml.pipeline all</code></section></div>;
}
