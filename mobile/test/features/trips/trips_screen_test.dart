import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:vivugo/features/trips/trips_screen.dart';

import '../../support/test_app.dart';
import 'fixtures.dart';

void _phone(WidgetTester tester) {
  tester.view.physicalSize = const Size(360 * 3, 780 * 3);
  tester.view.devicePixelRatio = 3;
  addTearDown(tester.view.reset);
}

void main() {
  testWidgets('signed out shows sign-in prompt', (tester) async {
    _phone(tester);
    await pumpScreen(tester, const TripsScreen());
    await tester.pump();
    expect(find.text('Bạn chưa đăng nhập'), findsOneWidget);
  });

  testWidgets('empty list offers planner and samples', (tester) async {
    _phone(tester);
    final api = FakeBackend({
      'GET /trips': {'data': []},
      'GET /bookings': {'data': []}
    });
    await pumpScreen(tester, const TripsScreen(), backend: api, signedIn: true);
    await tester.pumpAndSettle();
    expect(find.text('Chưa có chuyến đi nào'), findsOneWidget);
    expect(find.text('Xem lịch trình mẫu'), findsOneWidget);
    await tester.tap(find.text('Lên lịch trình với AI'));
    await tester.pumpAndSettle();
    expect(find.text('route:/planner'), findsOneWidget);
  });

  testWidgets('error state shows retry', (tester) async {
    _phone(tester);
    final api =
        FakeBackend({'GET /trips': const FakeError(500, 'Máy chủ lỗi')});
    await pumpScreen(tester, const TripsScreen(), backend: api, signedIn: true);
    await tester.pumpAndSettle();
    expect(find.text('Máy chủ lỗi'), findsOneWidget);
    expect(find.text('Thử lại'), findsOneWidget);
  });

  testWidgets('lists trips, hides archived and filters by phase',
      (tester) async {
    _phone(tester);
    final api = FakeBackend({
      'GET /trips': {
        'data': [
          savedTripJson(
              id: 't1',
              title: 'Chuyến Đà Nẵng',
              start: '2030-01-02',
              end: '2030-01-03'),
          savedTripJson(
              id: 't2',
              title: 'Chuyến Huế cũ',
              start: '2020-01-02',
              end: '2020-01-03',
              status: 'COMPLETED'),
          savedTripJson(id: 't3', title: 'Đã lưu trữ', status: 'ARCHIVED'),
        ],
      },
      'GET /bookings': {'data': []},
      'GET /weather': {
        'condition': 'clear',
        'temperatureC': 29.6,
        'precipitationProbability': 10
      },
    });
    await pumpScreen(tester, const TripsScreen(), backend: api, signedIn: true);
    await tester.pumpAndSettle();
    expect(find.text('Bạn có 2 chuyến đi đang quản lý'), findsOneWidget);
    expect(find.text('Phân tích ngân sách'), findsOneWidget);
    expect(find.text('Đã lưu trữ'), findsNothing);

    final main = find.byType(Scrollable).first;
    await tester.scrollUntilVisible(find.text('Chuyến Đà Nẵng'), 300,
        scrollable: main);
    expect(find.text('Chuyến Đà Nẵng'), findsWidgets);

    await tester.scrollUntilVisible(find.text('Tất cả (2)'), -200,
        scrollable: main);
    await tester.drag(main, const Offset(0, 120));
    await tester.pumpAndSettle();
    await tester.drag(find.text('Tất cả (2)'), const Offset(-300, 0));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Đã xong (1)'));
    await tester.pumpAndSettle();
    await tester.scrollUntilVisible(find.text('Chuyến Huế cũ'), 300,
        scrollable: main);
    // Only the budget card still names the upcoming trip; its card is filtered out.
    expect(find.text('Chuyến Đà Nẵng'), findsOneWidget);
    expect(find.text('Chuyến Huế cũ'), findsWidgets);
  });
}
