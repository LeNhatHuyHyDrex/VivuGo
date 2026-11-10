import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:vivugo/core/providers.dart';
import 'package:vivugo/main.dart';

import 'support/fake_auth.dart';
import 'support/test_app.dart';

void main() {
  testWidgets('shell shows the four tabs and the AI planner button',
      (tester) async {
    SharedPreferences.setMockInitialValues({});
    final prefs = await SharedPreferences.getInstance();
    await tester.pumpWidget(ProviderScope(
      overrides: [
        sharedPrefsProvider.overrideWithValue(prefs),
        authGatewayProvider.overrideWithValue(FakeAuthGateway()),
        apiClientProvider.overrideWithValue(FakeBackend().client()),
      ],
      child: const VivuGoApp(),
    ));
    await tester.pump(const Duration(milliseconds: 300));

    for (final label in ['Trang chủ', 'Khám phá', 'Chuyến đi', 'Tài khoản']) {
      expect(find.text(label), findsWidgets);
    }
    expect(find.bySemanticsLabel('Lập kế hoạch với AI'), findsOneWidget);

    await tester.tap(find.text('Khám phá'));
    await tester.pump(const Duration(milliseconds: 300));
    expect(find.text('Khám phá'), findsWidgets);
  });
}
