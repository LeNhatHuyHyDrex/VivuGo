'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { apiClient } from '@/lib/api-client';

type Room = {
  id: string;
  name: string;
  description?: string | null;
  maxOccupancy: number;
  maxAdults?: number | null;
  maxChildren?: number | null;
  basePriceMinor: number;
  currency: string;
  sizeSqm?: number | null;
  amenities: string[];
  totalUnits: number;
};

type Props = { accommodationId: string; accommodationName: string; canBook: boolean };

function formatMoney(value: number) {
  return `${new Intl.NumberFormat('vi-VN').format(value)} ₫`;
}

export default function RoomSelector({ accommodationId, accommodationName, canBook }: Props) {
  const [rooms, setRooms] = useState<Room[]>([]);
  const [selected, setSelected] = useState('');
  const [loading, setLoading] = useState(canBook);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!canBook) return;
    let active = true;
    async function loadRooms() {
      setLoading(true);
      try {
        const response = await apiClient.get<{ data: Room[] }>(`/accommodations/${accommodationId}/room-types`, { skipAuth: true });
        if (!active) return;
        setRooms(response.data);
        setSelected(response.data[0]?.id ?? '');
      } catch {
        if (active) setError('Không thể tải loại phòng từ inventory hiện tại.');
      } finally {
        if (active) setLoading(false);
      }
    }
    void loadRooms();
    return () => {
      active = false;
    };
  }, [accommodationId, canBook]);

  if (!canBook) return null;

  return (
    <section className="mt-10 border-t border-vivugo-neutral-200 pt-8" aria-labelledby="room-selector-title">
      <div className="flex items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-vivugo-teal-700">Inventory thật</p>
          <h2 id="room-selector-title" className="mt-2 text-2xl font-semibold text-vivugo-neutral-900">Chọn loại phòng</h2>
        </div>
        <span className="text-sm text-vivugo-neutral-500">Giá từ backend</span>
      </div>
      {loading && <p className="mt-5 rounded-xl bg-white p-5 text-sm text-vivugo-neutral-500">Đang tải phòng còn bán…</p>}
      {error && <p role="alert" className="mt-5 rounded-xl bg-vivugo-red-50 p-4 text-sm text-vivugo-red-700">{error}</p>}
      {!loading && !error && rooms.length === 0 && <p className="mt-5 rounded-xl border border-dashed border-vivugo-neutral-300 bg-white p-5 text-sm text-vivugo-neutral-500">Listing đã được xác thực nhưng chưa có loại phòng đang hoạt động.</p>}
      {!loading && !error && rooms.length > 0 && (
        <div className="mt-5 space-y-3">
          {rooms.map((room) => (
            <div key={room.id} className={`rounded-2xl border bg-white p-5 transition ${selected === room.id ? 'border-vivugo-teal-500 ring-2 ring-vivugo-teal-100' : 'border-vivugo-neutral-200'}`}>
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <h3 className="font-semibold text-vivugo-neutral-900">{room.name}</h3>
                  <p className="mt-1 text-sm text-vivugo-neutral-500">Tối đa {room.maxOccupancy} khách{room.sizeSqm ? ` · ${room.sizeSqm} m²` : ''} · {room.totalUnits} phòng</p>
                  {room.description && <p className="mt-3 text-sm leading-6 text-vivugo-neutral-600">{room.description}</p>}
                  {room.amenities.length > 0 && <div className="mt-3 flex flex-wrap gap-2">{room.amenities.map((amenity) => <span key={amenity} className="rounded-full bg-vivugo-neutral-100 px-2.5 py-1 text-xs text-vivugo-neutral-600">{amenity}</span>)}</div>}
                </div>
                <div className="shrink-0 sm:text-right">
                  <p className="text-lg font-semibold text-vivugo-neutral-900">{formatMoney(room.basePriceMinor)}</p>
                  <p className="text-xs text-vivugo-neutral-500">/ đêm · giá cơ bản</p>
                </div>
              </div>
              <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-vivugo-neutral-100 pt-4">
                <label className="flex min-h-11 items-center gap-2 text-sm text-vivugo-neutral-700">
                  <input type="radio" name="room-type" value={room.id} checked={selected === room.id} onChange={() => setSelected(room.id)} />
                  Chọn phòng này
                </label>
              </div>
            </div>
          ))}
          <div className="flex flex-col gap-3 rounded-2xl bg-vivugo-teal-50 p-5 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-vivugo-neutral-700">Đã chọn: <span className="font-semibold">{rooms.find((room) => room.id === selected)?.name ?? 'Chưa chọn phòng'}</span></p>
            {selected ? (
              <Link href={`/checkout?accommodation=${encodeURIComponent(accommodationId)}&room=${encodeURIComponent(selected)}`} className="btn-primary min-h-11 px-5 py-3 text-sm">
                Chọn ngày đặt phòng
              </Link>
            ) : (
              <button type="button" className="btn-primary min-h-11 px-5 py-3 text-sm opacity-50" disabled>
                Chọn một loại phòng
              </button>
            )}
          </div>
        </div>
      )}
      <p className="mt-4 text-xs leading-5 text-vivugo-neutral-500">{accommodationName} chỉ cho đặt trực tiếp khi verification, freshness và inventory đều đạt điều kiện.</p>
    </section>
  );
}
