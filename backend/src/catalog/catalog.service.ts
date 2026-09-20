import { Injectable } from '@nestjs/common';
import {
  CatalogBookability,
  CatalogCta,
  CatalogItem,
  CatalogListQuery,
  CatalogListResponse,
  CatalogFreshness,
  CatalogVerification,
} from './catalog.types';

const DEMO_ITEMS: CatalogItem[] = [
  {
    id: 'place-son-tra-001',
    slug: 'ban-dao-son-tra',
    name: 'Bán đảo Sơn Trà',
    type: 'PLACE',
    description: 'Điểm khám phá thiên nhiên với tầm nhìn ra vịnh Đà Nẵng.',
    location: { lat: 16.1216, lng: 108.2822, addressLine: 'Sơn Trà', city: 'Đà Nẵng' },
    media: [{ url: 'https://images.example.invalid/son-tra.jpg', width: 1600, height: 900, alt: 'Bán đảo Sơn Trà nhìn từ biển' }],
    rating: { avg: 4.8, count: 240, provenance: 'GOOGLE_PLACES' },
    amenities: ['viewpoint', 'nature'],
    provenance: {
      source: { kind: 'GOOGLE_PLACES', providerRef: 'demo-place-son-tra', fetchedAt: '2026-09-18T00:00:00.000Z', freshness: 'FRESH' },
      ownership: 'EXTERNAL_DISCOVERY',
      attributionRequired: true,
    },
    trust: { verificationStatus: 'UNVERIFIED', isPartner: false, discoveryScore: 91 },
    bookability: 'DISCOVERY_ONLY',
    cta: { canViewDetails: true, canBook: false, primaryAction: 'VIEW_DETAILS', reason: 'DISCOVERY_ONLY' },
    ranking: { score: 91, reasons: ['high_rating', 'fresh_source', 'destination_relevance'] },
    reviewSummary: { avg: 4.8, count: 240, provenance: 'GOOGLE_PLACES', highlights: ['View đẹp', 'Phù hợp đi sáng sớm'] },
    policies: [{ key: 'access', label: 'Khả năng tiếp cận', value: 'Tự do tham quan theo giờ mở cửa địa điểm' }],
  },
  {
    id: 'accommodation-demo-001',
    slug: 'son-tra-retreat',
    name: 'Son Tra Retreat Eco-Lodge',
    type: 'ACCOMMODATION',
    description: 'Lưu trú sinh thái demo có inventory được quản lý bởi VivuGo.',
    location: { lat: 16.1102, lng: 108.2631, addressLine: 'Hoàng Sa, Sơn Trà', city: 'Đà Nẵng' },
    media: [{ url: 'https://images.example.invalid/retreat.jpg', width: 1600, height: 900, alt: 'Khu lưu trú Son Tra Retreat' }],
    rating: { avg: 4.5, count: 128, provenance: 'VIVUGO_REVIEWS' },
    amenities: ['wifi', 'pool', 'breakfast'],
    provenance: {
      source: { kind: 'VIVUGO', providerRef: 'demo-accommodation-001', fetchedAt: '2026-09-18T00:00:00.000Z', freshness: 'FRESH' },
      ownership: 'VIVUGO_OWNED',
      attributionRequired: false,
    },
    trust: { verificationStatus: 'VERIFIED', isPartner: true, discoveryScore: 87 },
    bookability: 'VIVUGO_BOOKABLE',
    cta: { canViewDetails: true, canBook: true, primaryAction: 'BOOK' },
    ranking: { score: 87, reasons: ['verified_partner', 'bookable_inventory', 'fresh_source'] },
    reviewSummary: { avg: 4.5, count: 128, provenance: 'VIVUGO_REVIEWS', highlights: ['Phòng sạch', 'Gần biển', 'Nhân viên thân thiện'] },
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
    media: [{ url: 'https://images.example.invalid/bien-xanh.jpg', width: 1200, height: 800, alt: 'Không gian nhà hàng Biển Xanh' }],
    rating: { avg: 4.1, count: 76, provenance: 'GOOGLE_PLACES' },
    amenities: ['seafood', 'open_late'],
    provenance: {
      source: { kind: 'GOOGLE_PLACES', providerRef: 'demo-restaurant-001', fetchedAt: '2026-08-01T00:00:00.000Z', freshness: 'STALE' },
      ownership: 'EXTERNAL_DISCOVERY',
      attributionRequired: true,
    },
    trust: { verificationStatus: 'PENDING', isPartner: false, discoveryScore: 69 },
    bookability: 'UNAVAILABLE',
    cta: { canViewDetails: true, canBook: false, primaryAction: 'UNAVAILABLE', reason: 'STALE' },
    ranking: { score: 69, reasons: ['rating_signal', 'source_needs_refresh'] },
    reviewSummary: { avg: 4.1, count: 76, provenance: 'GOOGLE_PLACES', highlights: ['Hải sản đa dạng'] },
    policies: [{ key: 'freshness', label: 'Tình trạng dữ liệu', value: 'Cần xác minh lại trước khi ghé' }],
  },
];

@Injectable()
export class CatalogService {
  list(query: CatalogListQuery = {}): CatalogListResponse {
    const limit = Math.min(Math.max(query.limit ?? 20, 1), 50);
    const normalizedCity = query.city?.trim().toLocaleLowerCase('vi-VN');

    let items = DEMO_ITEMS.filter((item) => {
      if (query.type && item.type !== query.type) return false;
      if (normalizedCity && item.location.city.toLocaleLowerCase('vi-VN') !== normalizedCity) return false;
      if (query.bookableOnly && item.bookability !== 'VIVUGO_BOOKABLE') return false;
      return true;
    });

    items = [...items].sort((a, b) => b.ranking.score - a.ranking.score).slice(0, limit);

    return {
      data: items,
      meta: { count: items.length, limit, generatedAt: new Date().toISOString() },
    };
  }

  getBySlug(slug: string): CatalogItem | undefined {
    return DEMO_ITEMS.find((item) => item.slug === slug);
  }

  static ctaFor(bookability: CatalogBookability, freshness: CatalogFreshness, verification: CatalogVerification): CatalogCta {
    if (bookability === 'VIVUGO_BOOKABLE' && freshness === 'FRESH' && verification === 'VERIFIED') {
      return { canViewDetails: true, canBook: true, primaryAction: 'BOOK' };
    }
    if (bookability === 'UNAVAILABLE' || freshness === 'STALE') {
      return { canViewDetails: true, canBook: false, primaryAction: 'UNAVAILABLE', reason: freshness === 'STALE' ? 'STALE' : 'INVENTORY_UNAVAILABLE' };
    }
    return { canViewDetails: true, canBook: false, primaryAction: 'VIEW_DETAILS', reason: 'DISCOVERY_ONLY' };
  }
}
