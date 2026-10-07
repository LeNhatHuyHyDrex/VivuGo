'use client';

import { useCallback, useEffect, useState } from 'react';

const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000/v1';

export interface WeatherResponse {
  location: { lat: number; lng: number };
  date: string;
  timezone: string;
  condition: string;
  conditionText?: string;
  conditionIconUrl?: string;
  temperatureC: number;
  feelsLikeC?: number;
  minTemperatureC?: number;
  maxTemperatureC?: number;
  precipitationMm?: number;
  precipitationProbability: number;
  humidity?: number;
  windKph?: number;
  windDirectionDegrees?: number;
  sunrise?: string;
  sunset?: string;
  source: 'DEMO_ADAPTER' | 'WEATHER_PROVIDER';
  providerUsed?: string;
  fallbackUsed?: boolean;
  freshness: 'FRESH' | 'STALE' | 'UNAVAILABLE';
  fetchedAt: string;
  cache: { hit: boolean; stale: boolean; ttlSeconds: number };
}

const conditions: Record<string, string> = {
  clear: 'Trời quang',
  partly_cloudy: 'Ít mây',
  cloudy: 'Nhiều mây',
  fog: 'Có sương mù',
  drizzle: 'Mưa phùn',
  rain: 'Có mưa',
  snow: 'Có tuyết',
  showers: 'Mưa rào',
  thunderstorm: 'Có giông',
  unknown: 'Chưa xác định',
};

export interface WeatherPanelProps {
  lat: number;
  lng: number;
  /** Optional override for deterministic tests. Defaults to today (UTC). */
  date?: string;
}

export function WeatherPanel({ lat, lng, date }: WeatherPanelProps) {
  const [weather, setWeather] = useState<WeatherResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    const targetDate = date ?? new Date().toISOString().slice(0, 10);
    try {
      const response = await fetch(`${API_BASE}/weather?lat=${lat}&lng=${lng}&date=${targetDate}`, {
        cache: 'no-store',
      });
      if (!response.ok) {
        setWeather(null);
        setError('Thông tin thời tiết tạm thời chưa khả dụng.');
        return;
      }
      setWeather((await response.json()) as WeatherResponse);
    } catch {
      setWeather(null);
      setError('Không kết nối được dịch vụ thời tiết. Kiểm tra backend đang chạy.');
    } finally {
      setLoading(false);
    }
  }, [lat, lng, date]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="mt-4 animate-pulse rounded-2xl bg-vivugo-sky-50 p-5 text-sm text-vivugo-neutral-500"
      >
        Đang tải thời tiết…
      </div>
    );
  }

  if (error || !weather) {
    return (
      <div
        role="alert"
        className="mt-4 rounded-2xl border border-vivugo-amber-100 bg-vivugo-amber-50 p-5 text-sm text-vivugo-amber-700"
      >
        <p>{error || 'Thông tin thời tiết tạm thời chưa khả dụng.'}</p>
        <button type="button" onClick={load} className="btn-secondary mt-3 px-4 py-2 text-sm">
          Thử lại
        </button>
      </div>
    );
  }

  const stale = weather.freshness === 'STALE' || weather.cache.stale;
  return (
    <div className="mt-4">
      {(stale || weather.fallbackUsed) && (
        <div
          role="status"
          className="mb-3 rounded-xl border border-vivugo-amber-100 bg-vivugo-amber-50 p-3 text-xs text-vivugo-amber-700"
        >
          {stale && <p>Dữ liệu thời tiết có thể đã cũ, hãy kiểm tra lại trước khi lên đường.</p>}
          {weather.fallbackUsed && (
            <p>
              Đang dùng provider dự phòng{weather.providerUsed ? `: ${weather.providerUsed}` : ''}.
            </p>
          )}
        </div>
      )}
      <div className="grid gap-3 rounded-2xl bg-vivugo-sky-50 p-5 sm:grid-cols-3">
        <div>
          <p className="text-sm text-vivugo-neutral-500">Điều kiện</p>
          <p className="mt-1 font-semibold">
            {weather.conditionText ?? conditions[weather.condition] ?? conditions.unknown}
          </p>
        </div>
        <div>
          <p className="text-sm text-vivugo-neutral-500">Nhiệt độ</p>
          <p className="mt-1 font-semibold">
            {weather.temperatureC}°C
            {weather.feelsLikeC !== undefined ? ` · cảm giác ${weather.feelsLikeC}°C` : ''}
            {weather.minTemperatureC !== undefined && weather.maxTemperatureC !== undefined
              ? ` · ${weather.minTemperatureC}–${weather.maxTemperatureC}°C`
              : ''}
          </p>
        </div>
        <div>
          <p className="text-sm text-vivugo-neutral-500">Khả năng mưa</p>
          <p className="mt-1 font-semibold">{weather.precipitationProbability}%</p>
        </div>
        {weather.humidity !== undefined && (
          <div>
            <p className="text-sm text-vivugo-neutral-500">Độ ẩm</p>
            <p className="mt-1 font-semibold">{weather.humidity}%</p>
          </div>
        )}
        {weather.windKph !== undefined && (
          <div>
            <p className="text-sm text-vivugo-neutral-500">Gió</p>
            <p className="mt-1 font-semibold">{weather.windKph} km/h</p>
          </div>
        )}
        {(weather.sunrise || weather.sunset) && (
          <div>
            <p className="text-sm text-vivugo-neutral-500">Mặt trời</p>
            <p className="mt-1 font-semibold">
              {weather.sunrise ? `↑ ${weather.sunrise}` : ''}
              {weather.sunrise && weather.sunset ? ' · ' : ''}
              {weather.sunset ? `↓ ${weather.sunset}` : ''}
            </p>
          </div>
        )}
      </div>
      <p className="mt-2 text-xs text-vivugo-neutral-400">
        Nguồn: {weather.providerUsed ?? weather.source} · {weather.freshness}
        {weather.cache.hit ? ' · cache' : ''} · {weather.timezone}
      </p>
    </div>
  );
}

export default WeatherPanel;
