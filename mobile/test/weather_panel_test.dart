import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:vivugo/location.dart';
import 'package:vivugo/weather_panel.dart';

WeatherSnapshot _snapshot({
  String freshness = 'FRESH',
  bool fallbackUsed = false,
  String? providerUsed = 'OPEN_METEO',
}) =>
    WeatherSnapshot(
      condition: 'clear',
      conditionText: 'Trời quang',
      temperatureC: 30,
      feelsLikeC: 33,
      precipitationProbability: 10,
      humidity: 70,
      windKph: 12,
      source: 'WEATHER_PROVIDER',
      providerUsed: providerUsed,
      fallbackUsed: fallbackUsed,
      freshness: freshness,
      timezone: 'Asia/Ho_Chi_Minh',
    );

Widget _host(WeatherPanel panel) => MaterialApp(home: Scaffold(body: panel));

void main() {
  testWidgets('shows the loading state until the backend responds', (tester) async {
    final gate = Completer<WeatherSnapshot>();
    await tester.pumpWidget(_host(WeatherPanel(load: () => gate.future)));
    await tester.pump();

    expect(find.byKey(const Key('weather-loading')), findsOneWidget);
    expect(find.text('Đang tải thời tiết…'), findsOneWidget);

    gate.complete(_snapshot());
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('weather-loading')), findsNothing);
    expect(find.byKey(const Key('weather-data')), findsOneWidget);
  });

  testWidgets('renders a fresh weather snapshot with source metadata', (tester) async {
    await tester.pumpWidget(_host(WeatherPanel(load: () async => _snapshot())));
    await tester.pumpAndSettle();

    expect(find.text('Trời quang'), findsOneWidget);
    expect(find.textContaining('30°C'), findsOneWidget);
    expect(find.text('Khả năng mưa: 10%'), findsOneWidget);
    expect(find.textContaining('OPEN_METEO'), findsOneWidget);
  });

  testWidgets('surfaces stale and fallback states without faking live data', (tester) async {
    await tester.pumpWidget(_host(WeatherPanel(
      load: () async => _snapshot(
        freshness: 'STALE',
        fallbackUsed: true,
        providerUsed: 'WEATHER_API',
      ),
    )));
    await tester.pumpAndSettle();

    expect(
      find.text('Dữ liệu có thể đã cũ, hãy kiểm tra lại trước khi lên đường.'),
      findsOneWidget,
    );
    expect(find.textContaining('Đang dùng provider dự phòng: WEATHER_API'), findsOneWidget);
    expect(find.textContaining('Nguồn: WEATHER_API · STALE'), findsOneWidget);
  });

  testWidgets('shows the error state and recovers on retry', (tester) async {
    var calls = 0;
    await tester.pumpWidget(_host(WeatherPanel(load: () async {
      calls += 1;
      if (calls == 1) throw Exception('offline');
      return _snapshot();
    })));
    await tester.pumpAndSettle();

    expect(find.byKey(const Key('weather-error')), findsOneWidget);
    expect(find.text('Thời tiết tạm thời chưa khả dụng.'), findsOneWidget);

    await tester.tap(find.byKey(const Key('weather-retry')));
    await tester.pumpAndSettle();

    expect(find.byKey(const Key('weather-error')), findsNothing);
    expect(find.byKey(const Key('weather-data')), findsOneWidget);
  });
}
