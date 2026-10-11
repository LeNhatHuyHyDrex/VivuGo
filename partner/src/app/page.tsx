'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Buildings, CalendarCheck, CheckCircle, Clock, Coins, Plus, WarningCircle } from '@phosphor-icons/react';
import { useSession } from '@/lib/session';
import { BOOKING_STATUS, LISTING_STATUS, describeError, partnerApi, todayIso, typeLabel, type Listing, type PartnerBooking } from '@/lib/partner-api';
import { EmptyState, Panel, Skeleton, StatCard, formatVnd } from '@/components/ui';

const REVENUE_STATUSES = new Set(['PAID', 'CONFIRMED', 'COMPLETED']);

export default function PartnerHomePage() {
  const { profile } = useSession();
  const [listings, setListings] = useState<Listing[] | null>(null);
  const [bookings, setBookings] = useState<PartnerBooking[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    Promise.all([partnerApi.listings(), partnerApi.bookings().catch(() => [] as PartnerBooking[])])
      .then(([l, b]) => {
        if (!alive) return;
        setListings(l);
        setBookings(b);
      })
      .catch((caught) => alive && (setListings([]), setError(describeError(caught, 'Không tải được dữ liệu.'))));
    return () => {
      alive = false;
    };
  }, []);

  const names = useMemo(() => new Map((listings ?? []).map((l) => [l.id, l.name])), [listings]);
  const today = todayIso();
  const upcoming = bookings.filter((b) => b.checkInDate >= today && (b.status === 'CONFIRMED' || b.status === 'PAID')).sort((a, b) => a.checkInDate.localeCompare(b.checkInDate));
  const revenue = bookings.filter((b) => REVENUE_STATUSES.has(b.status)).reduce((sum, b) => sum + b.totalMinor, 0);
  const live = (listings ?? []).filter((l) => l.status === 'ACTIVE').length;
  const todo = (listings ?? []).filter((l) => l.status === 'DRAFT' || l.status === 'REJECTED');
  const pending = (listings ?? []).filter((l) => l.status === 'PENDING_REVIEW');
  const firstName = (profile?.displayName || '').trim();

  return (
    <div className="space-y-8">
      <section className="relative overflow-hidden rounded-3xl bg-vivugo-lagoon-900 p-7 text-white sm:p-9">
        <div className="pointer-events-none absolute -right-16 -top-20 h-72 w-72 rounded-full bg-vivugo-teal-500/30 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 left-1/3 h-64 w-64 rounded-full bg-vivugo-sky-500/20 blur-3xl" />
        <div className="relative flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-vivugo-teal-300">Kênh đối tác</p>
            <h1 className="mt-2 text-3xl font-black leading-tight sm:text-4xl">Xin chào{firstName ? `, ${firstName}` : ''} 👋</h1>
            <p className="mt-2 max-w-xl text-sm text-slate-300">
              {listings === null
                ? 'Đang tải tình hình cơ sở của bạn…'
                : listings.length === 0
                  ? 'Bạn chưa có cơ sở nào. Đăng cơ sở đầu tiên để bắt đầu nhận khách từ VivuGo.'
                  : `${live} cơ sở đang mở bán · ${pending.length} đang chờ duyệt · ${upcoming.length} lượt khách sắp đến.`}
            </p>
          </div>
          <Link href="/listings/new" className="btn-primary self-start md:self-auto">
            <Plus size={16} weight="bold" /> Đăng cơ sở mới
          </Link>
        </div>
      </section>

      {error && <p role="alert" className="alert alert-error">{error}</p>}

      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Cơ sở" value={listings === null ? '—' : listings.length} icon={<Buildings size={20} />} hint={`${live} đang mở bán`} />
        <StatCard label="Chờ duyệt" value={listings === null ? '—' : pending.length} icon={<Clock size={20} />} tone="amber" hint="Quản trị viên đang xem xét" />
        <StatCard label="Khách sắp đến" value={upcoming.length} icon={<CalendarCheck size={20} />} tone="sky" hint="Đơn đã thanh toán/xác nhận" />
        <StatCard label="Doanh thu ghi nhận" value={formatVnd(revenue)} icon={<Coins size={20} />} tone="green" hint="Từ đơn đã thanh toán" />
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <Panel title="Việc cần làm" subtitle="Hoàn thiện hồ sơ để gửi duyệt và mở bán" icon={<WarningCircle size={20} />}>
          {listings === null ? (
            <div className="space-y-3"><Skeleton className="h-16" /><Skeleton className="h-16" /></div>
          ) : listings.length === 0 ? (
            <EmptyState icon={<Buildings size={26} />} title="Chưa có cơ sở nào" text="Khách sạn, homestay, villa, nhà nghỉ… đều đăng được. Chỉ mất khoảng 10 phút." action={<Link href="/listings/new" className="btn-primary">Đăng cơ sở đầu tiên</Link>} />
          ) : todo.length === 0 && pending.length === 0 ? (
            <p className="alert alert-ok"><CheckCircle size={18} weight="fill" className="shrink-0" /> Mọi cơ sở đều đã gửi duyệt hoặc đang hoạt động. Tuyệt vời!</p>
          ) : (
            <ul className="space-y-3">
              {[...todo, ...pending].map((l) => (
                <li key={l.id}>
                  <Link href={`/listings/${l.id}`} className="card card-hover flex items-center justify-between gap-4 p-4">
                    <div className="min-w-0">
                      <p className="truncate font-bold text-vivugo-neutral-900">{l.name}</p>
                      <p className="mt-0.5 text-xs text-vivugo-neutral-500">
                        {typeLabel(l.type)} · {l.city} ·{' '}
                        {l.status === 'PENDING_REVIEW' ? 'Đang chờ quản trị viên duyệt' : l.status === 'REJECTED' ? 'Bị từ chối — xem lý do và sửa lại' : 'Chưa gửi duyệt'}
                      </p>
                    </div>
                    <span className={`badge ${LISTING_STATUS[l.status].tone}`}>{LISTING_STATUS[l.status].label}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="Khách sắp đến" subtitle="Theo ngày nhận phòng gần nhất" icon={<CalendarCheck size={20} />} actions={<Link href="/booking-inbox" className="inline-flex items-center gap-1 text-xs font-bold text-vivugo-teal-700 hover:underline">Tất cả <ArrowRight size={12} /></Link>}>
          {upcoming.length === 0 ? (
            <p className="rounded-2xl bg-vivugo-neutral-50 p-6 text-center text-sm text-vivugo-neutral-500">Chưa có khách nào sắp đến.</p>
          ) : (
            <ul className="divide-y divide-vivugo-neutral-100">
              {upcoming.slice(0, 6).map((b) => (
                <li key={b.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-vivugo-neutral-900">{b.guestName || 'Khách'}</p>
                    <p className="text-xs text-vivugo-neutral-500">{names.get(b.accommodationId) ?? 'Cơ sở'} · {b.checkInDate} · {b.nights} đêm</p>
                  </div>
                  <span className={`badge ${BOOKING_STATUS[b.status].tone}`}>{BOOKING_STATUS[b.status].label}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <Panel title="Quy trình mở bán trên VivuGo">
        <ol className="grid gap-4 md:grid-cols-4">
          {[
            ['Tạo hồ sơ', 'Loại hình, địa chỉ, mô tả, tiện nghi.'],
            ['Ảnh & phòng', 'Thêm ảnh thật, tạo loại phòng, đặt giá và số phòng trống theo ngày.'],
            ['Chính sách & gửi duyệt', 'Thêm chính sách huỷ/nhận phòng, bấm “Gửi duyệt”.'],
            ['Mở bán', 'Quản trị viên duyệt xong, khách đặt được ngay trên VivuGo.'],
          ].map(([title, text], i) => (
            <li key={title} className="rounded-2xl border border-vivugo-neutral-200 bg-vivugo-neutral-50 p-5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl text-sm font-black text-white" style={{ backgroundImage: 'linear-gradient(135deg,#33D7D1,#00A8A2)' }}>{i + 1}</span>
              <p className="mt-3 font-bold text-vivugo-neutral-900">{title}</p>
              <p className="mt-1 text-xs leading-5 text-vivugo-neutral-500">{text}</p>
            </li>
          ))}
        </ol>
      </Panel>
    </div>
  );
}
