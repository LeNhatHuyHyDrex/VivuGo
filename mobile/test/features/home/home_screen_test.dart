import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:vivugo/features/home/home_screen.dart';

import '../../support/test_app.dart';
import '../explore/fixtures.dart';

void main() {
  FakeBackend backend({Object? items, Object? feedback, Object? settings}) =>
      FakeBackend({
        'GET /catalog/items': items ??
            (req) => req.url.queryParameters['type'] == 'PLACE'
                ? {
                    'data': [
                      catalogJson('cau-rong', 'Cầu Rồng', 'PLACE',
                          lat: 16.06, lng: 108.22)
                    ]
                  }
                : {'data': []},
        'GET /feedback': feedback ??
            {
              'data': {
                'data': [
                  {
                    'id': 'f1',
                    'rating': 5,
                    'body': 'Ứng dụng tuyệt vời',
                    'author': {'displayName': 'Huy', 'avatarUrl': null}
                  }
                ]
              }
            },
        'GET /settings/website': settings ?? {'data': {}},
      });

  testWidgets('hero headline, no fake stats, real carousel + testimonial',
      (tester) async {
    await pumpScreen(tester, const HomeScreen(), backend: backend());
    await settle(tester);
    expect(find.textContaining('KHÁM PHÁ ĐIỂM ĐẾN TUYỆT VỜI'), findsOneWidget);
    expect(find.textContaining('150K'), findsNothing);
    expect(find.text('Lập kế hoạch AI'), findsOneWidget);
    expect(find.text('Cầu Rồng', skipOffstage: false), findsWidgets);
    expect(
        find.text('Khách hàng nói gì?', skipOffstage: false), findsOneWidget);
    expect(find.textContaining('Ứng dụng tuyệt vời', skipOffstage: false),
        findsOneWidget);
    await drain(tester);
  });

  testWidgets('hides testimonials when none and shows retry on catalog error',
      (tester) async {
    await pumpScreen(tester, const HomeScreen(),
        backend: backend(items: const FakeError(500, 'Lỗi'), feedback: {
          'data': {'data': []}
        }));
    await settle(tester);
    expect(find.text('Khách hàng nói gì?', skipOffstage: false), findsNothing);
    expect(find.text('Thử lại', skipOffstage: false), findsWidgets);
    await drain(tester);
  });

  testWidgets('empty catalog hides carousels', (tester) async {
    await pumpScreen(tester, const HomeScreen(),
        backend: backend(items: {'data': []}));
    await settle(tester);
    expect(find.text('Điểm đến nổi bật', skipOffstage: false), findsNothing);
    await drain(tester);
  });

  testWidgets('search sheet submits to the planner route', (tester) async {
    tester.view.physicalSize = const Size(400, 1000);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    await pumpScreen(tester, const HomeScreen(), backend: backend());
    await settle(tester);
    await tester.tap(find.text('Tìm kiếm'));
    await settle(tester);
    await tester.tap(find.descendant(
        of: find.byType(BottomSheet), matching: find.text('Đà Nẵng')));
    await tester.tap(find.textContaining('Tiêu chuẩn'));
    await tester.pump();
    await tester.tap(find.text('Lập kế hoạch AI').last);
    await settle(tester);
    expect(find.textContaining('route:/planner?'), findsOneWidget);
    final text =
        tester.widget<Text>(find.textContaining('route:/planner?')).data!;
    final uri = Uri.parse(text.substring('route:'.length));
    expect(uri.queryParameters,
        {'destination': 'Đà Nẵng', 'budget': '10000000', 'guests': '2'});
    await drain(tester);
  });

  testWidgets('announcement shows only when enabled', (tester) async {
    await pumpScreen(tester, const HomeScreen(),
        backend: backend(settings: {
          'data': {
            'announcement': {
              'enabled': true,
              'text': 'Giảm giá mùa hè',
              'linkUrl': '',
              'linkLabel': '',
              'tone': 'promo'
            }
          }
        }));
    await settle(tester);
    expect(find.text('Giảm giá mùa hè'), findsOneWidget);
    await drain(tester);
  });

  testWidgets('no overflow at 360px wide, dark mode', (tester) async {
    tester.view.physicalSize = const Size(360, 740);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    await pumpScreen(tester, const HomeScreen(),
        backend: backend(), themeMode: ThemeMode.dark);
    await settle(tester);
    expect(tester.takeException(), isNull);
    await drain(tester);
  });
}
