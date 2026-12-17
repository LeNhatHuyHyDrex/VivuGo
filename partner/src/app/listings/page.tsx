'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Buildings, Image as ImageIcon, MapPin, Plus } from '@phosphor-icons/react';
import { LISTING_STATUS, describeError, partnerApi, typeLabel, type Listing, type ListingStatus, ACCOMMODATION_TYPES } from '@/lib/partner-api';
import { EmptyState, PageHeader, Skeleton } from '@/components/ui';

const FILTERS: Array<{ key: 'ALL' | ListingStatus; label: string }> = [
  { key: 'ALL', label: 'Tất cả' },
  { key: 'ACTIVE', label: 'Đang mở bán' },
  { key: 'PENDING_REVIEW', label: 'Chờ duyệt' },
  { key: 'DRAFT', label: 'Bản nháp' },
  { key: 'REJECTED', label: 'Bị từ chối' },
  { key: 'SUSPENDED', label: 'Tạm dừng' },
];

export default function ListingsPage() {
  const [listings, setListings] = useState<Listing[] | null>(null);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<'ALL' | ListingStatus>('ALL');

  const load = useCallback(async () => {
    setError('');
    try {
      setListings(await partnerApi.listings());
    } catch (caught) {
      setListings([]);
      setError(describeError(caught, 'Không tải được danh sách cơ sở.'));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const visible = useMemo(() => (listings ?? []).filter((l) => filter === 'ALL' || l.status === filter), [listings, filter]);

  return (
    <div>
      <PageHeader
        title="Cơ sở lưu trú của tôi"
        subtitle="Mỗi cơ sở cần quản trị viên duyệt trước khi khách đặt được."
        actions={<Link href="/listings/new" className="btn-primary"><Plus size={16} weight="bold" /> Đăng cơ sở mới</Link>}
      />

      {error && (
        <div role="alert" className="alert alert-error mb-6 items-center justify-between">
          <span>{error}</span>
          <button type="button" className="btn-secondary btn-sm shrink-0" onClick={() => void load()}>Thử lại</button>
        </div>
      )}

      <div className="seg mb-6" role="group" aria-label="Lọc theo trạng thái">
        {FILTERS.map((f) => (
          <button key={f.key} type="button" className="seg-item" aria-pressed={filter === f.key} onClick={() => setFilter(f.key)}>
            {f.label}
            {listings && f.key !== 'ALL' && <span className="ml-1 opacity-60">{listings.filter((l) => l.status === f.key).length}</span>}
          </button>
        ))}
      </div>

      {listings === null ? (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-56" />)}</div>
      ) : error && listings.length === 0 ? null : listings.length === 0 ? (
        <EmptyState
          icon={<Buildings size={26} />}
          title="Bạn chưa đăng cơ sở nào"
          text="Bắt đầu với loại hình và địa chỉ. Bạn có thể lưu nháp và hoàn thiện ảnh, phòng, giá sau."
          action={<Link href="/listings/new" className="btn-primary"><Plus size={16} weight="bold" /> Đăng cơ sở đầu tiên</Link>}
        />
      ) : visible.length === 0 ? (
        <p className="rounded-2xl bg-white p-8 text-center text-sm text-vivugo-neutral-500">Không có cơ sở nào ở trạng thái này.</p>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {visible.map((l) => {
            const status = LISTING_STATUS[l.status] ?? { label: l.status, tone: 'badge-slate' };
            const emoji = ACCOMMODATION_TYPES.find((t) => t.value === l.type)?.emoji ?? '🏨';
            return (
              <Link key={l.id} href={`/listings/${l.id}`} className="card card-hover group flex flex-col hover:-translate-y-1">
                <div className="relative flex h-40 items-center justify-center overflow-hidden bg-gradient-to-br from-vivugo-teal-50 via-white to-vivugo-sky-50 text-5xl">
                  {l.coverUrl ? (
                    <img src={l.coverUrl} alt="" className="absolute inset-0 h-full w-full object-cover transition duration-500 group-hover:scale-105" />
                  ) : (
                    <span aria-hidden="true">{emoji}</span>
                  )}
                  <span className={`badge absolute left-4 top-4 ${status.tone}`}>{status.label}</span>
                </div>
                <div className="flex flex-1 flex-col p-5">
                  <p className="label text-vivugo-teal-700">{typeLabel(l.type)}</p>
                  <h3 className="mt-1 line-clamp-2 text-lg font-extrabold text-vivugo-neutral-900 group-hover:text-vivugo-teal-700">{l.name}</h3>
                  <p className="mt-2 flex items-center gap-1.5 text-xs text-vivugo-neutral-500"><MapPin size={14} className="shrink-0" /> <span className="truncate">{l.address}, {l.city}</span></p>
                  <div className="mt-auto flex items-center justify-between pt-4 text-xs font-semibold text-vivugo-neutral-500">
                    <span className="inline-flex items-center gap-1.5"><ImageIcon size={14} /> {l.mediaCount} ảnh</span>
                    <span>Cập nhật {new Date(l.updatedAt).toLocaleDateString('vi-VN')}</span>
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
