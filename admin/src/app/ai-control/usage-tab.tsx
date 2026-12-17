'use client';

import { useCallback, useEffect, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Clock, CurrencyDollar, Lightning, ChartBar, Database } from '@phosphor-icons/react';
import { apiClient } from '@/lib/api-client';
import { BarChart, Donut, Panel, Skeleton, StatCard } from '@/components/ui/admin-ui';
import { describeError, fmt, type CallLog, type Usage } from './types';

const RANGES = [
  ['24h', '24H'],
  ['7d', '7 ngày'],
  ['30d', '30 ngày'],
  ['all', 'Tất cả'],
] as const;
const COLORS = ['#10B981', '#2CC5BF', '#14B8A6', '#F59E0B', '#F43F5E'];

export default function UsageTab() {
  const [range, setRange] = useState<(typeof RANGES)[number][0]>('30d');
  const [usage, setUsage] = useState<Usage | null>(null);
  const [logs, setLogs] = useState<CallLog[]>([]);
  const [model, setModel] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const [u, l] = await Promise.all([
        apiClient.get<{ data: Usage }>('/ai/control/usage', { params: { range } }),
        apiClient.get<{ data: CallLog[] }>('/ai/control/logs', { params: { status: 'OK', limit: 50 } }),
      ]);
      setUsage(u.data);
      setLogs(l.data);
      setError('');
    } catch (caught) {
      setError(describeError(caught, 'Không tải được thống kê.'));
    }
  }, [range]);

  useEffect(() => {
    void load();
  }, [load]);

  if (error) {
    return (
      <div className="space-y-4">
        <div className="alert alert-error" role="alert">{error}</div>
        <button type="button" className="btn-secondary" onClick={() => void load()}>Thử lại</button>
      </div>
    );
  }
  if (!usage) return <div className="grid gap-4 md:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-40" />)}</div>;

  const t = usage.totals;
  const total = t.promptTokens + t.completionTokens;
  // Fill missing days so the chart reads as a timeline.
  const days = range === '24h' ? 1 : range === '7d' ? 7 : 30;
  const byDay = new Map(usage.series.map((s) => [s.day, s]));
  const timeline = range === 'all'
    ? usage.series
    : Array.from({ length: days }, (_, i) => {
        const d = new Date(Date.now() - (days - 1 - i) * 86400000).toISOString().slice(0, 10);
        return byDay.get(d) ?? { day: d, promptTokens: 0, completionTokens: 0, calls: 0 };
      });
  const visibleLogs = model ? logs.filter((l) => l.model === model) : logs;

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
        <StatCard label="Tổng token tiêu thụ" value={fmt(total)} icon={<Lightning size={18} weight="fill" />} tone="green" hint={`${fmt(t.calls)} lượt gọi`} />
        <StatCard label="Token đầu vào" value={fmt(t.promptTokens)} icon={<ArrowUpRight size={18} weight="bold" />} tone="sky" hint="prompt + kiến thức + dữ liệu" />
        <StatCard label="Token đầu ra" value={fmt(t.completionTokens)} icon={<ArrowDownLeft size={18} weight="bold" />} tone="violet" hint="câu trả lời của AI" />
        <StatCard label="24 giờ gần nhất" value={fmt(t.last24hTokens)} icon={<Clock size={18} weight="bold" />} tone="amber" hint={Number.isFinite(t.avgLatencyMs) ? `độ trễ TB ${(t.avgLatencyMs / 1000).toFixed(1)}s` : undefined} />
        <StatCard
          label="Chi phí ước tính"
          value={t.costUsd === null ? '—' : `$${t.costUsd.toFixed(4)}`}
          icon={<CurrencyDollar size={18} weight="bold" />}
          tone="sky"
          hint={t.costUsd === null ? 'khai báo giá ở tab Nhà cung cấp' : 'theo giá đã khai báo'}
        />
      </div>
      {t.estimatedShare > 0 && (
        <p className="alert alert-info">{t.estimatedShare}% lượt gọi thành công không được nhà cung cấp báo số token, nên được ước tính theo độ dài văn bản (≈4 ký tự/token).</p>
      )}

      <div className="grid gap-6 xl:grid-cols-3">
        <Panel
          className="xl:col-span-2"
          icon={<ChartBar size={20} weight="duotone" />}
          title="Token theo thời gian"
          subtitle="Token đầu vào và đầu ra theo từng ngày"
          actions={
            <div className="seg">
              {RANGES.map(([id, label]) => (
                <button key={id} type="button" className="seg-item" aria-pressed={range === id} onClick={() => setRange(id)}>{label}</button>
              ))}
            </div>
          }
        >
          {timeline.length === 0 ? (
            <p className="py-16 text-center text-sm text-vivugo-neutral-500">Chưa có dữ liệu trong khoảng này.</p>
          ) : (
            <BarChart
              labels={timeline.map((s) => `${s.day.slice(8, 10)}-${s.day.slice(5, 7)}`)}
              series={[
                { name: 'Đầu vào', color: '#3B82F6', values: timeline.map((s) => s.promptTokens) },
                { name: 'Đầu ra', color: '#10B981', values: timeline.map((s) => s.completionTokens) },
              ]}
            />
          )}
        </Panel>
        <Panel icon={<Database size={20} weight="duotone" />} title="Phân bổ theo model" subtitle="Tỉ lệ token giữa các mô hình đang dùng">
          {usage.byModel.length === 0 ? (
            <p className="py-16 text-center text-sm text-vivugo-neutral-500">Chưa có dữ liệu.</p>
          ) : (
            <>
              <Donut parts={usage.byModel.map((m, i) => ({ label: m.model, value: m.tokens, color: COLORS[i % COLORS.length] }))} center={fmt(usage.byModel.reduce((a, b) => a + b.tokens, 0))} caption="tokens" />
              <ul className="mt-5 space-y-2">
                {usage.byModel.map((m, i) => (
                  <li key={m.model} className="flex items-center justify-between gap-3 text-xs">
                    <span className="flex min-w-0 items-center gap-2 font-mono text-vivugo-neutral-700"><span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: COLORS[i % COLORS.length] }} /><span className="truncate">{m.model}</span></span>
                    <span className="font-bold text-vivugo-neutral-500">{fmt(m.tokens)} ({Math.round((m.tokens / Math.max(1, usage.byModel.reduce((a, b) => a + b.tokens, 0))) * 100)}%)</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Panel>
      </div>

      <Panel title="Theo tính năng" subtitle="Tính năng nào gọi AI nhiều nhất trong khoảng đã chọn">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {usage.byFeature.length === 0 && <p className="text-sm text-vivugo-neutral-500">Chưa có dữ liệu.</p>}
          {usage.byFeature.map((f) => (
            <div key={f.feature} className="rounded-2xl border border-vivugo-neutral-200 p-4">
              <p className="text-sm font-bold text-vivugo-neutral-800">{f.name}</p>
              <p className="mt-1 text-xs text-vivugo-neutral-500">{fmt(f.calls)} lượt · {fmt(f.tokens)} tokens</p>
            </div>
          ))}
        </div>
      </Panel>

      <Panel
        title="Nhật ký tiêu tốn token chi tiết"
        subtitle="50 lượt gọi thành công gần nhất"
        actions={
          <select className="input-field w-auto text-xs" value={model} onChange={(e) => setModel(e.target.value)}>
            <option value="">Tất cả model</option>
            {usage.byModel.map((m) => <option key={m.model} value={m.model}>{m.model}</option>)}
          </select>
        }
      >
        <div className="-mx-6 overflow-x-auto sm:-mx-7">
          <table className="table-admin min-w-[760px]">
            <thead>
              <tr>
                <th>Nguồn / thời gian</th>
                <th>Model</th>
                <th className="text-right">Đầu vào</th>
                <th className="text-right">Đầu ra</th>
                <th className="text-right">Tổng</th>
                <th>Câu hỏi tiêu biểu</th>
              </tr>
            </thead>
            <tbody>
              {visibleLogs.map((l) => (
                <tr key={l.id}>
                  <td>
                    <span className="badge badge-slate">{l.source === 'WEB' ? 'Web' : 'Playground'}</span>
                    <p className="mt-1 text-[0.6875rem] text-vivugo-neutral-400">{new Date(l.createdAt).toLocaleString('vi-VN')}</p>
                  </td>
                  <td className="font-mono text-xs">{l.model ?? '—'}</td>
                  <td className="text-right font-mono text-xs text-vivugo-sky-600">{fmt(l.promptTokens)}</td>
                  <td className="text-right font-mono text-xs text-vivugo-purple-600">{fmt(l.completionTokens)}</td>
                  <td className="text-right font-mono text-xs font-bold text-vivugo-mint-600">{fmt(l.promptTokens + l.completionTokens)}{l.tokensEstimated ? '*' : ''}</td>
                  <td className="max-w-[280px] truncate text-xs">{l.inputPreview}</td>
                </tr>
              ))}
              {visibleLogs.length === 0 && (
                <tr><td colSpan={6} className="py-10 text-center text-sm text-vivugo-neutral-500">Chưa có lượt gọi nào.</td></tr>
              )}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs text-vivugo-neutral-400">* số token ước tính vì nhà cung cấp không trả về usage.</p>
      </Panel>
    </div>
  );
}
