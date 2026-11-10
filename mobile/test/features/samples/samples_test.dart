import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:vivugo/features/samples/samples_screen.dart';

import '../../support/test_app.dart';

Map<String, dynamic> trip(String id, String title, String city, int days) => {
      'id': id,
      'ownerId': 'o',
      'title': title,
      'destination': city,
      'status': 'PLANNED',
      'visibility': 'PUBLIC',
      'moderation': 'APPROVED',
      'days': [
        for (var d = 0; d < days; d++)
          {'date': '2026-10-${10 + d}', 'title': 'Ngày ${d + 1}'}
      ],
      'items': [
        {
          'id': '$id-1',
          'kind': 'PLACE',
          'title': 'Điểm $id',
          'date': '2026-10-10',
          'estimatedCostMinor': 500000
        },
      ],
    };

void main() {
  testWidgets('samples list filters by city and shows empty-filter state',
      (tester) async {
    tester.view.physicalSize = const Size(360 * 3, 800 * 3);
    tester.view.devicePixelRatio = 3;
    addTearDown(tester.view.reset);
    final backend = FakeBackend({
      'GET /sample-trips': {
        'data': {
          'data': [
            trip('a', 'Đà Nẵng 2N', 'Đà Nẵng', 2),
            trip('b', 'Huế 4N', 'Huế', 4)
          ],
          'curated': false,
        },
      },
    });
    await pumpScreen(tester, const SamplesScreen(), backend: backend);
    await tester.pump(const Duration(milliseconds: 600));
    expect(find.text('Đà Nẵng 2N'), findsOneWidget);
    expect(find.text('Huế 4N'), findsOneWidget);

    await tester.tap(find.text('Huế').first);
    await tester.pump(const Duration(milliseconds: 300));
    expect(find.text('Đà Nẵng 2N'), findsNothing);
    expect(find.text('Huế 4N'), findsOneWidget);

    await tester.tap(find.text('1–2 ngày'));
    await tester.pump(const Duration(milliseconds: 300));
    expect(find.text('Không có lịch trình phù hợp'), findsOneWidget);
  });

  testWidgets('samples empty state', (tester) async {
    await pumpScreen(tester, const SamplesScreen(),
        backend: FakeBackend({
          'GET /sample-trips': {
            'data': {'data': [], 'curated': false}
          }
        }));
    await tester.pump(const Duration(milliseconds: 600));
    expect(find.text('Chưa có lịch trình mẫu'), findsOneWidget);
  });
}
