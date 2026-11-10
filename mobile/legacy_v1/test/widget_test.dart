import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:vivugo/main.dart';
import 'package:vivugo/session.dart';

import 'support/fake_auth.dart';

void main() {
  testWidgets('VivuGo app renders', (tester) async {
    await tester
        .pumpWidget(const VivuGoApp(home: Scaffold(body: Text('VivuGo'))));
    expect(find.text('VivuGo'), findsOneWidget);
  });

  testWidgets('AppShell keeps its navigation destinations with a session',
      (tester) async {
    final auth = FakeAuthGateway();
    final apiClient = sessionApiClient();
    final session = SessionController(auth: auth, api: apiClient)..start();
    auth.emit(null);

    await tester.pumpWidget(
      VivuGoApp(home: AppShell(session: session, apiClient: apiClient)),
    );
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 20));

    expect(find.text('Trang chủ'), findsOneWidget);
    expect(find.text('Khám phá'), findsOneWidget);
    expect(find.text('AI Planner'), findsOneWidget);
    expect(find.text('Chuyến đi'), findsOneWidget);
    expect(find.text('Hồ sơ'), findsOneWidget);

    await tester.tap(find.text('AI Planner'));
    await tester.pumpAndSettle();
    expect(find.text('Điểm đến'), findsOneWidget);
    expect(find.text('Ngân sách dự kiến'), findsOneWidget);
    expect(find.text('Văn hoá'), findsOneWidget);

    session.dispose();
    await auth.dispose();
  });
}
