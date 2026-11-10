import 'package:flutter/foundation.dart';

import 'api_client.dart';

/// Compile-time Google Maps key injected through `--dart-define-from-file`
/// (`mobile/dart_define.dev.json`, key `GOOGLE_MAPS_API_KEY`).
///
/// The same key must also reach the Android manifest through the
/// `googleMapsApiKey` manifest placeholder (see `android/app/build.gradle.kts`),
/// which reads it from the gitignored `android/local.properties` or the
/// `GOOGLE_MAPS_API_KEY` environment variable. No key is ever committed.
const googleMapsApiKey = String.fromEnvironment('GOOGLE_MAPS_API_KEY');

/// True only when the browser/native Google Maps SDK can be initialised.
bool get isGoogleMapsConfigured => googleMapsApiKey.isNotEmpty;

/// A map provider is renderable only when the backend selected one
/// (`providerConfigured`) **and** this build has a client key.
bool canRenderProviderMap({required bool providerConfigured}) =>
    providerConfigured && isGoogleMapsConfigured;

@immutable
class MapMarker {
  const MapMarker({
    required this.id,
    required this.slug,
    required this.type,
    required this.title,
    required this.lat,
    required this.lng,
    required this.bookable,
    required this.sourceFreshness,
  });

  final String id;
  final String slug;
  final String type;
  final String title;
  final double lat;
  final double lng;
  final bool bookable;
  final String sourceFreshness;

  factory MapMarker.fromJson(Map<String, dynamic> json) {
    final position = json['position'] as Map<String, dynamic>? ?? const {};
    return MapMarker(
      id: '${json['id']}',
      slug: '${json['slug'] ?? ''}',
      type: '${json['type'] ?? ''}',
      title: '${json['title'] ?? ''}',
      lat: _toDouble(position['lat']),
      lng: _toDouble(position['lng']),
      bookable: json['bookable'] == true,
      sourceFreshness: '${json['sourceFreshness'] ?? 'UNKNOWN'}',
    );
  }
}

@immutable
class MapBounds {
  const MapBounds({
    required this.minLat,
    required this.minLng,
    required this.maxLat,
    required this.maxLng,
  });

  final double minLat;
  final double minLng;
  final double maxLat;
  final double maxLng;

  factory MapBounds.fromJson(Map<String, dynamic> json) => MapBounds(
        minLat: _toDouble(json['minLat']),
        minLng: _toDouble(json['minLng']),
        maxLat: _toDouble(json['maxLat']),
        maxLng: _toDouble(json['maxLng']),
      );

  static const empty = MapBounds(minLat: 0, minLng: 0, maxLat: 0, maxLng: 0);

  /// Equirectangular projection of a coordinate into 0–1 of the box.
  ({double left, double top}) project(double lat, double lng) {
    final lngSpan = maxLng - minLng;
    final latSpan = maxLat - minLat;
    final left = lngSpan <= 0 ? 0.5 : (lng - minLng) / lngSpan;
    final top = latSpan <= 0 ? 0.5 : (maxLat - lat) / latSpan;
    return (left: left.clamp(0.0, 1.0), top: top.clamp(0.0, 1.0));
  }
}

@immutable
class MapMarkersResult {
  const MapMarkersResult({
    required this.provider,
    required this.providerConfigured,
    required this.bounds,
    required this.markers,
  });

  final String provider;
  final bool providerConfigured;
  final MapBounds bounds;
  final List<MapMarker> markers;

  factory MapMarkersResult.fromJson(Map<String, dynamic> json) {
    final raw = json['data'] as List<dynamic>? ?? const [];
    final markers = raw
        .whereType<Map<String, dynamic>>()
        .map(MapMarker.fromJson)
        .toList(growable: false);
    return MapMarkersResult(
      provider: '${json['provider'] ?? 'NONE'}',
      providerConfigured: json['providerConfigured'] == true,
      bounds: json['bounds'] is Map<String, dynamic>
          ? MapBounds.fromJson(json['bounds'] as Map<String, dynamic>)
          : boundsOf(markers),
      markers: markers,
    );
  }
}

MapBounds boundsOf(List<MapMarker> markers) {
  if (markers.isEmpty) {
    return const MapBounds(
        minLat: 16.0, minLng: 108.15, maxLat: 16.15, maxLng: 108.35);
  }
  var minLat = markers.first.lat;
  var maxLat = markers.first.lat;
  var minLng = markers.first.lng;
  var maxLng = markers.first.lng;
  for (final marker in markers) {
    if (marker.lat < minLat) minLat = marker.lat;
    if (marker.lat > maxLat) maxLat = marker.lat;
    if (marker.lng < minLng) minLng = marker.lng;
    if (marker.lng > maxLng) maxLng = marker.lng;
  }
  return MapBounds(
      minLat: minLat, minLng: minLng, maxLat: maxLat, maxLng: maxLng);
}

@immutable
class WeatherSnapshot {
  const WeatherSnapshot({
    required this.condition,
    required this.conditionText,
    required this.temperatureC,
    this.feelsLikeC,
    this.minTemperatureC,
    this.maxTemperatureC,
    this.precipitationProbability = 0,
    this.humidity,
    this.windKph,
    this.sunrise,
    this.sunset,
    required this.source,
    this.providerUsed,
    this.fallbackUsed = false,
    required this.freshness,
    required this.timezone,
    this.cacheHit = false,
    this.cacheStale = false,
  });

  final String condition;
  final String? conditionText;
  final double temperatureC;
  final double? feelsLikeC;
  final double? minTemperatureC;
  final double? maxTemperatureC;
  final int precipitationProbability;
  final int? humidity;
  final double? windKph;
  final String? sunrise;
  final String? sunset;
  final String source;
  final String? providerUsed;
  final bool fallbackUsed;
  final String freshness;
  final String timezone;
  final bool cacheHit;
  final bool cacheStale;

  bool get isStale => freshness == 'STALE' || cacheStale;

  factory WeatherSnapshot.fromJson(Map<String, dynamic> json) {
    final cache = json['cache'] as Map<String, dynamic>? ?? const {};
    return WeatherSnapshot(
      condition: '${json['condition'] ?? 'unknown'}',
      conditionText: json['conditionText'] as String?,
      temperatureC: _toDouble(json['temperatureC']),
      feelsLikeC: _optionalDouble(json['feelsLikeC']),
      minTemperatureC: _optionalDouble(json['minTemperatureC']),
      maxTemperatureC: _optionalDouble(json['maxTemperatureC']),
      precipitationProbability: _toInt(json['precipitationProbability']),
      humidity: json['humidity'] == null ? null : _toInt(json['humidity']),
      windKph: _optionalDouble(json['windKph']),
      sunrise: json['sunrise'] as String?,
      sunset: json['sunset'] as String?,
      source: '${json['source'] ?? 'WEATHER_PROVIDER'}',
      providerUsed: json['providerUsed'] as String?,
      fallbackUsed: json['fallbackUsed'] == true,
      freshness: '${json['freshness'] ?? 'FRESH'}',
      timezone: '${json['timezone'] ?? 'Asia/Ho_Chi_Minh'}',
      cacheHit: cache['hit'] == true,
      cacheStale: cache['stale'] == true,
    );
  }
}

/// Reads `/v1/map/markers` and `/v1/weather` through the shared [ApiClient].
///
/// Both endpoints are public; the client still attaches the bearer token when a
/// session exists, which the backend simply ignores for these routes.
class LocationService {
  LocationService(this._api);

  final ApiClient _api;

  Future<MapMarkersResult> markers({
    required double lat,
    required double lng,
    double radiusKm = 50,
    String? q,
    String? type,
    bool bookableOnly = false,
  }) async {
    final payload = await _api.get('/map/markers', query: {
      'lat': '$lat',
      'lng': '$lng',
      'radius_km': _formatDouble(radiusKm),
      if (q != null && q.trim().isNotEmpty) 'q': q.trim(),
      if (type != null && type.isNotEmpty) 'type': type,
      if (bookableOnly) 'bookable_only': 'true',
    });
    return MapMarkersResult.fromJson(payload);
  }

  Future<WeatherSnapshot> weather({
    required double lat,
    required double lng,
    String? date,
  }) async {
    final payload = await _api.get('/weather', query: {
      'lat': '$lat',
      'lng': '$lng',
      'date': date ?? DateTime.now().toIso8601String().substring(0, 10),
    });
    return WeatherSnapshot.fromJson(payload);
  }
}

/// Formats a whole double as an integer string (`50.0` → `50`) for clean query values.
String _formatDouble(double value) =>
    value == value.roundToDouble() ? value.toStringAsFixed(0) : '$value';

double _toDouble(Object? value) {
  if (value is num) return value.toDouble();
  if (value is String) return double.tryParse(value) ?? 0;
  return 0;
}

double? _optionalDouble(Object? value) {
  if (value is num) return value.toDouble();
  if (value is String) return double.tryParse(value);
  return null;
}

int _toInt(Object? value) {
  if (value is int) return value;
  if (value is num) return value.round();
  if (value is String) return int.tryParse(value) ?? 0;
  return 0;
}
