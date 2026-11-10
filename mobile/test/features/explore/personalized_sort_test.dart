import 'package:flutter_test/flutter_test.dart';
import 'package:vivugo/features/explore/explore_screen.dart';
import 'package:vivugo/features/stays/stays_screen.dart';
import '../../support/test_app.dart';
import 'fixtures.dart';

void main() {
  for (final stay in [false, true]) {
    testWidgets('${stay ? 'Stays' : 'Explore'} requests personalized sorting',
        (tester) async {
      final backend = FakeBackend({
        'GET /catalog/items': {
          'data': [
            catalogJson('one', 'Điểm đến', stay ? 'ACCOMMODATION' : 'PLACE')
          ]
        }
      });
      await pumpScreen(
          tester, stay ? const StaysScreen() : const ExploreScreen(),
          backend: backend);
      await tester.pumpAndSettle();
      if (stay) {
        await tester.tap(find.text('Phù hợp nhất'));
      } else {
        await tester.tap(find.byTooltip('Bộ lọc'));
      }
      await tester.pumpAndSettle();
      await tester.tap(find.text('Phù hợp với bạn').last);
      await tester.pumpAndSettle();
      if (!stay) {
        await tester.tap(find.text('Áp dụng'));
        await tester.pumpAndSettle();
      }
      expect(
          backend.requests
              .where((r) => r.url.path.endsWith('/catalog/items'))
              .last
              .url
              .queryParameters['sort'],
          'for_you');
      await drain(tester);
    });
  }
}
