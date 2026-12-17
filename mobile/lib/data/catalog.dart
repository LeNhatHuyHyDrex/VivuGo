import 'dart:async';
import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../core/api/api_client.dart';
import '../core/api/json.dart';
import '../core/providers.dart';

/// Catalog types exposed by `GET /v1/catalog/items` (backend `catalog/`).
enum CatalogType {
  place('PLACE', 'Địa điểm', Icons.place_rounded),
  restaurant('RESTAURANT', 'Ăn uống', Icons.restaurant_rounded),
  accommodation('ACCOMMODATION', 'Lưu trú', Icons.hotel_rounded);

  const CatalogType(this.api, this.label, this.icon);
  final String api;
  final String label;
  final IconData icon;

  static CatalogType? fromApi(Object? value) {
    for (final t in values) {
      if (t.api == value) return t;
    }
    return null;
  }
}

/// `VIVUGO_BOOKABLE` items can be booked in-app; `DISCOVERY_ONLY` items are
/// reference data from external sources and must be labelled "Chỉ tham khảo".
enum Bookability { bookable, discoveryOnly, unavailable }

/// Accommodation sub-types (backend enum), with Vietnamese labels like web Stays.
const accommodationTypeLabels = <String, String>{
  'HOTEL': 'Khách sạn',
  'HOMESTAY': 'Homestay',
  'VILLA': 'Villa',
  'RESORT': 'Resort',
  'MOTEL': 'Nhà nghỉ',
  'APARTMENT': 'Căn hộ',
  'GUESTHOUSE': 'Nhà nghỉ',
  'HOSTEL': 'Hostel',
};

/// Cities the product covers (web `CITY_BY_PROVINCE`). `api` is what the
/// backend `city` filter matches.
const supportedCities = <({String label, String api})>[
  (label: 'Đà Nẵng', api: 'Da Nang'),
  (label: 'Hội An', api: 'Hoi An'),
  (label: 'Huế', api: 'Hue'),
  (label: 'Đà Lạt', api: 'Da Lat'),
];

@immutable
class CatalogMedia {
  const CatalogMedia({required this.url, this.isCover = false, this.alt});
  final String url;
  final bool isCover;
  final String? alt;
}

@immutable
class Personalization {
  const Personalization(
      {this.score,
      this.matchPercent,
      this.reasons = const [],
      this.modelVersion});
  final double? score;
  final int? matchPercent;
  final List<String> reasons;
  final String? modelVersion;

  static Personalization? parse(Object? value) {
    if (value is! Map) return null;
    final json = asMap(value);
    final rawReasons = json['reasons'];
    return Personalization(
      score: numOrNull(json['score']),
      matchPercent: intOrNull(json['matchPercent']),
      reasons: rawReasons is List
          ? rawReasons
              .map((r) => r is String ? str(r) : str(asMap(r)['label']))
              .where((r) => r.isNotEmpty)
              .toList()
          : const [],
      modelVersion: strOrNull(json['modelVersion']),
    );
  }
}

/// One catalog record (place, restaurant or stay). Mirrors web
/// `exploreCatalogService.mapCatalogItem` — keep the honesty rules:
/// no invented rating, price or photo.
@immutable
class CatalogItem {
  const CatalogItem({
    required this.id,
    required this.slug,
    required this.name,
    required this.type,
    this.description = '',
    this.addressLine = '',
    this.city = '',
    this.lat,
    this.lng,
    this.media = const [],
    this.rating,
    this.reviewCount,
    this.priceFrom,
    this.accommodationType,
    this.bookability = Bookability.discoveryOnly,
    this.canBook = false,
    this.isPartner = false,
    this.verified = false,
    this.attributionRequired = false,
    this.sourceKind,
    this.amenities = const [],
    this.phone,
    this.website,
    this.openingHours = const [],
    this.raw = const {},
    this.personalization,
  });

  final Personalization? personalization;
  final String id;
  final String slug;
  final String name;
  final CatalogType type;
  final String description;
  final String addressLine;
  final String city;
  final double? lat;
  final double? lng;
  final List<CatalogMedia> media;
  final double? rating;
  final int? reviewCount;
  final double? priceFrom;
  final String? accommodationType;
  final Bookability bookability;
  final bool canBook;
  final bool isPartner;
  final bool verified;
  final bool attributionRequired;

  /// `VIVUGO`, `GOOGLE_PLACES`, … (provenance.source.kind)
  final String? sourceKind;
  final List<String> amenities;
  final String? phone;
  final String? website;
  final List<String> openingHours;

  /// Full payload, for detail-only fields not modelled here.
  final Map<String, dynamic> raw;

  String get coverUrl {
    if (media.isEmpty) return '';
    return media.firstWhere((m) => m.isCover, orElse: () => media.first).url;
  }

  String get location =>
      [addressLine, city].where((s) => s.isNotEmpty).join(', ');
  bool get hasCoords => lat != null && lng != null;
  String? get accommodationTypeLabel => accommodationType == null
      ? null
      : (accommodationTypeLabels[accommodationType] ?? accommodationType);

  /// "Chỉ tham khảo" when the item is external reference data.
  bool get isReferenceOnly => bookability != Bookability.bookable;

  static CatalogItem? tryParse(Map<String, dynamic> json) {
    final id = str(json['id']);
    final slug = str(json['slug']);
    final name = str(json['name']);
    final type = CatalogType.fromApi(json['type']);
    if (id.isEmpty || slug.isEmpty || name.isEmpty || type == null) return null;

    final loc = asMap(json['location']);
    final lat = numOrNull(loc['lat']);
    final lng = numOrNull(loc['lng']);
    final validCoords = lat != null &&
        lng != null &&
        lat.abs() <= 90 &&
        lng.abs() <= 180 &&
        !(lat == 0 && lng == 0);
    final rating = asMap(json['rating']);
    final trust = asMap(json['trust']);
    final cta = asMap(json['cta']);
    final provenance = asMap(json['provenance']);
    final contact = asMap(json['contact']);

    return CatalogItem(
      id: id,
      slug: slug,
      name: name,
      type: type,
      description: str(json['description']),
      addressLine: str(loc['addressLine']),
      city: str(loc['city']),
      lat: validCoords ? lat : null,
      lng: validCoords ? lng : null,
      media: asMapList(json['media'])
          .where((m) => str(m['url']).isNotEmpty)
          .map((m) => CatalogMedia(
              url: str(m['url']),
              isCover: boolOr(m['isCover']),
              alt: strOrNull(m['alt'])))
          .toList(),
      rating: numOrNull(rating['avg']),
      reviewCount: intOrNull(rating['count']),
      priceFrom: numOrNull(asMap(json['pricing'])['priceFrom']),
      accommodationType: strOrNull(json['accommodationType']),
      bookability: switch (json['bookability']) {
        'VIVUGO_BOOKABLE' => Bookability.bookable,
        'UNAVAILABLE' => Bookability.unavailable,
        _ => Bookability.discoveryOnly,
      },
      canBook: boolOr(cta['canBook']),
      isPartner: boolOr(trust['isPartner']),
      verified: trust['verificationStatus'] == 'VERIFIED',
      attributionRequired: boolOr(provenance['attributionRequired']),
      sourceKind: strOrNull(asMap(provenance['source'])['kind']),
      amenities: asStringList(json['amenities']),
      phone: strOrNull(json['phone']) ?? strOrNull(contact['phone']),
      website: strOrNull(json['website']) ?? strOrNull(contact['website']),
      openingHours: _openingHours(json['openingHours']),
      raw: json,
      personalization: Personalization.parse(json['personalization']),
    );
  }
}

/// Per-day lines from `{summary, weekly: {mon..sun}}` (or a plain list).
List<String> _openingHours(Object? value) {
  if (value is List) return asStringList(value);
  final map = asMap(value);
  final weekly = asMap(map['weekly']);
  const days = {
    'mon': 'Thứ 2',
    'tue': 'Thứ 3',
    'wed': 'Thứ 4',
    'thu': 'Thứ 5',
    'fri': 'Thứ 6',
    'sat': 'Thứ 7',
    'sun': 'Chủ nhật'
  };
  final rows = [
    for (final e in days.entries)
      if (str(weekly[e.key]).isNotEmpty) '${e.value}: ${str(weekly[e.key])}',
  ];
  // `summary` is exposed separately by screens that need it.
  return rows.isNotEmpty ? rows : asStringList(map['weekdayText']);
}

String _plain(String input) {
  const from =
      'àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ';
  const to =
      'aaaaaaaaaaaaaaaaaeeeeeeeeeeeiiiiiooooooooooooooooouuuuuuuuuuuyyyyyd';
  final lower = input.toLowerCase();
  final out = StringBuffer();
  for (final ch in lower.split('')) {
    final i = from.indexOf(ch);
    out.write(i >= 0 ? to[i] : ch);
  }
  return out.toString();
}

/// The backend search is global (Google Places), so a free-text query can return
/// places abroad. VivuGo only serves Huế · Đà Nẵng · Hội An (Quảng Nam), so keep
/// items whose city matches or whose coordinates sit in that region.
bool isInServiceArea(CatalogItem item) {
  final text = _plain('${item.city} ${item.addressLine}');
  const keys = ['da nang', 'hoi an', 'hue', 'quang nam', 'thua thien'];
  if (keys.any(text.contains)) return true;
  final lat = item.lat, lng = item.lng;
  if (lat != null && lng != null) {
    return lat > 14.8 && lat < 17.2 && lng > 106.5 && lng < 109.6;
  }
  return item.city.isEmpty;
}

@immutable
class CatalogQuery {
  const CatalogQuery(
      {this.type,
      this.city,
      this.q,
      this.accommodationType,
      this.bookableOnly = false,
      this.limit = 60,
      this.sort});
  final CatalogType? type;
  final String? city;
  final String? q;
  final String? accommodationType;
  final bool bookableOnly;
  final int limit;
  final String? sort;

  Map<String, String> toQuery() => {
        'limit': '$limit',
        if (sort != null) 'sort': sort!,
        if (type != null) 'type': type!.api,
        if (city != null && city!.isNotEmpty) 'city': city!,
        if (q != null && q!.trim().isNotEmpty) 'q': q!.trim(),
        if (accommodationType != null) 'accommodation_type': accommodationType!,
        if (bookableOnly) 'bookable_only': 'true',
      };

  @override
  bool operator ==(Object other) =>
      other is CatalogQuery &&
      other.type == type &&
      other.city == city &&
      other.q == q &&
      other.accommodationType == accommodationType &&
      other.bookableOnly == bookableOnly &&
      other.limit == limit &&
      other.sort == sort;

  @override
  int get hashCode =>
      Object.hash(type, city, q, accommodationType, bookableOnly, limit, sort);
}

@immutable
class CatalogPage {
  const CatalogPage(
      {required this.items,
      required this.nextOffset,
      required this.hasMore,
      this.total});
  final List<CatalogItem> items;
  final int nextOffset;
  final bool hasMore;
  final int? total;
}

class CatalogRepository {
  CatalogRepository(this._api, [this._prefs]);
  final ApiClient _api;
  final SharedPreferences? _prefs;

  /// Search results are not cached; browse lists (no `q`) are, so the app still
  /// shows the last good list when the phone is offline.
  String? _cacheKey(CatalogQuery query) {
    if (query.q != null && query.q!.trim().isNotEmpty) return null;
    final parts = query
        .toQuery()
        .entries
        .map((e) => '${e.key}=${e.value}')
        .toList()
      ..sort();
    return 'vivugo-cache-catalog:${parts.join('&')}';
  }

  List<CatalogItem> _parse(Object? rows) => asMapList(rows)
      .map(CatalogItem.tryParse)
      .whereType<CatalogItem>()
      .where(isInServiceArea)
      .toList();

  Future<List<CatalogItem>> list(CatalogQuery query) async =>
      (await listPage(query)).items;

  /// One page of `/catalog/items`. The server clamps `limit` (<= 50), so the next
  /// offset is `offset + rows returned` and `meta.hasMore` decides whether to continue.
  /// Only the first page is cached for offline use.
  Future<CatalogPage> listPage(CatalogQuery query, {int offset = 0}) async {
    final key = offset == 0 ? _cacheKey(query) : null;
    try {
      final payload = await _api.get('/catalog/items',
          query: {...query.toQuery(), if (offset > 0) 'offset': '$offset'});
      final rows = dataList(payload);
      final prefs = _prefs;
      if (key != null && prefs != null) {
        unawaited(prefs.setString(key, jsonEncode(rows)));
      }
      final meta = asMap(payload['meta']);
      return CatalogPage(
        items: _parse(rows),
        nextOffset: offset + rows.length,
        hasMore: rows.isNotEmpty && boolOr(meta['hasMore']),
        total: intOrNull(meta['total']),
      );
    } on ApiException catch (e) {
      final cached = key == null ? null : _prefs?.getString(key);
      if (e.statusCode == 0 && cached != null) {
        try {
          return CatalogPage(
              items: _parse(jsonDecode(cached)), nextOffset: 0, hasMore: false);
        } catch (_) {
          // Corrupt cache: fall through to the real error.
        }
      }
      rethrow;
    }
  }

  Future<CatalogItem> detail(String slug) async {
    final payload =
        await _api.get('/catalog/items/${Uri.encodeComponent(slug)}');
    final item = CatalogItem.tryParse(dataMap(payload));
    if (item == null) {
      throw ApiException(404,
          code: 'NOT_FOUND', message: 'Không tìm thấy địa điểm.');
    }
    return item;
  }
}

final catalogRepositoryProvider = Provider((ref) => CatalogRepository(
    ref.watch(apiClientProvider), ref.watch(sharedPrefsProvider)));

/// Cached list per query: `ref.watch(catalogListProvider(CatalogQuery(...)))`.
final catalogListProvider = FutureProvider.autoDispose
    .family<List<CatalogItem>, CatalogQuery>((ref, query) {
  // Keep results warm for 3 minutes after the last listener leaves.
  final link = ref.keepAlive();
  final timer = Timer(const Duration(minutes: 3), link.close);
  ref.onDispose(timer.cancel);
  return ref.watch(catalogRepositoryProvider).list(query);
});

final catalogDetailProvider =
    FutureProvider.autoDispose.family<CatalogItem, String>(
  (ref, slug) => ref.watch(catalogRepositoryProvider).detail(slug),
);

/// Accumulated pages of one query (infinite scroll). Changing the filters creates
/// another family member, so the list resets by itself.
@immutable
class CatalogPaged {
  const CatalogPaged(
      {required this.items,
      required this.nextOffset,
      required this.hasMore,
      this.total,
      this.loadingMore = false,
      this.loadMoreError});
  final List<CatalogItem> items;
  final int nextOffset;
  final bool hasMore;
  final int? total;
  final bool loadingMore;
  final Object? loadMoreError;

  CatalogPaged copyWith(
          {List<CatalogItem>? items,
          int? nextOffset,
          bool? hasMore,
          int? total,
          bool? loadingMore,
          Object? loadMoreError,
          bool clearError = false}) =>
      CatalogPaged(
        items: items ?? this.items,
        nextOffset: nextOffset ?? this.nextOffset,
        hasMore: hasMore ?? this.hasMore,
        total: total ?? this.total,
        loadingMore: loadingMore ?? this.loadingMore,
        loadMoreError:
            clearError ? null : (loadMoreError ?? this.loadMoreError),
      );
}

class CatalogPager
    extends AutoDisposeFamilyAsyncNotifier<CatalogPaged, CatalogQuery> {
  @override
  Future<CatalogPaged> build(CatalogQuery arg) async {
    final link = ref.keepAlive();
    final timer = Timer(const Duration(minutes: 3), link.close);
    ref.onDispose(timer.cancel);
    final page = await ref.watch(catalogRepositoryProvider).listPage(arg);
    return CatalogPaged(
        items: page.items,
        nextOffset: page.nextOffset,
        hasMore: page.hasMore,
        total: page.total);
  }

  Future<void> loadMore() async {
    final cur = state.valueOrNull;
    if (cur == null || !cur.hasMore || cur.loadingMore) return;
    state = AsyncData(cur.copyWith(loadingMore: true, clearError: true));
    try {
      final page = await ref
          .read(catalogRepositoryProvider)
          .listPage(arg, offset: cur.nextOffset);
      final seen = {for (final i in cur.items) i.id};
      state = AsyncData(CatalogPaged(
        items: [...cur.items, ...page.items.where((i) => !seen.contains(i.id))],
        nextOffset: page.nextOffset,
        hasMore: page.hasMore,
        total: page.total ?? cur.total,
      ));
    } catch (e) {
      state = AsyncData(cur.copyWith(loadingMore: false, loadMoreError: e));
    }
  }
}

final catalogPagedProvider = AsyncNotifierProvider.autoDispose
    .family<CatalogPager, CatalogPaged, CatalogQuery>(CatalogPager.new);

@immutable
class ForYouResult {
  const ForYouResult(
      this.items, this.personalized, this.requestId, this.modelVersion);
  final List<CatalogItem> items;
  final bool personalized;
  final String? requestId;
  final String? modelVersion;
}

final forYouProvider = FutureProvider.autoDispose
    .family<ForYouResult, ({String city, String weather})>((ref, args) async {
  final payload = await ref.watch(apiClientProvider).get('/recommendations',
      query: {'city': args.city, 'weather': args.weather, 'limit': '20'});
  final meta = asMap(payload['meta']);
  return ForYouResult(
      dataList(payload)
          .map(CatalogItem.tryParse)
          .whereType<CatalogItem>()
          .toList(),
      boolOr(meta['personalized']),
      strOrNull(meta['requestId']),
      strOrNull(meta['modelVersion']));
});

/// The home carousel: admin picks, or the best known sights, stays and restaurants alternating.
final featuredProvider =
    FutureProvider.autoDispose<List<CatalogItem>>((ref) async {
  final payload =
      await ref.watch(apiClientProvider).get('/featured/home-highlights');
  return dataList(payload)
      .map(CatalogItem.tryParse)
      .whereType<CatalogItem>()
      .toList();
});

String? sourceDisplayLabel(String? source) => switch (source?.toUpperCase()) {
  'GOOGLE_PLACES' || 'SERPAPI' || 'GOOGLE MAPS' => 'Google Maps',
  'VIVUGO' => 'VivuGo',
  'MANUAL_IMPORT' => 'Nguồn tổng hợp',
  _ => null,
};
