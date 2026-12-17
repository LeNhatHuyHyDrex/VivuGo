import { Injectable, OnApplicationBootstrap, Optional } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import {
  CatalogBookability,
  CatalogCta,
  CatalogItem,
  CatalogListQuery,
  CatalogListResponse,
  CatalogFreshness,
  CatalogVerification,
  CatalogEntityType,
  CatalogPricing,
  Weekday,
} from './catalog.types';

/** Display labels mapped to stored city keys so UI names always match. */
const CITY_ALIASES: Record<string, string> = {
  'thua thien hue': 'hue',
  'quang nam': 'hoi an',
};

const DEMO_ITEMS: CatalogItem[] = [
  {
    id: 'place-son-tra-001',
    slug: 'ban-dao-son-tra',
    name: 'Bán đảo Sơn Trà',
    type: 'PLACE',
    description: 'Điểm khám phá thiên nhiên với tầm nhìn ra vịnh Đà Nẵng.',
    location: { lat: 16.1216, lng: 108.2822, addressLine: 'Sơn Trà', city: 'Đà Nẵng' },
    media: [],
    rating: { avg: 4.8, count: 240, provenance: 'GOOGLE_PLACES' },
    amenities: ['viewpoint', 'nature'],
    provenance: {
      source: {
        kind: 'GOOGLE_PLACES',
        providerRef: 'demo-place-son-tra',
        fetchedAt: '2026-09-18T00:00:00.000Z',
        freshness: 'FRESH',
      },
      ownership: 'EXTERNAL_DISCOVERY',
      attributionRequired: true,
    },
    trust: { verificationStatus: 'UNVERIFIED', isPartner: false, discoveryScore: 91 },
    bookability: 'DISCOVERY_ONLY',
    cta: {
      canViewDetails: true,
      canBook: false,
      primaryAction: 'VIEW_DETAILS',
      reason: 'DISCOVERY_ONLY',
    },
    ranking: { score: 91, reasons: ['high_rating', 'fresh_source', 'destination_relevance'] },
    reviewSummary: {
      avg: 4.8,
      count: 240,
      provenance: 'GOOGLE_PLACES',
      highlights: ['View đẹp', 'Phù hợp đi sáng sớm'],
    },
    policies: [
      {
        key: 'access',
        label: 'Khả năng tiếp cận',
        value: 'Tự do tham quan theo giờ mở cửa địa điểm',
      },
    ],
  },
  {
    id: 'accommodation-demo-001',
    slug: 'son-tra-retreat',
    name: 'Son Tra Retreat Eco-Lodge',
    type: 'ACCOMMODATION',
    description:
      'Lưu trú demo, chỉ để khám phá, chưa đặt được trên VivuGo. Không có đối tác, inventory hay chính sách đặt phòng được xác minh.',
    location: { lat: 16.1102, lng: 108.2631, addressLine: 'Hoàng Sa, Sơn Trà', city: 'Đà Nẵng' },
    media: [],
    rating: { avg: null, count: null, provenance: 'VIVUGO_REVIEWS' },
    amenities: [],
    provenance: {
      source: {
        kind: 'VIVUGO',
        providerRef: 'demo-accommodation-001',
        fetchedAt: '2026-09-18T00:00:00.000Z',
        freshness: 'FRESH',
      },
      ownership: 'EXTERNAL_DISCOVERY',
      attributionRequired: false,
    },
    trust: { verificationStatus: 'UNVERIFIED', isPartner: false, discoveryScore: 40 },
    bookability: 'DISCOVERY_ONLY',
    cta: { canViewDetails: true, canBook: false, primaryAction: 'VIEW_DETAILS', reason: 'DISCOVERY_ONLY' },
    ranking: { score: 40, reasons: ['discovery_only_demo'] },
    reviewSummary: {
      avg: null,
      count: null,
      provenance: 'VIVUGO_REVIEWS',
      highlights: [],
    },
    policies: [],
  },
  {
    id: 'restaurant-demo-001',
    slug: 'nha-hang-bien-xanh',
    name: 'Nhà hàng Biển Xanh',
    type: 'RESTAURANT',
    description: 'Nhà hàng hải sản được hiển thị cho mục đích khám phá.',
    location: { lat: 16.0678, lng: 108.2444, addressLine: 'Võ Nguyên Giáp', city: 'Đà Nẵng' },
    media: [],
    rating: { avg: 4.1, count: 76, provenance: 'GOOGLE_PLACES' },
    amenities: ['seafood', 'open_late'],
    provenance: {
      source: {
        kind: 'GOOGLE_PLACES',
        providerRef: 'demo-restaurant-001',
        fetchedAt: '2026-08-01T00:00:00.000Z',
        freshness: 'STALE',
      },
      ownership: 'EXTERNAL_DISCOVERY',
      attributionRequired: true,
    },
    trust: { verificationStatus: 'PENDING', isPartner: false, discoveryScore: 69 },
    bookability: 'UNAVAILABLE',
    cta: { canViewDetails: true, canBook: false, primaryAction: 'UNAVAILABLE', reason: 'STALE' },
    ranking: { score: 69, reasons: ['rating_signal', 'source_needs_refresh'] },
    reviewSummary: {
      avg: 4.1,
      count: 76,
      provenance: 'GOOGLE_PLACES',
      highlights: ['Hải sản đa dạng'],
    },
    policies: [
      { key: 'freshness', label: 'Tình trạng dữ liệu', value: 'Cần xác minh lại trước khi ghé' },
    ],
  },
];

/** Below this many matches in our own data, external search is worth a paid call. */
const MIN_LOCAL_MATCHES = 3;
const SERPAPI_CACHE_MS = 24 * 60 * 60 * 1000;
const SERPAPI_PAUSE_MS = 10 * 60 * 1000;

@Injectable()
export class CatalogService implements OnApplicationBootstrap {
  private readonly serpApiCache = new Map<string, { expiresAt: number; response: CatalogListResponse }>();
  private readonly googlePlacesCache = new Map<string, { expiresAt: number; response: CatalogListResponse }>();
  private readonly providerTimeoutMs = 8_000;
  private serpApiPausedUntil = 0;

  constructor(@Optional() private readonly prisma?: PrismaService) {}

  private get serpApiKey(): string | undefined {
    const key = process.env.SERPAPI_API_KEY?.trim();
    return key || undefined;
  }

  private get googlePlacesApiKey(): string | undefined {
    const key = process.env.GOOGLE_PLACES_API_KEY?.trim();
    return key || undefined;
  }

  private get demoDataAllowed(): boolean {
    return process.env.NODE_ENV !== 'production' || process.env.ALLOW_DEMO_DATA === 'true';
  }

  list(query: CatalogListQuery = {}): CatalogListResponse {
    return this.filterAndRank(DEMO_ITEMS, query);
  }

  /**
   * The persisted catalog is loaded whole and filtered in memory, which costs three sequential DB phases.
   * Concurrent and back-to-back requests share one load for a few seconds; admin approvals show up
   * within that window.
   */
  private persistedSnapshot?: { items: Promise<CatalogItem[]>; expiresAt: number };

  /** Warm the snapshot so the first visitor after a restart doesn't pay the cold load. */
  onApplicationBootstrap(): void {
    if (this.prisma) void this.loadPersistedItems().catch(() => undefined);
  }

  private loadPersistedItems(): Promise<CatalogItem[]> {
    const now = Date.now();
    if (this.persistedSnapshot && this.persistedSnapshot.expiresAt > now) return this.persistedSnapshot.items;
    const items = this.queryPersistedItems();
    this.persistedSnapshot = { items, expiresAt: now + 15_000 };
    items.catch(() => {
      if (this.persistedSnapshot?.items === items) this.persistedSnapshot = undefined;
    });
    return items;
  }

  private async queryPersistedItems(): Promise<CatalogItem[]> {
    let persisted: CatalogItem[] = [];
    if (this.prisma) {
      const [places, restaurants, accommodations] = await Promise.all([
        this.prisma.place.findMany({ where: { status: 'ACTIVE', deletedAt: null } }),
        this.prisma.restaurant.findMany({ where: { status: 'ACTIVE', deletedAt: null } }),
        this.prisma.accommodation.findMany({ where: { status: 'ACTIVE', deletedAt: null } }),
      ]);
      const media = await this.loadPublicMedia([
        ...places.map((item) => ({ ownerType: 'PLACE', ownerId: item.id })),
        ...restaurants.map((item) => ({ ownerType: 'RESTAURANT', ownerId: item.id })),
        ...accommodations.map((item) => ({ ownerType: 'ACCOMMODATION', ownerId: item.id })),
      ]);
      const accommodationEvidence = await this.loadAccommodationEvidence(
        accommodations,
        media,
      );
      persisted = [
        ...places.map((item) => this.fromPlace(item, media.get(`PLACE:${item.id}`) ?? [])),
        ...restaurants.map((item) => this.fromRestaurant(item, media.get(`RESTAURANT:${item.id}`) ?? [])),
        ...accommodations.map((item) =>
          this.fromAccommodation(
            item,
            media.get(`ACCOMMODATION:${item.id}`) ?? [],
            accommodationEvidence.get(item.id),
          )
        ),
      ];
    } else if (!this.demoDataAllowed) {
      throw new Error('Catalog database is not configured.');
    }
    return persisted;
  }

  /** Drops the cached persisted snapshot so the next read reflects admin edits. */
  invalidatePersisted(): void {
    this.persistedSnapshot = undefined;
  }

  /** Persisted (database) items only, filtered/ranked like the public list. Used by admin curation search. */
  async searchPersisted(query: CatalogListQuery): Promise<CatalogListResponse> {
    return this.filterAndRank(await this.loadPersistedItems(), query);
  }

  /** Resolves `(type, id)` refs to active persisted items, keeping the caller's order and skipping unknown ones. */
  async resolvePersisted(refs: Array<{ type: string; id: string }>): Promise<CatalogItem[]> {
    const all = await this.loadPersistedItems();
    const byKey = new Map(all.map((item) => [`${item.type}:${item.id}`, item]));
    return refs.flatMap((ref) => {
      const item = byKey.get(`${ref.type}:${ref.id}`);
      return item ? [item] : [];
    });
  }

  async listPersisted(query: CatalogListQuery = {}): Promise<CatalogListResponse> {
    return this.collectPersisted(query, false);
  }

  async listAllPersisted(query: CatalogListQuery = {}): Promise<CatalogListResponse> {
    return this.collectPersisted(query, true);
  }

  private async collectPersisted(query: CatalogListQuery, all: boolean): Promise<CatalogListResponse> {
    let persisted = await this.loadPersistedItems();
    if (persisted.length === 0 && this.demoDataAllowed) persisted = DEMO_ITEMS;

    const external: CatalogItem[] = [];
    // Paid search has a small monthly quota: only spend it when our own data cannot answer.
    if (
      this.discoveryText(query) &&
      !query.bookableOnly &&
      this.filterAndRank(persisted, query, true).data.length < MIN_LOCAL_MATCHES
    ) {
      for (const search of [
        this.serpApiKey ? () => this.searchSerpApi(query) : undefined,
        this.googlePlacesApiKey ? () => this.searchGooglePlaces(query) : undefined,
      ]) {
        if (!search) continue;
        try {
          external.push(...(await search()).data);
        } catch {
          // A provider outage must not hide persisted catalog results.
        }
      }
    }
    const identity = (item: CatalogItem) =>
      `${item.type}:${this.normalizeCity(item.name)}:${this.normalizeCity(item.location.addressLine)}`;
    const persistedIds = new Set(persisted.map(identity));
    const persistedRefs = new Set(persisted.map((item) => item.provenance.source.providerRef).filter(Boolean));
    const seenExternal = new Set<string>();
    const discovered = external.filter((item) => {
      const key = identity(item);
      const ref = item.provenance.source.providerRef;
      if (persistedIds.has(key) || (ref && persistedRefs.has(ref)) || seenExternal.has(key)) return false;
      seenExternal.add(key);
      return true;
    });
    return this.filterAndRank([...persisted, ...discovered], query, all);
  }

  getBySlug(slug: string): CatalogItem | undefined {
    return DEMO_ITEMS.find((item) => item.slug === slug);
  }

  async getPersistedBySlug(slug: string): Promise<CatalogItem | undefined> {
    if (!this.prisma) return this.demoDataAllowed ? this.getBySlug(slug) : undefined;
    const [place, restaurant, accommodation] = await Promise.all([
      this.prisma.place.findUnique({ where: { slug } }),
      this.prisma.restaurant.findUnique({ where: { slug } }),
      this.prisma.accommodation.findUnique({ where: { slug } }),
    ]);
    if (place && place.status === 'ACTIVE' && !place.deletedAt) {
      return this.fromPlace(place, await this.loadPublicMediaFor('PLACE', place.id));
    }
    if (restaurant && restaurant.status === 'ACTIVE' && !restaurant.deletedAt) {
      return this.fromRestaurant(
        restaurant,
        await this.loadPublicMediaFor('RESTAURANT', restaurant.id)
      );
    }
    if (accommodation && accommodation.status === 'ACTIVE' && !accommodation.deletedAt) {
      const accommodationMedia = await this.loadPublicMediaFor('ACCOMMODATION', accommodation.id);
      const evidence = await this.loadAccommodationEvidence([accommodation], new Map([
        [`ACCOMMODATION:${accommodation.id}`, accommodationMedia],
      ]));
      return this.fromAccommodation(
        accommodation,
        accommodationMedia,
        evidence.get(accommodation.id)
      );
    }
    return this.demoDataAllowed ? this.getBySlug(slug) : undefined;
  }

  static ctaFor(
    bookability: CatalogBookability,
    freshness: CatalogFreshness,
    verification: CatalogVerification
  ): CatalogCta {
    if (bookability === 'VIVUGO_BOOKABLE' && freshness === 'FRESH' && verification === 'VERIFIED') {
      return { canViewDetails: true, canBook: true, primaryAction: 'BOOK' };
    }
    if (bookability === 'UNAVAILABLE' || freshness === 'STALE') {
      return {
        canViewDetails: true,
        canBook: false,
        primaryAction: 'UNAVAILABLE',
        reason: freshness === 'STALE' ? 'STALE' : 'INVENTORY_UNAVAILABLE',
      };
    }
    return {
      canViewDetails: true,
      canBook: false,
      primaryAction: 'VIEW_DETAILS',
      reason: 'DISCOVERY_ONLY',
    };
  }

  /** Combined free-text for provider discovery: keyword plus city so a city-only search still discovers. */
  private discoveryText(query: CatalogListQuery): string {
    return [query.q, query.city]
      .map((part) => part?.trim())
      .filter((part): part is string => Boolean(part))
      .join(' ');
  }

  /**
   * Provider query text. Bare city names make map providers return the city
   * itself instead of venues, so each entity type gets a hint appended unless
   * the text already names one ("hotel", "restaurant", "tourist attraction"...).
   */
  private providerQueryText(query: CatalogListQuery): string {
    const text = this.discoveryText(query);
    if (
      query.type === 'ACCOMMODATION' &&
      !/(hotel|hostel|resort|homestay|guest.?house|villa|motel|lodging|nha nghi|khach san|ks\b)/i.test(text)
    ) {
      return `${text} hotel`;
    }
    if (
      query.type === 'RESTAURANT' &&
      !/(restaurant|cafe|food|coffee|nha hang|quan an|am thuc)/i.test(text)
    ) {
      return `${text} restaurant`;
    }
    if (
      query.type === 'PLACE' &&
      !/(museum|temple|park|beach|bridge|market|church|tourist|attraction|diem du lich|cong vien|chua|bien)/i.test(text)
    ) {
      return `${text} tourist attraction`;
    }
    return text;
  }

  private async searchSerpApi(query: CatalogListQuery): Promise<CatalogListResponse> {
    const limit = Math.min(Math.max(query.limit ?? 20, 1), 20);
    const cacheKey = JSON.stringify({
      q: this.providerQueryText(query).toLocaleLowerCase('vi-VN'),
      type: query.type,
      accommodationType: query.accommodationType,
      limit,
    });
    const cached = this.serpApiCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) return cached.response;
    const empty = { data: [], meta: { count: 0, limit, generatedAt: new Date().toISOString() } };
    // After a failure (quota used up, provider down) stop asking for a while.
    if (this.serpApiPausedUntil > Date.now()) return empty;
    const params = new URLSearchParams({
      engine: process.env.SERPAPI_ENGINE?.trim() || 'google_maps',
      q: this.providerQueryText(query),
      type: 'search',
      hl: 'vi',
      google_domain: 'google.com',
    });
    // A second key takes over when the first one is refused (monthly quota used up).
    const keys = [this.serpApiKey!, process.env.SERPAPI_API_KEY_2?.trim()].filter((key): key is string => Boolean(key));
    let providerResponse: Response | undefined;
    for (const key of keys) {
      params.set('api_key', key);
      try {
        providerResponse = await this.fetchWithTimeout(`https://serpapi.com/search.json?${params.toString()}`);
      } catch (error) {
        this.serpApiPausedUntil = Date.now() + SERPAPI_PAUSE_MS;
        throw error;
      }
      if (providerResponse.ok) break;
    }
    if (!providerResponse?.ok) {
      this.serpApiPausedUntil = Date.now() + SERPAPI_PAUSE_MS;
      return empty;
    }
    const payload = (await providerResponse.json()) as {
      local_results?: Array<Record<string, unknown>>;
    };
    const data = (payload.local_results ?? [])
      .slice(0, limit)
      .map((place) => this.fromSerpApiPlace(place, query));
    const response = {
      data,
      meta: { count: data.length, limit, generatedAt: new Date().toISOString() },
    };
    this.serpApiCache.set(cacheKey, { expiresAt: Date.now() + SERPAPI_CACHE_MS, response });
    if (this.serpApiCache.size > 100) {
      const oldestKey = this.serpApiCache.keys().next().value;
      if (oldestKey) this.serpApiCache.delete(oldestKey);
    }
    return response;
  }

  private openingHoursFrom(place: Record<string, unknown>): { openingHours?: CatalogItem['openingHours'] } {
    const summary = typeof place.hours === 'string' && place.hours.trim() ? place.hours.trim() : undefined;
    const raw = place.operating_hours;
    const weekly: Partial<Record<Weekday, string>> = {};
    if (raw && typeof raw === 'object') {
      const names: Record<string, Weekday> = {
        monday: 'mon', tuesday: 'tue', wednesday: 'wed', thursday: 'thu', friday: 'fri', saturday: 'sat', sunday: 'sun',
      };
      for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
        const day = names[key.toLowerCase()];
        if (day && typeof value === 'string' && value.trim()) weekly[day] = value.trim();
      }
    }
    if (!summary && Object.keys(weekly).length === 0) return {};
    return { openingHours: { ...(summary ? { summary } : {}), ...(Object.keys(weekly).length ? { weekly } : {}) } };
  }

  private fromSerpApiPlace(place: Record<string, unknown>, query: CatalogListQuery): CatalogItem {
    const coordinates = (place.gps_coordinates as Record<string, number> | undefined) ?? {};
    const title = `${place.title ?? 'Địa điểm khám phá'}`;
    const providerId = `${place.place_id ?? place.data_id ?? title}`;
    const rawType = `${place.type ?? ''}`.toLowerCase();
    const types = Array.isArray(place.types) ? place.types.map(String) : [];
    const isAccommodation =
      query.type === 'ACCOMMODATION' ||
      /hotel|resort|hostel|lodging|guest/.test(
        `${title} ${rawType} ${types.join(' ')}`.toLowerCase()
      );
    const type: CatalogEntityType = isAccommodation
      ? 'ACCOMMODATION'
      : /restaurant|cafe|food/.test(`${title} ${rawType} ${types.join(' ')}`.toLowerCase())
        ? 'RESTAURANT'
        : 'PLACE';
    const accommodationType = isAccommodation
      ? /resort/.test(`${title} ${rawType}`)
        ? 'RESORT'
        : /hostel/.test(`${title} ${rawType}`)
          ? 'HOSTEL'
          : /homestay|guest house|guesthouse/.test(`${title} ${rawType}`)
            ? 'HOMESTAY'
            : /villa/.test(`${title} ${rawType}`)
              ? 'VILLA'
              : /hotel|lodging/.test(`${title} ${rawType}`)
                ? 'HOTEL'
                : undefined
      : undefined;
    const rating = this.optionalFiniteNumber(place.rating);
    const reviewCount = this.optionalNonNegativeInteger(place.reviews);
    const referencePrice = this.referencePrice(place);
    const phone =
      typeof place.phone === 'string' && place.phone.trim() ? place.phone.trim() : undefined;
    const address = `${place.address ?? ''}`.trim();
    const lodgingNoun =
      accommodationType === 'HOTEL' ? 'Khách sạn'
      : accommodationType === 'HOMESTAY' ? 'Homestay'
      : accommodationType === 'VILLA' ? 'Biệt thự'
      : accommodationType === 'RESORT' ? 'Khu nghỉ dưỡng'
      : accommodationType === 'HOSTEL' ? 'Nhà nghỉ'
      : 'Chỗ ở';
    // Human description built only from Google-provided facts; never invented.
    const factualDescription =
      typeof place.description === 'string' && place.description.trim()
        ? place.description.trim()
        : [
            address ? `${lodgingNoun} tại ${address}` : lodgingNoun,
            rating !== null && rating !== undefined && reviewCount
              ? `${rating}/5 từ ${reviewCount} lượt đánh giá trên Google`
              : undefined,
            phone ? `SĐT ${phone}` : undefined,
          ]
            .filter((part): part is string => Boolean(part))
            .join(' · ');
    const mediaUrl = typeof place.thumbnail === 'string' ? place.thumbnail : undefined;
    const id = `serpapi-${providerId}`;
    const slug = `serpapi-${providerId
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')}`;
    const freshness: CatalogFreshness = 'FRESH';
    const bookability: CatalogBookability = 'DISCOVERY_ONLY';
    return {
      id,
      slug,
      name: title,
      type,
      ...(accommodationType ? { accommodationType } : {}),
      description: factualDescription,
      location: {
        lat: this.optionalCoordinate(coordinates.latitude),
        lng: this.optionalCoordinate(coordinates.longitude),
        addressLine: `${place.address ?? ''}`,
        city: this.cityFromAddress(`${place.address ?? ''}`),
      },
      media: mediaUrl ? [{ url: mediaUrl, width: 1000, height: 1000, alt: title }] : [],
      rating: { avg: rating, count: reviewCount, provenance: 'GOOGLE_PLACES' },
      amenities: Array.isArray(place.amenities) ? place.amenities.map(String) : [],
      provenance: {
        source: {
          kind: 'GOOGLE_PLACES',
          provider: 'SERPAPI',
          providerRef: providerId,
          fetchedAt: new Date().toISOString(),
          freshness,
        },
        ownership: 'EXTERNAL_DISCOVERY',
        attributionRequired: true,
      },
      trust: {
        verificationStatus: 'UNVERIFIED',
        isPartner: false,
        discoveryScore: Math.round((rating ?? 0) * 10),
      },
      bookability,
      cta: CatalogService.ctaFor(bookability, freshness, 'UNVERIFIED'),
      // Reference nightly price for stays only — original currency travels
      // along so the UI can label it honestly instead of converting.
      ...(type === 'ACCOMMODATION' && referencePrice
        ? { pricing: { currency: referencePrice.currency, priceFrom: referencePrice.priceFrom } }
        : {}),
      ...this.openingHoursFrom(place),
      categories: [rawType, ...types].map((c) => c.toLowerCase()).filter(Boolean),
      ranking: {
        score: Math.round((rating ?? 0) * 10 + Math.min(reviewCount ?? 0, 100) / 10),
        reasons: ['serpapi_google_maps', 'discovery_only'],
      },
      reviewSummary: {
        avg: rating,
        count: reviewCount,
        provenance: 'GOOGLE_PLACES',
        highlights: [],
      },
      policies: [
        { key: 'source', label: 'Nguồn', value: 'Google Maps qua SerpApi' },
        ...(place.website ? [{ key: 'website', label: 'Website', value: `${place.website}` }] : []),
        ...(phone ? [{ key: 'phone', label: 'Điện thoại', value: phone }] : []),
        ...(referencePrice
          ? [{ key: 'price_reference', label: 'Giá tham khảo', value: referencePrice.label }]
          : []),
      ],
    };
  }

  private async searchGooglePlaces(query: CatalogListQuery): Promise<CatalogListResponse> {
    const limit = Math.min(Math.max(query.limit ?? 20, 1), 50);
    const text = this.providerQueryText(query);
    const cacheKey = JSON.stringify({ q: text.toLocaleLowerCase('vi-VN'), type: query.type, limit });
    const cached = this.googlePlacesCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) return cached.response;
    const response = await this.fetchWithTimeout('https://places.googleapis.com/v1/places:searchText', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': this.googlePlacesApiKey!,
        'X-Goog-FieldMask':
          'places.id,places.displayName,places.formattedAddress,places.location,places.rating,places.userRatingCount,places.primaryType,places.types,places.photos',
      },
      body: JSON.stringify({ textQuery: text, languageCode: 'vi', maxResultCount: limit }),
    });
    if (!response.ok)
      return { data: [], meta: { count: 0, limit, generatedAt: new Date().toISOString() } };
    const payload = (await response.json()) as { places?: Array<Record<string, unknown>> };
    const data = (payload.places ?? []).map((place) => this.fromGooglePlace(place, query));
    const result = { data, meta: { count: data.length, limit, generatedAt: new Date().toISOString() } };
    this.googlePlacesCache.set(cacheKey, { expiresAt: Date.now() + 5 * 60 * 1000, response: result });
    if (this.googlePlacesCache.size > 100) {
      const oldestKey = this.googlePlacesCache.keys().next().value;
      if (oldestKey) this.googlePlacesCache.delete(oldestKey);
    }
    return result;
  }

  private async fetchWithTimeout(url: string, init?: RequestInit): Promise<Response> {
    const signal = AbortSignal.timeout(this.providerTimeoutMs);
    return fetch(url, { ...init, signal });
  }

  private fromGooglePlace(place: Record<string, unknown>, query: CatalogListQuery): CatalogItem {
    const location = (place.location as Record<string, number> | undefined) ?? {};
    const displayName =
      (place.displayName as Record<string, string> | undefined)?.text ?? 'Địa điểm Google';
    const primaryType = `${place.primaryType ?? ''}`.toLowerCase();
    const isAccommodation =
      query.type === 'ACCOMMODATION' || /hotel|lodging|hostel|resort|guest_house/.test(primaryType);
    const type: CatalogEntityType = isAccommodation
      ? 'ACCOMMODATION'
      : primaryType.includes('restaurant')
        ? 'RESTAURANT'
        : 'PLACE';
    const accommodationType = isAccommodation
      ? primaryType.includes('hotel')
        ? 'HOTEL'
        : primaryType.includes('resort')
          ? 'RESORT'
          : primaryType.includes('hostel')
            ? 'HOSTEL'
            : undefined
      : undefined;
    const rating = this.optionalFiniteNumber(place.rating);
    const count = this.optionalNonNegativeInteger(place.userRatingCount);
    const id = `${place.id ?? displayName}`;
    const slug = `google-${id
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')}`;
    const bookability: CatalogBookability = 'DISCOVERY_ONLY';
    const freshness: CatalogFreshness = 'FRESH';
    return {
      id,
      slug,
      name: displayName,
      type,
      ...(accommodationType ? { accommodationType } : {}),
      description: 'Địa điểm được khám phá từ Google Places. Hãy kiểm tra thông tin trước khi ghé.',
      location: {
        lat: this.optionalCoordinate(location.latitude),
        lng: this.optionalCoordinate(location.longitude),
        addressLine: `${place.formattedAddress ?? ''}`,
        city: this.cityFromAddress(`${place.formattedAddress ?? ''}`),
      },
      media: [],
      rating: { avg: rating, count, provenance: 'GOOGLE_PLACES' },
      amenities: [],
      provenance: {
        source: {
          kind: 'GOOGLE_PLACES',
          provider: 'GOOGLE_PLACES',
          providerRef: id,
          fetchedAt: new Date().toISOString(),
          freshness,
        },
        ownership: 'EXTERNAL_DISCOVERY',
        attributionRequired: true,
      },
      trust: {
        verificationStatus: 'UNVERIFIED',
        isPartner: false,
        discoveryScore: Math.round((rating ?? 0) * 10),
      },
      bookability,
      cta: CatalogService.ctaFor(bookability, freshness, 'UNVERIFIED'),
      ranking: {
        score: Math.round((rating ?? 0) * 10),
        reasons: ['google_places_live', 'discovery_only'],
      },
      reviewSummary: { avg: rating, count, provenance: 'GOOGLE_PLACES', highlights: [] },
      policies: [{ key: 'source', label: 'Nguồn', value: 'Google Places' }],
    };
  }

  private optionalCoordinate(value: unknown): number | null {
    if (value === null || value === undefined || value === '') return null;
    const coordinate = Number(value);
    return Number.isFinite(coordinate) ? coordinate : null;
  }

  private optionalFiniteNumber(value: unknown): number | null {
    if (value === null || value === undefined || value === '') return null;
    const number = Number(value);
    return Number.isFinite(number) ? number : null;
  }

  private optionalNonNegativeInteger(value: unknown): number | null {
    if (value === null || value === undefined || value === '') return null;
    const number = Number(value);
    return Number.isFinite(number) && number >= 0 ? Math.trunc(number) : null;
  }

  /**
   * Reference nightly price from a SerpApi place row. Only explicit,
   * single-value prices with a currency symbol are accepted (`$184`,
   * `1.200.000₫`) — ranges and symbol-less numbers are skipped rather than
   * guessed. Never converted: the original currency travels with the value.
   */
  private referencePrice(
    place: Record<string, unknown>
  ): { currency: string; priceFrom: number; label: string } | undefined {
    const raw = typeof place.price === 'string' ? place.price.trim() : '';
    if (!raw || /[-–—]/.test(raw)) return undefined;
    const currency = raw.includes('₫') || /vnd/i.test(raw)
      ? 'VND'
      : raw.includes('$')
        ? 'USD'
        : raw.includes('€')
          ? 'EUR'
          : undefined;
    if (!currency) return undefined;
    // Strip thousand separators (VND dots, US commas/spaces); keep decimals.
    const normalized = currency === 'VND' ? raw.replace(/[^\d]/g, '') : raw.replace(/[,  ]/g, '').replace(/[^\d.]/g, '');
    if (!normalized) return undefined;
    const priceFrom = currency === 'VND' ? Number.parseInt(normalized, 10) : Number.parseFloat(normalized);
    if (!Number.isFinite(priceFrom) || priceFrom <= 0) return undefined;
    return { currency, priceFrom, label: raw };
  }

  private cityFromAddress(address: string): string {
    const parts = address.split(',').map((part) => part.trim()).filter(Boolean);
    return parts.length > 0 ? parts[parts.length - 2] ?? parts[parts.length - 1] : '';
  }

  private normalizeCity(city?: string): string | undefined {
    const value = city?.trim();
    if (!value) return undefined;
    const normalized = value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/gi, 'd')
      .toLocaleLowerCase('vi-VN');
    // Display labels differ from stored city keys ("Thừa Thiên Huế" vs "Hue").
    return CITY_ALIASES[normalized] ?? normalized;
  }

  private filterAndRank(items: CatalogItem[], query: CatalogListQuery, all = false): CatalogListResponse {
    const limit = Math.min(Math.max(query.limit ?? 20, 1), 50);
    const offset = Math.max(Math.floor(query.offset ?? 0), 0);
    const normalizedCity = this.normalizeCity(query.city);
    const normalizedQuery = this.normalizeSearch(query.q);
    const ranked = items
      .filter((item) => {
        if (query.type && item.type !== query.type) return false;
        if (normalizedCity) {
          const cityHaystack = this.normalizeCity(
            [item.location.city, item.location.addressLine].filter(Boolean).join(' ')
          );
          if (!cityHaystack || !cityHaystack.includes(normalizedCity)) return false;
        }
        if (query.accommodationType && item.accommodationType !== query.accommodationType)
          return false;
        if (query.bookableOnly && item.bookability !== 'VIVUGO_BOOKABLE') return false;
        if (normalizedQuery) {
          const categoryAliases =
            item.type === 'ACCOMMODATION'
              ? ['accommodation', 'hotel', 'homestay', 'villa', 'resort', item.accommodationType]
              : item.type === 'PLACE'
                ? ['place', 'diem du lich', 'cong vien', 'rap phim']
                : ['restaurant', 'nha hang'];
          const haystack =
            this.normalizeSearch(
              [
                item.name,
                item.description,
                item.location.city,
                item.location.addressLine,
                ...categoryAliases,
              ]
                .filter(Boolean)
                .join(' ')
            ) ?? '';
          if (!haystack.includes(normalizedQuery)) return false;
        }
        return true;
      })
      .sort((a, b) => b.ranking.score - a.ranking.score);
    const data = all ? ranked : ranked.slice(offset, offset + limit);
    return {
      data,
      meta: {
        count: data.length,
        limit,
        generatedAt: new Date().toISOString(),
        total: ranked.length,
        offset,
        hasMore: offset + data.length < ranked.length,
      },
    };
  }

  private normalizeSearch(value?: string): string | undefined {
    const text = value?.trim();
    if (!text) return undefined;
    return text
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/gi, 'd')
      .toLocaleLowerCase('vi-VN')
      .replace(
        /\b(nha nghi|nha nghĩ|hom stay|khach san|ks|hotel|villa|vil[aă]|resort|cong vien|rap phim)\b/g,
        (token) => {
          const aliases: Record<string, string> = {
            'nha nghi': 'accommodation',
            'nha nghĩ': 'accommodation',
            'hom stay': 'homestay',
            'khach san': 'hotel',
            ks: 'hotel',
            hotel: 'hotel',
            villa: 'villa',
            vila: 'villa',
            resort: 'resort',
            'cong vien': 'place',
            'rap phim': 'place',
          };
          return aliases[token] ?? token;
        }
      );
  }

  private async loadPublicMediaFor(ownerType: string, ownerId: string) {
    const rows = await this.prisma!.mediaAsset.findMany({
      where: { ownerType, ownerId, deletedAt: null, moderationState: { in: ['NONE', 'APPROVED'] } },
      orderBy: { sortOrder: 'asc' },
      select: {
        secureUrl: true,
        width: true,
        height: true,
        format: true,
        cloudinaryPublicId: true,
      },
    });
    return rows.map((row) => this.toMedia(row, ownerType));
  }

  private async loadPublicMedia(owners: Array<{ ownerType: string; ownerId: string }>) {
    if (owners.length === 0) return new Map<string, CatalogItem['media']>();
    const rows = await this.prisma!.mediaAsset.findMany({
      where: {
        deletedAt: null,
        moderationState: { in: ['NONE', 'APPROVED'] },
        OR: owners.map((owner) => ({ ownerType: owner.ownerType, ownerId: owner.ownerId })),
      },
      orderBy: { sortOrder: 'asc' },
      select: {
        ownerType: true,
        ownerId: true,
        secureUrl: true,
        width: true,
        height: true,
        format: true,
        cloudinaryPublicId: true,
      },
    });
    const media = new Map<string, CatalogItem['media']>();
    for (const row of rows) {
      const key = `${row.ownerType}:${row.ownerId}`;
      const current = media.get(key) ?? [];
      current.push(this.toMedia(row, row.ownerType));
      media.set(key, current);
    }
    return media;
  }

  private toMedia(
    row: {
      secureUrl: string;
      width: number | null;
      height: number | null;
      format: string | null;
      cloudinaryPublicId: string;
    },
    ownerType: string
  ): CatalogItem['media'][number] {
    return {
      url: row.secureUrl,
      width: row.width ?? 1600,
      height: row.height ?? 1000,
      alt: `${ownerType.toLocaleLowerCase('en-US')} image`,
    };
  }

  private fromPlace(
    item: Awaited<ReturnType<PrismaService['place']['findUnique']>> extends infer T
      ? Exclude<T, null>
      : never,
    media: CatalogItem['media'] = []
  ): CatalogItem {
    return this.baseItem({
      id: item.id,
      slug: item.slug,
      name: item.name,
      type: 'PLACE',
      categories: item.category ? [item.category] : [],
      openingHours: item.openingHours as CatalogItem['openingHours'],
      description: item.description ?? '',
      lat: item.lat === null || item.lat === undefined ? null : Number(item.lat),
      lng: item.lng === null || item.lng === undefined ? null : Number(item.lng),
      addressLine: item.addressLine ?? '',
      city: item.city ?? '',
      source: item.source,
      externalId: item.externalId,
      fetchedAt: item.sourceFetchedAt,
      freshness: item.freshness,
      ratingAvg: item.ratingAvg === null || item.ratingAvg === undefined ? null : Number(item.ratingAvg),
      ratingCount: item.ratingCount ?? null,
      bookability: 'DISCOVERY_ONLY',
      verification: 'UNVERIFIED',
      isPartner: false,
      media: media.length ? media : this.sourceImage(item),
    });
  }

  private fromRestaurant(
    item: Awaited<ReturnType<PrismaService['restaurant']['findUnique']>> extends infer T
      ? Exclude<T, null>
      : never,
    media: CatalogItem['media'] = []
  ): CatalogItem {
    return this.baseItem({
      id: item.id,
      slug: item.slug,
      name: item.name,
      type: 'RESTAURANT',
      categories: item.cuisineTypes,
      priceRange: item.priceRange ?? undefined,
      openingHours: item.openingHours as CatalogItem['openingHours'],
      description: item.description ?? '',
      lat: item.lat === null || item.lat === undefined ? null : Number(item.lat),
      lng: item.lng === null || item.lng === undefined ? null : Number(item.lng),
      addressLine: item.addressLine ?? '',
      city: item.city ?? '',
      source: item.source,
      externalId: item.externalId,
      fetchedAt: item.sourceFetchedAt,
      freshness: item.freshness,
      ratingAvg: item.ratingAvg === null || item.ratingAvg === undefined ? null : Number(item.ratingAvg),
      ratingCount: item.ratingCount ?? null,
      // An admin-approved partner restaurant with reservations switched on takes table bookings.
      bookability:
        item.partnerStatus === 'ACTIVE' && (item.reservationSettings as { enabled?: boolean } | null)?.enabled
          ? 'VIVUGO_BOOKABLE'
          : 'DISCOVERY_ONLY',
      verification: item.partnerStatus === 'ACTIVE' ? 'VERIFIED' : 'UNVERIFIED',
      isPartner: Boolean(item.partnerId),
      media: media.length ? media : this.sourceImage(item),
    });
  }

  private sourceImage(item: { source: string; name: string; sourceImageUrl?: string | null }): CatalogItem['media'] {
    return item.source === 'GOOGLE_PLACES' && item.sourceImageUrl
      ? [{ url: item.sourceImageUrl, width: 1000, height: 1000, alt: item.name, provenance: 'Google Maps' }]
      : [];
  }

  private async loadAccommodationEvidence(
    accommodations: Array<Awaited<ReturnType<PrismaService['accommodation']['findMany']>>[number]>,
    media: Map<string, CatalogItem['media']>,
  ): Promise<Map<string, { pricing?: CatalogPricing; bookability: CatalogBookability }>> {
    const evidence = new Map<string, { pricing?: CatalogPricing; bookability: CatalogBookability }>();
    if (accommodations.length === 0 || !this.prisma) return evidence;

    const accommodationIds = accommodations.map((item) => item.id);
    const roomTypes = await this.prisma.roomType.findMany({
      where: {
        accommodationId: { in: accommodationIds },
        status: 'ACTIVE',
        deletedAt: null,
      },
      select: { id: true, accommodationId: true },
    });
    const roomTypeIds = roomTypes.map((room) => room.id);
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    const [rates, inventory, policies, readiness] = await Promise.all([
      roomTypeIds.length
        ? this.prisma.roomRate.findMany({
            where: { roomTypeId: { in: roomTypeIds }, stayDate: { gte: today }, priceMinor: { gt: 0n } },
            orderBy: { priceMinor: 'asc' },
            select: { roomTypeId: true, stayDate: true, priceMinor: true, currency: true, closedToArrival: true },
          })
        : Promise.resolve([] as Array<{ roomTypeId: string; stayDate: Date; priceMinor: bigint; currency: string; closedToArrival: boolean }>),
      roomTypeIds.length
        ? this.prisma.roomInventory.findMany({
            where: {
              roomTypeId: { in: roomTypeIds },
              stayDate: { gte: today },
              status: 'OPEN',
            },
            select: { roomTypeId: true, stayDate: true, totalUnits: true, bookedUnits: true, heldUnits: true },
          })
        : Promise.resolve([] as Array<{ roomTypeId: string; stayDate: Date; totalUnits: number; bookedUnits: number; heldUnits: number }>),
      this.prisma.accommodationPolicy.findMany({
        where: { accommodationId: { in: accommodationIds } },
        select: { accommodationId: true },
      }),
      this.prisma.listingReadinessCheck.findMany({
        where: { accommodationId: { in: accommodationIds } },
        orderBy: { checkedAt: 'desc' },
        select: { accommodationId: true, passed: true, checkedAt: true },
      }),
    ]);
    const roomToAccommodation = new Map(roomTypes.map((room) => [room.id, room.accommodationId]));
    const availableNights = new Set(
      inventory
        .filter((row) => row.totalUnits - row.bookedUnits - row.heldUnits > 0)
        .map((row) => `${row.roomTypeId}:${row.stayDate.toISOString().slice(0, 10)}`),
    );
    const rateByAccommodation = new Map<string, CatalogPricing>();
    for (const rate of rates) {
      if (rate.closedToArrival || !availableNights.has(`${rate.roomTypeId}:${rate.stayDate.toISOString().slice(0, 10)}`)) continue;
      const accommodationId = roomToAccommodation.get(rate.roomTypeId);
      if (!accommodationId) continue;
      const priceFrom = Number(rate.priceMinor);
      if (!Number.isSafeInteger(priceFrom) || priceFrom <= 0) continue;
      const current = rateByAccommodation.get(accommodationId);
      if (!current || priceFrom < current.priceFrom) {
        rateByAccommodation.set(accommodationId, { currency: rate.currency, priceFrom });
      }
    }
    const policyIds = new Set(policies.map((policy) => policy.accommodationId));
    const latestReadiness = new Map<string, { passed: boolean; checkedAt: Date }>();
    for (const check of readiness) {
      if (!latestReadiness.has(check.accommodationId)) {
        latestReadiness.set(check.accommodationId, check);
      }
    }
    for (const item of accommodations) {
      const latest = latestReadiness.get(item.id);
      const hasMedia = (media.get(`ACCOMMODATION:${item.id}`) ?? []).length > 0;
      const isBookable =
        item.status === 'ACTIVE' &&
        item.source === 'VIVUGO' &&
        Boolean(item.partnerId) &&
        item.bookability === 'VIVUGO_BOOKABLE' &&
        item.verificationStatus === 'VERIFIED' &&
        item.freshness === 'FRESH' &&
        Boolean(item.readinessPassedAt) &&
        Boolean(latest?.passed) &&
        latest!.checkedAt.getTime() >= (item.readinessPassedAt?.getTime() ?? 0) &&
        rateByAccommodation.has(item.id) &&
        policyIds.has(item.id) &&
        hasMedia;
      evidence.set(item.id, {
        pricing: rateByAccommodation.get(item.id),
        bookability: isBookable ? 'VIVUGO_BOOKABLE' : item.status === 'ACTIVE' ? 'DISCOVERY_ONLY' : 'UNAVAILABLE',
      });
    }
    return evidence;
  }

  private fromAccommodation(
    item: Awaited<ReturnType<PrismaService['accommodation']['findUnique']>> extends infer T
      ? Exclude<T, null>
      : never,
    media: CatalogItem['media'] = [],
    evidence?: { pricing?: CatalogPricing; bookability: CatalogBookability }
  ): CatalogItem {
    const verification: CatalogVerification =
      item.verificationStatus === 'VERIFIED'
        ? 'VERIFIED'
        : item.verificationStatus === 'PENDING'
          ? 'PENDING'
          : 'UNVERIFIED';
    const bookability: CatalogBookability = evidence?.bookability ??
      (item.status === 'ACTIVE' ? 'DISCOVERY_ONLY' : 'UNAVAILABLE');
    return this.baseItem({
      id: item.id,
      slug: item.slug,
      name: item.name,
      type: 'ACCOMMODATION',
      accommodationType: item.type,
      description: item.description ?? '',
      lat: item.lat === null || item.lat === undefined ? null : Number(item.lat),
      lng: item.lng === null || item.lng === undefined ? null : Number(item.lng),
      addressLine: item.addressLine ?? '',
      city: item.city ?? '',
      source: item.source,
      externalId: item.googlePlaceId,
      fetchedAt: item.updatedAt,
      freshness: item.freshness,
      ratingAvg: item.ratingAvg === null || item.ratingAvg === undefined ? null : Number(item.ratingAvg),
      ratingCount: item.reviewCount ?? null,
      bookability,
      verification,
      isPartner: Boolean(item.partnerId),
      media,
      pricing: evidence?.pricing,
    });
  }

  private baseItem(input: {
    id: string;
    slug: string;
    name: string;
    type: CatalogEntityType;
    description: string;
    lat: number | null;
    lng: number | null;
    addressLine: string;
    city: string;
    source: string;
    externalId?: string | null;
    fetchedAt: Date | null;
    freshness: string;
    ratingAvg: number | null;
    ratingCount: number | null;
    bookability: CatalogBookability;
    verification: CatalogVerification;
    isPartner: boolean;
    categories?: string[];
    openingHours?: CatalogItem['openingHours'];
    accommodationType?:
      'HOTEL' | 'HOMESTAY' | 'VILLA' | 'RESORT' | 'HOSTEL' | 'APARTMENT' | 'GUESTHOUSE';
    media?: CatalogItem['media'];
    pricing?: CatalogPricing;
    priceRange?: string;
  }): CatalogItem {
    const freshness: CatalogFreshness =
      input.freshness === 'FRESH'
        ? 'FRESH'
        : input.freshness === 'STALE' || input.freshness === 'EXPIRED'
          ? 'STALE'
          : 'UNKNOWN';
    const source = input.source === 'GOOGLE_PLACES'
      ? 'GOOGLE_PLACES'
      : input.source === 'MANUAL_IMPORT'
        ? 'MANUAL_IMPORT'
        : 'VIVUGO';
    const score = Math.round(
      (input.ratingAvg ?? 0) * 10 +
        (input.bookability === 'VIVUGO_BOOKABLE' ? 40 : 0) +
        (input.verification === 'VERIFIED' ? 20 : 0)
    );
    return {
      id: input.id,
      slug: input.slug,
      name: input.name,
      type: input.type,
      categories: input.categories,
      openingHours: input.openingHours,
      ...(input.accommodationType ? { accommodationType: input.accommodationType } : {}),
      description: input.description,
      location: {
        lat: input.lat,
        lng: input.lng,
        addressLine: input.addressLine,
        city: input.city,
      },
      media: input.media ?? [],
      rating: {
        avg: input.ratingAvg,
        count: input.ratingCount,
        provenance: source === 'VIVUGO' ? 'VIVUGO_REVIEWS' : source === 'GOOGLE_PLACES' ? 'GOOGLE_PLACES' : 'MANUAL_IMPORT',
      },
      amenities: [],
      provenance: {
        source: {
          kind: source,
          providerRef: input.externalId ?? undefined,
          fetchedAt: (input.fetchedAt ?? new Date()).toISOString(),
          freshness,
        },
        ownership: input.isPartner ? 'VIVUGO_OWNED' : 'EXTERNAL_DISCOVERY',
        attributionRequired: source === 'GOOGLE_PLACES',
      },
      trust: {
        verificationStatus: input.verification,
        isPartner: input.isPartner,
        discoveryScore: score,
      },
      bookability: input.bookability,
      cta: CatalogService.ctaFor(input.bookability, freshness, input.verification),
      pricing: input.pricing,
      priceRange: input.priceRange,
      ranking: { score, reasons: ['persistent_catalog'] },
      reviewSummary: {
        avg: input.ratingAvg,
        count: input.ratingCount,
        provenance: source === 'VIVUGO' ? 'VIVUGO_REVIEWS' : source === 'GOOGLE_PLACES' ? 'GOOGLE_PLACES' : 'MANUAL_IMPORT',
        highlights: [],
      },
      policies: [],
    };
  }
}
