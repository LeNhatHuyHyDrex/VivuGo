'use client';

import Link from 'next/link';
import { useState } from 'react';

type CatalogItem = {
  id: string;
  slug: string;
  name: string;
  type: 'PLACE' | 'ACCOMMODATION' | 'RESTAURANT';
  accommodationType?: string;
  location: { city: string; addressLine?: string; lat: number; lng: number };
  media?: { url: string; alt?: string }[];
  rating?: { avg: number; count: number };
  provenance: { source: { kind: string; freshness: 'FRESH' | 'STALE' } };
  trust: { discoveryScore: number };
  cta: { canBook: boolean };
};

const typeLabels: Record<CatalogItem['type'], string> = {
  PLACE: 'Địa điểm',
  ACCOMMODATION: 'Lưu trú',
  RESTAURANT: 'Nhà hàng',
};

const accommodationTypeLabels: Record<string, string> = {
  HOTEL: 'Khách sạn',
  HOMESTAY: 'Homestay',
  VILLA: 'Villa',
  RESORT: 'Resort',
  HOSTEL: 'Hostel',
  APARTMENT: 'Căn hộ dịch vụ',
  GUESTHOUSE: 'Nhà nghỉ',
};

export default function ExploreResults({
  items,
  queryString,
  selectedId,
}: {
  items: CatalogItem[];
  queryString: string;
  selectedId?: string;
}) {
  const [selected, setSelected] = useState<string[]>([]);

  function toggle(item: CatalogItem) {
    setSelected((current) =>
      current.includes(item.id) ? current.filter((id) => id !== item.id) : [...current, item.id]
    );
  }

  const selectedItems = items.filter((item) => selected.includes(item.id));
  const plannerHref = selected.length > 0 ? `/planner?selected=${encodeURIComponent(selected.join(','))}` : '/planner';

  return (
    <>
      {items.length === 0 ? (
        <div className="card p-8 text-center">
          <h3 className="font-semibold">Không tìm thấy kết quả phù hợp</h3>
          <p className="mt-2 text-sm text-vivugo-neutral-500">
            Thử từ khóa rộng hơn hoặc bỏ bớt bộ lọc.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((item) => {
            const href = `/explore?${queryString}${queryString ? '&' : ''}selected=${item.id}`;
            const isSelected = selected.includes(item.id);
            return (
              <article
                key={item.id}
                className={`card overflow-hidden ${selectedId === item.id ? 'ring-2 ring-vivugo-teal-500 shadow-lg' : ''}`}
              >
                <div className="flex flex-col sm:flex-row">
                  {item.media?.[0]?.url ? (
                    <img
                      src={item.media[0].url}
                      alt={item.media[0].alt || item.name}
                      className="h-44 w-full object-cover sm:h-auto sm:w-44"
                      loading="lazy"
                    />
                  ) : (
                    <div
                      className="h-32 w-full bg-gradient-to-br from-vivugo-teal-700 to-vivugo-purple-500 sm:h-auto sm:w-44"
                      aria-hidden="true"
                    />
                  )}
                  <div className="min-w-0 flex-1 p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="font-semibold text-vivugo-neutral-900">{item.name}</h3>
                        <p className="mt-1 text-sm text-vivugo-neutral-500">
                          {item.location.city || item.location.addressLine || 'Việt Nam'} · Điểm phù
                          hợp {item.trust.discoveryScore}/100
                        </p>
                        {item.rating && item.rating.count > 0 && (
                          <p className="mt-2 text-sm font-semibold text-vivugo-neutral-700">
                            ★ {item.rating.avg.toFixed(1)}{' '}
                            <span className="font-normal text-vivugo-neutral-500">
                              ({item.rating.count.toLocaleString('vi-VN')} đánh giá)
                            </span>
                          </p>
                        )}
                      </div>
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-medium ${item.provenance.source.freshness === 'FRESH' ? 'bg-vivugo-mint-50 text-vivugo-mint-700' : 'bg-vivugo-amber-50 text-vivugo-amber-700'}`}
                      >
                        {item.provenance.source.freshness === 'FRESH'
                          ? 'Mới cập nhật'
                          : 'Cần làm mới'}
                      </span>
                    </div>
                    <div className="mt-4 flex flex-wrap gap-2 text-xs text-vivugo-neutral-500">
                      <span>Nguồn: {item.provenance.source.kind}</span>
                      <span>·</span>
                      <span>{typeLabels[item.type]}</span>
                      {item.accommodationType && (
                        <>
                          <span>·</span>
                          <span>
                            {accommodationTypeLabels[item.accommodationType] ||
                              item.accommodationType}
                          </span>
                        </>
                      )}
                      <span>·</span>
                      <span>{item.cta.canBook ? 'Có thể đặt phòng' : 'Chỉ khám phá'}</span>
                    </div>
                    <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                      <Link
                        href={href}
                        className="text-sm font-semibold text-vivugo-teal-700 hover:underline"
                      >
                        Xem trên bản đồ
                      </Link>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => toggle(item)}
                          className={
                            isSelected
                              ? 'btn-primary px-4 py-2 text-sm'
                              : 'btn-secondary px-4 py-2 text-sm'
                          }
                          aria-pressed={isSelected}
                        >
                          {isSelected ? 'Đã thêm' : 'Thêm vào kế hoạch'}
                        </button>
                        {item.cta.canBook ? (
                          <Link
                            href={`/accommodations/${item.slug}`}
                            className="btn-primary px-4 py-2 text-sm"
                          >
                            Xem nơi nghỉ
                          </Link>
                        ) : (
                          <Link
                            href={`/places/${item.slug}`}
                            className="btn-secondary px-4 py-2 text-sm"
                          >
                            Xem chi tiết
                          </Link>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {selectedItems.length > 0 && (
        <aside
          className="sticky bottom-4 z-30 mt-5 rounded-2xl border border-vivugo-indigo/30 bg-white/95 p-3 shadow-lg backdrop-blur"
          aria-label="Địa điểm đã chọn"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="text-sm font-bold text-vivugo-neutral-900">
                Đã chọn {selectedItems.length} địa điểm
              </p>
              <p className="truncate text-xs text-vivugo-neutral-500">
                {selectedItems.map((item) => item.name).join(' · ')}
              </p>
            </div>
            <div className="flex shrink-0 gap-2">
              <button type="button" className="btn-ghost text-sm" onClick={() => setSelected([])}>
                Xóa chọn
              </button>
              <Link href={plannerHref} className="btn-primary px-4 py-2 text-sm">
                Mở AI Planner
              </Link>
            </div>
          </div>
        </aside>
      )}
    </>
  );
}
