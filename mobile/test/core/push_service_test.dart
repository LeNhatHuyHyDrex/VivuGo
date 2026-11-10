import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:vivugo/core/providers.dart';
import 'package:vivugo/core/push/push_service.dart';
import 'package:flutter/material.dart';

import '../support/fake_auth.dart';
import '../support/test_app.dart';

class FakePushGateway implements PushGateway {
  bool granted = true;
  String? currentToken = 'fcm-token-1234567890abcdef';
  int deleted = 0;
  final refresh = StreamController<String>.broadcast();
  final foreground = StreamController<PushEvent>.broadcast();
  final opened = StreamController<PushEvent>.broadcast();
  PushEvent? initial;

  @override
  Future<bool> requestPermission() async => granted;
  @override
  Future<String?> token() async => currentToken;
  @override
  Stream<String> onTokenRefresh() => refresh.stream;
  @override
  Stream<PushEvent> onForeground() => foreground.stream;
  @override
  Stream<PushEvent> onOpened() => opened.stream;
  @override
  Future<PushEvent?> initialMessage() async => initial;
  @override
  Future<void> deleteToken() async => deleted++;
}

void main() {
  late FakeBackend backend;
  late FakePushGateway gateway;
  late ProviderContainer container;

  setUp(() async {
    SharedPreferences.setMockInitialValues({});
    backend = FakeBackend();
    gateway = FakePushGateway();
    container = ProviderContainer(overrides: [
      sharedPrefsProvider
          .overrideWithValue(await SharedPreferences.getInstance()),
      authGatewayProvider.overrideWithValue(FakeAuthGateway()),
      apiClientProvider.overrideWithValue(backend.client()),
      pushGatewayProvider.overrideWithValue(gateway),
    ]);
    addTearDown(container.dispose);
  });

  test(
      'registers the device token with the backend after permission is granted',
      () async {
    await container.read(pushServiceProvider).start();
    final post = backend.requests
        .singleWhere((r) => r.url.path.endsWith('/me/push-tokens'));
    expect(post.method, 'POST');
    expect(post.body, contains('fcm-token-1234567890abcdef'));
    expect(post.body, contains('android'));
  });

  test('does not register anything when the user refuses notifications',
      () async {
    gateway.granted = false;
    await container.read(pushServiceProvider).start();
    expect(backend.requests.where((r) => r.url.path.contains('push-tokens')),
        isEmpty);
  });

  test('a refreshed token is sent to the backend too', () async {
    await container.read(pushServiceProvider).start();
    gateway.refresh.add('fcm-token-refreshed-0987654321');
    await Future<void>.delayed(Duration.zero);
    await Future<void>.delayed(Duration.zero);
    expect(
        backend.requests
            .where((r) => r.url.path.endsWith('/me/push-tokens'))
            .length,
        2);
  });

  test('unregister deactivates the token while the session is still valid',
      () async {
    final service = container.read(pushServiceProvider);
    await service.start();
    await service.unregister();
    final delete = backend.requests.singleWhere((r) => r.method == 'DELETE');
    expect(delete.url.path,
        endsWith('/me/push-tokens/fcm-token-1234567890abcdef'));
  });

  testWidgets('tapping a push opens its deep link', (tester) async {
    final opened = <String>[];
    final router = GoRouter(routes: [
      GoRoute(
          path: '/', builder: (_, __) => const Scaffold(body: Text('home'))),
      GoRoute(
          path: '/bookings/:id',
          builder: (_, s) {
            opened.add(s.uri.toString());
            return const Scaffold(body: Text('booking'));
          }),
    ]);
    container.read(pushServiceProvider).attach(router);
    await tester.pumpWidget(UncontrolledProviderScope(
      container: container,
      child: MaterialApp.router(
          routerConfig: router, scaffoldMessengerKey: rootMessengerKey),
    ));
    await container.read(pushServiceProvider).start();
    gateway.opened
        .add(const PushEvent(title: 'Xác nhận', deepLink: '/bookings/b1'));
    await tester.pumpAndSettle();
    expect(opened, ['/bookings/b1']);
  });
}
