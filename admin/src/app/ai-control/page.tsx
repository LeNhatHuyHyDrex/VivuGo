'use client';

/**
 * Trung tâm AI — every AI touch-point of the web in one place: which model powers it,
 * what it is told (prompt + knowledge), its limits, a live playground, call history and
 * real token usage. Backed by /v1/ai/control/* (OWNER only).
 */

import { useCallback, useEffect, useState } from 'react';
import { BookOpen, ChartBar, ClockCounterClockwise, Cpu, Play, PlugsConnected, Robot } from '@phosphor-icons/react';
import { apiClient } from '@/lib/api-client';
import { Skeleton, Toggle } from '@/components/ui/admin-ui';
import { describeError, type FeatureKey, type Hub } from './types';
import FeaturesTab from './features-tab';
import PromptTab from './prompt-tab';
import ProvidersTab from './providers-tab';
import PlaygroundTab from './playground-tab';
import HistoryTab from './history-tab';
import UsageTab from './usage-tab';

type TabId = 'features' | 'prompt' | 'providers' | 'playground' | 'history' | 'usage';

const TABS: Array<{ id: TabId; label: string; icon: typeof Robot }> = [
  { id: 'features', label: 'Gắn AI cho tính năng', icon: PlugsConnected },
  { id: 'prompt', label: 'Prompt & kiến thức', icon: BookOpen },
  { id: 'providers', label: 'Nhà cung cấp LLM', icon: Cpu },
  { id: 'playground', label: 'Xem trước & Thử', icon: Play },
  { id: 'history', label: 'Lịch sử gọi AI', icon: ClockCounterClockwise },
  { id: 'usage', label: 'Thống kê token', icon: ChartBar },
];

export default function AiHubPage() {
  const [hub, setHub] = useState<Hub | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<TabId>('features');
  const [feature, setFeature] = useState<FeatureKey>('chatbot.web');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiClient.get<{ data: Hub }>('/ai/control/hub');
      setHub(res.data);
      setError('');
    } catch (caught) {
      setError(describeError(caught, 'Không tải được Trung tâm AI.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(''), 3500);
    return () => clearTimeout(timer);
  }, [notice]);

  const toggleHub = async (enabled: boolean) => {
    setBusy(true);
    try {
      await apiClient.patch('/ai/control/hub/settings', { enabled });
      await load();
      setNotice(enabled ? 'Đã bật lại toàn bộ AI.' : 'Đã tắt toàn bộ AI — các tính năng quy tắc vẫn chạy.');
    } catch (caught) {
      setError(describeError(caught, 'Không đổi được công tắc tổng.'));
    } finally {
      setBusy(false);
    }
  };

  const openFeature = (key: FeatureKey, next: TabId = 'prompt') => {
    setFeature(key);
    setTab(next);
  };

  const usable = hub?.providers.filter((p) => p.enabled && p.hasApiKey && p.provider !== 'MOCK') ?? [];
  const ready = hub?.settings.enabled && usable.length > 0;

  return (
    <div className="space-y-6">
      <section className="card flex flex-col gap-5 p-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-4">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-vivugo-mint-50 text-vivugo-mint-600 ring-1 ring-vivugo-mint-100">
            <Robot size={26} weight="duotone" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-extrabold tracking-tight text-vivugo-neutral-900">Trung tâm AI</h1>
              {hub && (
                <span className={`badge badge-dot ${ready ? 'badge-green' : hub.settings.enabled ? 'badge-amber' : 'badge-slate'}`}>
                  {ready ? 'Sẵn sàng hoạt động' : hub.settings.enabled ? 'Chưa có nhà cung cấp khả dụng' : 'Đang tắt toàn bộ'}
                </span>
              )}
            </div>
            <p className="mt-1 max-w-2xl text-sm text-vivugo-neutral-500">
              Gắn mô hình cho từng tính năng AI trên web, chỉnh prompt và kiến thức, giới hạn đầu vào/đầu ra, thử trực tiếp và theo dõi token thật.
            </p>
          </div>
        </div>
        {hub && (
          <div className="flex items-center gap-3 rounded-2xl border border-vivugo-neutral-200 bg-vivugo-neutral-50 px-4 py-3">
            <div className="text-right">
              <p className="text-sm font-bold text-vivugo-neutral-800">Công tắc tổng</p>
              <p className="text-xs text-vivugo-neutral-500">Tắt là mọi tính năng ngừng gọi mô hình</p>
            </div>
            <Toggle checked={hub.settings.enabled} onChange={toggleHub} disabled={busy} label="Bật/tắt toàn bộ AI" />
          </div>
        )}
      </section>

      <nav className="card px-3" role="tablist" aria-label="Trung tâm AI">
        <div className="tab-bar border-b-0">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button key={id} type="button" role="tab" aria-selected={tab === id} className="tab" onClick={() => setTab(id)}>
              <Icon size={17} weight={tab === id ? 'fill' : 'regular'} /> {label}
            </button>
          ))}
        </div>
      </nav>

      {notice && <div className="alert alert-ok" role="status">{notice}</div>}
      {error && <div className="alert alert-error" role="alert">{error}</div>}

      {!hub ? (
        loading ? (
          <div className="grid gap-4 md:grid-cols-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-48" />)}</div>
        ) : (
          <div className="card flex flex-wrap items-center justify-between gap-3 p-6">
            <p className="text-sm text-vivugo-neutral-500">Không tải được cấu hình Trung tâm AI.</p>
            <button type="button" className="btn-secondary" onClick={() => void load()}>Thử lại</button>
          </div>
        )
      ) : (
        <>
          {tab === 'features' && <FeaturesTab hub={hub} reload={load} notify={setNotice} fail={setError} onOpen={openFeature} />}
          {tab === 'prompt' && <PromptTab hub={hub} feature={feature} setFeature={setFeature} reload={load} notify={setNotice} fail={setError} />}
          {tab === 'providers' && <ProvidersTab hub={hub} reload={load} notify={setNotice} fail={setError} />}
          {tab === 'playground' && <PlaygroundTab hub={hub} feature={feature} setFeature={setFeature} />}
          {tab === 'history' && <HistoryTab hub={hub} />}
          {tab === 'usage' && <UsageTab />}
        </>
      )}
    </div>
  );
}
