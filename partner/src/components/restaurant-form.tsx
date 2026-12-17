'use client';

import { useState, type FormEvent } from 'react';
import type { Restaurant } from '@/lib/partner-api';
import LocationFields from './location-fields';
import { CITIES } from './listing-profile-form';
import { Spinner } from './ui';

export const CUISINES = ['Việt Nam', 'Hải sản', 'Đặc sản địa phương', 'Lẩu & nướng', 'Chay', 'Cà phê & bánh', 'Hàn Quốc', 'Nhật Bản', 'Âu', 'Fusion', 'Bar & đồ uống'];
export const PRICE_RANGES = ['Dưới 100k/người', '100k–300k/người', '300k–600k/người', 'Trên 600k/người'];

export interface RestaurantValues {
  name: string;
  description: string;
  cuisineTypes: string[];
  priceRange: string;
  city: string;
  address: string;
  phone: string;
  openingHours: string;
  lat: string;
  lng: string;
}

export const restaurantValues = (r?: Restaurant | null): RestaurantValues => ({
  name: r?.name ?? '',
  description: r?.description ?? '',
  cuisineTypes: r?.cuisineTypes ?? [],
  priceRange: r?.priceRange ?? '',
  city: r?.city ?? '',
  address: r?.address ?? '',
  phone: r?.phone ?? '',
  openingHours: r?.openingHours ?? '10:00 – 22:00 hằng ngày',
  lat: r?.lat != null ? String(r.lat) : '',
  lng: r?.lng != null ? String(r.lng) : '',
});

export function restaurantPayload(v: RestaurantValues) {
  const lat = Number(v.lat);
  const lng = Number(v.lng);
  const coords = v.lat.trim() !== '' && v.lng.trim() !== '' && Number.isFinite(lat) && Number.isFinite(lng);
  return {
    name: v.name.trim(),
    description: v.description.trim(),
    cuisineTypes: v.cuisineTypes,
    priceRange: v.priceRange,
    city: v.city.trim(),
    address: v.address.trim(),
    phone: v.phone.trim(),
    openingHours: v.openingHours.trim(),
    ...(coords ? { lat, lng } : {}),
  };
}

function validate(v: RestaurantValues): string | null {
  if (v.name.trim().length < 3) return 'Tên nhà hàng cần ít nhất 3 ký tự.';
  if (!v.city.trim() || v.address.trim().length < 5) return 'Cần thành phố và địa chỉ cụ thể.';
  if (!/^\+?\d{9,15}$/.test(v.phone.replace(/[\s.-]/g, ''))) return 'Số điện thoại nhận đặt bàn không hợp lệ.';
  if (v.description.trim().length < 20) return 'Mô tả nên có ít nhất 20 ký tự.';
  if ((v.lat.trim() === '') !== (v.lng.trim() === '')) return 'Nhập đủ cả vĩ độ và kinh độ (hoặc bỏ trống cả hai).';
  return null;
}

export default function RestaurantForm({ initial, submitLabel, busy, error, onSubmit, lockedNote }: { initial: RestaurantValues; submitLabel: string; busy?: boolean; error?: string; onSubmit: (v: RestaurantValues) => void; lockedNote?: string }) {
  const [v, setV] = useState(initial);
  const [localError, setLocalError] = useState('');
  const set = <K extends keyof RestaurantValues>(k: K, value: RestaurantValues[K]) => setV((c) => ({ ...c, [k]: value }));

  function submit(e: FormEvent) {
    e.preventDefault();
    const problem = validate(v);
    setLocalError(problem ?? '');
    if (!problem) onSubmit(v);
  }

  return (
    <form onSubmit={submit} className="space-y-8">
      {lockedNote && <p className="alert alert-warn">{lockedNote}</p>}
      <div className="grid gap-5 md:grid-cols-2">
        <label className="block md:col-span-2">
          <span className="field-label">Tên nhà hàng *</span>
          <input className="input-field" value={v.name} onChange={(e) => set('name', e.target.value)} maxLength={160} placeholder="VD: Bếp Hải Sản Mỹ Khê" />
        </label>
        <label className="block md:col-span-2">
          <span className="field-label">Giới thiệu *</span>
          <textarea className="input-field min-h-[120px]" value={v.description} onChange={(e) => set('description', e.target.value)} maxLength={4000} placeholder="Món đặc trưng, không gian, phù hợp gia đình/nhóm bạn, chỗ đậu xe…" />
        </label>
      </div>

      <fieldset>
        <legend className="field-label">Ẩm thực</legend>
        <div className="flex flex-wrap gap-2">
          {[...new Set([...CUISINES, ...v.cuisineTypes])].map((c) => (
            <button key={c} type="button" className="chip" aria-pressed={v.cuisineTypes.includes(c)} onClick={() => set('cuisineTypes', v.cuisineTypes.includes(c) ? v.cuisineTypes.filter((x) => x !== c) : [...v.cuisineTypes, c])}>{c}</button>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="field-label">Mức giá</legend>
        <div className="seg">
          {PRICE_RANGES.map((p) => <button key={p} type="button" className="seg-item" aria-pressed={v.priceRange === p} onClick={() => set('priceRange', p)}>{p}</button>)}
        </div>
      </fieldset>

      <div className="grid gap-5 md:grid-cols-2">
        <label className="block">
          <span className="field-label">Thành phố *</span>
          <input className="input-field" list="restaurant-cities" value={v.city} onChange={(e) => set('city', e.target.value)} placeholder="Đà Nẵng" />
          <datalist id="restaurant-cities">{CITIES.map((c) => <option key={c} value={c} />)}</datalist>
        </label>
        <label className="block">
          <span className="field-label">Địa chỉ *</span>
          <input className="input-field" value={v.address} onChange={(e) => set('address', e.target.value)} placeholder="Số nhà, đường, phường" maxLength={240} />
        </label>
        <label className="block">
          <span className="field-label">SĐT nhận đặt bàn *</span>
          <input className="input-field" inputMode="tel" value={v.phone} onChange={(e) => set('phone', e.target.value)} placeholder="0905 123 456" />
        </label>
        <label className="block">
          <span className="field-label">Giờ mở cửa</span>
          <input className="input-field" value={v.openingHours} onChange={(e) => set('openingHours', e.target.value)} maxLength={300} />
        </label>
      </div>

      <LocationFields address={v.address} city={v.city} lat={v.lat} lng={v.lng} onChange={(lat, lng) => setV((c) => ({ ...c, lat, lng }))} />

      {(localError || error) && <p role="alert" className="alert alert-error">{localError || error}</p>}
      <div className="flex justify-end">
        <button type="submit" className="btn-primary" disabled={busy}>{busy && <Spinner />} {submitLabel}</button>
      </div>
    </form>
  );
}
