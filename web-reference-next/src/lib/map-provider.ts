/**
 * Web map provider resolution.
 *
 * The backend reports whether a provider basemap is configured through
 * `GET /v1/map/markers` (`provider` + `providerConfigured`). The browser also
 * needs a *public* key to render a provider SDK, which is why only
 * `NEXT_PUBLIC_*` variables are read here.
 *
 * When no provider/key is configured the map panel must state that limitation
 * explicitly instead of pretending the marker surface is a real map.
 */

export type WebMapProvider = 'NONE' | 'GOOGLE_MAPS';

export interface WebMapConfig {
  provider: WebMapProvider;
  /** Public, HTTP-referrer-restricted browser key. Never a server secret. */
  apiKey?: string;
  configured: boolean;
}

/** Pure resolver so the decision can be unit-tested without a browser. */
export function resolveWebMapConfig(rawProvider?: string, rawKey?: string): WebMapConfig {
  const provider: WebMapProvider =
    (rawProvider ?? '').trim().toUpperCase() === 'GOOGLE_MAPS' ? 'GOOGLE_MAPS' : 'NONE';
  const apiKey = (rawKey ?? '').trim();
  return {
    provider,
    apiKey: apiKey.length > 0 ? apiKey : undefined,
    configured: provider === 'GOOGLE_MAPS' && apiKey.length > 0,
  };
}

export function getWebMapConfig(): WebMapConfig {
  return resolveWebMapConfig(
    process.env.NEXT_PUBLIC_MAP_PROVIDER,
    process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY
  );
}

/** Minimal structural types so the Google Maps JS SDK needs no extra dependency. */
export interface GoogleMarkerLike {
  setMap(map: unknown): void;
  addListener(event: string, handler: () => void): void;
}

export interface GoogleMapLike {
  fitBounds(bounds: unknown): void;
}

export interface GoogleMapsApi {
  Map: new (element: HTMLElement, options: Record<string, unknown>) => GoogleMapLike;
  Marker: new (options: Record<string, unknown>) => GoogleMarkerLike;
  LatLngBounds: new () => { extend(position: { lat: number; lng: number }): void };
}

function googleMapsApi(): GoogleMapsApi | undefined {
  if (typeof window === 'undefined') return undefined;
  return (window as unknown as { google?: { maps?: GoogleMapsApi } }).google?.maps;
}

/** Access the loaded SDK namespace (undefined until {@link loadGoogleMaps} resolves). */
export function getGoogleMapsApi(): GoogleMapsApi | undefined {
  return googleMapsApi();
}

const scriptLoads = new Map<string, Promise<void>>();

/** Loads the Google Maps JS API once per key; resolves immediately if already present. */
export function loadGoogleMaps(apiKey: string): Promise<void> {
  const existing = scriptLoads.get(apiKey);
  if (existing) return existing;
  const load = new Promise<void>((resolve, reject) => {
    if (googleMapsApi()) {
      resolve();
      return;
    }
    const script = document.createElement('script');
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(
      apiKey
    )}&loading=async&v=weekly`;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Không tải được Google Maps JS API.'));
    document.head.appendChild(script);
  });
  scriptLoads.set(apiKey, load);
  return load;
}
