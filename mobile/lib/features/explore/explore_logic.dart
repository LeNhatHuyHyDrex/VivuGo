import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:geolocator/geolocator.dart';

import '../../core/api/json.dart';
import '../../core/providers.dart';
import '../../core/widgets/v_map.dart';
import '../../data/catalog.dart';

enum ExploreSort {
  relevance('Phù hợp nhất'),
  forYou('Ph\u00f9 h\u1ee3p v\u1edbi b\u1ea1n'),
  priceAsc('Giá thấp → cao'),
  priceDesc('Giá cao → thấp'),
  rating('Đánh giá cao');

  const ExploreSort(this.label);
  final String label;
}

/// Sorting is client-side: the backend only returns its own relevance order.
List<CatalogItem> sortCatalog(List<CatalogItem> items, ExploreSort sort,
    {LatLng? near}) {
  final list = [...items];
  if (near != null && sort != ExploreSort.forYou) {
    const d = Distance();
    double dist(CatalogItem i) => i.hasCoords
        ? d.distance(near, LatLng(i.lat!, i.lng!))
        : double.infinity;
    list.sort((a, b) => dist(a).compareTo(dist(b)));
    return list;
  }
  switch (sort) {
    case ExploreSort.relevance:
    case ExploreSort.forYou:
      break;
    case ExploreSort.priceAsc:
      list.sort((a, b) => (a.priceFrom ?? double.infinity)
          .compareTo(b.priceFrom ?? double.infinity));
    case ExploreSort.priceDesc:
      list.sort((a, b) => (b.priceFrom ?? -1).compareTo(a.priceFrom ?? -1));
    case ExploreSort.rating:
      list.sort((a, b) => (b.rating ?? -1).compareTo(a.rating ?? -1));
  }
  return list;
}

/// Metres between the user and [item], or null without coordinates.
double? distanceTo(LatLng user, CatalogItem item) => item.hasCoords
    ? const Distance().distance(user, LatLng(item.lat!, item.lng!))
    : null;

String formatDistance(double meters) => meters < 1000
    ? '${meters.round()} m'
    : '${(meters / 1000).toStringAsFixed(meters < 10000 ? 1 : 0).replaceAll('.', ',')} km';

/// `type` deep-link value (`PLACE`, `restaurant`, `stay`…) -> [CatalogType].
CatalogType? parseCatalogType(String? value) {
  final v = (value ?? '').trim().toLowerCase();
  if (v.isEmpty) return null;
  for (final t in CatalogType.values) {
    if (t.api.toLowerCase() == v || t.name.toLowerCase() == v) return t;
  }
  return switch (v) {
    'stay' || 'stays' || 'hotel' || 'lodging' => CatalogType.accommodation,
    'food' || 'eat' || 'restaurants' => CatalogType.restaurant,
    'places' || 'attraction' => CatalogType.place,
    _ => null,
  };
}

String _fold(String s) => s
    .toLowerCase()
    .replaceAll(RegExp('[àáạảãâầấậẩẫăằắặẳẵ]'), 'a')
    .replaceAll(RegExp('[èéẹẻẽêềếệểễ]'), 'e')
    .replaceAll(RegExp('[ìíịỉĩ]'), 'i')
    .replaceAll(RegExp('[òóọỏõôồốộổỗơờớợởỡ]'), 'o')
    .replaceAll(RegExp('[ùúụủũưừứựửữ]'), 'u')
    .replaceAll(RegExp('[ỳýỵỷỹ]'), 'y')
    .replaceAll('đ', 'd')
    .trim();

/// Maps a deep-link city (`Da Nang`, `Đà Nẵng`…) to the backend value.
/// Unknown values are passed through untouched.
String? normalizeCity(String? raw) {
  final v = (raw ?? '').trim();
  if (v.isEmpty) return null;
  for (final c in supportedCities) {
    if (_fold(c.api) == _fold(v) || _fold(c.label) == _fold(v)) return c.api;
  }
  return v;
}

// --- Location ---------------------------------------------------------------

class LocationFailure implements Exception {
  const LocationFailure(this.message, {this.openSettings = false});
  final String message;

  /// The permission is blocked for good; offer to open system settings.
  final bool openSettings;
  @override
  String toString() => message;
}

typedef LocationFetcher = Future<LatLng> Function();

/// Honest GPS lookup: explicit failure messages, never returns a 0,0 fix.
Future<LatLng> fetchDeviceLocation() async {
  if (!await Geolocator.isLocationServiceEnabled()) {
    throw const LocationFailure(
        'Dịch vụ vị trí đang tắt. Hãy bật GPS rồi thử lại.');
  }
  var permission = await Geolocator.checkPermission();
  if (permission == LocationPermission.denied) {
    permission = await Geolocator.requestPermission();
  }
  if (permission == LocationPermission.denied) {
    throw const LocationFailure(
        'Bạn chưa cấp quyền vị trí nên chưa thể tìm nơi gần bạn.');
  }
  if (permission == LocationPermission.deniedForever) {
    throw const LocationFailure(
        'Quyền vị trí đã bị chặn. Hãy bật lại trong Cài đặt ứng dụng.',
        openSettings: true);
  }
  try {
    final pos = await Geolocator.getCurrentPosition(
      locationSettings: const LocationSettings(
          accuracy: LocationAccuracy.medium, timeLimit: Duration(seconds: 12)),
    );
    final valid = pos.latitude.isFinite &&
        pos.longitude.isFinite &&
        pos.latitude.abs() <= 90 &&
        pos.longitude.abs() <= 180 &&
        !(pos.latitude == 0 && pos.longitude == 0);
    if (!valid) {
      throw const LocationFailure(
          'Chưa xác định được vị trí của bạn. Hãy thử lại ngoài trời.');
    }
    return LatLng(pos.latitude, pos.longitude);
  } on LocationFailure {
    rethrow;
  } catch (_) {
    throw const LocationFailure(
        'Không lấy được vị trí hiện tại. Hãy thử lại sau.');
  }
}

/// Overridable in tests.
final locationFetcherProvider =
    Provider<LocationFetcher>((ref) => fetchDeviceLocation);

// --- News teaser ------------------------------------------------------------

@immutable
class NewsTeaser {
  const NewsTeaser(
      {required this.id,
      required this.title,
      this.excerpt = '',
      this.image,
      this.category,
      this.readTime});
  final String id;
  final String title;
  final String excerpt;
  final String? image;
  final String? category;
  final String? readTime;

  static NewsTeaser? tryParse(Map<String, dynamic> json) {
    final id = str(json['id']);
    final title = str(json['title']);
    if (id.isEmpty || title.isEmpty) return null;
    final image = strOrNull(json['image']);
    return NewsTeaser(
      id: id,
      title: title,
      excerpt: str(json['excerpt']),
      image: image != null && image.startsWith('http') ? image : null,
      category: strOrNull(json['category']),
      readTime: strOrNull(json['readTime']),
    );
  }
}

/// `GET /v1/news/featured`; empty on failure so the section disappears.
final exploreNewsProvider =
    FutureProvider.autoDispose<List<NewsTeaser>>((ref) async {
  try {
    final payload = await ref
        .watch(apiClientProvider)
        .get('/news/featured', query: {'page': '0', 'size': '3'});
    final data = payload['data'];
    final rows =
        data is List ? asMapList(data) : asMapList(asMap(data)['content']);
    return rows
        .map(NewsTeaser.tryParse)
        .whereType<NewsTeaser>()
        .take(3)
        .toList();
  } catch (_) {
    return const [];
  }
});
