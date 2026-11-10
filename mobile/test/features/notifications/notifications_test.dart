import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:vivugo/features/notifications/notifications_screen.dart';

import '../../support/test_app.dart';

void main() {
  testWidgets('empty inbox shows the empty state', (tester) async {
    await pumpScreen(tester, const NotificationsScreen(), signedIn: true);
    await tester.pumpAndSettle();
    expect(find.text('Chưa có thông báo'), findsOneWidget);
  });

  testWidgets('lists notifications with an unread dot and marks read on tap',
      (tester) async {
    final now = DateTime.now().toIso8601String();
    final backend = FakeBackend({
      'GET /me/notifications': {
        'data': [
          {
            'id': 'n1',
            'type': 'BOOKING_CONFIRMED',
            'title': 'Đặt phòng thành công',
            'body': 'Hẹn gặp bạn',
            'readAt': null,
            'createdAt': now
          },
          {
            'id': 'n2',
            'type': 'SYSTEM',
            'title': 'Chào mừng',
            'readAt': now,
            'createdAt': now
          },
        ],
        'meta': {'unreadCount': 1, 'nextCursor': null},
      },
      'POST /me/notifications/n1/read': {
        'data': {'id': 'n1'}
      },
    });
    await pumpScreen(tester, const NotificationsScreen(),
        backend: backend, signedIn: true);
    await tester.pumpAndSettle();
    expect(find.text('Hôm nay'), findsOneWidget);
    expect(find.byKey(const ValueKey('unread-dot')), findsOneWidget);
    await tester.tap(find.text('Đặt phòng thành công'));
    await tester.pumpAndSettle();
    expect(backend.calls, contains('POST /me/notifications/n1/read'));
    expect(find.byKey(const ValueKey('unread-dot')), findsNothing);
  });

  testWidgets('signed-out asks to sign in', (tester) async {
    await pumpScreen(tester, const NotificationsScreen());
    await tester.pumpAndSettle();
    expect(find.text('Bạn chưa đăng nhập'), findsOneWidget);
  });
}
