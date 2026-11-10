import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:vivugo/core/widgets/widgets.dart';
import 'package:vivugo/data/catalog.dart';
import 'package:vivugo/features/auth/auth_screen.dart';
import 'package:vivugo/features/detail/widgets/reservation_sheet.dart';
import 'package:vivugo/features/planner/planner_screen.dart';

import '../../support/test_app.dart';
import '../explore/fixtures.dart';

void _phone(WidgetTester tester) {
  tester.view.physicalSize = const Size(360 * 3, 800 * 3);
  tester.view.devicePixelRatio = 3;
  addTearDown(tester.view.reset);
}

final _authRoute = GoRoute(
  path: '/auth',
  builder: (_, s) => AuthScreen(from: s.uri.queryParameters['from']),
);

void main() {
  testWidgets('auth pushed over a screen pops true and keeps that screen',
      (tester) async {
    _phone(tester);
    bool? result;
    await pumpScreen(
      tester,
      Builder(
        builder: (context) => Scaffold(
          body: Column(children: [
            const Text('man-hinh-goc'),
            TextButton(
              onPressed: () async => result =
                  await context.push<bool>('/auth?from=%2Fbooking%2Fx'),
              child: const Text('mo-dang-nhap'),
            ),
          ]),
        ),
      ),
      extraRoutes: [_authRoute],
    );
    await tester.tap(find.text('mo-dang-nhap'));
    await tester.pumpAndSettle();
    await tester.tap(find.widgetWithText(VButton, 'Tiếp tục với Google'));
    await tester.pumpAndSettle();
    expect(result, isTrue);
    expect(find.text('man-hinh-goc'), findsOneWidget);
    expect(find.byType(AuthScreen), findsNothing);
  });

  testWidgets('auth back button pops false', (tester) async {
    _phone(tester);
    bool? result;
    await pumpScreen(
      tester,
      Builder(
        builder: (context) => Scaffold(
          body: TextButton(
            onPressed: () async => result = await context.push<bool>('/auth'),
            child: const Text('mo-dang-nhap'),
          ),
        ),
      ),
      extraRoutes: [_authRoute],
    );
    await tester.tap(find.text('mo-dang-nhap'));
    await tester.pumpAndSettle();
    await tester.tap(find.byIcon(Icons.arrow_back_rounded).first);
    await tester.pumpAndSettle();
    expect(result, isFalse);
  });

  testWidgets('auth without a back stack falls back to go(from)',
      (tester) async {
    _phone(tester);
    await pumpScreen(tester, const AuthScreen(from: '/booking/abc'));
    await tester.tap(find.widgetWithText(VButton, 'Tiếp tục với Google'));
    await tester.pumpAndSettle();
    expect(find.text('route:/booking/abc'), findsOneWidget);
  });

  testWidgets('auth fallback rejects external from and goes home',
      (tester) async {
    _phone(tester);
    await pumpScreen(tester, const AuthScreen(from: 'https://evil.example'));
    await tester.tap(find.widgetWithText(VButton, 'Tiếp tục với Google'));
    await tester.pumpAndSettle();
    expect(find.text('route:/home'), findsOneWidget);
  });

  testWidgets('planner sign-in keeps the destination/budget/guests query',
      (tester) async {
    _phone(tester);
    await pumpScreen(
      tester,
      Builder(
        builder: (context) => Scaffold(
          body: TextButton(
            onPressed: () => context
                .push('/planner?destination=Da%20Nang&budget=5000000&guests=3'),
            child: const Text('mo-planner'),
          ),
        ),
      ),
      extraRoutes: [
        GoRoute(
          path: '/planner',
          builder: (_, s) => PlannerScreen(
            destination: s.uri.queryParameters['destination'],
            budget: int.tryParse(s.uri.queryParameters['budget'] ?? ''),
            guests: int.tryParse(s.uri.queryParameters['guests'] ?? ''),
          ),
        ),
      ],
    );
    await tester.tap(find.text('mo-planner'));
    await tester.pumpAndSettle();
    await tester.tap(find.widgetWithText(VButton, 'Đăng nhập'));
    await tester.pumpAndSettle();
    final shown = tester.widget<Text>(find.textContaining('route:/auth')).data!;
    expect(
        shown,
        contains(
            'from=%2Fplanner%3Fdestination%3DDa%2520Nang%26budget%3D5000000%26guests%3D3'));
  });

  testWidgets('reservation CTA signs in first, then opens the sheet',
      (tester) async {
    _phone(tester);
    final item =
        CatalogItem.tryParse(catalogJson('quan-an', 'Quán ăn', 'RESTAURANT'))!;
    await pumpScreen(
      tester,
      Builder(
        builder: (context) => Scaffold(
          body: TextButton(
              onPressed: () => showReservationSheet(context, item),
              child: const Text('dat-ban')),
        ),
      ),
      backend: FakeBackend({
        'GET /restaurants/quan-an/availability': {
          'data': {'slots': []}
        },
      }),
      extraRoutes: [_authRoute],
    );
    await tester.tap(find.text('dat-ban'));
    await tester.pumpAndSettle();
    expect(find.byType(ReservationSheet), findsNothing);
    expect(find.byType(AuthScreen), findsOneWidget);

    await tester.tap(find.widgetWithText(VButton, 'Tiếp tục với Google'));
    await tester.pumpAndSettle();
    expect(find.byType(AuthScreen), findsNothing);
    expect(find.byType(ReservationSheet), findsOneWidget);
  });
}
