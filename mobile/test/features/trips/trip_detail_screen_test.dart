import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:vivugo/features/trips/trip_detail_screen.dart';

import '../../support/test_app.dart';
import 'fixtures.dart';

void _phone(WidgetTester tester) {
  tester.view.physicalSize = const Size(360 * 3, 780 * 3);
  tester.view.devicePixelRatio = 3;
  addTearDown(tester.view.reset);
}

void main() {
  testWidgets('preview renders the generated plan honestly', (tester) async {
    _phone(tester);
    await pumpScreen(
        tester, TripDetailScreen(id: 'preview', draft: plannerPlanJson()),
        signedIn: true);
    await tester.pump(const Duration(milliseconds: 500));

    expect(find.text('Lộ trình Đà Nẵng'), findsWidgets);
    expect(find.text('Bản xem trước · chưa lưu'), findsOneWidget);
    expect(find.text('Biển và bán đảo'), findsOneWidget);
    expect(find.text('Lưu lịch trình'), findsOneWidget);
    // Weather from the plan payload → rain warning.
    expect(find.textContaining('Khả năng mưa cao'), findsOneWidget);

    await tester.scrollUntilVisible(find.text('Khách sạn Biển Xanh'), 300,
        scrollable: find.byType(Scrollable).first);
    await tester.scrollUntilVisible(find.text('Mì Quảng Bà Mua'), 300,
        scrollable: find.byType(Scrollable).first);
    expect(find.text('Bán đảo Sơn Trà'), findsOneWidget);
    expect(find.textContaining('Chưa có giá'), findsWidgets);
    expect(find.textContaining('Nguồn: Google Maps'), findsOneWidget);
  });

  testWidgets('save creates the trip then marks it planned', (tester) async {
    _phone(tester);
    Map<String, dynamic>? created;
    final api = FakeBackend({
      'POST /trips': (req) {
        created =
            jsonDecode((req as dynamic).body as String) as Map<String, dynamic>;
        return {
          'data': {...savedTripJson(), 'status': 'DRAFT'}
        };
      },
      'PATCH /trips/t1/status': {'data': savedTripJson()},
    });
    await pumpScreen(
        tester, TripDetailScreen(id: 'preview', draft: plannerPlanJson()),
        backend: api, signedIn: true);
    await tester.pump(const Duration(milliseconds: 500));

    await tester.tap(find.text('Lưu lịch trình'));
    await tester.pump(const Duration(milliseconds: 500));

    expect(api.calls,
        containsAllInOrder(['POST /trips', 'PATCH /trips/t1/status']));
    expect(created!['title'], 'Lộ trình Đà Nẵng');
    expect((created!['items'] as List).first['kind'], 'ACCOMMODATION');
    expect(find.text('Chia sẻ cộng đồng'), findsOneWidget);
  });

  testWidgets('saved trip loads from GET /trips/:id', (tester) async {
    _phone(tester);
    final api = FakeBackend({
      'GET /trips/t1': {'data': savedTripJson()},
      'GET /bookings': {'data': []}
    });
    await pumpScreen(tester, const TripDetailScreen(id: 't1'),
        backend: api, signedIn: true, themeMode: ThemeMode.dark);
    await tester.pump(const Duration(milliseconds: 300));
    await tester.pump(const Duration(milliseconds: 300));
    expect(api.calls, contains('GET /trips/t1'));
    expect(find.text('Đã lên kế hoạch'), findsOneWidget);
    expect(find.text('Chia sẻ cộng đồng'), findsOneWidget);
    await tester.scrollUntilVisible(find.text('Khách sạn Biển Xanh'), 300,
        scrollable: find.byType(Scrollable).first);
  });

  testWidgets('preview without a plan shows expired state', (tester) async {
    _phone(tester);
    await pumpScreen(tester, const TripDetailScreen(id: 'preview'),
        signedIn: true);
    await tester.pump();
    expect(find.text('Phiên lập kế hoạch đã hết hạn'), findsOneWidget);
  });
}
