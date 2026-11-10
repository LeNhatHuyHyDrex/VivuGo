import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:vivugo/core/widgets/v_map.dart';
import 'package:vivugo/features/explore/explore_logic.dart';
import 'package:vivugo/features/explore/explore_screen.dart';

import '../../support/test_app.dart';
import 'fixtures.dart';

Map<String, String> lastCatalog(FakeBackend b) => b.requests
    .lastWhere((r) => r.url.path.endsWith('/catalog/items'))
    .url
    .queryParameters;

/// Reading order (the wide layout puts two cards on one row).
bool before(WidgetTester t, String a, String b) {
  final pa = t.getTopLeft(find.text(a));
  final pb = t.getTopLeft(find.text(b));
  return pa.dy < pb.dy || (pa.dy == pb.dy && pa.dx < pb.dx);
}

void main() {
  FakeBackend backend({Object? items, Object? news}) => FakeBackend({
        'GET /catalog/items': items ??
            {
              'data': [
                catalogJson('near', 'Cầu Rồng', 'PLACE',
                    lat: 16.061, lng: 108.227, rating: 4.8),
                catalogJson('far', 'Bãi Xa', 'PLACE',
                    lat: 15.88, lng: 108.32, price: 900000, rating: 4.0),
                catalogJson('nocoord', 'Quán Ngon', 'RESTAURANT'),
              ]
            },
        'GET /news/featured': news ??
            {
              'data': {'content': []}
            },
      });

  testWidgets('lists catalog items and honest result count', (tester) async {
    await pumpScreen(tester, const ExploreScreen(), backend: backend());
    await tester.pumpAndSettle();
    expect(find.text('3 kết quả'), findsOneWidget);
    expect(find.text('Cầu Rồng'), findsOneWidget);
    await drain(tester);
  });

  testWidgets('category + city + initial query reach the API', (tester) async {
    final b = backend();
    await pumpScreen(
        tester,
        const ExploreScreen(
            initialType: 'restaurant', city: 'Hội An', query: 'cơm'),
        backend: b);
    await tester.pumpAndSettle();
    final q = b.requests
        .firstWhere((r) => r.url.path.endsWith('/catalog/items'))
        .url
        .queryParameters;
    expect(q['type'], 'RESTAURANT');
    expect(q['city'], 'Hoi An');
    expect(q['q'], 'cơm');
    await tester.tap(find.text('Địa điểm'));
    await tester.pumpAndSettle();
    expect(lastCatalog(b)['type'], 'PLACE');
    await drain(tester);
  });

  testWidgets('search is debounced', (tester) async {
    final b = backend();
    await pumpScreen(tester, const ExploreScreen(), backend: b);
    await tester.pumpAndSettle();
    final before =
        b.requests.where((r) => r.url.path.endsWith('/catalog/items')).length;
    await tester.enterText(find.byType(TextField), 'hội');
    await tester.pump(const Duration(milliseconds: 100));
    expect(
        b.requests.where((r) => r.url.path.endsWith('/catalog/items')).length,
        before);
    await tester.pump(const Duration(milliseconds: 500));
    await tester.pumpAndSettle();
    expect(lastCatalog(b)['q'], 'hội');
    await drain(tester);
  });

  testWidgets('empty state can reset filters', (tester) async {
    await pumpScreen(tester, const ExploreScreen(query: 'zzz'),
        backend: backend(items: {'data': []}));
    await tester.pumpAndSettle();
    expect(find.text('Không tìm thấy kết quả'), findsOneWidget);
    await tester.tap(find.text('Xóa bộ lọc'));
    await tester.pumpAndSettle();
    await drain(tester);
  });

  testWidgets('error state with retry', (tester) async {
    await pumpScreen(tester, const ExploreScreen(),
        backend: backend(items: const FakeError(500, 'Máy chủ lỗi')));
    await tester.pumpAndSettle();
    expect(find.text('Máy chủ lỗi'), findsOneWidget);
    expect(find.text('Thử lại'), findsOneWidget);
    await drain(tester);
  });

  testWidgets('filter sheet applies price sort', (tester) async {
    await pumpScreen(tester, const ExploreScreen(), backend: backend());
    await tester.pumpAndSettle();
    await tester.tap(find.byTooltip('Bộ lọc'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Giá thấp → cao'));
    await tester.tap(find.text('Áp dụng'));
    await tester.pumpAndSettle();
    expect(before(tester, 'Bãi Xa', 'Cầu Rồng'), isTrue,
        reason: 'cheapest first, items without price last');
    await drain(tester);
  });

  testWidgets('Gần tôi: location failure shows an honest message',
      (tester) async {
    await pumpScreen(
      tester,
      ProviderScope(
        overrides: [
          locationFetcherProvider.overrideWithValue(() async =>
              throw const LocationFailure('Bạn chưa cấp quyền vị trí'))
        ],
        child: const ExploreScreen(),
      ),
      backend: backend(),
    );
    await tester.pumpAndSettle();
    await tester.tap(find.text('Gần tôi'));
    await tester.pumpAndSettle();
    expect(find.text('Bạn chưa cấp quyền vị trí'), findsOneWidget);
    await drain(tester);
  });

  testWidgets('Gần tôi sorts by distance from the fix', (tester) async {
    await pumpScreen(
      tester,
      ProviderScope(
        overrides: [
          locationFetcherProvider
              .overrideWithValue(() async => const LatLng(15.88, 108.32))
        ],
        child: const ExploreScreen(),
      ),
      backend: backend(),
    );
    await tester.pumpAndSettle();
    await tester.tap(find.text('Gần tôi'));
    await tester.pumpAndSettle();
    expect(find.textContaining('gần bạn nhất'), findsOneWidget);
    expect(before(tester, 'Bãi Xa', 'Cầu Rồng'), isTrue);
    await drain(tester);
  });

  testWidgets('map layout shows a VMap', (tester) async {
    await pumpScreen(tester, const ExploreScreen(), backend: backend());
    await tester.pumpAndSettle();
    await tester.tap(find.byTooltip('Bản đồ'));
    await tester.pump(const Duration(milliseconds: 300));
    expect(find.byType(VMap), findsOneWidget);
    await drain(tester);
  });

  test('helpers', () {
    expect(parseCatalogType('stay'), isNotNull);
    expect(normalizeCity('Đà Nẵng'), 'Da Nang');
    expect(normalizeCity(' '), isNull);
    expect(formatDistance(450), '450 m');
    expect(formatDistance(2500), '2,5 km');
  });

  testWidgets('no overflow at 360px wide, dark mode', (tester) async {
    tester.view.physicalSize = const Size(360, 740);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    await pumpScreen(tester, const ExploreScreen(),
        backend: backend(), themeMode: ThemeMode.dark);
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
    await drain(tester);
  });

  testWidgets('scrolling to the end loads the next page (offset + hasMore)',
      (tester) async {
    final b = FakeBackend({
      'GET /catalog/items': (req) {
        final offset =
            int.tryParse(req.url.queryParameters['offset'] ?? '0') ?? 0;
        if (offset == 0) {
          return {
            'data': [
              for (var i = 0; i < 6; i++) catalogJson('p$i', 'Nơi $i', 'PLACE')
            ],
            'meta': {
              'count': 6,
              'limit': 6,
              'total': 8,
              'offset': 0,
              'hasMore': true
            },
          };
        }
        return {
          'data': [
            for (var i = 6; i < 8; i++) catalogJson('p$i', 'Nơi $i', 'PLACE')
          ],
          'meta': {
            'count': 2,
            'limit': 6,
            'total': 8,
            'offset': 6,
            'hasMore': false
          },
        };
      },
      'GET /news/featured': {
        'data': {'content': []}
      },
    });
    await pumpScreen(tester, const ExploreScreen(), backend: b);
    await tester.pumpAndSettle();
    expect(find.text('6+ kết quả'), findsOneWidget);
    await tester.drag(
        find.byWidgetPredicate(
            (w) => w is ListView && w.scrollDirection == Axis.vertical),
        const Offset(0, -2000));
    await tester.pumpAndSettle();
    final offsets = b.requests
        .where((r) => r.url.path.endsWith('/catalog/items'))
        .map((r) => r.url.queryParameters['offset'])
        .toList();
    expect(offsets, contains('6'));
    expect(find.text('8 kết quả'), findsOneWidget);
    await drain(tester);
  });
}
