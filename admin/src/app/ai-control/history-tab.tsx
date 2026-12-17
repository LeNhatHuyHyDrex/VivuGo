'use client';

import { useCallback, useEffect, useState } from 'react';
import { MagnifyingGlass } from '@phosphor-icons/react';
import { apiClient } from '@/lib/api-client';
import { Skeleton, StatCard } from '@/components/ui/admin-ui';
import { STATUS_LABEL, describeError, fmt, type CallLog, type Hub } from './types';

export default function HistoryTab({ hub }: { hub: Hub }) {
  const [logs, setLogs] = useState<CallLog[] | null>(null);
  const [feature, setFeature] = useState('');
  const [status, setStatus] = useState('');
  const [source, setSource] = useState('');
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const res = await apiClient.get<{ data: CallLog[] }>('/ai/control/logs', {
        params: { feature: feature || undefined, status: status || undefined, source: source || undefined, q: query || undefined, limit: 100 },
      });
      setLogs(res.data);
      setError('');
    } catch (caught) {
      setError(describeError(caught, 'Không tải được lịch sử.'));
      setLogs([]);
    }
  }, [feature, status, source, query]);

  useEffect(() => {
    void load();
  }, [load]);

  const list = logs ?? [];
  const ok = list.filter((l) => l.status === 'OK').length;
  const failed = list.filter((l) => l.status === 'ERROR').length;
  const blocked = list.filter((l) => l.status === 'BLOCKED' || l.status === 'DISABLED' || l.status === 'NO_PROVIDER').length;

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Lượt gọi (đang lọc)" value={logs ? fmt(list.length) : '—'} hint="tối đa 100 gần nhất" tone="sky" />
        <StatCard label="Thành công" value={logs ? fmt(ok) : '—'} tone="green" />
        <StatCard label="Lỗi từ mô hình" value={logs ? fmt(failed) : '—'} tone="red" />
        <StatCard label="Bị chặn / tắt / thiếu AI" value={logs ? fmt(blocked) : '—'} tone="amber" />
      </div>

      <section className="card flex flex-wrap items-center gap-3 p-4">
        <form
          className="relative min-w-0 flex-1 sm:min-w-[240px]"
          onSubmit={(e) => {
            e.preventDefault();
            setQuery(q.trim());
          }}
        >
          <MagnifyingGlass size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-vivugo-neutral-400" />
          <input className="input-field pl-10" placeholder="Tìm trong câu hỏi / câu trả lời / model… (Enter)" value={q} onChange={(e) => setQ(e.target.value)} />
        </form>
        <select className="input-field w-full sm:w-auto" value={feature} onChange={(e) => setFeature(e.target.value)}>
          <option value="">Mọi tính năng</option>
          {hub.features.filter((f) => f.kind !== 'RULES').map((f) => <option key={f.key} value={f.key}>{f.name}</option>)}
        </select>
        <select className="input-field w-full sm:w-auto" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">Mọi trạng thái</option>
          {Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v.text}</option>)}
        </select>
        <select className="input-field w-full sm:w-auto" value={source} onChange={(e) => setSource(e.target.value)}>
          <option value="">Mọi nguồn</option>
          <option value="WEB">Người dùng trên web</option>
          <option value="PLAYGROUND">Playground admin</option>
        </select>
      </section>

      {error && <div className="alert alert-error">{error}</div>}

      {logs === null ? (
        <Skeleton className="h-64" />
      ) : list.length === 0 ? (
        <div className="card p-10 text-center text-sm text-vivugo-neutral-500">Chưa có lượt gọi AI nào khớp bộ lọc.</div>
      ) : (
        <ul className="space-y-4">
          {list.map((log) => (
            <li key={log.id} className="card p-5">
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <span className="badge badge-slate">{log.source === 'WEB' ? 'Web' : 'Playground'}</span>
                <span className="badge badge-violet normal-case tracking-normal">{log.featureName}</span>
                <span className={`badge ${STATUS_LABEL[log.status]?.badge ?? 'badge-slate'}`}>{STATUS_LABEL[log.status]?.text ?? log.status}</span>
                {log.model && <code className="font-mono text-[0.6875rem] text-vivugo-neutral-400">{log.model}</code>}
                <span className="ml-auto text-xs text-vivugo-neutral-400">
                  {log.promptTokens + log.completionTokens > 0 && `${fmt(log.promptTokens + log.completionTokens)} tokens${log.tokensEstimated ? ' (ước tính)' : ''} · `}
                  {log.latencyMs > 0 && `${(log.latencyMs / 1000).toFixed(1)}s · `}
                  {new Date(log.createdAt).toLocaleString('vi-VN')}
                </span>
              </div>
              <div className="grid gap-2 text-sm">
                <div className="flex gap-3">
                  <span className="w-14 shrink-0 pt-2 text-xs font-bold text-vivugo-neutral-500">Vào:</span>
                  <p className="min-w-0 flex-1 whitespace-pre-wrap break-words rounded-xl bg-vivugo-neutral-50 px-3.5 py-2.5 text-vivugo-neutral-700">{log.inputPreview || '—'}</p>
                </div>
                {(log.outputPreview || log.error) && (
                  <div className="flex gap-3">
                    <span className="w-14 shrink-0 pt-2 text-xs font-bold text-vivugo-mint-600">AI:</span>
                    <p className={`min-w-0 flex-1 whitespace-pre-wrap break-words rounded-xl border px-3.5 py-2.5 ${log.outputPreview ? 'border-vivugo-mint-100 bg-vivugo-mint-50/60 text-vivugo-neutral-800' : 'border-vivugo-red-100 bg-vivugo-red-50 text-vivugo-red-700'}`}>
                      {log.outputPreview ?? log.error}
                    </p>
                  </div>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      <p className="text-center text-xs text-vivugo-neutral-400">Nội dung chỉ lưu bản rút gọn và đã che email/số điện thoại; không lưu toàn bộ hội thoại.</p>
    </div>
  );
}
