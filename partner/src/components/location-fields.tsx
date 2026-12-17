'use client';

import { useState } from 'react';
import { Crosshair, MagnifyingGlass, MapPin } from '@phosphor-icons/react';
import { Spinner } from './ui';

/**
 * Coordinates for a partner property: look up from the typed address (OpenStreetMap Nominatim),
 * use the browser location, or type them in. Shows a live OSM preview when both are set.
 */
export default function LocationFields({
  address,
  city,
  lat,
  lng,
  onChange,
}: {
  address: string;
  city: string;
  lat: string;
  lng: string;
  onChange: (lat: string, lng: string) => void;
}) {
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState('');

  async function geocode() {
    if (!address.trim()) {
      setError('Nhập địa chỉ trước khi tìm toạ độ.');
      return;
    }
    setLocating(true);
    setError('');
    try {
      const q = [address, city, 'Việt Nam'].filter(Boolean).join(', ');
      const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=vn&q=${encodeURIComponent(q)}`, { headers: { 'Accept-Language': 'vi' } });
      if (!res.ok) throw new Error('geocode failed');
      const rows = (await res.json()) as Array<{ lat: string; lon: string }>;
      if (!rows[0]) setError('Không tìm thấy toạ độ cho địa chỉ này. Bạn có thể nhập tay hoặc dùng vị trí hiện tại.');
      else onChange(Number(rows[0].lat).toFixed(6), Number(rows[0].lon).toFixed(6));
    } catch {
      setError('Không tra được toạ độ lúc này.');
    } finally {
      setLocating(false);
    }
  }

  function useMyLocation() {
    if (!navigator.geolocation) {
      setError('Trình duyệt này không hỗ trợ lấy vị trí hiện tại.');
      return;
    }
    setLocating(true);
    setError('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        onChange(pos.coords.latitude.toFixed(6), pos.coords.longitude.toFixed(6));
        setLocating(false);
      },
      () => {
        setError('Trình duyệt không cho phép lấy vị trí.');
        setLocating(false);
      }
    );
  }

  const la = Number(lat);
  const ln = Number(lng);
  const hasMap = lat.trim() !== '' && lng.trim() !== '' && Number.isFinite(la) && Number.isFinite(ln) && Math.abs(la) <= 90 && Math.abs(ln) <= 180;

  return (
    <div className="rounded-3xl border border-vivugo-neutral-200 bg-vivugo-neutral-50 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="field-label mb-0 flex items-center gap-2"><MapPin size={16} /> Vị trí trên bản đồ</p>
          <p className="field-hint">Giúp khách tìm thấy bạn trên bản đồ và trong gợi ý lịch trình của VivuGo.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-secondary btn-sm" onClick={() => void geocode()} disabled={locating}>
            {locating ? <Spinner className="h-3.5 w-3.5" /> : <MagnifyingGlass size={14} />} Tìm từ địa chỉ
          </button>
          <button type="button" className="btn-secondary btn-sm" onClick={useMyLocation} disabled={locating}>
            <Crosshair size={14} /> Vị trí hiện tại
          </button>
        </div>
      </div>
      <div className="mt-4 grid gap-4 md:grid-cols-[1fr_1fr_2fr]">
        <label className="block">
          <span className="label">Vĩ độ</span>
          <input className="input-field mt-1 bg-white" inputMode="decimal" value={lat} onChange={(e) => onChange(e.target.value, lng)} placeholder="16.0544" />
        </label>
        <label className="block">
          <span className="label">Kinh độ</span>
          <input className="input-field mt-1 bg-white" inputMode="decimal" value={lng} onChange={(e) => onChange(lat, e.target.value)} placeholder="108.2022" />
        </label>
        <div className="min-h-[140px] overflow-hidden rounded-2xl border border-vivugo-neutral-200 bg-white">
          {hasMap ? (
            <iframe
              title="Bản đồ vị trí"
              className="h-full min-h-[140px] w-full"
              loading="lazy"
              src={`https://www.openstreetmap.org/export/embed.html?bbox=${ln - 0.006},${la - 0.004},${ln + 0.006},${la + 0.004}&layer=mapnik&marker=${la},${ln}`}
            />
          ) : (
            <div className="flex h-full min-h-[140px] items-center justify-center text-xs text-vivugo-neutral-500">Chưa có toạ độ</div>
          )}
        </div>
      </div>
      {error && <p className="mt-3 text-xs font-semibold text-vivugo-red-600">{error}</p>}
    </div>
  );
}
