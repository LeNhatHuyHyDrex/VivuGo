'use client';

/**
 * VivuGo Admin — Weather provider settings.
 * `GET/PATCH /v1/admin/weather/config`, `GET /v1/admin/weather/status`, `POST /v1/admin/weather/providers/:p/test`.
 * API keys stay on the backend; this page only picks the provider and fallback.
 */

import { useCallback, useEffect, useState } from 'react';
import { ArrowClockwise, CloudSun, Lightning, ShieldCheck } from '@phosphor-icons/react';
import { ApiError, apiClient, isAuthRequiredError } from '@/lib/api-client';
import { PageHeader, Panel, Skeleton, Toggle, timeAgo } from '@/components/ui/admin-ui';

type Provider = 'OPEN_METEO' | 'WEATHER_API';
type Configuration = { activeProvider: Provider; fallbackEnabled: boolean; fallbackProvider: Provider; updatedAt?: string };
type ProviderStatus = { provider: Provider; configured: boolean; status: 'HEALTHY' | 'UNAVAILABLE' | 'MISSING'; responseTimeMs?: number; checkedAt: string; reason?: string };

const COORDS = { lat: 16.0544, lng: 108.2022 };
const META: Record<Provider, { name: string; desc: string }> = {
  OPEN_METEO: { name: 'Open-Meteo', desc: 'Miễn phí, không cần khoá API. Dự báo 16 ngày, độ phủ toàn cầu.' },
  WEATHER_API: { name: 'WeatherAPI', desc: 'Cần khoá API (lưu ở backend). Có cảnh báo thời tiết và chất lượng không khí.' },
};
const HEALTH: Record<ProviderStatus['status'], { text: string; badge: string }> = {
  HEALTHY: { text: 'Hoạt động tốt', badge: 'badge-green' },
  UNAVAILABLE: { text: 'Không phản hồi', badge: 'badge-red' },
  MISSING: { text: 'Chưa cấu hình', badge: 'badge-amber' },
};

function describe(caught: unknown, fallback: string) {
  if (caught instanceof ApiError && isAuthRequiredError(caught)) return 'Tài khoản chưa có quyền quản lý cấu hình thời tiết.';
  if (caught instanceof ApiError) return caught.message || fallback;
  return fallback;
}

export default function WeatherSettingsPage() {
  const [config, setConfig] = useState<Configuration | null>(null);
  const [statuses, setStatuses] = useState<ProviderStatus[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState<Provider | null>(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [c, h] = await Promise.all([
        apiClient.get<{ data: Configuration }>('/admin/weather/config'),
        apiClient.get<{ data: ProviderStatus[] }>('/admin/weather/status', { params: COORDS }),
      ]);
      setConfig(c.data);
      setStatuses(h.data);
    } catch (caught) {
      setError(describe(caught, 'Không tải được cấu hình thời tiết.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function save() {
    if (!config) return;
    setBusy(true);
    setNotice('');
    setError('');
    try {
      const saved = await apiClient.patch<{ data: Configuration }>('/admin/weather/config', config);
      setConfig(saved.data);
      setNotice('Đã lưu cấu hình. Lịch trình và cảnh báo thời tiết sẽ dùng nguồn mới ngay.');
    } catch (caught) {
      setError(describe(caught, 'Không lưu được cấu hình.'));
    } finally {
      setBusy(false);
    }
  }

  async function test(provider: Provider) {
    setTesting(provider);
    setError('');
    try {
      const res = await apiClient.post<{ data: ProviderStatus }>(`/admin/weather/providers/${provider}/test`, COORDS);
      setStatuses((cur) => [...cur.filter((s) => s.provider !== provider), res.data]);
    } catch (caught) {
      setError(describe(caught, 'Không kiểm tra được nhà cung cấp.'));
    } finally {
      setTesting(null);
    }
  }

  const pick = (p: Provider) => setConfig((c) => (c ? { ...c, activeProvider: p, fallbackProvider: p === 'OPEN_METEO' ? 'WEATHER_API' : 'OPEN_METEO' } : c));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Nhà cung cấp thời tiết"
        subtitle="Nguồn dự báo cho lịch trình AI, gợi ý hoạt động và cảnh báo thời tiết. Khoá API không bao giờ gửi tới trình duyệt."
        actions={
          <>
            <button type="button" className="btn-secondary" disabled={loading} onClick={() => void load()}><ArrowClockwise size={16} className={loading ? 'animate-spin' : ''} /> Kiểm tra lại</button>
            <button type="button" className="btn-violet" disabled={busy || !config} onClick={() => void save()}>{busy ? 'Đang lưu…' : 'Lưu thay đổi'}</button>
          </>
        }
      />

      {notice && <div className="alert alert-ok" role="status">{notice}</div>}
      {error && <div className="alert alert-error" role="alert">{error}</div>}

      {!config ? (
        loading ? (
          <div className="grid gap-5 md:grid-cols-2"><Skeleton className="h-56" /><Skeleton className="h-56" /></div>
        ) : null
      ) : (
        <>
          <div className="grid gap-5 md:grid-cols-2">
            {(['OPEN_METEO', 'WEATHER_API'] as Provider[]).map((p) => {
              const status = statuses.find((s) => s.provider === p);
              const active = config.activeProvider === p;
              const isFallback = config.fallbackEnabled && config.fallbackProvider === p && !active;
              return (
                <div key={p} className={`card flex flex-col p-6 transition ${active ? 'ring-2 ring-vivugo-purple-400' : ''}`}>
                  <div className="flex items-start justify-between gap-3">
                    <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${active ? 'bg-vivugo-purple-600 text-white' : 'bg-vivugo-sky-50 text-vivugo-sky-600'}`}><CloudSun size={24} weight="fill" /></span>
                    <div className="flex flex-wrap justify-end gap-1">
                      {active && <span className="badge badge-violet">Đang dùng</span>}
                      {isFallback && <span className="badge badge-sky">Dự phòng</span>}
                      {status && <span className={`badge badge-dot ${HEALTH[status.status].badge}`}>{HEALTH[status.status].text}</span>}
                    </div>
                  </div>
                  <h3 className="mt-4 text-lg font-extrabold text-vivugo-neutral-900">{META[p].name}</h3>
                  <p className="mt-1 flex-1 text-sm text-vivugo-neutral-500">{META[p].desc}</p>
                  <p className="mt-3 text-xs text-vivugo-neutral-400">
                    {status ? (status.reason ?? `${status.responseTimeMs ?? '—'} ms · kiểm tra ${timeAgo(status.checkedAt)}`) : 'Chưa kiểm tra'}
                  </p>
                  <div className="mt-5 flex gap-2">
                    <button type="button" className={active ? 'btn-secondary flex-1' : 'btn-violet flex-1'} disabled={active} onClick={() => pick(p)}>{active ? 'Nguồn chính' : 'Dùng làm nguồn chính'}</button>
                    <button type="button" className="btn-secondary" disabled={testing !== null} onClick={() => void test(p)}><Lightning size={16} /> {testing === p ? 'Đang thử…' : 'Thử'}</button>
                  </div>
                </div>
              );
            })}
          </div>

          <Panel title="Tự động chuyển nguồn" subtitle="Khi nguồn chính lỗi hoặc quá chậm, hệ thống tự lấy dữ liệu từ nguồn dự phòng." icon={<ShieldCheck size={20} />} actions={<Toggle checked={config.fallbackEnabled} onChange={(v) => setConfig((c) => (c ? { ...c, fallbackEnabled: v } : c))} label="Bật dự phòng" />}>
            <p className="text-sm text-vivugo-neutral-600">
              {config.fallbackEnabled ? <>Dự phòng: <strong>{META[config.fallbackProvider].name}</strong>.</> : 'Đang tắt — nếu nguồn chính lỗi, người dùng sẽ không thấy dữ liệu thời tiết.'}
            </p>
            {config.updatedAt && <p className="mt-2 text-xs text-vivugo-neutral-400">Cập nhật lần cuối {new Date(config.updatedAt).toLocaleString('vi-VN')}</p>}
          </Panel>
        </>
      )}
    </div>
  );
}
