import 'dart:async';
import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:vivugo/api_client.dart';
import 'package:vivugo/main.dart';
import 'package:vivugo/notifications.dart';
import 'package:vivugo/session.dart';

import 'support/fake_auth.dart';

const _jsonHeaders = {'content-type': 'application/json; charset=utf-8'};

Map<String, dynamic> _notification(String id, {bool read = false}) => <String, dynamic>{
      'id': id,
      'type': 'BOOKING_CONFIRMED',
      'title': 'Thông báo $id',
      'body': 'Nội dung $id',
      'deepLink': null,
      'status': read ? 'READ' : 'SENT',
      'readAt': read ? '2026-09-20T10:00:00.000Z' : null,
      'createdAt': '2026-09-20T09:00:00.000Z',
    };

ApiClient _client(MockClient httpClient) => ApiClient(
      baseUrl: 'http://localhost:3000',
      tokenProvider: ({bool forceRefresh = false}) async => 'test-token',
      httpClient: httpClient,
    );

void main() {
  testWidgets('renders notifications with the unread badge', (tester) async {
    final client = _client(MockClient((request) async {
      return http.Response(
        jsonEncode({
          'data': [_notification('a'), _notification('b', read: true)],
          'meta': {
            'limit': 20,
            'nextCursor': null,
            'unreadCount': 1,
            'generatedAt': '2026-09-20T10:00:00.000Z',
          },
        }),
        200,
        headers: _jsonHeaders,
      );
    }));

    await tester.pumpWidget(MaterialApp(home: NotificationsScreen(apiClient: client)));
    await tester.pumpAndSettle();

    expect(find.text('Thông báo a'), findsOneWidget);
    expect(find.text('Thông báo b'), findsOneWidget);
    expect(find.text('1 chưa đọc'), findsOneWidget);
    expect(find.text('Đánh dấu đã đọc'), findsOneWidget);
  });

  testWidgets('shows a spinner while the inbox is loading', (tester) async {
    final gate = Completer<void>();
    final client = _client(MockClient((request) async {
      await gate.future;
      return http.Response(
        jsonEncode({
          'data': [_notification('a')],
          'meta': {
            'limit': 20,
            'nextCursor': null,
            'unreadCount': 1,
            'generatedAt': '2026-09-20T10:00:00.000Z',
          },
        }),
        200,
        headers: _jsonHeaders,
      );
    }));

    await tester.pumpWidget(MaterialApp(home: NotificationsScreen(apiClient: client)));
    await tester.pump();

    expect(find.byType(CircularProgressIndicator), findsOneWidget);
    expect(find.text('Thông báo a'), findsNothing);

    gate.complete();
    await tester.pumpAndSettle();

    expect(find.byType(CircularProgressIndicator), findsNothing);
    expect(find.text('Thông báo a'), findsOneWidget);
  });

  testWidgets('shows the error state and recovers on retry', (tester) async {
    var call = 0;
    final client = _client(MockClient((request) async {
      call += 1;
      if (call == 1) {
        return http.Response(
          jsonEncode({
            'error': {
              'code': 'INTERNAL',
              'message': 'Không tải được thông báo',
              'retryable': true,
            },
          }),
          500,
          headers: _jsonHeaders,
        );
      }
      return http.Response(
        jsonEncode({
          'data': <dynamic>[],
          'meta': {
            'limit': 20,
            'nextCursor': null,
            'unreadCount': 0,
            'generatedAt': '2026-09-20T10:00:00.000Z',
          },
        }),
        200,
        headers: _jsonHeaders,
      );
    }));

    await tester.pumpWidget(MaterialApp(home: NotificationsScreen(apiClient: client)));
    await tester.pumpAndSettle();

    expect(find.text('Không tải được thông báo'), findsOneWidget);
    expect(find.text('Thử lại'), findsOneWidget);

    await tester.tap(find.text('Thử lại'));
    await tester.pumpAndSettle();

    expect(find.text('Không tải được thông báo'), findsNothing);
    expect(find.text('Chưa có thông báo nào.'), findsOneWidget);
  });

  testWidgets('marks a notification read and refreshes persisted state',
      (tester) async {
    final requests = <http.Request>[];
    var markedRead = false;
    final client = _client(MockClient((request) async {
      requests.add(request);
      if (request.method == 'POST') {
        markedRead = true;
        return http.Response(
          jsonEncode({
            'data': {
              'id': 'a',
              'status': 'READ',
              'readAt': '2026-09-20T11:00:00.000Z',
            },
          }),
          200,
          headers: _jsonHeaders,
        );
      }
      return http.Response(
        jsonEncode({
          'data': [_notification('a', read: markedRead)],
          'meta': {
            'limit': 20,
            'nextCursor': null,
            'unreadCount': markedRead ? 0 : 1,
            'generatedAt': '2026-09-20T10:00:00.000Z',
          },
        }),
        200,
        headers: _jsonHeaders,
      );
    }));

    await tester.pumpWidget(MaterialApp(home: NotificationsScreen(apiClient: client)));
    await tester.pumpAndSettle();

    await tester.tap(find.text('Đánh dấu đã đọc'));
    await tester.pumpAndSettle();

    final posts = requests.where((request) => request.method == 'POST').toList();
    expect(posts, hasLength(1));
    expect(posts.single.url.path, '/v1/me/notifications/a/read');
    expect(find.text('Đánh dấu đã đọc'), findsNothing);
    expect(find.text('1 chưa đọc'), findsNothing);

    await tester.tap(find.byKey(const Key('notifications-refresh')));
    await tester.pumpAndSettle();
    expect(find.textContaining('· Đã đọc'), findsOneWidget);
    expect(find.text('0 chưa đọc'), findsNothing);
  });

  testWidgets('appends the next page when load more is tapped', (tester) async {
    var call = 0;
    final client = _client(MockClient((request) async {
      call += 1;
      final firstPage = call == 1;
      return http.Response(
        jsonEncode({
          'data': [firstPage ? _notification('a') : _notification('b')],
          'meta': {
            'limit': 20,
            'nextCursor': firstPage ? 'cursor-1' : null,
            'unreadCount': 2,
            'generatedAt': '2026-09-20T10:00:00.000Z',
          },
        }),
        200,
        headers: _jsonHeaders,
      );
    }));

    await tester.pumpWidget(MaterialApp(home: NotificationsScreen(apiClient: client)));
    await tester.pumpAndSettle();

    expect(find.text('Thông báo b'), findsNothing);
    await tester.tap(find.byKey(const Key('notifications-load-more')));
    await tester.pumpAndSettle();

    expect(find.text('Thông báo b'), findsOneWidget);
    expect(find.byKey(const Key('notifications-load-more')), findsNothing);
  });

  testWidgets('opens the notifications screen from the profile tab', (tester) async {
    final auth = FakeAuthGateway();
    final apiClient = sessionApiClient();
    final session = SessionController(auth: auth, api: apiClient)..start();
    auth.emit(const AuthUser(uid: 'uid-1', email: 'traveler@vivugo.test'));

    await tester.pumpWidget(
      VivuGoApp(home: AppShell(session: session, apiClient: apiClient)),
    );
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 20));

    await tester.tap(find.text('Hồ sơ'));
    await tester.pumpAndSettle();

    await tester.tap(find.byKey(const Key('open-notifications')));
    await tester.pumpAndSettle();

    expect(find.text('Thông báo'), findsOneWidget);
    expect(find.text('Chưa có thông báo nào.'), findsOneWidget);

    session.dispose();
    await auth.dispose();
  });
}
