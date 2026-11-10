import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:vivugo/features/stays/stays_screen.dart';

import '../../support/test_app.dart';
import '../explore/fixtures.dart';

void main() {
  FakeBackend backend({Object? items}) => FakeBackend({
        'GET /catalog/items': items ??
            {
              'data': [
                catalogJson('a', 'Khách sạn Biển', 'ACCOMMODATION',
                    bookable: true, price: 1250000, accType: 'HOTEL'),
                catalogJson('b', 'Homestay Phố Cổ', 'ACCOMMODATION',
                    price: 400000, accType: 'HOMESTAY'),
              ]
            },
      });

  testWidgets('shows stays, price per night and the reference-only notice',
      (tester) async {
    await pumpScreen(tester, const StaysScreen(), backend: backend());
    await tester.pumpAndSettle();
    expect(find.text('Tìm chỗ ở cho chuyến đi'), findsOneWidget);
    expect(find.text('Khách sạn Biển'), findsOneWidget);
    expect(find.textContaining('1.250.000đ'), findsOneWidget);
    expect(find.text('Đặt phòng'), findsOneWidget);
    expect(find.textContaining('chỉ để tham khảo'), findsOneWidget);
    await drain(tester);
  });

  testWidgets('empty state', (tester) async {
    await pumpScreen(tester, const StaysScreen(),
        backend: backend(items: {'data': []}));
    await tester.pumpAndSettle();
    expect(find.text('Không tìm thấy chỗ ở phù hợp'), findsOneWidget);
    await drain(tester);
  });

  testWidgets('error state offers retry', (tester) async {
    await pumpScreen(tester, const StaysScreen(),
        backend: backend(items: const FakeError(500, 'Máy chủ lỗi')));
    await tester.pumpAndSettle();
    expect(find.text('Máy chủ lỗi'), findsOneWidget);
    expect(find.text('Thử lại'), findsOneWidget);
    await drain(tester);
  });

  testWidgets('bookable switch sends bookable_only and hides the notice',
      (tester) async {
    final b = backend();
    await pumpScreen(tester, const StaysScreen(), backend: b);
    await tester.pumpAndSettle();
    await tester.tap(find.text('Chỉ hiển thị nơi có thể đặt trực tiếp'));
    await tester.pumpAndSettle();
    expect(b.requests.last.url.queryParameters['bookable_only'], 'true');
    expect(find.textContaining('chỉ để tham khảo'), findsNothing);
    await drain(tester);
  });

  testWidgets('type chip filters by accommodation_type', (tester) async {
    final b = backend();
    await pumpScreen(tester, const StaysScreen(), backend: b);
    await tester.pumpAndSettle();
    await tester.tap(find.text('Homestay'));
    await tester.pumpAndSettle();
    expect(
        b.requests.last.url.queryParameters['accommodation_type'], 'HOMESTAY');
    await drain(tester);
  });

  testWidgets('no overflow at 360px wide, dark mode', (tester) async {
    tester.view.physicalSize = const Size(360, 740);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    await pumpScreen(tester, const StaysScreen(),
        backend: backend(), themeMode: ThemeMode.dark);
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
    await drain(tester);
  });

  testWidgets('load more fetches the next page with offset and appends it',
      (tester) async {
    final b = FakeBackend({
      'GET /catalog/items': (req) {
        final offset =
            int.tryParse(req.url.queryParameters['offset'] ?? '0') ?? 0;
        return offset == 0
            ? {
                'data': [
                  catalogJson('a', 'Khách sạn Biển', 'ACCOMMODATION',
                      bookable: true, price: 1250000)
                ],
                'meta': {
                  'count': 1,
                  'limit': 1,
                  'total': 2,
                  'offset': 0,
                  'hasMore': true
                },
              }
            : {
                'data': [
                  catalogJson('b', 'Homestay Phố Cổ', 'ACCOMMODATION',
                      price: 400000)
                ],
                'meta': {
                  'count': 1,
                  'limit': 1,
                  'total': 2,
                  'offset': 1,
                  'hasMore': false
                },
              };
      },
    });
    await pumpScreen(tester, const StaysScreen(), backend: b);
    await tester.pumpAndSettle();
    expect(find.text('Homestay Phố Cổ'), findsNothing);
    expect(find.text('1+ chỗ ở'), findsOneWidget);
    // Scrolling near the end triggers the next page (the "Xem thêm" button is the fallback).
    await tester.drag(
        find.byWidgetPredicate(
            (w) => w is ListView && w.scrollDirection == Axis.vertical),
        const Offset(0, -600));
    await tester.pumpAndSettle();
    final offsets = b.requests
        .where((r) => r.url.path.endsWith('/catalog/items'))
        .map((r) => r.url.queryParameters['offset'])
        .toList();
    expect(offsets, contains('1'));
    expect(find.text('Homestay Phố Cổ', skipOffstage: false), findsOneWidget);
    expect(find.text('Khách sạn Biển', skipOffstage: false), findsOneWidget);
    expect(find.text('Xem thêm', skipOffstage: false), findsNothing);

    // Changing a filter starts again from offset 0.
    await tester.drag(
        find.byWidgetPredicate(
            (w) => w is ListView && w.scrollDirection == Axis.vertical),
        const Offset(0, 2000));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Homestay'));
    await tester.pumpAndSettle();
    expect(b.requests.last.url.queryParameters.containsKey('offset'), isFalse);
    await drain(tester);
  });
}
