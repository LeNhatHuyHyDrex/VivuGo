import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:vivugo/core/widgets/widgets.dart';
import 'package:vivugo/features/booking/booking_detail_screen.dart';
import 'package:vivugo/features/booking/booking_screen.dart';
import 'package:vivugo/features/booking/my_bookings_screen.dart';
import 'package:vivugo/features/booking/my_reservations_screen.dart';

import '../../support/test_app.dart';
import 'fixtures.dart';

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

  FakeBackend stayBackend(
          {bool available = true, Map<String, Object?> extra = const {}}) =>
      FakeBackend({
        'GET /catalog/items/monarque-hotel-danang': {'data': stayJson()},
        'GET /accommodations/$stayId/room-types': roomTypesJson,
        'GET /accommodations/$roomId/availability':
            quoteJson(available: available),
        ...extra,
      });

  testWidgets('booking shows the backend quote and price summary',
      (tester) async {
    final backend = stayBackend();
    await pumpScreen(tester, const BookingScreen(slug: 'monarque-hotel-danang'),
        backend: backend, signedIn: true);
    await tester.pumpAndSettle();

    expect(find.text('Phòng tiêu chuẩn'), findsOneWidget);
    expect(find.text('2 đêm · 1 phòng'), findsOneWidget);
    await tester.scrollUntilVisible(find.text('Tạm tính (2 đêm)'), 200);
    expect(find.text('Còn phòng cho ngày đã chọn'), findsOneWidget);
    expect(find.text('Tạm tính (2 đêm)'), findsOneWidget);
    expect(find.text('2.500.000đ'), findsWidgets);
    expect(backend.calls, contains('GET /accommodations/$roomId/availability'));
    expect(tester.takeException(), isNull);

    await tester.tap(find.text('Tiếp tục'));
    await tester.pumpAndSettle();
    expect(find.text('Thông tin liên hệ'), findsOneWidget);
  });

  testWidgets('booking create sends snake_case body with an idempotency key',
      (tester) async {
    final backend = stayBackend(extra: {
      'POST /bookings': {'data': bookingJson()}
    });
    await pumpScreen(tester, const BookingScreen(slug: 'monarque-hotel-danang'),
        backend: backend, signedIn: true);
    await tester.pumpAndSettle();
    await tester.tap(find.text('Tiếp tục'));
    await tester.pumpAndSettle();

    // Contact info is prefilled from the session profile.
    expect(find.text('VivuGo Traveler'), findsOneWidget);
    await tester.tap(find.text('Giữ phòng'));
    await tester.pumpAndSettle();

    final req = backend.requests.firstWhere(
        (r) => r.method == 'POST' && r.url.path.endsWith('/bookings'));
    final body = jsonDecode(req.body) as Map<String, dynamic>;
    expect(body['accommodation_id'], stayId);
    expect(body['room_type_id'], roomId);
    expect(body['rooms_count'], 1);
    expect(body['guest_email'], 'traveler@vivugo.test');
    expect(req.headers['idempotency-key'], isNotEmpty);
    expect(find.text('VVG-2026-ABC123'), findsOneWidget);
  });

  testWidgets('sold-out dates disable continuing', (tester) async {
    await pumpScreen(tester, const BookingScreen(slug: 'monarque-hotel-danang'),
        backend: stayBackend(available: false), signedIn: true);
    await tester.pumpAndSettle();
    expect(find.text('Hết phòng'), findsOneWidget); // bottom bar
    await tester.scrollUntilVisible(
        find.text('Hết phòng cho ngày đã chọn'), 200);
    expect(find.text('Hết phòng cho ngày đã chọn'), findsOneWidget);
    await tester.tap(find.text('Tiếp tục'));
    await tester.pumpAndSettle();
    expect(find.text('Thông tin liên hệ'), findsNothing);
  });

  testWidgets('signed-out booking asks to sign in', (tester) async {
    await pumpScreen(tester, const BookingScreen(slug: 'monarque-hotel-danang'),
        backend: stayBackend());
    await tester.pumpAndSettle();
    await tester.tap(find.text('Đăng nhập để đặt'));
    await tester.pumpAndSettle();
    expect(find.textContaining('route:/auth?from='), findsOneWidget);
  });

  testWidgets('my bookings: empty state with CTA', (tester) async {
    await pumpScreen(tester, const MyBookingsScreen(),
        backend: FakeBackend({
          'GET /bookings': {'data': []}
        }),
        signedIn: true);
    await tester.pumpAndSettle();
    expect(find.text('Chưa có đơn đặt phòng'), findsOneWidget);
    expect(find.text('Tìm chỗ ở'), findsOneWidget);
  });

  testWidgets('my bookings: error state with retry', (tester) async {
    await pumpScreen(tester, const MyBookingsScreen(),
        backend:
            FakeBackend({'GET /bookings': const FakeError(500, 'Máy chủ lỗi')}),
        signedIn: true);
    await tester.pumpAndSettle();
    expect(find.text('Máy chủ lỗi'), findsOneWidget);
    expect(find.text('Thử lại'), findsOneWidget);
  });

  testWidgets('my bookings: list with names and status chip (dark)',
      (tester) async {
    await pumpScreen(
      tester,
      const MyBookingsScreen(),
      backend: FakeBackend({
        'GET /bookings': {
          'data': [bookingJson(status: 'CONFIRMED')]
        },
        'GET /catalog/items': {
          'data': [stayJson()]
        },
      }),
      signedIn: true,
      themeMode: ThemeMode.dark,
    );
    await tester.pumpAndSettle();
    expect(find.text('Monarque Hotel Danang'), findsOneWidget);
    expect(find.text('Đã xác nhận'), findsOneWidget);
    expect(find.text('2.500.000đ'), findsOneWidget);
  });

  testWidgets('booking detail shows breakdown, timeline and cancel',
      (tester) async {
    await pumpScreen(
      tester,
      const BookingDetailScreen(id: 'b-1'),
      backend: FakeBackend({
        'GET /bookings/b-1': {'data': bookingJson()},
        'GET /bookings/b-1/timeline': {
          'data': [
            {
              'id': 'e1',
              'bookingId': 'b-1',
              'toStatus': 'PENDING_PAYMENT',
              'actorType': 'USER',
              'occurredAt': '2026-10-12T05:45:00.000Z'
            },
          ],
        },
      }),
      signedIn: true,
    );
    await tester.pumpAndSettle();
    expect(find.text('Mã VVG-2026-ABC123'), findsOneWidget);
    expect(find.text('Tổng cộng'), findsOneWidget);
    expect(find.text('Chờ thanh toán'), findsOneWidget);
    await tester.scrollUntilVisible(find.text('Lịch sử trạng thái'), 200);
    expect(find.text('Bạn · 12:45, 12/10/2026'), findsOneWidget);
    expect(find.text('Huỷ đặt phòng'), findsOneWidget);
  });

  testWidgets('my reservations lists table bookings', (tester) async {
    await pumpScreen(
      tester,
      const MyReservationsScreen(),
      backend: FakeBackend({
        'GET /me/reservations': {
          'data': [
            {
              'id': 'r1',
              'code': 'TB-123',
              'restaurantId': 'x',
              'restaurantName': 'Bếp Mây Hải Sản',
              'restaurantSlug': 'bep-may',
              'restaurantAddress': '48 Hoàng Sa, Đà Nẵng',
              'restaurantPhone': null,
              'date': '2099-10-14',
              'time': '18:30',
              'partySize': 4,
              'guestName': 'A',
              'guestPhone': '0905123456',
              'note': null,
              'status': 'PENDING',
              'partnerNote': null,
              'createdAt': '2026-10-12T05:45:00.000Z',
            },
          ],
        },
      }),
      signedIn: true,
    );
    await tester.pumpAndSettle();
    expect(find.text('Bếp Mây Hải Sản'), findsOneWidget);
    expect(find.text('Chờ xác nhận'), findsOneWidget);
    expect(find.text('Huỷ'), findsOneWidget);
  });

  testWidgets('expired hold: detail shows "Hết hạn giữ phòng" and no countdown',
      (tester) async {
    await pumpScreen(
      tester,
      const BookingDetailScreen(id: 'b-1'),
      backend: FakeBackend({
        'GET /bookings/b-1': {
          'data': bookingJson(expiresAt: '2020-01-01T00:00:00.000Z')
        },
        'GET /bookings/b-1/timeline': {'data': []},
      }),
      signedIn: true,
    );
    await tester.pumpAndSettle();
    expect(find.text('Hết hạn giữ phòng'), findsOneWidget); // status chip
    expect(find.textContaining('không còn thanh toán được'), findsOneWidget);
    expect(find.textContaining('để thanh toán'), findsNothing);
  });

  testWidgets('active hold shows a countdown', (tester) async {
    await pumpScreen(
      tester,
      const BookingDetailScreen(id: 'b-1'),
      backend: FakeBackend({
        'GET /bookings/b-1': {'data': bookingJson()},
        'GET /bookings/b-1/timeline': {'data': []},
      }),
      signedIn: true,
    );
    await tester.pumpAndSettle();
    expect(find.textContaining('để thanh toán'), findsOneWidget);
    await tester.pumpWidget(const SizedBox.shrink());
  });

  testWidgets('booking flow: expired hold hides the pay button',
      (tester) async {
    final backend = stayBackend(extra: {
      'POST /bookings': {
        'data': bookingJson(expiresAt: '2020-01-01T00:00:00.000Z')
      }
    });
    await pumpScreen(tester, const BookingScreen(slug: 'monarque-hotel-danang'),
        backend: backend, signedIn: true);
    await tester.pumpAndSettle();
    await tester.tap(find.text('Tiếp tục'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Giữ phòng'));
    await tester.pumpAndSettle();
    expect(find.text('Hết hạn giữ phòng'), findsWidgets);
    expect(find.widgetWithText(VButton, 'Thanh toán'), findsNothing);
    expect(find.text('Đặt lại'), findsOneWidget);
  });

  testWidgets(
      'booking flow: 409 from payments is explained and the booking is re-read',
      (tester) async {
    final backend = stayBackend(extra: {
      'POST /bookings': {'data': bookingJson()},
      'POST /payments':
          const FakeError(409, 'Booking hold expired', 'CONFLICT'),
      'GET /bookings/b-1': {'data': bookingJson(status: 'EXPIRED')},
    });
    await pumpScreen(tester, const BookingScreen(slug: 'monarque-hotel-danang'),
        backend: backend, signedIn: true);
    await tester.pumpAndSettle();
    await tester.tap(find.text('Tiếp tục'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Giữ phòng'));
    await tester.pumpAndSettle();
    await tester.tap(find.widgetWithText(VButton, 'Thanh toán'));
    await tester.pumpAndSettle();
    expect(find.textContaining('Hết hạn giữ phòng'), findsWidgets);
    expect(backend.calls, contains('GET /bookings/b-1'));
    expect(find.widgetWithText(VButton, 'Thanh toán'), findsNothing);
    expect(find.text('Đặt lại'), findsOneWidget);
    await tester.pumpWidget(const SizedBox.shrink());
  });

  testWidgets('booking detail: pay button only while the hold is live',
      (tester) async {
    FakeBackend be(String exp) => FakeBackend({
          'GET /bookings/b-1': {'data': bookingJson(expiresAt: exp)},
          'GET /bookings/b-1/timeline': {'data': []},
        });
    await pumpScreen(tester, const BookingDetailScreen(id: 'b-1'),
        backend: be('2099-10-12T06:00:00.000Z'), signedIn: true);
    await tester.pumpAndSettle();
    expect(find.widgetWithText(VButton, 'Thanh toán'), findsOneWidget);
    await tester.pumpWidget(const SizedBox.shrink());

    await pumpScreen(tester, const BookingDetailScreen(id: 'b-1'),
        backend: be('2020-01-01T00:00:00.000Z'), signedIn: true);
    await tester.pumpAndSettle();
    expect(find.widgetWithText(VButton, 'Thanh toán'), findsNothing);
  });
}
