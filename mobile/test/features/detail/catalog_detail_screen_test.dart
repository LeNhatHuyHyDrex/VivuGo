import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:vivugo/features/detail/catalog_detail_screen.dart';

import '../../support/test_app.dart';
import '../booking/fixtures.dart';

const _reviewsPayload = {
  'data': [
    {
      'id': 'r1',
      'rating': 5,
      'title': 'Tuyệt vời',
      'body': 'Phòng sạch, view biển đẹp.',
      'status': 'PUBLISHED',
      'isVerifiedStay': true,
      'author': {'id': 'u2', 'displayName': 'Lan', 'avatarUrl': null},
      'createdAt': '2026-10-01T00:00:00.000Z',
    },
  ],
  'summary': {'avg': 5, 'count': 1},
  'meta': {'limit': 20},
};

void main() {
  setUp(() {
    final view =
        TestWidgetsFlutterBinding.instance.platformDispatcher.views.first;
    view.physicalSize = const Size(360 * 3, 780 * 3);
    view.devicePixelRatio = 3;
  });
  tearDown(() {
    final view =
        TestWidgetsFlutterBinding.instance.platformDispatcher.views.first;
    view.resetPhysicalSize();
    view.resetDevicePixelRatio();
  });

  testWidgets('bookable stay shows title, honest stats and the booking CTA',
      (tester) async {
    final backend = FakeBackend({
      'GET /catalog/items/monarque-hotel-danang': {'data': stayJson()},
    });
    await pumpScreen(
        tester, const CatalogDetailScreen(slug: 'monarque-hotel-danang'),
        backend: backend);
    await tester.pumpAndSettle();

    expect(find.text('Monarque Hotel Danang'), findsWidgets);
    expect(find.text('Đặt được'), findsOneWidget);
    expect(find.text('Đặt phòng'), findsOneWidget);
    expect(
        find.textContaining('1.250.000đ', findRichText: true), findsOneWidget);
    // No rating in the payload -> no rating stat is invented.
    expect(find.text('Đánh giá'), findsOneWidget); // only the tab
    expect(find.text('Nguồn: Đối tác VivuGo · Cập nhật 11/10/2026'),
        findsOneWidget);
    expect(find.text('Từ 14:00'), findsOneWidget);

    await tester.tap(find.text('Đặt phòng'));
    await tester.pumpAndSettle();
    expect(find.text('route:/booking/monarque-hotel-danang'), findsOneWidget);
  });

  testWidgets(
      'discovery place is reference-only with source attribution (dark mode)',
      (tester) async {
    final backend = FakeBackend({
      'GET /catalog/items/cau-rong': {'data': placeJson()}
    });
    await pumpScreen(tester, const CatalogDetailScreen(slug: 'cau-rong'),
        backend: backend, themeMode: ThemeMode.dark);
    await tester.pumpAndSettle();

    expect(find.text('Cầu Rồng'), findsWidgets);
    expect(find.text('Chỉ tham khảo'), findsWidgets);
    expect(find.text('Chỉ đường'), findsWidgets);
    expect(find.text('Đặt phòng'), findsNothing);
    expect(find.text('Mở cả ngày'), findsOneWidget);
    expect(find.textContaining('Nguồn: Google Maps'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('stay reviews tab shows only real published reviews',
      (tester) async {
    final backend = FakeBackend({
      'GET /catalog/items/monarque-hotel-danang': {'data': stayJson()},
      'GET /reviews': _reviewsPayload,
    });
    await pumpScreen(
        tester, const CatalogDetailScreen(slug: 'monarque-hotel-danang'),
        backend: backend);
    await tester.pumpAndSettle();
    await tester.tap(find.text('Đánh giá'));
    await tester.pumpAndSettle();

    expect(find.text('Tuyệt vời'), findsOneWidget);
    expect(find.text('Đã lưu trú'), findsOneWidget);
    expect(find.text('1 đánh giá'), findsOneWidget);
    // Signed out: no eligibility probe; the write button is a sign-in gate.
    expect(backend.calls, isNot(contains('GET /me/reviews/eligibility')));
    final q = backend.requests
        .firstWhere((r) => r.url.path.endsWith('/reviews'))
        .url
        .queryParameters;
    expect(q['target_type'], 'ACCOMMODATION');
    expect(q['target_id'], stayId);
    await tester.ensureVisible(find.text('Viết đánh giá'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Viết đánh giá'));
    await tester.pumpAndSettle();
    expect(find.textContaining('route:/auth?from='), findsOneWidget);
  });

  Future<void> submitReview(WidgetTester tester, FakeBackend backend) async {
    await pumpScreen(
        tester, const CatalogDetailScreen(slug: 'monarque-hotel-danang'),
        backend: backend, signedIn: true);
    await tester.pumpAndSettle();
    await tester.tap(find.text('Đánh giá'));
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.text('Viết đánh giá'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Viết đánh giá'));
    await tester.pumpAndSettle();
    await tester.tap(find.byTooltip('4 sao'));
    await tester.pump();
    await tester.enterText(
        find.widgetWithText(TextField, 'Cảm nhận của bạn'), 'Rất ổn');
    await tester.tap(find.text('Gửi đánh giá'));
    await tester.pumpAndSettle();
  }

  testWidgets('review submit posts the target and says it awaits moderation',
      (tester) async {
    final backend = FakeBackend({
      'GET /catalog/items/monarque-hotel-danang': {'data': stayJson()},
      'GET /reviews': _reviewsPayload,
      'POST /reviews': {
        'data': {
          'id': 'r9',
          'rating': 4,
          'body': 'Rất ổn',
          'status': 'PENDING',
          'isVerifiedStay': false
        },
      },
    });
    await submitReview(tester, backend);
    final post = backend.requests.firstWhere(
        (r) => r.method == 'POST' && r.url.path.endsWith('/reviews'));
    final body = jsonDecode(post.body) as Map<String, dynamic>;
    expect(body['target_type'], 'ACCOMMODATION');
    expect(body['target_id'], stayId);
    expect(body['rating'], 4);
    expect(body['body'], 'Rất ổn');
    expect(find.text('Đã gửi đánh giá, đang chờ duyệt.'), findsOneWidget);
    expect(find.text('Gửi đánh giá'), findsNothing); // sheet closed
  });

  testWidgets(
      'review submit 409 shows a friendly duplicate message and keeps the sheet',
      (tester) async {
    final backend = FakeBackend({
      'GET /catalog/items/monarque-hotel-danang': {'data': stayJson()},
      'GET /reviews': _reviewsPayload,
      'POST /reviews':
          const FakeError(409, 'Review already exists', 'CONFLICT'),
    });
    await submitReview(tester, backend);
    expect(find.text('Bạn đã đánh giá nơi này rồi.'), findsOneWidget);
    expect(find.text('Gửi đánh giá'), findsOneWidget);
  });

  testWidgets('detail error shows retry', (tester) async {
    final backend = FakeBackend({
      'GET /catalog/items/x': const FakeError(404, 'Catalog item not found.')
    });
    await pumpScreen(tester, const CatalogDetailScreen(slug: 'x'),
        backend: backend);
    await tester.pumpAndSettle();
    expect(find.text('Thử lại'), findsOneWidget);
  });
}
