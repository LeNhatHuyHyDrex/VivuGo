import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:vivugo/api_client.dart';
import 'package:vivugo/location.dart';

const _jsonHeaders = {'content-type': 'application/json; charset=utf-8'};

ApiClient _client(MockClient httpClient) => ApiClient(
      baseUrl: 'http://localhost:3000',
      tokenProvider: ({bool forceRefresh = false}) async => 'test-token',
      httpClient: httpClient,
    );

const _markersPayload = <String, dynamic>{
  'provider': 'NONE',
  'providerConfigured': false,
  'bounds': {
    'minLat': 16.05,
    'minLng': 108.23,
    'maxLat': 16.12,
    'maxLng': 108.29,
  },
  'appliedFilters': {'bookableOnly': false, 'radiusKm': 50},
  'data': [
    {
      'id': 'place-son-tra-001',
      'slug': 'ban-dao-son-tra',
      'type': 'PLACE',
      'position': {'lat': 16.1216, 'lng': 108.2822},
      'title': 'Bán đảo Sơn Trà',
      'bookable': false,
      'sourceFreshness': 'FRESH',
    },
  ],
  'generatedAt': '2026-09-20T10:00:00.000Z',
  'cache': {'hit': false, 'stale': false, 'ttlSeconds': 60},
};

const _weatherPayload = <String, dynamic>{
  'location': {'lat': 16.12, 'lng': 108.28},
  'date': '2026-09-20',
  'timezone': 'Asia/Ho_Chi_Minh',
  'condition': 'clear',
  'temperatureC': 30,
  'feelsLikeC': 33,
  'minTemperatureC': 26,
  'maxTemperatureC': 31,
  'precipitationProbability': 10,
  'humidity': 70,
  'windKph': 12,
  'source': 'WEATHER_PROVIDER',
  'providerUsed': 'OPEN_METEO',
  'fallbackUsed': false,
  'freshness': 'FRESH',
  'fetchedAt': '2026-09-20T10:00:00.000Z',
  'cache': {'hit': true, 'stale': false, 'ttlSeconds': 900},
};

void main() {
  group('map models', () {
    test('parses markers and falls back to computed bounds', () {
      final result = MapMarkersResult.fromJson(_markersPayload);
      expect(result.provider, 'NONE');
      expect(result.providerConfigured, isFalse);
      expect(result.markers, hasLength(1));
      expect(result.markers.single.title, 'Bán đảo Sơn Trà');
      expect(result.markers.single.lat, closeTo(16.1216, 0.0001));
      expect(result.bounds.minLat, 16.05);
    });

    test('computes bounds from markers when the response omits them', () {
      final bounds = boundsOf(const [
        MapMarker(
          id: 'a',
          slug: 'a',
          type: 'PLACE',
          title: 'A',
          lat: 16.0,
          lng: 108.0,
          bookable: false,
          sourceFreshness: 'FRESH',
        ),
        MapMarker(
          id: 'b',
          slug: 'b',
          type: 'PLACE',
          title: 'B',
          lat: 16.2,
          lng: 108.4,
          bookable: true,
          sourceFreshness: 'FRESH',
        ),
      ]);
      expect(bounds.minLat, 16.0);
      expect(bounds.maxLat, 16.2);
      expect(bounds.minLng, 108.0);
      expect(bounds.maxLng, 108.4);
    });

    test('projects coordinates into 0-1 with latitude inverted for screen top', () {
      const bounds = MapBounds(minLat: 16, minLng: 108, maxLat: 17, maxLng: 109);
      final topLeft = bounds.project(17, 108);
      expect(topLeft.left, closeTo(0, 0.001));
      expect(topLeft.top, closeTo(0, 0.001));
      final bottomRight = bounds.project(16, 109);
      expect(bottomRight.left, closeTo(1, 0.001));
      expect(bottomRight.top, closeTo(1, 0.001));
    });

    test('degenerate bounds project to the centre', () {
      const bounds = MapBounds(minLat: 16, minLng: 108, maxLat: 16, maxLng: 108);
      final point = bounds.project(16, 108);
      expect(point.left, 0.5);
      expect(point.top, 0.5);
    });
  });

  group('LocationService', () {
    test('requests /v1/map/markers with the discovery query', () async {
      http.Request? captured;
      final service = LocationService(_client(MockClient((request) async {
        captured = request;
        return http.Response(jsonEncode(_markersPayload), 200, headers: _jsonHeaders);
      })));

      final result = await service.markers(lat: 16.0544, lng: 108.2022, radiusKm: 50);

      expect(captured!.url.path, '/v1/map/markers');
      expect(captured!.url.queryParameters['lat'], '16.0544');
      expect(captured!.url.queryParameters['radius_km'], '50');
      expect(result.markers, hasLength(1));
      expect(result.providerConfigured, isFalse);
    });

    test('parses the normalized weather response', () async {
      final service = LocationService(_client(MockClient((request) async {
        return http.Response(jsonEncode(_weatherPayload), 200, headers: _jsonHeaders);
      })));

      final weather = await service.weather(lat: 16.12, lng: 108.28, date: '2026-09-20');

      expect(weather.condition, 'clear');
      expect(weather.temperatureC, 30);
      expect(weather.providerUsed, 'OPEN_METEO');
      expect(weather.isStale, isFalse);
      expect(weather.cacheHit, isTrue);
      expect(weather.fallbackUsed, isFalse);
    });

    test('flags stale and fallback weather', () {
      final weather = WeatherSnapshot.fromJson({
        ..._weatherPayload,
        'freshness': 'STALE',
        'fallbackUsed': true,
        'providerUsed': 'WEATHER_API',
        'cache': {'hit': true, 'stale': true, 'ttlSeconds': 900},
      });
      expect(weather.isStale, isTrue);
      expect(weather.fallbackUsed, isTrue);
      expect(weather.providerUsed, 'WEATHER_API');
    });
  });
}
