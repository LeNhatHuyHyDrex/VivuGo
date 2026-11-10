import 'package:flutter_test/flutter_test.dart';
import 'package:vivugo/features/profile/my_reviews_screen.dart';

import '../../support/test_app.dart';

void main() {
  testWidgets('my reviews lists targets with status chips', (tester) async {
    await pumpScreen(
      tester,
      const MyReviewsScreen(),
      backend: FakeBackend({
        'GET /reviews/me': {
          'data': [
            {
              'id': 'r1',
              'rating': 4,
              'title': 'Đáng đến',
              'body': 'Cảnh đẹp',
              'status': 'PENDING',
              'createdAt': '2026-10-01T00:00:00.000Z',
              'target': {
                'type': 'PLACE',
                'id': 'p1',
                'name': 'Cầu Rồng',
                'slug': 'cau-rong'
              },
            },
            {
              'id': 'r2',
              'rating': 5,
              'status': 'PUBLISHED',
              'createdAt': '2026-10-02T00:00:00.000Z',
              'target': null,
            },
          ],
        },
      }),
      signedIn: true,
    );
    await tester.pumpAndSettle();
    expect(find.text('Cầu Rồng'), findsOneWidget);
    expect(find.text('Đang chờ duyệt'), findsOneWidget);
    expect(find.text('Đã đăng'), findsOneWidget);
    expect(find.text('Mục đã bị gỡ'), findsOneWidget);
  });

  testWidgets('my reviews: empty state', (tester) async {
    await pumpScreen(tester, const MyReviewsScreen(),
        backend: FakeBackend({
          'GET /reviews/me': {'data': []}
        }),
        signedIn: true);
    await tester.pumpAndSettle();
    expect(find.text('Bạn chưa viết đánh giá nào'), findsOneWidget);
  });

  testWidgets('my reviews: error offers retry', (tester) async {
    await pumpScreen(tester, const MyReviewsScreen(),
        backend: FakeBackend(
            {'GET /reviews/me': const FakeError(500, 'Máy chủ lỗi')}),
        signedIn: true);
    await tester.pumpAndSettle();
    expect(find.text('Máy chủ lỗi'), findsOneWidget);
    expect(find.text('Thử lại'), findsOneWidget);
  });

  testWidgets('my reviews: signed out asks to sign in', (tester) async {
    await pumpScreen(tester, const MyReviewsScreen());
    await tester.pumpAndSettle();
    expect(find.text('Bạn chưa đăng nhập'), findsOneWidget);
  });
}
