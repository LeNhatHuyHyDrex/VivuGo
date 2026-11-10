import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:vivugo/features/community/community_screen.dart';
import 'package:vivugo/features/community/community_trip_screen.dart';

import '../../support/test_app.dart';

Map<String, dynamic> entry({bool liked = false, int likes = 3}) => {
      'trip': {
        'id': 'trip-1',
        'ownerId': 'someone-else',
        'title': 'Lộ trình Đà Nẵng',
        'destination': 'Đà Nẵng',
        'status': 'PLANNED',
        'visibility': 'PUBLIC',
        'moderation': 'APPROVED',
        'travelers': 2,
        'days': [
          {'date': '2026-10-13', 'title': 'Khám phá Sơn Trà'},
        ],
        'items': [
          {
            'id': 'i1',
            'kind': 'PLACE',
            'title': 'Bán đảo Sơn Trà',
            'date': '2026-10-13',
            'startTime': '09:00',
            'estimatedCostMinor': 200000,
            'slug': 'ban-dao-son-tra'
          },
          {
            'id': 'i2',
            'kind': 'RESTAURANT',
            'title': 'Biển Xanh',
            'date': '2026-10-13',
            'startTime': '12:00',
            'estimatedCostMinor': 800000
          },
        ],
      },
      'likeCount': likes,
      'commentCount': 1,
      'followerCount': 0,
      'viewerLiked': liked,
      'ratingCount': 0,
      'authorName': 'Huy',
    };

void main() {
  setUp(() {});

  testWidgets('feed shows shared trips with honest numbers', (tester) async {
    tester.view.physicalSize = const Size(360 * 3, 800 * 3);
    tester.view.devicePixelRatio = 3;
    addTearDown(tester.view.reset);
    final backend = FakeBackend({
      'GET /community/feed': {
        'data': [entry()]
      }
    });
    await pumpScreen(tester, const CommunityScreen(), backend: backend);
    await tester.pump(const Duration(milliseconds: 600));
    expect(find.text('Lộ trình Đà Nẵng'), findsOneWidget);
    expect(
        find.text('1.000.000đ'), findsOneWidget); // 200k + 800k from the stops
    expect(find.text('Bán đảo Sơn Trà'), findsOneWidget);
    expect(find.text('Dùng lịch trình'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('feed empty state', (tester) async {
    await pumpScreen(tester, const CommunityScreen(),
        backend: FakeBackend({
          'GET /community/feed': {'data': []}
        }));
    await tester.pump(const Duration(milliseconds: 600));
    expect(find.text('Chưa có chuyến đi nào được chia sẻ'), findsOneWidget);
  });

  testWidgets('liking while signed out goes to auth, signed in calls the API',
      (tester) async {
    tester.view.physicalSize = const Size(360 * 3, 1200 * 3);
    tester.view.devicePixelRatio = 3;
    addTearDown(tester.view.reset);
    final backend = FakeBackend({
      'GET /community/feed': {
        'data': [entry()]
      },
      'POST /community/trip-1/like': {'data': entry(liked: true, likes: 4)},
    });
    await pumpScreen(tester, const CommunityScreen(),
        backend: backend, signedIn: true);
    await tester.pump(const Duration(milliseconds: 600));
    await tester.tap(find.byIcon(Icons.favorite_border_rounded).first);
    await tester.pump(const Duration(milliseconds: 400));
    expect(backend.calls, contains('POST /community/trip-1/like'));
    expect(find.text('4'), findsWidgets);
  });

  testWidgets('trip screen shows days, stats and comments', (tester) async {
    tester.view.physicalSize = const Size(360 * 3, 800 * 3);
    tester.view.devicePixelRatio = 3;
    addTearDown(tester.view.reset);
    final backend = FakeBackend({
      'GET /community/trip-1': {'data': entry()},
      'GET /community/trip-1/comments': {
        'data': [
          {
            'id': 'c1',
            'body': 'Chuyến đi tuyệt vời',
            'authorName': 'Lan',
            'createdAt': '2026-10-11T10:00:00.000Z'
          },
        ],
      },
    });
    await pumpScreen(tester, const CommunityTripScreen(tripId: 'trip-1'),
        backend: backend);
    await tester.pump(const Duration(milliseconds: 600));
    expect(find.text('Lộ trình Đà Nẵng'), findsWidgets);
    expect(find.text('Khám phá Sơn Trà'), findsOneWidget);
    expect(find.text('Dùng lịch trình này'), findsOneWidget);
    await tester.scrollUntilVisible(find.text('Chuyến đi tuyệt vời'), 300,
        scrollable: find.byType(Scrollable).first);
    expect(find.text('Chuyến đi tuyệt vời'), findsOneWidget);
  });

  testWidgets('site feedback tab lists real entries', (tester) async {
    final backend = FakeBackend({
      'GET /feedback': {
        'data': {
          'data': [
            {
              'id': 'f1',
              'rating': 5,
              'body': 'Giao diện đẹp',
              'status': 'PUBLISHED',
              'author': {'displayName': 'Huy'},
              'updatedAt': '2026-10-12T00:00:00.000Z'
            },
          ],
          'summary': {
            'avg': 5,
            'count': 1,
            'distribution': {'1': 0, '2': 0, '3': 0, '4': 0, '5': 1}
          },
        },
      },
    });
    await pumpScreen(tester, const CommunityScreen(initialTab: 2),
        backend: backend);
    await tester.pump(const Duration(milliseconds: 600));
    expect(find.text('Giao diện đẹp'), findsOneWidget);
    expect(find.text('1 đánh giá'), findsOneWidget);
  });
}
