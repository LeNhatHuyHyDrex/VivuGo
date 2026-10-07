import Link from 'next/link';
import MapPanel, { type MapBounds, type MapMarker } from '@/components/map/map-panel';
import ExploreResults from '@/components/explore/explore-results';
import { getWebMapConfig } from '@/lib/map-provider';

export const dynamic = 'force-dynamic';

type CatalogItem = {
  id: string;
  slug: string;
  name: string;
  type: 'PLACE' | 'ACCOMMODATION' | 'RESTAURANT';
  accommodationType?:
    'HOTEL' | 'HOMESTAY' | 'VILLA' | 'RESORT' | 'HOSTEL' | 'APARTMENT' | 'GUESTHOUSE';
  location: { city: string; addressLine?: string; lat: number; lng: number };
  media?: { url: string; alt?: string; width?: number; height?: number }[];
  description?: string;
  rating?: { avg: number; count: number };
  provenance: { source: { kind: string; freshness: 'FRESH' | 'STALE' } };
  trust: { discoveryScore: number };
  cta: { canBook: boolean };
};

type CatalogResponse = { data: CatalogItem[]; meta: { count: number } };

type MarkersResponse = {
  provider: string;
  providerConfigured: boolean;
  bounds: MapBounds;
  data: MapMarker[];
};

const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  'http://localhost:3000/v1';
const DEFAULT_BOUNDS: MapBounds = {
  minLat: 16.0,
  minLng: 108.15,
  maxLat: 16.15,
  maxLng: 108.35,
};
async function getItems(params: { q?: string; type?: string; bookable?: string }) {
  const query = new URLSearchParams({ limit: '50' });
  if (params.q?.trim()) query.set('q', params.q.trim());
  if (params.type && params.type !== 'all') query.set('type', params.type);
  if (params.bookable === 'true') query.set('bookable_only', 'true');
  const response = await fetch(`${API_BASE}/catalog/items?${query}`, { cache: 'no-store' });
  if (!response.ok) throw new Error(`Catalog request failed with ${response.status}`);
  const result = (await response.json()) as CatalogResponse;
  return result.data;
}

async function getMarkers(params: {
  q?: string;
  type?: string;
  bookable?: string;
}): Promise<MarkersResponse> {
  const query = new URLSearchParams({ lat: '16.0544', lng: '108.2022', radius_km: '50' });
  if (params.q?.trim()) query.set('q', params.q.trim());
  if (params.type && params.type !== 'all') query.set('type', params.type);
  if (params.bookable === 'true') query.set('bookable_only', 'true');
  const response = await fetch(`${API_BASE}/map/markers?${query}`, { cache: 'no-store' });
  if (!response.ok) throw new Error(`Markers request failed with ${response.status}`);
  return (await response.json()) as MarkersResponse;
}

function boundsOf(markers: MapMarker[]): MapBounds {
  if (markers.length === 0) return DEFAULT_BOUNDS;
  const lats = markers.map((marker) => marker.position.lat);
  const lngs = markers.map((marker) => marker.position.lng);
  return {
    minLat: Math.min(...lats),
    maxLat: Math.max(...lats),
    minLng: Math.min(...lngs),
    maxLng: Math.max(...lngs),
  };
}

export default async function ExplorePage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; type?: string; bookable?: string; selected?: string }>;
}) {
  const params = await searchParams;
  let items: CatalogItem[] = [];
  let error = '';
  let markers: MapMarker[] = [];
  let providerConfigured = false;
  let mapError = '';
  try {
    items = await getItems(params);
  } catch {
    error = 'Không thể tải catalog. Hãy kiểm tra backend đang chạy ở http://localhost:3000.';
  }
  try {
    const markerResponse = await getMarkers(params);
    markers = markerResponse.data;
    providerConfigured = markerResponse.providerConfigured;
  } catch {
    mapError = 'Không tải được ghim bản đồ từ backend.';
  }
  const query = new URLSearchParams();
  if (params.q) query.set('q', params.q);
  if (params.type) query.set('type', params.type);
  if (params.bookable) query.set('bookable', params.bookable);
  const queryString = query.toString();
  const selectionHref = `/explore?${queryString}${queryString ? '&' : ''}selected=`;

  return (
    <div className="min-h-screen bg-vivugo-neutral-50">
      <section className="reference-explore-hero">
        <div className="section-container relative flex min-h-[24rem] items-center py-20 text-white">
          <div className="max-w-2xl"><p className="text-sm font-bold uppercase tracking-[.16em] text-[#54e7d2]">VivuGo · Discovery</p><h1 className="mt-3 text-4xl font-black uppercase leading-[1.02] sm:text-6xl">Khám phá điểm đến<br />tuyệt vời & tận hưởng</h1><p className="mt-5 max-w-xl text-white/80">Tìm địa điểm có nguồn, xem trạng thái bookable và đưa lựa chọn vào hành trình của bạn.</p></div>
        </div>
      </section>
      <main className="section-container py-8">
        <form action="/explore" className="reference-searchbar relative z-10 mt-[-3rem]">
          <label><span>Tìm kiếm</span><input name="q" defaultValue={params.q} placeholder="Đà Nẵng, Sơn Trà, nhà hàng..." /></label>
          <label><span>Loại địa điểm</span><select name="type" defaultValue={params.type ?? 'all'}><option value="all">Tất cả loại</option><option value="PLACE">Địa điểm</option><option value="ACCOMMODATION">Lưu trú</option><option value="RESTAURANT">Nhà hàng</option></select></label>
          <label><span>Trạng thái</span><select name="bookable" defaultValue={params.bookable ?? 'all'}><option value="all">Tất cả</option><option value="true">Có thể đặt</option></select></label>
          <button type="submit" aria-label="Lọc kết quả">⌕</button>
          {params.bookable === 'true' && <input type="hidden" name="bookable" value="true" />}
        </form>
        {error && (
          <div
            role="alert"
            className="mt-6 rounded-xl border border-vivugo-red-200 bg-vivugo-red-50 p-4 text-sm text-vivugo-red-700"
          >
            {error}
          </div>
        )}
        <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(340px,0.85fr)]">
          <section aria-labelledby="results-title">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 id="results-title" className="text-xl font-bold text-vivugo-neutral-900">
                  {items.length} kết quả
                </h2>
                <p className="mt-1 text-sm text-vivugo-neutral-500">
                  Sắp xếp theo tín hiệu phù hợp và độ mới của dữ liệu.
                </p>
              </div>
              <Link
                href="/explore"
                className="text-sm font-semibold text-vivugo-teal-700 hover:underline"
              >
                Đặt lại
              </Link>
            </div>
            {!error && (
              <ExploreResults
                items={items}
                queryString={queryString}
                selectedId={params.selected}
              />
            )}
          </section>
          <aside className="lg:sticky lg:top-24 lg:self-start">
            {mapError && (
              <div
                role="alert"
                className="mb-3 rounded-xl border border-vivugo-amber-100 bg-vivugo-amber-50 p-3 text-sm text-vivugo-amber-700"
              >
                {mapError}
              </div>
            )}
            <MapPanel
              markers={markers}
              bounds={boundsOf(markers)}
              providerConfigured={providerConfigured}
              config={getWebMapConfig()}
              selectedId={params.selected}
              selectionHref={selectionHref}
            />
          </aside>
        </div>
      </main>
    </div>
  );
}
