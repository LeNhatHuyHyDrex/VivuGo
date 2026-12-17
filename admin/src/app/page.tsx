'use client';

/**
 * VivuGo Admin — dashboard.
 * Every number is read live from the backend (`/admin/overview`, `/admin/pulse`, weather status);
 * nothing on this page is a placeholder.
 */

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import {
  ArrowClockwise,
  ArrowRight,
  Bed,
  CalendarCheck,
  ChatCircleDots,
  CloudSun,
  CurrencyCircleDollar,
  FlagBanner,
  Handshake,
  Images,
  MapTrifold,
  Newspaper,
  Pulse,
  Star,
  UserPlus,
  UsersThree,
} from '@phosphor-icons/react';
import { ApiError, apiClient } from '@/lib/api-client';
import { useSession } from '@/lib/session';
import { BarChart, Donut, Panel, Skeleton, StatCard, formatVnd, timeAgo } from '@/components/ui/admin-ui';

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
type Pulse = {
  queues: { tripsPending: number; reviewsPending: number; mediaPending: number; reportsOpen: number; claimsPending: number; listingsPending: number; newsPending: number };
  trends: { days: string[]; users: number[]; trips: number[]; bookings: number[] };
  topDestinations: Array<{ name: string; trips: number }>;
  revenueMinor: number;
  activity: Array<{ kind: 'USER' | 'TRIP' | 'BOOKING'; id: string; title: string; detail: string; at: string; amountMinor?: number }>;
  generatedAt: string;
};
type ProviderStatus = { provider: 'OPEN_METEO' | 'WEATHER_API'; configured: boolean; status: 'HEALTHY' | 'UNAVAILABLE' | 'MISSING'; responseTimeMs?: number; reason?: string };

const DONUT_COLORS = ['#14B8A6', '#84CC16', '#F59E0B', '#0EA5E9', '#F43F5E'];

function errorText(caught: unknown, fallback: string) {
  return caught instanceof ApiError && caught.status === 401 ? 'Phiên đăng nhập đã hết hạn.' : fallback;
}

export default function AdminDashboardPage() {
  const { profile } = useSession();
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [pulse, setPulse] = useState<Pulse | null>(null);
  const [weather, setWeather] = useState<ProviderStatus[]>([]);
  const [weatherLoading, setWeatherLoading] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setWeatherLoading(true);
    setError('');
    // Weather status probes external providers and is the slowest call: don't let it hold back the
    // DB-backed cards, which render as soon as their own request lands.
    void apiClient
      .get<{ data: ProviderStatus[] }>('/admin/weather/status', { params: { lat: 16.0544, lng: 108.2022 } })
      .then((w) => setWeather(w.data))
      .catch(() => undefined)
      .finally(() => setWeatherLoading(false));
    const [o, p] = await Promise.allSettled([
      apiClient.get<{ data: AdminOverview }>('/admin/overview').then((r) => (setOverview(r.data), r)),
      apiClient.get<{ data: Pulse }>('/admin/pulse').then((r) => (setPulse(r.data), r)),
    ]);
    if (o.status === 'rejected' || p.status === 'rejected') {
      const reason = o.status === 'rejected' ? o.reason : (p as PromiseRejectedResult).reason;
      setError(errorText(reason, 'Không tải được đầy đủ số liệu từ backend.'));
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const hour = new Date().getHours();
  const greeting = hour < 11 ? 'Chào buổi sáng' : hour < 18 ? 'Chào buổi chiều' : 'Chào buổi tối';
  const q = pulse?.queues;
  const queueTotal = q ? Object.values(q).reduce((a, b) => a + b, 0) : 0;
  const labels = pulse?.trends.days.map((d) => `${d.slice(8, 10)}/${d.slice(5, 7)}`) ?? [];
  const destTotal = pulse?.topDestinations.reduce((a, b) => a + b.trips, 0) ?? 0;

  const queues = q
    ? [
        { href: '/community', label: 'Chuyến đi chờ duyệt', value: q.tripsPending, icon: <MapTrifold size={20} weight="duotone" />, tone: 'text-vivugo-sky-600 bg-vivugo-sky-50' },
        { href: '/community?tab=stays', label: 'Đánh giá chỗ ở chờ duyệt', value: q.reviewsPending, icon: <Star size={20} weight="duotone" />, tone: 'text-vivugo-amber-600 bg-vivugo-amber-50' },
        { href: '/media', label: 'Ảnh chờ duyệt', value: q.mediaPending, icon: <Images size={20} weight="duotone" />, tone: 'text-vivugo-purple-600 bg-vivugo-purple-50' },
        { href: '/community?tab=reports', label: 'Báo cáo vi phạm', value: q.reportsOpen, icon: <FlagBanner size={20} weight="duotone" />, tone: 'text-vivugo-red-600 bg-vivugo-red-50' },
        { href: '/partners', label: 'Hồ sơ đối tác', value: q.claimsPending, icon: <Handshake size={20} weight="duotone" />, tone: 'text-vivugo-mint-600 bg-vivugo-mint-50' },
        { href: '/news?status=PENDING', label: 'Bài viết chờ duyệt', value: q.newsPending ?? 0, icon: <Newspaper size={20} weight="duotone" />, tone: 'text-vivugo-purple-600 bg-vivugo-purple-50' },
        { href: '/listings', label: 'Cơ sở chờ duyệt', value: q.listingsPending, icon: <Bed size={20} weight="duotone" />, tone: 'text-vivugo-sky-700 bg-vivugo-sky-50' },
      ]
    : [];

  return (
    <div className="space-y-8">
      <header className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="page-title">
            {greeting}, {profile?.displayName?.split(' ').slice(-1)[0] || 'quản trị viên'} 👋
          </h1>
          <p className="page-subtitle">
            {queueTotal > 0 ? `Có ${queueTotal} việc đang chờ bạn xử lý.` : 'Không có việc nào đang chờ — mọi thứ đều ổn.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-2 rounded-xl border border-vivugo-neutral-200 bg-white px-4 py-2.5 text-xs font-bold text-vivugo-neutral-700">
            <CalendarCheck size={16} /> 14 ngày qua
          </span>
          <button type="button" className="btn-secondary" onClick={() => void load()} disabled={loading}>
            <ArrowClockwise size={16} className={loading ? 'animate-spin' : ''} /> Tải lại
          </button>
        </div>
      </header>

      {error && <div className="alert alert-error" role="alert">{error}</div>}

      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
        {overview ? (
          <>
            <StatCard label="Tổng người dùng" value={overview.users.total.toLocaleString('vi-VN')} icon={<UsersThree size={20} weight="fill" />} tone="sky" chip={<span className="badge badge-green">{overview.users.active ?? 0} hoạt động</span>} />
            <StatCard label="Đối tác" value={overview.partners.total} icon={<Handshake size={20} weight="fill" />} tone="violet" chip={<span className="badge badge-violet">{overview.partners.active ?? 0} đã xác minh</span>} />
            <StatCard label="Cơ sở lưu trú" value={overview.accommodations.total} icon={<Bed size={20} weight="fill" />} tone="green" chip={<span className="badge badge-sky">{overview.accommodations.active ?? 0} đang mở bán</span>} />
            <StatCard
              label="Doanh thu đặt phòng"
              value={pulse ? formatVnd(pulse.revenueMinor) : '—'}
              icon={<CurrencyCircleDollar size={20} weight="fill" />}
              tone="amber"
              chip={<span className="badge badge-amber">{overview.bookings.confirmed} đơn xác nhận</span>}
              hint={overview.bookings.pendingPayment ? `${overview.bookings.pendingPayment} chờ thanh toán` : undefined}
            />
          </>
        ) : loading ? (
          [0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-40" />)
        ) : (
          <div className="card p-6 text-sm text-vivugo-neutral-500 sm:col-span-2 xl:col-span-4">Không có dữ liệu tổng quan. Hãy thử tải lại.</div>
        )}
      </div>

      <Panel title="Việc cần xử lý" subtitle="Bấm vào từng hàng chờ để mở đúng trang duyệt" icon={<Pulse size={22} weight="duotone" />}>
        {q ? (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {queues.map((item) => (
              <Link key={item.label} href={item.href} className="group flex items-center gap-4 rounded-2xl border border-vivugo-neutral-200 bg-vivugo-neutral-50/60 p-4 transition hover:-translate-y-0.5 hover:border-vivugo-neutral-300 hover:bg-vivugo-neutral-0 hover:shadow-lift">
                <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${item.tone}`}>{item.icon}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-vivugo-neutral-800">{item.label}</p>
                  <p className="text-xs text-vivugo-neutral-500">{item.value > 0 ? 'Cần xử lý' : 'Đã xử lý hết'}</p>
                </div>
                <span className={`text-2xl font-extrabold ${item.value > 0 ? 'text-vivugo-neutral-900' : 'text-vivugo-neutral-300'}`}>{item.value}</span>
                <ArrowRight size={16} className="shrink-0 text-vivugo-neutral-400 transition group-hover:translate-x-0.5 group-hover:text-vivugo-sky-600" />
              </Link>
            ))}
          </div>
        ) : loading ? (
          <div className="grid gap-3 sm:grid-cols-3">{[0, 1, 2, 3, 4, 5].map((i) => <Skeleton key={i} className="h-20" />)}</div>
        ) : (
          <p className="py-8 text-center text-sm text-vivugo-neutral-500">Không tải được danh sách việc cần xử lý.</p>
        )}
      </Panel>

      <div className="grid gap-6 xl:grid-cols-3">
        <Panel className="xl:col-span-2" title="Hoạt động 14 ngày" subtitle="Tài khoản mới, lịch trình được tạo và đơn đặt phòng theo ngày">
          {pulse ? (
            <BarChart
              labels={labels}
              series={[
                { name: 'Người dùng mới', color: '#33D7D1', values: pulse.trends.users },
                { name: 'Lịch trình', color: '#0E7C76', values: pulse.trends.trips },
                { name: 'Đặt phòng', color: '#84CC16', values: pulse.trends.bookings },
              ]}
            />
          ) : loading ? (
            <Skeleton className="h-60" />
          ) : (
            <p className="py-12 text-center text-sm text-vivugo-neutral-500">Chưa tải được dữ liệu xu hướng.</p>
          )}
        </Panel>
        <Panel title="Điểm đến được lên lịch nhiều nhất" subtitle="Theo số lịch trình đã tạo">
          {pulse ? (
            pulse.topDestinations.length > 0 ? (
              <>
                <Donut parts={pulse.topDestinations.map((d, i) => ({ label: d.name, value: d.trips, color: DONUT_COLORS[i % DONUT_COLORS.length] }))} center={destTotal} caption="Lịch trình" />
                <ul className="mt-5 space-y-2.5">
                  {pulse.topDestinations.map((d, i) => (
                    <li key={d.name} className="flex items-center justify-between gap-3 text-sm">
                      <span className="flex min-w-0 items-center gap-2 font-semibold text-vivugo-neutral-700">
                        <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: DONUT_COLORS[i % DONUT_COLORS.length] }} />
                        <span className="truncate">{d.name}</span>
                      </span>
                      <span className="text-xs font-bold text-vivugo-neutral-500">{Math.round((d.trips / Math.max(destTotal, 1)) * 100)}%</span>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="py-10 text-center text-sm text-vivugo-neutral-500">Chưa có lịch trình nào.</p>
            )
          ) : loading ? (
            <Skeleton className="h-60" />
          ) : (
            <p className="py-10 text-center text-sm text-vivugo-neutral-500">Chưa tải được dữ liệu điểm đến.</p>
          )}
        </Panel>
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <Panel className="xl:col-span-2" title="Hoạt động gần đây" subtitle="Tài khoản, lịch trình và đơn đặt phòng mới nhất">
          {pulse ? (
            pulse.activity.length === 0 ? (
              <p className="py-8 text-center text-sm text-vivugo-neutral-500">Chưa có hoạt động.</p>
            ) : (
              <ul className="divide-y divide-vivugo-neutral-100">
                {pulse.activity.map((a) => (
                  <li key={`${a.kind}-${a.id}`} className="flex items-center gap-3 py-3 sm:gap-4">
                    <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${a.kind === 'USER' ? 'bg-vivugo-sky-50 text-vivugo-sky-600' : a.kind === 'TRIP' ? 'bg-vivugo-purple-50 text-vivugo-purple-600' : 'bg-vivugo-mint-50 text-vivugo-mint-600'}`}>
                      {a.kind === 'USER' ? <UserPlus size={18} weight="bold" /> : a.kind === 'TRIP' ? <MapTrifold size={18} weight="bold" /> : <CalendarCheck size={18} weight="bold" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-vivugo-neutral-800">{a.title}</p>
                      <p className="truncate text-xs text-vivugo-neutral-500">{a.detail}</p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-0.5 sm:flex-row sm:items-center sm:gap-4">
                      {a.amountMinor ? <span className="whitespace-nowrap text-xs font-bold text-vivugo-neutral-700 sm:text-sm">{formatVnd(a.amountMinor)}</span> : null}
                      <span className="whitespace-nowrap text-right text-xs text-vivugo-neutral-400 sm:w-24">{timeAgo(a.at)}</span>
                    </div>
                  </li>
                ))}
              </ul>
            )
          ) : loading ? (
            <Skeleton className="h-64" />
          ) : (
            <p className="py-8 text-center text-sm text-vivugo-neutral-500">Chưa tải được hoạt động gần đây.</p>
          )}
        </Panel>

        <Panel title="Sức khỏe tích hợp" subtitle="Kiểm tra trực tiếp khi tải trang">
          <ul className="space-y-3">
            {weather.length === 0 && <li className="text-sm text-vivugo-neutral-500">{weatherLoading ? 'Đang kiểm tra…' : 'Chưa đọc được trạng thái thời tiết.'}</li>}
            {weather.map((w) => (
              <li key={w.provider} className="flex items-center gap-3 rounded-2xl border border-vivugo-neutral-200 p-3.5">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-vivugo-sky-50 text-vivugo-sky-600"><CloudSun size={20} weight="duotone" /></span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-vivugo-neutral-800">{w.provider === 'OPEN_METEO' ? 'Open-Meteo' : 'WeatherAPI'}</p>
                  <p className="truncate text-xs text-vivugo-neutral-500">{w.reason ?? (w.responseTimeMs !== undefined ? `${w.responseTimeMs} ms` : 'Chưa cấu hình')}</p>
                </div>
                <span className={`badge badge-dot ${w.status === 'HEALTHY' ? 'badge-green' : w.status === 'MISSING' ? 'badge-slate' : 'badge-amber'}`}>
                  {w.status === 'HEALTHY' ? 'Ổn định' : w.status === 'MISSING' ? 'Chưa cấu hình' : 'Gián đoạn'}
                </span>
              </li>
            ))}
            {profile?.roles?.includes('OWNER') && (
              <li>
                <Link href="/ai-control" className="flex items-center gap-3 rounded-2xl border border-vivugo-neutral-200 p-3.5 transition hover:border-vivugo-purple-200 hover:bg-vivugo-purple-50/40">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-vivugo-purple-50 text-vivugo-purple-600"><ChatCircleDots size={20} weight="duotone" /></span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-vivugo-neutral-800">Trung tâm AI</p>
                    <p className="text-xs text-vivugo-neutral-500">Nhà cung cấp, prompt, lịch sử và token</p>
                  </div>
                  <ArrowRight size={16} className="shrink-0 text-vivugo-neutral-400" />
                </Link>
              </li>
            )}
          </ul>
        </Panel>
      </div>
    </div>
  );
}
