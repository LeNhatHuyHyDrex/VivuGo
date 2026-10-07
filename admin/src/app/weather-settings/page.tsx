'use client';

import { useCallback, useEffect, useState } from 'react';
import { ApiError, apiClient } from '@/lib/api-client';

type Provider = 'OPEN_METEO' | 'WEATHER_API';
type Configuration = {
  activeProvider: Provider;
  fallbackEnabled: boolean;
  fallbackProvider: Provider;
  updatedAt?: string;
};
type ProviderStatus = {
  provider: Provider;
  configured: boolean;
  status: 'HEALTHY' | 'UNAVAILABLE' | 'MISSING';
  responseTimeMs?: number;
  checkedAt: string;
  reason?: string;
};

const coordinates = { lat: 16.0544, lng: 108.2022 };
const ENDPOINT = '/admin/weather';

function describeError(caught: unknown, fallback: string): string {
  if (caught instanceof ApiError) {
    if (caught.status === 401) return 'Phiên Admin chưa sẵn sàng. Hãy đăng nhập lại.';
    if (caught.status === 403) return 'Tài khoản Admin chưa có quyền quản lý cấu hình weather.';
  }
  return fallback;
}

export default function WeatherSettingsPage() {
  const [configuration, setConfiguration] = useState<Configuration>({
    activeProvider: 'OPEN_METEO',
    fallbackEnabled: true,
    fallbackProvider: 'WEATHER_API',
  });
  const [statuses, setStatuses] = useState<ProviderStatus[]>([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setBusy(true);
    setError('');
    try {
      const [config, health] = await Promise.all([
        apiClient.get<{ data: Configuration }>(`${ENDPOINT}/config`),
        apiClient.get<{ data: ProviderStatus[] }>(`${ENDPOINT}/status`, { params: coordinates }),
      ]);
      setConfiguration(config.data);
      setStatuses(health.data);
    } catch (value) {
      setError(describeError(value, 'Không thể tải cấu hình weather.'));
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function save() {
    setBusy(true);
    setNotice('');
    setError('');
    try {
      const saved = await apiClient.patch<{ data: Configuration }>(
        `${ENDPOINT}/config`,
        configuration
      );
      setConfiguration(saved.data);
      setNotice('Đã lưu cấu hình Weather Provider.');
      await load();
    } catch (value) {
      setError(describeError(value, 'Không thể lưu cấu hình.'));
    } finally {
      setBusy(false);
    }
  }

  async function testProvider(provider: Provider) {
    setBusy(true);
    setNotice('');
    setError('');
    try {
      const status = await apiClient.post<{ data: ProviderStatus }>(
        `${ENDPOINT}/providers/${provider}/test`,
        coordinates
      );
      setStatuses((current) => [
        ...current.filter((item) => item.provider !== provider),
        status.data,
      ]);
      setNotice(
        `${provider === 'OPEN_METEO' ? 'Open-Meteo' : 'WeatherAPI'}: ${status.data.status}.`
      );
    } catch (value) {
      setError(describeError(value, 'Không thể kiểm tra provider.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <header>
        <p className="text-xs font-semibold tracking-[0.16em] text-vivugo-purple-600">
          ADMIN · PROVIDER SETTINGS
        </p>
        <h1 className="mt-2 text-3xl font-bold text-vivugo-neutral-900">Weather Provider</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-vivugo-neutral-500">
          Chọn provider backend sử dụng. Khóa WeatherAPI không được gửi tới hoặc hiển thị trong
          Admin.
        </p>
      </header>

      {error && (
        <p role="alert" className="rounded-xl bg-vivugo-red-50 p-4 text-sm text-vivugo-red-700">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="rounded-xl bg-vivugo-mint-50 p-4 text-sm text-vivugo-mint-700">
          {notice}
        </p>
      )}

      <section className="card p-6" aria-labelledby="weather-config-heading">
        <h2 id="weather-config-heading" className="text-lg font-semibold">
          Cấu hình
        </h2>
        <div className="mt-5 grid gap-6 lg:grid-cols-2">
          <fieldset>
            <legend className="text-sm font-medium text-vivugo-neutral-700">Active provider</legend>
            <div className="mt-3 space-y-3">
              {(['OPEN_METEO', 'WEATHER_API'] as Provider[]).map((provider) => (
                <label
                  key={provider}
                  className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border border-vivugo-neutral-200 p-3"
                >
                  <input
                    type="radio"
                    name="active-provider"
                    checked={configuration.activeProvider === provider}
                    onChange={() =>
                      setConfiguration((value) => ({
                        ...value,
                        activeProvider: provider,
                        fallbackProvider: provider === 'OPEN_METEO' ? 'WEATHER_API' : 'OPEN_METEO',
                      }))
                    }
                  />
                  <span className="font-medium">
                    {provider === 'OPEN_METEO' ? 'Open-Meteo' : 'WeatherAPI'}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          <div className="space-y-4">
            <label className="flex min-h-12 items-center justify-between rounded-xl border border-vivugo-neutral-200 p-3">
              <span className="text-sm font-medium">Automatic fallback</span>
              <input
                type="checkbox"
                checked={configuration.fallbackEnabled}
                onChange={(event) =>
                  setConfiguration((value) => ({ ...value, fallbackEnabled: event.target.checked }))
                }
              />
            </label>
            <label className="block text-sm font-medium text-vivugo-neutral-700">
              Fallback provider
              <select
                className="input-field mt-2"
                value={configuration.fallbackProvider}
                disabled={!configuration.fallbackEnabled}
                onChange={(event) =>
                  setConfiguration((value) => ({
                    ...value,
                    fallbackProvider: event.target.value as Provider,
                  }))
                }
              >
                <option value="OPEN_METEO" disabled={configuration.activeProvider === 'OPEN_METEO'}>
                  Open-Meteo
                </option>
                <option
                  value="WEATHER_API"
                  disabled={configuration.activeProvider === 'WEATHER_API'}
                >
                  WeatherAPI
                </option>
              </select>
            </label>
          </div>
        </div>
        <div className="mt-6 flex flex-wrap gap-3">
          <button type="button" className="btn-primary" disabled={busy} onClick={() => void save()}>
            {busy ? 'Đang xử lý…' : 'Save changes'}
          </button>
          <button
            type="button"
            className="btn-secondary"
            disabled={busy}
            onClick={() => void load()}
          >
            Refresh status
          </button>
        </div>
        {configuration.updatedAt && (
          <p className="mt-3 text-xs text-vivugo-neutral-500">
            Cập nhật lần cuối: {new Date(configuration.updatedAt).toLocaleString('vi-VN')}
          </p>
        )}
      </section>

      <section className="card" aria-labelledby="provider-status-heading">
        <div className="border-b border-vivugo-neutral-200 p-5">
          <h2 id="provider-status-heading" className="font-semibold">
            Provider status
          </h2>
        </div>
        <div className="divide-y divide-vivugo-neutral-200">
          {(['OPEN_METEO', 'WEATHER_API'] as Provider[]).map((provider) => {
            const status = statuses.find((item) => item.provider === provider);
            return (
              <div
                key={provider}
                className="grid gap-3 p-5 sm:grid-cols-[1fr_auto_auto] sm:items-center"
              >
                <div>
                  <p className="font-semibold">
                    {provider === 'OPEN_METEO' ? 'Open-Meteo' : 'WeatherAPI'}
                  </p>
                  <p className="mt-1 text-xs text-vivugo-neutral-500">
                    {status?.reason ??
                      (status?.responseTimeMs !== undefined
                        ? `${status.responseTimeMs} ms · ${new Date(status.checkedAt).toLocaleString('vi-VN')}`
                        : 'Chưa kiểm tra')}
                  </p>
                </div>
                <span
                  className={`w-fit rounded-full px-2.5 py-1 text-xs font-semibold ${status?.status === 'HEALTHY' ? 'bg-vivugo-mint-50 text-vivugo-mint-700' : 'bg-vivugo-amber-50 text-vivugo-amber-700'}`}
                >
                  {status?.status ?? 'NOT CHECKED'}
                </span>
                <button
                  type="button"
                  className="btn-secondary text-sm"
                  disabled={busy}
                  onClick={() => void testProvider(provider)}
                >
                  Test provider
                </button>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
