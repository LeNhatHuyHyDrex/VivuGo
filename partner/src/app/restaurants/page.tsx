'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { BellRinging, ForkKnife, Image as ImageIcon, MapPin, Plus } from '@phosphor-icons/react';
import { RESTAURANT_STATUS, describeError, partnerApi, type Restaurant } from '@/lib/partner-api';
import { EmptyState, PageHeader, Skeleton } from '@/components/ui';

export default function RestaurantsPage() {
  const [rows, setRows] = useState<Restaurant[] | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      setRows(await partnerApi.restaurants());
    } catch (caught) {
      setRows([]);
      setError(describeError(caught, 'Không tải được danh sách nhà hàng.'));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div>
      <PageHeader
        title="Nhà hàng của tôi"
        subtitle="Nhà hàng được duyệt sẽ nhận yêu cầu đặt bàn từ du khách VivuGo."
        actions={<Link href="/restaurants/new" className="btn-primary"><Plus size={16} weight="bold" /> Thêm nhà hàng</Link>}
      />
      {error && (
        <div role="alert" className="alert alert-error mb-6 items-center justify-between">
          <span>{error}</span>
          <button type="button" className="btn-secondary btn-sm shrink-0" onClick={() => void load()}>Thử lại</button>
        </div>
      )}
      {rows === null ? (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-56" />)}</div>
      ) : error && rows.length === 0 ? null : rows.length === 0 ? (
        <EmptyState icon={<ForkKnife size={26} />} title="Chưa có nhà hàng nào" text="Thêm nhà hàng, ảnh và khung giờ nhận khách. Sau khi được duyệt, du khách đặt bàn ngay trên VivuGo — bạn chỉ cần xác nhận." action={<Link href="/restaurants/new" className="btn-primary"><Plus size={16} weight="bold" /> Thêm nhà hàng đầu tiên</Link>} />
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {rows.map((r) => {
            const st = RESTAURANT_STATUS[r.status] ?? { label: r.status, tone: 'badge-slate' };
            return (
              <Link key={r.id} href={`/restaurants/${r.id}`} className="card card-hover group flex flex-col hover:-translate-y-1">
                <div className="relative flex h-40 items-center justify-center overflow-hidden bg-gradient-to-br from-vivugo-amber-50 via-white to-vivugo-teal-50 text-5xl">
                  {r.coverUrl ? (
                    <img src={r.coverUrl} alt="" className="absolute inset-0 h-full w-full object-cover transition duration-500 group-hover:scale-105" />
                  ) : (
                    <span aria-hidden="true">🍽️</span>
                  )}
                  <span className={`badge absolute left-4 top-4 ${st.tone}`}>{st.label}</span>
                  {(r.pendingReservations ?? 0) > 0 && <span className="badge badge-amber absolute bottom-3 left-4"><BellRinging size={12} weight="fill" /> {r.pendingReservations} chờ xác nhận</span>}
                </div>
                <div className="flex flex-1 flex-col p-5">
                  <p className="label text-vivugo-teal-700">{r.cuisineTypes.slice(0, 2).join(' · ') || 'Nhà hàng'}</p>
                  <h3 className="mt-1 line-clamp-2 text-lg font-extrabold text-vivugo-neutral-900 group-hover:text-vivugo-teal-700">{r.name}</h3>
                  <p className="mt-2 flex items-center gap-1.5 text-xs text-vivugo-neutral-500"><MapPin size={14} className="shrink-0" /> <span className="truncate">{r.address}, {r.city}</span></p>
                  <div className="mt-auto flex items-center justify-between pt-4 text-xs font-semibold text-vivugo-neutral-500">
                    <span className="inline-flex items-center gap-1.5"><ImageIcon size={14} /> {r.photos ?? 0} ảnh</span>
                    <span>{r.reservationSettings.enabled ? `${r.reservationSettings.slots.length} khung giờ` : 'Tắt đặt bàn'}</span>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
