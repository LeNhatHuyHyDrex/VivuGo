import 'dart:convert';
import 'dart:math';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:vivugo/core/analytics/interaction_logger.dart';
import 'package:vivugo/data/catalog.dart';
import 'package:vivugo/features/profile/survey_screen.dart';

import '../../support/test_app.dart';
import '../explore/fixtures.dart';

void _phone(WidgetTester tester) {
  tester.view.physicalSize = const Size(360 * 3, 800 * 3);
  tester.view.devicePixelRatio = 3;
  addTearDown(tester.view.reset);
}

List<Object?> _items() => [
      for (var i = 0; i < 14; i++) catalogJson('p$i', 'Địa điểm $i', 'PLACE'),
      for (var i = 0; i < 10; i++) catalogJson('r$i', 'Quán $i', 'RESTAURANT'),
      for (var i = 0; i < 2; i++)
        catalogJson('a$i', 'Khách sạn $i', 'ACCOMMODATION'),
    ];

void main() {
  test('buildSurveyDeck mixes categories and tops up when lodging is scarce',
      () {
    final all = _items()
        .map((j) => CatalogItem.tryParse(j as Map<String, dynamic>)!)
        .toList();
    final deck = buildSurveyDeck(all, Random(1));
    expect(deck, hasLength(24));
    expect(deck.map((i) => i.id).toSet(), hasLength(24));
    expect(
        deck.where((i) => i.type == CatalogType.accommodation), hasLength(2));
    expect(deck.where((i) => i.type == CatalogType.place).length,
        greaterThanOrEqualTo(12));
  });

  testWidgets('saves preferences, then 3 answers queue 3 survey events',
      (tester) async {
    _phone(tester);
    final backend = FakeBackend({
      'GET /me/preferences': {
        'data': {'travelStyles': [], 'dietary': [], 'preferredTransport': []}
      },
      'PATCH /me/preferences': {
        'data': {
          'travelStyles': ['BEACH']
        }
      },
      'GET /catalog/items': {'data': _items()},
      'POST /interactions': {
        'data': {'accepted': 3, 'dropped': 0}
      },
    });
    await pumpScreen(tester, const SurveyScreen(),
        backend: backend, signedIn: true);
    await tester.pumpAndSettle();

    expect(find.textContaining('VivuGo dùng câu trả lời'), findsOneWidget);
    await tester.tap(find.text('Biển & nắng'));
    await tester.ensureVisible(find.text('Vừa phải'));
    await tester.pump();
    await tester.tap(find.text('Vừa phải'));
    await tester.pump();
    await tester.tap(find.text('Lưu và tiếp tục'));
    await tester.pumpAndSettle();

    final patch = backend.requests.lastWhere((r) => r.method == 'PATCH').body;
    expect(patch, contains('"travel_styles":["BEACH"]'));
    expect(patch, contains('"budget_level":"MID"'));

    expect(find.text('1 / 24'), findsOneWidget);
    await tester.tap(find.text('Quan tâm'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Không quan tâm'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Bỏ qua')); // skip logs nothing
    await tester.pumpAndSettle();
    await tester.tap(find.text('Quan tâm'));
    await tester.pumpAndSettle();
    expect(find.text('5 / 24'), findsOneWidget);

    final logger =
        ProviderScope.containerOf(tester.element(find.byType(SurveyScreen)))
            .read(interactionLoggerProvider);
    final events = logger.pending;
    expect(events.map((e) => e['event']),
        ['survey_like', 'survey_dislike', 'survey_like']);
    expect(events.every((e) => e['surface'] == 'survey'), isTrue);

    await tester.runAsync(logger.flush);
    final post =
        backend.requests.lastWhere((r) => r.url.path.endsWith('/interactions'));
    expect(((jsonDecode(post.body) as Map)['events'] as List), hasLength(3));
  });
}
