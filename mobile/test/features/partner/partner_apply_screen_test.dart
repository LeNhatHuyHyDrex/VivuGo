import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:vivugo/features/partner/partner_apply_screen.dart';

import '../../support/test_app.dart';

Map<String, Object?> _application(
        {String status = 'PENDING', String? decisionReason}) =>
    {
      'id': 'pp-1',
      'businessName': 'Biển Xanh Homestay',
      'businessType': 'HOMESTAY',
      'contactEmail': 'traveler@vivugo.test',
      'contactPhone': '0905123456',
      'city': 'Đà Nẵng',
      'status': status,
      'submittedAt': '2026-10-10T08:00:00.000Z',
      'decisionReason': decisionReason,
    };

void main() {
  testWidgets('signed-out user sees the sign-in prompt instead of the form',
      (tester) async {
    final auth = await pumpScreen(tester, const PartnerApplyScreen(),
        backend: FakeBackend());
    // The fake gateway does not emit on its own when signed out; Firebase does.
    auth.emit(null);
    await tester.pumpAndSettle();

    expect(find.text('Bạn chưa đăng nhập'), findsOneWidget);
    expect(find.text('Tên cơ sở / doanh nghiệp *'), findsNothing);
  });

  testWidgets('signed-in user without an application sees the form',
      (tester) async {
    await pumpScreen(tester, const PartnerApplyScreen(),
        backend: FakeBackend(), signedIn: true);
    await tester.pumpAndSettle();

    expect(find.text('Tên cơ sở / doanh nghiệp *'), findsOneWidget);
    expect(find.text('Gửi đơn đăng ký'), findsOneWidget);
  });

  testWidgets('rejected application shows the reviewer note and can be edited',
      (tester) async {
    final backend = FakeBackend({
      'GET /me/partner-application': {
        'data': _application(
            status: 'REJECTED', decisionReason: 'Thiếu giấy phép kinh doanh')
      },
    });
    await pumpScreen(tester, const PartnerApplyScreen(),
        backend: backend, signedIn: true);
    await tester.pumpAndSettle();

    expect(find.text('Chưa được duyệt'), findsOneWidget);
    expect(find.text('Thiếu giấy phép kinh doanh'), findsOneWidget);

    await tester.ensureVisible(find.text('Sửa và gửi lại'));
    await tester.tap(find.text('Sửa và gửi lại'));
    await tester.pumpAndSettle();

    expect(find.text('Cập nhật đơn đăng ký'), findsOneWidget);
    expect(find.text('Gửi lại đơn'), findsOneWidget);
  });

  testWidgets('empty submit shows validation errors and sends nothing',
      (tester) async {
    final backend = FakeBackend();
    await pumpScreen(tester, const PartnerApplyScreen(),
        backend: backend, signedIn: true);
    await tester.pumpAndSettle();

    await tester.ensureVisible(find.text('Gửi đơn đăng ký'));
    await tester.tap(find.text('Gửi đơn đăng ký'));
    await tester.pumpAndSettle();

    expect(find.text('Tên cơ sở cần ít nhất 3 ký tự'), findsOneWidget);
    expect(find.text('Vui lòng nhập số điện thoại'), findsOneWidget);
    expect(find.text('Vui lòng nhập tỉnh/thành phố'), findsOneWidget);
    expect(
        backend.calls.where((call) => call.startsWith('POST /me/')), isEmpty);
  });

  testWidgets('valid submit posts the web fields and shows the pending status',
      (tester) async {
    final backend = FakeBackend({
      'POST /me/partner-application': {'data': _application()},
    });
    await pumpScreen(tester, const PartnerApplyScreen(),
        backend: backend, signedIn: true);
    await tester.pumpAndSettle();

    // Field order follows the form: name, phone, email, city, website, address, legal, tax, note.
    final fields = find.byType(TextFormField);
    await tester.enterText(fields.at(0), 'Biển Xanh Homestay');
    await tester.enterText(fields.at(1), '0905 123 456');
    await tester.enterText(fields.at(3), 'Đà Nẵng');
    await tester.pump();

    await tester.ensureVisible(find.text('Gửi đơn đăng ký'));
    await tester.tap(find.text('Gửi đơn đăng ký'));
    await tester.pumpAndSettle();

    final post = backend.requests.lastWhere((r) => r.method == 'POST');
    final body = jsonDecode(post.body) as Map<String, dynamic>;
    expect(body['businessName'], 'Biển Xanh Homestay');
    expect(body['businessType'], 'HOTEL');
    expect(body['contactPhone'], '0905 123 456');
    expect(body['city'], 'Đà Nẵng');
    expect(body['contactEmail'], 'traveler@vivugo.test');
    expect(find.text('Đang chờ duyệt'), findsOneWidget);
    expect(
        find.text('Đã gửi đơn đăng ký. Chúng tôi sẽ liên hệ sau khi xem xét.'),
        findsOneWidget);
  });
}
