import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:vivugo/features/news/news_compose_screen.dart';
import 'package:vivugo/features/news/news_detail_screen.dart';
import 'package:vivugo/features/news/news_screen.dart';

import '../../support/test_app.dart';

Map<String, dynamic> post(int id, String title,
        {bool featured = false,
        String type = 'EDITORIAL',
        String content = 'Đoạn một.\n\nĐoạn hai.'}) =>
    {
      'id': id,
      'title': title,
      'excerpt': 'Tóm tắt $title',
      'content': content,
      'image': null,
      'category': 'Điểm đến',
      'readTime': '3 phút đọc',
      'isFeatured': featured,
      'author': {'type': type, 'name': 'VivuGo', 'avatarUrl': null},
      'viewCount': 4,
      'likeCount': 2,
      'liked': false,
      'status': 'PUBLISHED',
      'listing': {
        'kind': 'ACCOMMODATION',
        'id': 'a',
        'slug': 'khach-san-x',
        'name': 'Khách sạn X',
        'city': 'Huế'
      },
      'attachedTrips': [
        {
          'id': 't1',
          'title': 'Chuyến Huế',
          'destinationSummary': 'Huế',
          'ownerName': 'An',
          'likeCount': 1,
          'useCount': 0
        },
      ],
      'publishedAt': '2026-10-01T00:00:00.000Z',
      'createdAt': '2026-10-01T00:00:00.000Z',
    };

Map<String, dynamic> page(List<Map<String, dynamic>> items) => {
      'data': {
        'content': items,
        'page': {
          'size': 12,
          'number': 0,
          'totalElements': items.length,
          'totalPages': 1
        },
      },
    };

void main() {
  testWidgets('news list shows featured + feed and tabs filter',
      (tester) async {
    tester.view.physicalSize = const Size(360 * 3, 800 * 3);
    tester.view.devicePixelRatio = 3;
    addTearDown(tester.view.reset);
    final backend = FakeBackend({
      'GET /news':
          page([post(1, 'Bài thường'), post(2, 'Bài nổi bật', featured: true)]),
      'GET /news/featured': page([post(2, 'Bài nổi bật', featured: true)]),
    });
    await pumpScreen(tester, const NewsScreen(), backend: backend);
    await tester.pump(const Duration(milliseconds: 600));
    expect(find.text('Bài thường'), findsOneWidget);
    expect(find.text('Bài nổi bật'),
        findsOneWidget); // only in carousel, not duplicated in the list
    expect(find.text('Viết bài'), findsOneWidget);

    await tester.ensureVisible(find.text('Từ cộng đồng'));
    await tester.pump();
    await tester.tap(find.text('Từ cộng đồng'));
    await tester.pump(const Duration(milliseconds: 600));
    expect(
        backend.requests
            .any((r) => r.url.queryParameters['authorType'] == 'USER'),
        isTrue);
    expect(tester.takeException(), isNull);
  });

  testWidgets('news list empty state', (tester) async {
    await pumpScreen(tester, const NewsScreen(),
        backend: FakeBackend({'GET /news': page([])}));
    await tester.pump(const Duration(milliseconds: 600));
    expect(find.text('Chưa có bài viết nào'), findsOneWidget);
  });

  testWidgets('news detail renders paragraphs, listing CTA and attached trip',
      (tester) async {
    final backend = FakeBackend({
      'GET /news/7': {'data': post(7, 'Chi tiết Huế')},
      'POST /news/7/view': {
        'data': {'viewCount': 5, 'counted': true}
      },
    });
    await pumpScreen(tester, const NewsDetailScreen(id: '7'), backend: backend);
    await tester.pump(const Duration(milliseconds: 600));
    expect(find.text('Chi tiết Huế'), findsWidgets);
    expect(find.text('Đoạn một.'), findsOneWidget);
    await tester.scrollUntilVisible(find.text('Khách sạn X'), 300,
        scrollable: find.byType(Scrollable).first);
    expect(find.text('Khách sạn X'), findsOneWidget);
    expect(find.text('Chuyến Huế'), findsOneWidget);
    expect(backend.calls, contains('POST /news/7/view'));
  });

  testWidgets('news detail not found shows error', (tester) async {
    final backend = FakeBackend(
        {'GET /news/9': const FakeError(404, 'Không tìm thấy tin tức.')});
    await pumpScreen(tester, const NewsDetailScreen(id: '9'), backend: backend);
    await tester.pump(const Duration(milliseconds: 300));
    expect(find.text('Không tìm thấy tin tức.'), findsOneWidget);
  });

  testWidgets('compose requires sign-in', (tester) async {
    await pumpScreen(tester, const NewsComposeScreen());
    expect(find.text('Bạn chưa đăng nhập'), findsOneWidget);
  });

  testWidgets('compose validates then submits', (tester) async {
    tester.view.physicalSize = const Size(360 * 3, 800 * 3);
    tester.view.devicePixelRatio = 3;
    addTearDown(tester.view.reset);
    final backend = FakeBackend({
      'POST /news': {'data': post(10, 'Bài mới')}
    });
    await pumpScreen(tester, const NewsComposeScreen(),
        backend: backend, signedIn: true);
    await tester.pump(const Duration(milliseconds: 300));

    await tester.tap(find.text('Gửi bài'));
    await tester.pump();
    expect(find.text('Tiêu đề cần tối thiểu 5 ký tự.'), findsOneWidget);
    expect(find.text('Nội dung cần tối thiểu 50 ký tự.'), findsOneWidget);
    expect(backend.calls, isNot(contains('POST /news')));

    await tester.enterText(
        find.widgetWithText(TextFormField, 'Tiêu đề'), 'Ba ngày ở Huế');
    await tester.enterText(find.widgetWithText(TextFormField, 'Nội dung'),
        'Huế là một thành phố rất đẹp để đi chơi vào mùa thu, nhiều món ngon và di tích.');
    await tester.tap(find.text('Gửi bài'));
    await tester.pump(const Duration(milliseconds: 400));
    expect(backend.calls, contains('POST /news'));
  });
}
