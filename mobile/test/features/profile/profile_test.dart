import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:vivugo/features/profile/favorites_screen.dart';
import 'package:vivugo/features/profile/preferences_screen.dart';
import 'package:vivugo/features/profile/profile_screen.dart';

import '../../support/test_app.dart';

void _phone(WidgetTester tester) {
  tester.view.physicalSize = const Size(360 * 3, 800 * 3);
  tester.view.devicePixelRatio = 3;
  addTearDown(tester.view.reset);
}

final _me = {
  'data': {
    'id': 'user-1',
    'email': 'traveler@vivugo.test',
    'displayName': 'Linh Trần',
    'avatarUrl': null
  }
};

void main() {
  testWidgets('guest sees sign-in CTAs', (tester) async {
    _phone(tester);
    await pumpScreen(tester, const ProfileScreen());
    await tester.pumpAndSettle();
    expect(find.text('Chào mừng đến VivuGo'), findsOneWidget);
    expect(find.text('Đăng nhập'), findsOneWidget);
    expect(find.text('Đăng xuất'), findsNothing);
    expect(tester.takeException(), isNull);
  });

  testWidgets('signed-in user sees header, menu and can sign out (dark)',
      (tester) async {
    _phone(tester);
    final auth = await pumpScreen(tester, const ProfileScreen(),
        backend: FakeBackend({'GET /me': _me}),
        signedIn: true,
        themeMode: ThemeMode.dark);
    await tester.pumpAndSettle();
    expect(find.text('Linh Trần'), findsOneWidget);
    expect(find.text('Chỉnh sửa hồ sơ'), findsOneWidget);
    expect(find.text('Du khách'), findsOneWidget);
    await tester.drag(find.byType(ListView).first, const Offset(0, -700));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Đăng xuất'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Đăng xuất').last);
    await tester.pumpAndSettle();
    expect(auth.signOutCalls, 1);
  });

  testWidgets('preferences saves the chosen chips', (tester) async {
    _phone(tester);
    final backend = FakeBackend({
      'GET /me/preferences': {
        'data': {'travelStyles': [], 'dietary': [], 'preferredTransport': []}
      },
      'PATCH /me/preferences': {
        'data': {
          'travelStyles': ['CHILL']
        }
      },
    });
    await pumpScreen(tester, const PreferencesScreen(),
        backend: backend, signedIn: true);
    await tester.pumpAndSettle();
    await tester.tap(find.text('Chill & nghỉ dưỡng'));
    await tester.pump();
    for (var i = 0; i < 3; i++) {
      await tester.tap(find.text('Tiếp tục'));
      await tester.pumpAndSettle();
    }
    await tester.tap(find.text('Lưu sở thích'));
    await tester.pumpAndSettle();
    expect(backend.calls, contains('PATCH /me/preferences'));
    final body = backend.requests.lastWhere((r) => r.method == 'PATCH').body;
    expect(body, contains('"travel_styles":["CHILL"]'));
  });

  testWidgets('favorites shows empty state', (tester) async {
    _phone(tester);
    await pumpScreen(tester, const FavoritesScreen(), signedIn: true);
    await tester.pumpAndSettle();
    expect(find.text('Chưa có mục yêu thích'), findsOneWidget);
  });
}
