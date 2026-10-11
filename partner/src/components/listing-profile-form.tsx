'use client';

import { useState, type FormEvent } from 'react';
import { ACCOMMODATION_TYPES, type Listing } from '@/lib/partner-api';
import { Spinner } from './ui';
import LocationFields from './location-fields';

export interface ProfileValues {
  type: string;
  name: string;
  description: string;
  city: string;
  address: string;
  lat: string;
  lng: string;
  checkInTime: string;
  checkOutTime: string;
  amenities: string[];
}

export const AMENITIES = ['Wi-Fi miễn phí', 'Bãi đỗ xe', 'Hồ bơi', 'Điều hoà', 'Bữa sáng', 'Lễ tân 24/7', 'Nhà hàng', 'Gym', 'Spa', 'Đưa đón sân bay', 'Thú cưng', 'Bếp riêng', 'Máy giặt', 'View biển', 'Ban công', 'Thang máy'];

export const CITIES = ['Đà Nẵng', 'Hội An', 'Hà Nội', 'TP. Hồ Chí Minh', 'Nha Trang', 'Đà Lạt', 'Phú Quốc', 'Huế', 'Sa Pa', 'Hạ Long', 'Quy Nhơn', 'Vũng Tàu'];

export function valuesFromListing(l?: Listing | null): ProfileValues {
  return {
    type: l?.type ?? 'HOTEL',
    name: l?.name ?? '',
    description: l?.description ?? '',
    city: l?.city ?? '',
    address: l?.address ?? '',
    lat: l?.lat != null ? String(l.lat) : '',
    lng: l?.lng != null ? String(l.lng) : '',
    checkInTime: l?.checkInTime ?? '14:00',
    checkOutTime: l?.checkOutTime ?? '12:00',
    amenities: l?.amenities ?? [],
  };
}

export function toPayload(v: ProfileValues) {
  const lat = Number(v.lat);
  const lng = Number(v.lng);
  const hasCoords = v.lat.trim() !== '' && v.lng.trim() !== '' && Number.isFinite(lat) && Number.isFinite(lng);
  return {
    type: v.type,
    name: v.name.trim(),
    description: v.description.trim(),
    city: v.city.trim(),
    address: v.address.trim(),
    amenities: v.amenities,
    checkInTime: v.checkInTime,
    checkOutTime: v.checkOutTime,
    ...(hasCoords ? { lat, lng } : {}),
  };
}

export function validateProfile(v: ProfileValues): string | null {
  if (v.name.trim().length < 3) return 'Tên cơ sở cần ít nhất 3 ký tự.';
  if (!v.city.trim()) return 'Hãy chọn hoặc nhập thành phố.';
  if (v.address.trim().length < 5) return 'Hãy nhập địa chỉ cụ thể.';
  if (v.description.trim().length < 30) return 'Mô tả nên có ít nhất 30 ký tự để khách hiểu về cơ sở.';
  if ((v.lat.trim() === '') !== (v.lng.trim() === '')) return 'Nhập đủ cả vĩ độ và kinh độ (hoặc bỏ trống cả hai).';
  return null;
}

export default function ListingProfileForm({
  initial,
  submitLabel,
  busy,
  error,
  onSubmit,
  lockedNote,
}: {
  initial: ProfileValues;
  submitLabel: string;
  busy?: boolean;
  error?: string;
  onSubmit: (values: ProfileValues) => void;
  lockedNote?: string;
}) {
  const [v, setV] = useState<ProfileValues>(initial);
  const [localError, setLocalError] = useState('');
  const [custom, setCustom] = useState('');
  const set = <K extends keyof ProfileValues>(key: K, value: ProfileValues[K]) => setV((current) => ({ ...current, [key]: value }));

  const toggleAmenity = (a: string) => set('amenities', v.amenities.includes(a) ? v.amenities.filter((x) => x !== a) : [...v.amenities, a]);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const problem = validateProfile(v);
    setLocalError(problem ?? '');
    if (!problem) onSubmit(v);
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-8">
      {lockedNote && <p className="alert alert-warn">{lockedNote}</p>}

      <fieldset>
        <legend className="field-label">Loại hình cơ sở</legend>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-7">
          {ACCOMMODATION_TYPES.map((t) => (
            <button
              key={t.value}
              type="button"
              aria-pressed={v.type === t.value}
              onClick={() => set('type', t.value)}
              className={`flex flex-col items-center gap-1 rounded-2xl border p-4 text-sm font-bold transition ${v.type === t.value ? 'border-vivugo-teal-500 bg-vivugo-teal-50 text-vivugo-teal-800 ring-4 ring-vivugo-teal-100' : 'border-vivugo-neutral-200 bg-white text-vivugo-neutral-600 hover:border-vivugo-teal-300'}`}
            >
              <span className="text-2xl" aria-hidden="true">{t.emoji}</span>
              {t.label}
            </button>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-5 md:grid-cols-2">
        <label className="block md:col-span-2">
          <span className="field-label">Tên cơ sở *</span>
          <input className="input-field" value={v.name} onChange={(e) => set('name', e.target.value)} maxLength={160} placeholder="VD: Sóng Xanh Boutique Hotel" />
        </label>
        <label className="block md:col-span-2">
          <span className="field-label">Mô tả *</span>
          <textarea className="input-field min-h-[140px] resize-y" value={v.description} onChange={(e) => set('description', e.target.value)} maxLength={4000} placeholder="Vị trí, không gian, điểm nổi bật, khoảng cách tới biển/trung tâm…" />
          <span className="field-hint">{v.description.trim().length}/4000 ký tự · tối thiểu 30</span>
        </label>
        <label className="block">
          <span className="field-label">Thành phố *</span>
          <input className="input-field" list="partner-cities" value={v.city} onChange={(e) => set('city', e.target.value)} placeholder="Đà Nẵng" />
          <datalist id="partner-cities">{CITIES.map((c) => <option key={c} value={c} />)}</datalist>
        </label>
        <label className="block">
          <span className="field-label">Địa chỉ *</span>
          <input className="input-field" value={v.address} onChange={(e) => set('address', e.target.value)} maxLength={240} placeholder="Số nhà, đường, phường" />
        </label>
      </div>

      <LocationFields address={v.address} city={v.city} lat={v.lat} lng={v.lng} onChange={(lat, lng) => setV((c) => ({ ...c, lat, lng }))} />

      <div className="grid gap-5 sm:grid-cols-2">
        <label className="block">
          <span className="field-label">Giờ nhận phòng</span>
          <input type="time" className="input-field" value={v.checkInTime} onChange={(e) => set('checkInTime', e.target.value)} />
        </label>
        <label className="block">
          <span className="field-label">Giờ trả phòng</span>
          <input type="time" className="input-field" value={v.checkOutTime} onChange={(e) => set('checkOutTime', e.target.value)} />
        </label>
      </div>

      <fieldset>
        <legend className="field-label">Tiện nghi</legend>
        <div className="flex flex-wrap gap-2">
          {[...new Set([...AMENITIES, ...v.amenities])].map((a) => (
            <button key={a} type="button" className="chip" aria-pressed={v.amenities.includes(a)} onClick={() => toggleAmenity(a)}>{a}</button>
          ))}
        </div>
        <div className="mt-3 flex max-w-sm gap-2">
          <input className="input-field" value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="Tiện nghi khác…" maxLength={60} />
          <button
            type="button"
            className="btn-secondary"
            onClick={() => {
              const value = custom.trim();
              if (value && !v.amenities.includes(value)) set('amenities', [...v.amenities, value]);
              setCustom('');
            }}
          >
            Thêm
          </button>
        </div>
      </fieldset>

      {(localError || error) && <p role="alert" className="alert alert-error">{localError || error}</p>}

      <div className="flex justify-end">
        <button type="submit" className="btn-primary" disabled={busy}>
          {busy && <Spinner />} {submitLabel}
        </button>
      </div>
    </form>
  );
}
