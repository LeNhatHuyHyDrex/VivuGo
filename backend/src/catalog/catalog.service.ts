import { Injectable, Optional } from '@nestjs/common';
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
} from './catalog.types';

const DEMO_ITEMS: CatalogItem[] = [
  {
    id: 'place-son-tra-001',
    slug: 'ban-dao-son-tra',
    name: 'Bán đảo Sơn Trà',
    type: 'PLACE',
    description: 'Điểm khám phá thiên nhiên với tầm nhìn ra vịnh Đà Nẵng.',
    location: { lat: 16.1216, lng: 108.2822, addressLine: 'Sơn Trà', city: 'Đà Nẵng' },
    media: [
      {
        url: 'https://images.example.invalid/son-tra.jpg',
        width: 1600,
        height: 900,
        alt: 'Bán đảo Sơn Trà nhìn từ biển',
      },
    ],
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
    description: 'Lưu trú sinh thái demo có inventory được quản lý bởi VivuGo.',
    location: { lat: 16.1102, lng: 108.2631, addressLine: 'Hoàng Sa, Sơn Trà', city: 'Đà Nẵng' },
    media: [
      {
        url: 'https://images.example.invalid/retreat.jpg',
        width: 1600,
        height: 900,
        alt: 'Khu lưu trú Son Tra Retreat',
      },
    ],
    rating: { avg: 4.5, count: 128, provenance: 'VIVUGO_REVIEWS' },
    amenities: ['wifi', 'pool', 'breakfast'],
    provenance: {
      source: {
        kind: 'VIVUGO',
        providerRef: 'demo-accommodation-001',
        fetchedAt: '2026-09-18T00:00:00.000Z',
        freshness: 'FRESH',
      },
      ownership: 'VIVUGO_OWNED',
      attributionRequired: false,
    },
    trust: { verificationStatus: 'VERIFIED', isPartner: true, discoveryScore: 87 },
    bookability: 'VIVUGO_BOOKABLE',
    cta: { canViewDetails: true, canBook: true, primaryAction: 'BOOK' },
    ranking: { score: 87, reasons: ['verified_partner', 'bookable_inventory', 'fresh_source'] },
    reviewSummary: {
      avg: 4.5,
      count: 128,
      provenance: 'VIVUGO_REVIEWS',
      highlights: ['Phòng sạch', 'Gần biển', 'Nhân viên thân thiện'],
    },
    policies: [
      { key: 'check_in', label: 'Nhận phòng', value: '14:00' },
      { key: 'check_out', label: 'Trả phòng', value: '12:00' },
      { key: 'cancellation', label: 'Hủy phòng', value: 'Miễn phí trước 24 giờ' },
    ],
  },
  {
    id: 'restaurant-demo-001',
    slug: 'nha-hang-bien-xanh',
    name: 'Nhà hàng Biển Xanh',
    type: 'RESTAURANT',
    description: 'Nhà hàng hải sản được hiển thị cho mục đích khám phá.',
    location: { lat: 16.0678, lng: 108.2444, addressLine: 'Võ Nguyên Giáp', city: 'Đà Nẵng' },
    media: [
      {
        url: 'https://images.example.invalid/bien-xanh.jpg',
        width: 1200,
        height: 800,
        alt: 'Không gian nhà hàng Biển Xanh',
      },
    ],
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

@Injectable()
export class CatalogService {
  private readonly serpApiCache = new Map<
    string,
    { expiresAt: number; response: CatalogListResponse }
  >();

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

  async listPersisted(query: CatalogListQuery = {}): Promise<CatalogListResponse> {
    const limit = Math.min(Math.max(query.limit ?? 20, 1), 50);
    // Search is allowed to discover fresh Google Places without pretending they
    // are VivuGo inventory. Booking remains disabled until a partner listing is
    // verified and has inventory in our database.
    if (query.q && this.serpApiKey && !query.bookableOnly) {
      try {
        const live = await this.searchSerpApi(query);
        if (live.data.length > 0) return live;
      } catch {
        // Provider outage must not take down catalog discovery; use persisted data.
      }
    }
    if (query.q && this.googlePlacesApiKey) {
      try {
        const live = await this.searchGooglePlaces(query);
        if (live.data.length > 0) return live;
      } catch {
        // Provider outage must not take down catalog discovery; use persisted data.
      }
    }
    if (!this.prisma) {
      if (this.demoDataAllowed) return this.list(query);
      throw new Error('Catalog database is not configured.');
    }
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
    const prices = await this.loadAccommodationPrices(accommodations.map((item) => item.id));
    const persisted = [
      ...places.map((item) => this.fromPlace(item, media.get(`PLACE:${item.id}`) ?? [])),
      ...restaurants.map((item) =>
        this.fromRestaurant(item, media.get(`RESTAURANT:${item.id}`) ?? [])
      ),
      ...accommodations.map((item) =>
        this.fromAccommodation(
          item,
          media.get(`ACCOMMODATION:${item.id}`) ?? [],
          prices.get(item.id)
        )
      ),
    ];
    if (persisted.length === 0) {
      if (this.demoDataAllowed) return this.list(query);
      return { data: [], meta: { count: 0, limit, generatedAt: new Date().toISOString() } };
    }
    return this.filterAndRank(persisted, query);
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
      const prices = await this.loadAccommodationPrices([accommodation.id]);
      return this.fromAccommodation(
        accommodation,
        await this.loadPublicMediaFor('ACCOMMODATION', accommodation.id),
        prices.get(accommodation.id)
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

  private async searchSerpApi(query: CatalogListQuery): Promise<CatalogListResponse> {
    const limit = Math.min(Math.max(query.limit ?? 20, 1), 20);
    const cacheKey = JSON.stringify({
      q: query.q?.trim().toLocaleLowerCase('vi-VN'),
      type: query.type,
      accommodationType: query.accommodationType,
      limit,
    });
    const cached = this.serpApiCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) return cached.response;
    const params = new URLSearchParams({
      engine: process.env.SERPAPI_ENGINE?.trim() || 'google_maps',
      q: query.q!.trim(),
      type: 'search',
      api_key: this.serpApiKey!,
      hl: 'vi',
      google_domain: 'google.com',
    });
    const providerResponse = await fetch(`https://serpapi.com/search.json?${params.toString()}`);
    if (!providerResponse.ok)
      return { data: [], meta: { count: 0, limit, generatedAt: new Date().toISOString() } };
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
    this.serpApiCache.set(cacheKey, { expiresAt: Date.now() + 5 * 60 * 1000, response });
    if (this.serpApiCache.size > 100) {
      const oldestKey = this.serpApiCache.keys().next().value;
      if (oldestKey) this.serpApiCache.delete(oldestKey);
    }
    return response;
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
    const rating = Number(place.rating ?? 0);
    const reviewCount = Number(place.reviews ?? 0);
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
      description: `${place.description ?? 'Địa điểm được khám phá từ Google Maps qua SerpApi.'}`,
      location: {
        lat: Number(coordinates.latitude ?? 0),
        lng: Number(coordinates.longitude ?? 0),
        addressLine: `${place.address ?? ''}`,
        city: '',
      },
      media: mediaUrl ? [{ url: mediaUrl, width: 1000, height: 1000, alt: title }] : [],
      rating: { avg: rating, count: reviewCount, provenance: 'GOOGLE_PLACES' },
      amenities: Array.isArray(place.amenities) ? place.amenities.map(String) : [],
      provenance: {
        source: {
          kind: 'GOOGLE_PLACES',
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
        discoveryScore: Math.round(rating * 10),
      },
      bookability,
      cta: CatalogService.ctaFor(bookability, freshness, 'UNVERIFIED'),
      ranking: {
        score: Math.round(rating * 10 + Math.min(reviewCount, 100) / 10),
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
      ],
    };
  }

  private async searchGooglePlaces(query: CatalogListQuery): Promise<CatalogListResponse> {
    const limit = Math.min(Math.max(query.limit ?? 20, 1), 50);
    const text = query.q!.trim();
    const response = await fetch('https://places.googleapis.com/v1/places:searchText', {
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
    return { data, meta: { count: data.length, limit, generatedAt: new Date().toISOString() } };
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
    const rating = Number(place.rating ?? 0);
    const count = Number(place.userRatingCount ?? 0);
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
        lat: Number(location.latitude ?? 0),
        lng: Number(location.longitude ?? 0),
        addressLine: `${place.formattedAddress ?? ''}`,
        city: '',
      },
      media: [],
      rating: { avg: rating, count, provenance: 'GOOGLE_PLACES' },
      amenities: [],
      provenance: {
        source: {
          kind: 'GOOGLE_PLACES',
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
        discoveryScore: Math.round(rating * 10),
      },
      bookability,
      cta: CatalogService.ctaFor(bookability, freshness, 'UNVERIFIED'),
      ranking: {
        score: Math.round(rating * 10),
        reasons: ['google_places_live', 'discovery_only'],
      },
      reviewSummary: { avg: rating, count, provenance: 'GOOGLE_PLACES', highlights: [] },
      policies: [{ key: 'source', label: 'Nguồn', value: 'Google Places' }],
    };
  }

  private normalizeCity(city?: string): string | undefined {
    const value = city?.trim();
    if (!value) return undefined;
    return value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/gi, 'd')
      .toLocaleLowerCase('vi-VN');
  }

  private filterAndRank(items: CatalogItem[], query: CatalogListQuery): CatalogListResponse {
    const limit = Math.min(Math.max(query.limit ?? 20, 1), 50);
    const normalizedCity = this.normalizeCity(query.city);
    const normalizedQuery = this.normalizeSearch(query.q);
    const data = items
      .filter((item) => {
        if (query.type && item.type !== query.type) return false;
        if (normalizedCity && this.normalizeCity(item.location.city) !== normalizedCity)
          return false;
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
      .sort((a, b) => b.ranking.score - a.ranking.score)
      .slice(0, limit);
    return { data, meta: { count: data.length, limit, generatedAt: new Date().toISOString() } };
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
      description: item.description ?? '',
      lat: Number(item.lat ?? 0),
      lng: Number(item.lng ?? 0),
      addressLine: item.addressLine ?? '',
      city: item.city ?? '',
      source: item.source,
      externalId: item.externalId,
      fetchedAt: item.sourceFetchedAt,
      freshness: item.freshness,
      ratingAvg: Number(item.ratingAvg ?? 0),
      ratingCount: item.ratingCount ?? 0,
      bookability: 'DISCOVERY_ONLY',
      verification: 'UNVERIFIED',
      isPartner: false,
      media,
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
      description: item.description ?? '',
      lat: Number(item.lat ?? 0),
      lng: Number(item.lng ?? 0),
      addressLine: item.addressLine ?? '',
      city: item.city ?? '',
      source: item.source,
      externalId: item.externalId,
      fetchedAt: item.sourceFetchedAt,
      freshness: item.freshness,
      ratingAvg: Number(item.ratingAvg ?? 0),
      ratingCount: item.ratingCount ?? 0,
      bookability: 'DISCOVERY_ONLY',
      verification: 'UNVERIFIED',
      isPartner: false,
      media,
    });
  }

  /** Lowest active room rate per accommodation (major units), keyed by id. */
  private async loadAccommodationPrices(
    accommodationIds: string[],
  ): Promise<Map<string, CatalogPricing>> {
    const prices = new Map<string, CatalogPricing>();
    if (accommodationIds.length === 0 || !this.prisma) return prices;
    const rows = await this.prisma.roomType.groupBy({
      by: ['accommodationId'],
      where: {
        accommodationId: { in: accommodationIds },
        status: 'ACTIVE',
        deletedAt: null,
      },
      _min: { basePriceMinor: true },
    });
    for (const row of rows) {
      const minor = row._min.basePriceMinor;
      if (minor === null || minor === undefined) continue;
      // Room rates are stored VND-major (minor suffix is historical); the
      // booking client formats this value directly as VND.
      prices.set(row.accommodationId, {
        currency: 'VND',
        priceFrom: Number(minor),
      });
    }
    return prices;
  }

  private fromAccommodation(
    item: Awaited<ReturnType<PrismaService['accommodation']['findUnique']>> extends infer T
      ? Exclude<T, null>
      : never,
    media: CatalogItem['media'] = [],
    pricing?: CatalogPricing
  ): CatalogItem {
    const verification: CatalogVerification =
      item.verificationStatus === 'VERIFIED'
        ? 'VERIFIED'
        : item.verificationStatus === 'PENDING'
          ? 'PENDING'
          : 'UNVERIFIED';
    const bookability: CatalogBookability =
      item.bookability === 'VIVUGO_BOOKABLE'
        ? 'VIVUGO_BOOKABLE'
        : item.status === 'ACTIVE'
          ? 'DISCOVERY_ONLY'
          : 'UNAVAILABLE';
    return this.baseItem({
      id: item.id,
      slug: item.slug,
      name: item.name,
      type: 'ACCOMMODATION',
      accommodationType: item.type,
      description: item.description ?? '',
      lat: Number(item.lat ?? 0),
      lng: Number(item.lng ?? 0),
      addressLine: item.addressLine ?? '',
      city: item.city ?? '',
      source: item.source,
      externalId: item.googlePlaceId,
      fetchedAt: item.updatedAt,
      freshness: item.freshness,
      ratingAvg: Number(item.ratingAvg ?? 0),
      ratingCount: item.reviewCount,
      bookability,
      verification,
      isPartner: Boolean(item.partnerId),
      media,
      pricing,
    });
  }

  private baseItem(input: {
    id: string;
    slug: string;
    name: string;
    type: CatalogEntityType;
    description: string;
    lat: number;
    lng: number;
    addressLine: string;
    city: string;
    source: string;
    externalId?: string | null;
    fetchedAt: Date | null;
    freshness: string;
    ratingAvg: number;
    ratingCount: number;
    bookability: CatalogBookability;
    verification: CatalogVerification;
    isPartner: boolean;
    accommodationType?:
      'HOTEL' | 'HOMESTAY' | 'VILLA' | 'RESORT' | 'HOSTEL' | 'APARTMENT' | 'GUESTHOUSE';
    media?: CatalogItem['media'];
    pricing?: CatalogPricing;
  }): CatalogItem {
    const freshness: CatalogFreshness =
      input.freshness === 'FRESH'
        ? 'FRESH'
        : input.freshness === 'STALE' || input.freshness === 'EXPIRED'
          ? 'STALE'
          : 'UNKNOWN';
    const source = input.source === 'GOOGLE_PLACES' ? 'GOOGLE_PLACES' : 'VIVUGO';
    const score = Math.round(
      input.ratingAvg * 10 +
        (input.bookability === 'VIVUGO_BOOKABLE' ? 40 : 0) +
        (input.verification === 'VERIFIED' ? 20 : 0)
    );
    return {
      id: input.id,
      slug: input.slug,
      name: input.name,
      type: input.type,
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
        provenance: source === 'VIVUGO' ? 'VIVUGO_REVIEWS' : 'GOOGLE_PLACES',
      },
      amenities: [],
      provenance: {
        source: {
          kind: source,
          providerRef: input.externalId ?? undefined,
          fetchedAt: (input.fetchedAt ?? new Date()).toISOString(),
          freshness,
        },
        ownership: input.isPartner || source === 'VIVUGO' ? 'VIVUGO_OWNED' : 'EXTERNAL_DISCOVERY',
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
      ranking: { score, reasons: ['persistent_catalog'] },
      reviewSummary: {
        avg: input.ratingAvg,
        count: input.ratingCount,
        provenance: source === 'VIVUGO' ? 'VIVUGO_REVIEWS' : 'GOOGLE_PLACES',
        highlights: [],
      },
      policies: [],
    };
  }
}
