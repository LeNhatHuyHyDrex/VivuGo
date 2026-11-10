import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:vivugo/features/home/for_you_section.dart';
import '../explore/fixtures.dart';
import '../../support/test_app.dart';

void main() {
  testWidgets('weather switch works without a Scaffold ancestor',
      (tester) async {
    final backend = FakeBackend({
      'GET /recommendations': {'data': [], 'meta': <String, Object?>{}}
    });
    await pumpScreen(tester, const ForYouSection(), backend: backend);
    await settle(tester);
    await tester.ensureVisible(find.byType(Switch));
    await tester.tap(find.byType(Switch));
    await settle(tester);
    expect(
        backend.requests
            .where((r) => r.url.path.endsWith('/recommendations'))
            .last
            .url
            .queryParameters['weather'],
        'rain');
    expect(tester.takeException(), isNull);
    await tester.pumpWidget(const SizedBox.shrink());
  });

  Map<String, Object?> item() => {
        ...catalogJson('beach', 'Bãi biển', 'PLACE'),
        'personalization': {
          'matchPercent': 88,
          'reasons': [
            'Hợp sở thích',
            {'code': 'x', 'label': 'Đánh giá cao'}
          ],
          'modelVersion': 'v1'
        }
      };
  testWidgets('shows personalized recommendations and logs dismissal',
      (tester) async {
    final backend = FakeBackend({
      'GET /recommendations': {
        'data': [item()],
        'meta': {'personalized': true, 'requestId': 'r1', 'modelVersion': 'v1'}
      },
      'POST /interactions': {'data': {}}
    });
    await pumpScreen(tester,
        const Scaffold(body: SingleChildScrollView(child: ForYouSection())),
        backend: backend, signedIn: true);
    await settle(tester);
    expect(find.text('Dựa trên sở thích và hoạt động của bạn'), findsOneWidget);
    expect(find.text('Phù hợp 88%'), findsOneWidget);
    expect(find.text('Hợp sở thích'), findsOneWidget);
    await tester.tap(find.byTooltip('Không quan tâm'));
    await tester.pump();
    expect(find.text('Bãi biển'), findsNothing);
    expect(find.text('Đã ẩn — VivuGo sẽ gợi ý khác'), findsOneWidget);
    await tester.pump(const Duration(seconds: 6));
    expect(
        backend.requests
            .where((r) => r.url.path.endsWith('/interactions'))
            .any((r) => r.body.contains('dismiss') && r.body.contains('r1')),
        isTrue);
    await tester.pumpWidget(const SizedBox.shrink());
  });
  testWidgets('shows survey prompt for non-personalized recommendations',
      (tester) async {
    final backend = FakeBackend({
      'GET /recommendations': {
        'data': [item()],
        'meta': {'personalized': false}
      }
    });
    await pumpScreen(tester,
        const Scaffold(body: SingleChildScrollView(child: ForYouSection())),
        backend: backend);
    await settle(tester);
    expect(find.text('Gợi ý nổi bật · Làm khảo sát để cá nhân hoá'),
        findsOneWidget);
    await tester.pumpWidget(const SizedBox.shrink());
  });

  testWidgets('recommendation card fits narrow dark screen with larger text',
      (tester) async {
    tester.view.physicalSize = const Size(360, 740);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    final longItem = item();
    longItem['name'] = 'Một địa điểm có tên rất dài để kiểm tra bố cục';
    longItem['personalization'] = {
      'matchPercent': 88,
      'reasons': [
        'Một lý do rất dài cần được giới hạn trên một dòng',
        'Một lý do dài khác cũng cần được giới hạn trên một dòng',
      ],
    };
    final backend = FakeBackend({
      'GET /recommendations': {
        'data': [longItem],
        'meta': {'personalized': true}
      },
    });
    await pumpScreen(
      tester,
      Builder(
          builder: (context) => MediaQuery(
                data: MediaQuery.of(context)
                    .copyWith(textScaler: const TextScaler.linear(1.3)),
                child: const Scaffold(
                    body: SingleChildScrollView(child: ForYouSection())),
              )),
      backend: backend,
      themeMode: ThemeMode.dark,
    );
    await settle(tester);
    expect(find.text('Phù hợp 88%'), findsOneWidget);
    expect(tester.takeException(), isNull);
    await tester.pumpWidget(const SizedBox.shrink());
  });
}
