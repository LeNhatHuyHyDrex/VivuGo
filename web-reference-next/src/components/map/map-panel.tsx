'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  getGoogleMapsApi,
  loadGoogleMaps,
  type GoogleMapLike,
  type GoogleMarkerLike,
  type WebMapConfig,
} from '@/lib/map-provider';

export interface MapMarker {
  id: string;
  slug: string;
  type: string;
  position: { lat: number; lng: number };
  title: string;
  bookable: boolean;
  sourceFreshness: 'FRESH' | 'STALE' | 'UNKNOWN';
}

export interface MapBounds {
  minLat: number;
  minLng: number;
  maxLat: number;
  maxLng: number;
}

export interface MapPanelProps {
  markers: MapMarker[];
  bounds: MapBounds;
  /** Whether the backend selected a real provider (`MAP_PROVIDER`). */
  providerConfigured: boolean;
  /** Public browser-side provider configuration. */
  config: WebMapConfig;
  selectedId?: string;
  /** Base href; the selected marker id is appended to build the link target. */
  selectionHref: string;
  onSelect?: (marker: MapMarker) => void;
}

/** Equirectangular projection of a coordinate into 0–100% of the panel box. */
export function projectToPercent(
  position: { lat: number; lng: number },
  bounds: MapBounds
): { left: number; top: number } {
  const lngSpan = bounds.maxLng - bounds.minLng;
  const latSpan = bounds.maxLat - bounds.minLat;
  const left = lngSpan <= 0 ? 50 : ((position.lng - bounds.minLng) / lngSpan) * 100;
  const top = latSpan <= 0 ? 50 : ((bounds.maxLat - position.lat) / latSpan) * 100;
  return { left: Math.min(100, Math.max(0, left)), top: Math.min(100, Math.max(0, top)) };
}

export function MapPanel({
  markers,
  bounds,
  providerConfigured,
  config,
  selectedId,
  selectionHref,
  onSelect,
}: MapPanelProps) {
  const canRenderProviderMap = providerConfigured && config.configured;
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<GoogleMapLike | null>(null);
  const markersRef = useRef<GoogleMarkerLike[]>([]);
  const onSelectRef = useRef(onSelect);
  const [loadError, setLoadError] = useState(false);
  const markersKey = useMemo(() => markers.map((marker) => marker.id).join('|'), [markers]);

  useEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);

  useEffect(() => {
    if (!canRenderProviderMap || !config.apiKey || !containerRef.current) return;
    let cancelled = false;
    const cleanup = () => {
      markersRef.current.forEach((marker) => marker.setMap(null));
      markersRef.current = [];
      mapRef.current = null;
    };
    loadGoogleMaps(config.apiKey)
      .then(() => {
        const api = getGoogleMapsApi();
        const element = containerRef.current;
        if (cancelled || !api || !element) return;
        const map = new api.Map(element, {
          center: {
            lat: (bounds.minLat + bounds.maxLat) / 2,
            lng: (bounds.minLng + bounds.maxLng) / 2,
          },
          zoom: 12,
          mapTypeControl: false,
          streetViewControl: false,
          fullscreenControl: false,
        });
        mapRef.current = map;
        const googleBounds = new api.LatLngBounds();
        markersRef.current = markers.map((marker) => {
          const instance = new api.Marker({
            position: marker.position,
            map,
            title: marker.title,
          });
          instance.addListener('click', () => onSelectRef.current?.(marker));
          googleBounds.extend(marker.position);
          return instance;
        });
        if (markers.length > 1) map.fitBounds(googleBounds);
      })
      .catch(() => {
        if (!cancelled) setLoadError(true);
      });
    return () => {
      cancelled = true;
      cleanup();
    };
  }, [
    canRenderProviderMap,
    config.apiKey,
    markersKey,
    bounds.minLat,
    bounds.maxLat,
    bounds.minLng,
    bounds.maxLng,
  ]);

  return (
    <div className="relative min-h-[420px] overflow-hidden rounded-3xl border border-vivugo-neutral-200 bg-vivugo-teal-50 shadow-sm">
      {canRenderProviderMap ? (
        <>
          <div ref={containerRef} className="h-[420px] w-full" aria-label="Bản đồ kết quả" />
          {loadError && (
            <p
              role="alert"
              className="absolute inset-x-4 bottom-4 rounded-xl bg-vivugo-red-50 p-3 text-sm text-vivugo-red-700"
            >
              Không tải được Google Maps. Marker vẫn hiển thị trên danh sách bên trái.
            </p>
          )}
        </>
      ) : (
        <div className="relative h-full min-h-[420px] p-5">
          <div
            className="absolute inset-0 opacity-30"
            aria-hidden="true"
            style={{
              backgroundImage:
                'linear-gradient(#529E88 1px, transparent 1px), linear-gradient(90deg, #529E88 1px, transparent 1px)',
              backgroundSize: '42px 42px',
            }}
          />
          <div className="relative flex items-start justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-vivugo-teal-800">
                Khu vực Đà Nẵng · {markers.length} ghim
              </p>
              <p className="mt-1 text-xs text-vivugo-teal-700/80">
                Vị trí ghim là toạ độ thật từ catalog backend.
              </p>
            </div>
          </div>
          <p
            role="status"
            className="relative mt-3 rounded-xl border border-vivugo-amber-100 bg-vivugo-amber-50 p-3 text-xs text-vivugo-amber-700"
          >
            <strong>Chưa có bản đồ nền provider.</strong>{' '}
            {providerConfigured
              ? 'Backend đã chọn provider nhưng web thiếu khoá công khai NEXT_PUBLIC_GOOGLE_MAPS_API_KEY.'
              : 'Backend đang để MAP_PROVIDER=NONE, nên VivuGo chỉ hiển thị ghim toạ độ thật thay vì giả lập bản đồ.'}
          </p>
          <div className="relative mt-4 h-[300px]">
            {markers.map((marker) => {
              const { left, top } = projectToPercent(marker.position, bounds);
              return (
                <Link
                  key={marker.id}
                  href={`${selectionHref}${encodeURIComponent(marker.id)}`}
                  onMouseEnter={() => onSelect?.(marker)}
                  onFocus={() => onSelect?.(marker)}
                  className="group absolute -translate-x-1/2 -translate-y-1/2"
                  style={{ left: `${left}%`, top: `${top}%` }}
                  aria-label={`Chọn ${marker.title}`}
                >
                  <span
                    className={`flex h-10 w-10 items-center justify-center rounded-full border-4 border-white text-white shadow-lg transition-transform group-hover:scale-110 ${
                      marker.bookable ? 'bg-vivugo-teal-700' : 'bg-vivugo-neutral-500'
                    } ${selectedId === marker.id ? 'ring-4 ring-vivugo-teal-300' : ''}`}
                  >
                    {marker.bookable ? '★' : '•'}
                  </span>
                  <span className="pointer-events-none absolute left-1/2 top-full mt-1 hidden -translate-x-1/2 whitespace-nowrap rounded-md bg-vivugo-neutral-900 px-2 py-1 text-xs text-white group-hover:block group-focus:block">
                    {marker.title}
                  </span>
                </Link>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

export default MapPanel;
