'use client';

/**
 * VivuGo Admin — Dashboard home.
 *
 * Aggregates the admin signals exposed by the local backend: entity counts
 * (`GET /v1/admin/overview`), AI Control metrics (`GET /v1/ai/control`) and Weather
 * provider health (`GET /v1/admin/weather/status`). Every tile reads a real value —
 * the page never shows placeholder numbers.
 */

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { ApiError, apiClient, isAuthRequiredError } from '@/lib/api-client';

type AiMetrics = {
  window: string;
  requests: number;
  succeeded: number;
  validationFailures: number;
  averageLatencyMs: number;
};

type OverviewCount = { total: number; active?: number };

type AdminOverview = {
  users: OverviewCount;
  places: OverviewCount;
  partners: OverviewCount;
  accommodations: OverviewCount;
  bookings: OverviewCount & { pendingPayment: number; confirmed: number };
  claims: OverviewCount & { pendingReview: number };
  generatedAt: string;
};

type WeatherProvider = 'OPEN_METEO' | 'WEATHER_API';
type ProviderStatus = {
  provider: WeatherProvider;
  configured: boolean;
  status: 'HEALTHY' | 'UNAVAILABLE' | 'MISSING';
  responseTimeMs?: number;
  checkedAt: string;
  reason?: string;
};

const WEATHER_COORDINATES = { lat: 16.0544, lng: 108.2022 };

function describeError(caught: unknown, fallback: string): string {
  if (caught instanceof ApiError) {
    if (caught.status === 401) return 'Phiên Admin đã hết hạn. Hãy đăng nhập lại.';
    if (caught.status === 403) return 'Tài khoản Admin chưa có quyền đọc chỉ số vận hành.';
    if (isAuthRequiredError(caught)) return fallback;
    return caught.message || fallback;
  }
  return fallback;
}

export default function AdminDashboardPage() {
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [metrics, setMetrics] = useState<AiMetrics | null>(null);
  const [statuses, setStatuses] = useState<ProviderStatus[]>([]);
  const [loading, setLoading] = useState(true);
  const [overviewError, setOverviewError] = useState('');
  const [aiError, setAiError] = useState('');
  const [weatherError, setWeatherError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setOverviewError('');
    setAiError('');
    setWeatherError('');

    const [overviewResult, ai, weather] = await Promise.allSettled([
      apiClient.get<{ data: AdminOverview }>('/admin/overview'),
      apiClient.get<{ data: { metrics: AiMetrics } }>('/ai/control'),
      apiClient.get<{ data: ProviderStatus[] }>('/admin/weather/status', {
        params: WEATHER_COORDINATES,
      }),
    ]);

    if (overviewResult.status === 'fulfilled') setOverview(overviewResult.value.data);
    else {
      setOverview(null);
      setOverviewError(
        describeError(overviewResult.reason, 'Không thể đọc số liệu tổng hợp từ backend.')
      );
    }

    if (ai.status === 'fulfilled') setMetrics(ai.value.data.metrics);
    else {
      setMetrics(null);
      setAiError(describeError(ai.reason, 'Không thể đọc chỉ số AI Control từ backend.'));
    }

    if (weather.status === 'fulfilled') setStatuses(weather.value.data);
    else {
      setStatuses([]);
      setWeatherError(describeError(weather.reason, 'Không thể đọc trạng thái provider weather.'));
    }

    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const successRate =
    metrics && metrics.requests > 0
      ? `${((metrics.succeeded / metrics.requests) * 100).toFixed(1)}%`
      : '—';

  return (
    <div className="space-y-6">
      <div className="relative overflow-hidden rounded-2xl bg-vivugo-neutral-900 p-6 text-white shadow-[0_16px_40px_rgba(28,30,28,0.14)] sm:p-8">
        <div className="absolute -right-16 -top-20 h-56 w-56 rounded-full border border-vivugo-purple-300/20" aria-hidden="true" />
        <div className="absolute -bottom-24 right-28 h-48 w-48 rounded-full border border-vivugo-teal-300/20" aria-hidden="true" />
        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-vivugo-teal-200">VivuGo operations room</p>
            <h1 className="mt-3 text-3xl font-semibold tracking-[-0.03em]">Tổng quan vận hành</h1>
            <p className="mt-2 max-w-xl text-sm leading-6 text-white/65">
              Nhìn thấy điều cần xử lý trước: dữ liệu, đối tác, booking và các điểm cần review.
            </p>
          </div>
        <button
          type="button"
          className="btn-secondary border-white/20 bg-white/10 text-white hover:bg-white/20 hover:text-white text-sm"
          disabled={loading}
          onClick={() => void load()}
        >
          {loading ? 'Đang tải…' : 'Tải lại dữ liệu'}
        </button>
        </div>
      </div>

      <section aria-labelledby="admin-actions-heading" className="space-y-3">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-vivugo-teal-700">Lối tắt vận hành</p>
            <h2 id="admin-actions-heading" className="mt-1 text-lg font-semibold text-vivugo-neutral-900">Xử lý công việc đang chờ</h2>
          </div>
          <span className="hidden text-xs text-vivugo-neutral-400 sm:block">Đi tới đúng queue, không cần nhớ URL</span>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { href: '/media', title: 'Duyệt media', desc: 'Ảnh chờ duyệt', tone: 'bg-vivugo-purple-50 text-vivugo-purple-700' },
            { href: '/claims', title: 'Review claims', desc: 'Hồ sơ đối tác', tone: 'bg-vivugo-sky-50 text-vivugo-sky-700' },
            { href: '/bookings', title: 'Booking & payment', desc: 'Theo dõi giao dịch', tone: 'bg-vivugo-teal-50 text-vivugo-teal-700' },
            { href: '/ai-control', title: 'AI Control', desc: 'Grounding & traces', tone: 'bg-vivugo-amber-50 text-vivugo-amber-700' },
          ].map((action) => (
            <Link key={action.href} href={action.href} className="group rounded-2xl border border-vivugo-neutral-200 bg-white p-4 transition hover:-translate-y-0.5 hover:border-vivugo-teal-300 hover:shadow-md">
              <span className={`inline-flex rounded-xl px-2.5 py-1 text-xs font-semibold ${action.tone}`}>{action.title}</span>
              <span className="mt-3 flex items-center justify-between gap-2 text-sm font-medium text-vivugo-neutral-800"><span>{action.desc}</span><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M4 10h11m-4-4 4 4-4 4" /></svg></span>
            </Link>
          ))}
        </div>
      </section>

      {/* Entity counts */}
      <section aria-labelledby="entity-counts-heading" className="space-y-4">
        <h2 id="entity-counts-heading" className="font-semibold text-vivugo-neutral-900">
          Người dùng · Địa điểm · Đối tác · Đặt phòng
        </h2>

        {loading && !overview ? (
          <p role="status" className="text-sm text-vivugo-neutral-500">
            Đang tải số liệu tổng hợp…
          </p>
        ) : overviewError ? (
          <div role="alert" className="rounded-xl bg-vivugo-red-50 p-4 text-sm text-vivugo-red-700">
            <p>{overviewError}</p>
            <button
              type="button"
              className="btn-secondary mt-3 text-sm"
              onClick={() => void load()}
            >
              Thử lại
            </button>
          </div>
        ) : overview ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                label: 'Người dùng',
                value: overview.users.total,
                meta: `${overview.users.active ?? 0} đang hoạt động`,
              },
              {
                label: 'Địa điểm',
                value: overview.places.total,
                meta: 'trong catalog',
              },
              {
                label: 'Đối tác',
                value: overview.partners.total,
                meta: `${overview.partners.active ?? 0} đã xác minh`,
              },
              {
                label: 'Lưu trú',
                value: overview.accommodations.total,
                meta: `${overview.accommodations.active ?? 0} đang hoạt động`,
              },
              {
                label: 'Đặt phòng',
                value: overview.bookings.total,
                meta: `${overview.bookings.confirmed} đã xác nhận`,
              },
              {
                label: 'Chờ thanh toán',
                value: overview.bookings.pendingPayment,
                meta: 'booking đang giữ chỗ',
              },
              {
                label: 'Claim cần review',
                value: overview.claims.pendingReview,
                meta: `${overview.claims.total} tổng hồ sơ`,
              },
            ].map((stat) => (
              <div key={stat.label} className="card p-5">
                <p className="text-sm text-vivugo-neutral-500">{stat.label}</p>
                <p className="mt-1 text-3xl font-bold text-vivugo-neutral-900">{stat.value}</p>
                <p className="mt-1 text-xs text-vivugo-neutral-400">{stat.meta}</p>
              </div>
            ))}
          </div>
        ) : null}
        {overview && (
          <p className="text-xs text-vivugo-neutral-400">
            Số liệu tính lúc {new Date(overview.generatedAt).toLocaleString('vi-VN')} · đọc trực
            tiếp từ database.
          </p>
        )}
      </section>

      {/* AI Control signals */}
      <section aria-labelledby="ai-signals-heading" className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 id="ai-signals-heading" className="font-semibold text-vivugo-neutral-900">
            AI vận hành
          </h2>
          <Link href="/ai-control" className="text-sm font-semibold text-vivugo-teal-700">
            Mở AI Control →
          </Link>
        </div>

        {loading && !metrics ? (
          <p role="status" className="text-sm text-vivugo-neutral-500">
            Đang tải chỉ số AI…
          </p>
        ) : aiError ? (
          <div role="alert" className="rounded-xl bg-vivugo-red-50 p-4 text-sm text-vivugo-red-700">
            <p>{aiError}</p>
            <button
              type="button"
              className="btn-secondary mt-3 text-sm"
              onClick={() => void load()}
            >
              Thử lại
            </button>
          </div>
        ) : metrics ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                label: 'AI requests',
                value: String(metrics.requests),
                meta: metrics.window,
                color: 'text-vivugo-purple-500',
              },
              {
                label: 'Tỉ lệ thành công',
                value: successRate,
                meta: `${metrics.succeeded} thành công`,
                color: 'text-vivugo-teal-700',
              },
              {
                label: 'Validation failures',
                value: String(metrics.validationFailures),
                meta: 'cần review',
                color: 'text-vivugo-amber-500',
              },
              {
                label: 'Độ trễ trung bình',
                value: `${metrics.averageLatencyMs} ms`,
                meta: 'trong ngân sách',
                color: 'text-vivugo-sky-500',
              },
            ].map((stat) => (
              <div key={stat.label} className="card p-5">
                <p className="text-sm text-vivugo-neutral-500">{stat.label}</p>
                <p className={`mt-1 text-3xl font-bold ${stat.color}`}>{stat.value}</p>
                <p className="mt-1 text-xs text-vivugo-neutral-400">{stat.meta}</p>
              </div>
            ))}
          </div>
        ) : null}
      </section>

      {/* Weather provider health */}
      <section aria-labelledby="weather-signals-heading" className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 id="weather-signals-heading" className="font-semibold text-vivugo-neutral-900">
            Tích hợp Weather
          </h2>
          <Link href="/weather-settings" className="text-sm font-semibold text-vivugo-teal-700">
            Cấu hình provider →
          </Link>
        </div>

        {loading && statuses.length === 0 ? (
          <p role="status" className="text-sm text-vivugo-neutral-500">
            Đang kiểm tra provider…
          </p>
        ) : weatherError ? (
          <div role="alert" className="rounded-xl bg-vivugo-red-50 p-4 text-sm text-vivugo-red-700">
            <p>{weatherError}</p>
            <button
              type="button"
              className="btn-secondary mt-3 text-sm"
              onClick={() => void load()}
            >
              Thử lại
            </button>
          </div>
        ) : statuses.length === 0 ? (
          <div className="card p-6 text-center" role="status">
            <p className="text-sm text-vivugo-neutral-500">
              Chưa có provider weather nào được kiểm tra.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {statuses.map((status) => (
              <div key={status.provider} className="card p-5">
                <div className="flex items-center justify-between gap-3">
                  <p className="font-semibold text-vivugo-neutral-900">
                    {status.provider === 'OPEN_METEO' ? 'Open-Meteo' : 'WeatherAPI'}
                  </p>
                  <span
                    className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                      status.status === 'HEALTHY'
                        ? 'bg-vivugo-mint-50 text-vivugo-mint-700'
                        : status.status === 'MISSING'
                          ? 'bg-vivugo-neutral-100 text-vivugo-neutral-500'
                          : 'bg-vivugo-amber-50 text-vivugo-amber-700'
                    }`}
                  >
                    {status.status}
                  </span>
                </div>
                <p className="mt-2 text-xs text-vivugo-neutral-500">
                  {status.reason ??
                    (status.responseTimeMs !== undefined
                      ? `${status.responseTimeMs} ms · ${new Date(status.checkedAt).toLocaleString('vi-VN')}`
                      : 'Chưa kiểm tra')}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
