import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:vivugo/core/providers.dart';
import 'package:vivugo/features/settings/settings_screen.dart';

import '../../support/test_app.dart';

const _websiteSettings = {
  'contactEmail': 'lienhe@vivugo.test',
  'contactPhone': '',
  'address': 'Lạc Long Quân, Liên Chiểu, Đà Nẵng',
  'workingHours': '',
  'socialLinks': {'facebook': 'https://www.facebook.com/vivugo'},
};

void main() {
  testWidgets(
      'shows the three theme options and tapping Tối switches the theme mode',
      (tester) async {
    await pumpScreen(
      tester,
      const SettingsScreen(),
      backend: FakeBackend({
        'GET /settings/website': {'data': _websiteSettings}
      }),
    );
    await tester.pumpAndSettle();

    expect(find.text('Sáng'), findsOneWidget);
    expect(find.text('Tối'), findsOneWidget);
    expect(find.text('Theo hệ thống'), findsOneWidget);

    final container =
        ProviderScope.containerOf(tester.element(find.byType(SettingsScreen)));
    expect(container.read(themeModeProvider), ThemeMode.light);

    await tester.tap(find.text('Tối'));
    await tester.pumpAndSettle();

    expect(container.read(themeModeProvider), ThemeMode.dark);
    expect(find.byIcon(Icons.check_rounded), findsOneWidget);
  });

  testWidgets('contact section shows filled values and hides empty ones',
      (tester) async {
    await pumpScreen(
      tester,
      const SettingsScreen(),
      backend: FakeBackend({
        'GET /settings/website': {'data': _websiteSettings}
      }),
    );
    await tester.pumpAndSettle();

    expect(find.text('lienhe@vivugo.test'), findsOneWidget);
    expect(find.text('Lạc Long Quân, Liên Chiểu, Đà Nẵng'), findsOneWidget);
    expect(find.text('Facebook'), findsOneWidget);
    expect(find.text('Hotline'), findsNothing);
    expect(find.text('Giờ làm việc'), findsNothing);
    expect(find.text('Instagram'), findsNothing);
  });

  testWidgets('empty contact payload shows the honest fallback',
      (tester) async {
    await pumpScreen(tester, const SettingsScreen(), backend: FakeBackend());
    await tester.pumpAndSettle();

    expect(find.text('Chưa cập nhật thông tin liên hệ.'), findsOneWidget);
  });

  testWidgets('sign-out row is hidden when signed out', (tester) async {
    final auth = await pumpScreen(tester, const SettingsScreen(),
        backend: FakeBackend());
    auth.emit(null);
    await tester.pumpAndSettle();

    expect(find.text('Đăng xuất'), findsNothing);
  });

  testWidgets('signed-in user signs out after confirming', (tester) async {
    final auth = await pumpScreen(
      tester,
      const SettingsScreen(),
      backend: FakeBackend({
        'GET /settings/website': {'data': _websiteSettings}
      }),
      signedIn: true,
    );
    await tester.pumpAndSettle();
    // The account row sits below the fold in the list.
    await tester.scrollUntilVisible(
        find.widgetWithText(ListTile, 'Đăng xuất'), 200);
    await tester.ensureVisible(find.widgetWithText(ListTile, 'Đăng xuất'));
    await tester.pumpAndSettle();
    expect(find.widgetWithText(ListTile, 'Đăng xuất'), findsOneWidget);

    await tester.tap(find.widgetWithText(ListTile, 'Đăng xuất'));
    await tester.pumpAndSettle();
    expect(
        find.text('Bạn có chắc muốn đăng xuất khỏi VivuGo?'), findsOneWidget);

    await tester.tap(find.widgetWithText(TextButton, 'Đăng xuất'));
    await tester.pumpAndSettle();

    expect(auth.signOutCalls, 1);
    expect(find.widgetWithText(ListTile, 'Đăng xuất'), findsNothing);
  });
}
