import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:vivugo/api_client.dart';
import 'package:vivugo/main.dart';
import 'package:vivugo/session.dart';

import 'support/fake_auth.dart';

const _jsonHeaders = {'content-type': 'application/json; charset=utf-8'};

const _catalogPayload = <String, dynamic>{
  'data': [
    {
      'id': 'place-son-tra-001',
      'slug': 'ban-dao-son-tra',
      'name': 'Bán đảo Sơn Trà',
      'type': 'PLACE',
      'bookability': 'DISCOVERY_ONLY',
      'location': {'city': 'Đà Nẵng', 'lat': 16.1216, 'lng': 108.2822},
    },
  ],
  'meta': {'count': 1},
};

const _markersPayload = <String, dynamic>{
  'provider': 'NONE',
  'providerConfigured': false,
  'bounds': {'minLat': 16.12, 'minLng': 108.28, 'maxLat': 16.12, 'maxLng': 108.28},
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
  'location': {'lat': 16.1216, 'lng': 108.2822},
  'date': '2026-09-20',
  'timezone': 'Asia/Ho_Chi_Minh',
  'condition': 'clear',
  'conditionText': 'Trời quang',
  'temperatureC': 30,
  'precipitationProbability': 10,
  'source': 'WEATHER_PROVIDER',
  'providerUsed': 'OPEN_METEO',
  'fallbackUsed': false,
  'freshness': 'FRESH',
  'fetchedAt': '2026-09-20T10:00:00.000Z',
  'cache': {'hit': false, 'stale': false, 'ttlSeconds': 900},
};

ApiClient _exploreClient() => ApiClient(
      baseUrl: 'http://localhost:3000',
      tokenProvider: ({bool forceRefresh = false}) async => 'test-token',
      httpClient: MockClient((request) async {
        final path = request.url.path;
        if (path.endsWith('/map/markers')) {
          return http.Response(jsonEncode(_markersPayload), 200, headers: _jsonHeaders);
        }
        if (path.endsWith('/weather')) {
          return http.Response(jsonEncode(_weatherPayload), 200, headers: _jsonHeaders);
        }
        return http.Response(jsonEncode(_catalogPayload), 200, headers: _jsonHeaders);
      }),
    );

void main() {
  testWidgets('Explore toggles to the map and states the provider limitation',
      (tester) async {
    final auth = FakeAuthGateway();
    final apiClient = _exploreClient();
    final session = SessionController(auth: auth, api: apiClient)..start();
    auth.emit(null);

    await tester.pumpWidget(
      VivuGoApp(home: AppShell(session: session, apiClient: apiClient)),
    );
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 50));

    await tester.tap(find.text('Khám phá'));
    await tester.pumpAndSettle();

    await tester.tap(find.text('Bản đồ'));
    await tester.pumpAndSettle();

    expect(find.byKey(const Key('map-limitation')), findsOneWidget);
    expect(find.textContaining('MAP_PROVIDER=NONE'), findsOneWidget);

    session.dispose();
    await auth.dispose();
  });

  testWidgets('tapping an Explore result opens the backend weather sheet',
      (tester) async {
    final auth = FakeAuthGateway();
    final apiClient = _exploreClient();
    final session = SessionController(auth: auth, api: apiClient)..start();
    auth.emit(null);

    await tester.pumpWidget(
      VivuGoApp(home: AppShell(session: session, apiClient: apiClient)),
    );
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 50));

    await tester.tap(find.text('Khám phá'));
    await tester.pumpAndSettle();

    await tester.tap(find.text('Bán đảo Sơn Trà'));
    await tester.pumpAndSettle();

    expect(find.text('Thời tiết tại Bán đảo Sơn Trà'), findsOneWidget);
    expect(find.byKey(const Key('weather-data')), findsOneWidget);
    expect(find.text('Trời quang'), findsOneWidget);

    session.dispose();
    await auth.dispose();
  });
}
