import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:vivugo/auth_view.dart';
import 'package:vivugo/session.dart';

import 'support/fake_auth.dart';

void main() {
  // The harness must be created inside the test body: `setUp` runs outside the
  // fake-async zone that `testWidgets` installs, so mocked HTTP futures created
  // there never resolve during `tester.pump`.
  ({FakeAuthGateway auth, SessionController session}) harness({
    int sessionStatus = 200,
  }) {
    final auth = FakeAuthGateway();
    final session = SessionController(
      auth: auth,
      api: sessionApiClient(statusCode: sessionStatus),
    )..start();
    addTearDown(() async {
      session.dispose();
      await auth.dispose();
    });
    return (auth: auth, session: session);
  }

  Future<void> flush(WidgetTester tester) async {
    for (var i = 0; i < 8; i++) {
      await tester.pump(const Duration(milliseconds: 20));
    }
  }

  Future<void> pumpAuthView(
    WidgetTester tester,
    SessionController session,
  ) async {
    await tester.pumpWidget(MaterialApp(
      home: Scaffold(body: AuthView(session: session)),
    ));
    await flush(tester);
  }

  testWidgets('renders the loading state before the session resolves',
      (tester) async {
    final h = harness();

    await tester.pumpWidget(
      MaterialApp(home: Scaffold(body: AuthView(session: h.session))),
    );
    await tester.pump();

    expect(find.text('Đang kiểm tra phiên đăng nhập…'), findsOneWidget);

    await tester.pumpWidget(const SizedBox.shrink());
  });

  testWidgets('shows the sign-in form when unauthenticated', (tester) async {
    final h = harness();
    h.auth.emit(null);
    await pumpAuthView(tester, h.session);

    expect(find.byKey(const Key('auth-email')), findsOneWidget);
    expect(find.byKey(const Key('auth-password')), findsOneWidget);
    expect(find.byKey(const Key('auth-sign-in')), findsOneWidget);
    expect(find.byKey(const Key('auth-register')), findsOneWidget);
    expect(find.byKey(const Key('auth-sign-out')), findsNothing);
  });

  testWidgets('requires email and password before contacting Firebase',
      (tester) async {
    final h = harness();
    h.auth.emit(null);
    await pumpAuthView(tester, h.session);

    await tester.tap(find.byKey(const Key('auth-sign-in')));
    await flush(tester);

    expect(h.auth.signInCalls, 0);
    expect(find.text('Nhập email và mật khẩu để tiếp tục.'), findsOneWidget);
  });

  testWidgets('signs in and renders the provisioned profile', (tester) async {
    final h = harness();
    h.auth.emit(null);
    await pumpAuthView(tester, h.session);

    await tester.enterText(
        find.byKey(const Key('auth-email')), 'traveler@vivugo.test');
    await tester.enterText(find.byKey(const Key('auth-password')), 'secret123');
    await tester.tap(find.byKey(const Key('auth-sign-in')));
    await flush(tester);

    expect(h.auth.signInCalls, 1);
    expect(h.auth.registerCalls, 0);
    expect(h.session.status, SessionStatus.authenticated);
    expect(find.text('VivuGo Traveler'), findsOneWidget);
    expect(find.byKey(const Key('auth-sign-out')), findsOneWidget);
    expect(find.byKey(const Key('auth-sign-in')), findsNothing);
  });

  testWidgets('registers a new account', (tester) async {
    final h = harness();
    h.auth.emit(null);
    await pumpAuthView(tester, h.session);

    await tester.tap(find.byKey(const Key('auth-register')));
    await tester.pump();
    await tester.enterText(find.byKey(const Key('auth-name')), 'VivuGo Tester');
    await tester.enterText(
        find.byKey(const Key('auth-email')), 'new@vivugo.test');
    await tester.enterText(find.byKey(const Key('auth-password')), 'secret123');
    await tester.enterText(
        find.byKey(const Key('auth-confirm-password')), 'secret123');
    await tester.tap(find.byKey(const Key('auth-register-submit')));
    await flush(tester);

    expect(h.auth.registerCalls, 1);
    expect(h.auth.signInCalls, 0);
    expect(find.byKey(const Key('auth-sign-out')), findsOneWidget);
  });

  testWidgets('shows a mapped message when sign-in fails', (tester) async {
    final h = harness();
    h.auth.signInError = FakeFirebaseAuthException('invalid-credential');
    h.auth.emit(null);
    await pumpAuthView(tester, h.session);

    await tester.enterText(find.byKey(const Key('auth-email')), 'a@b.c');
    await tester.enterText(find.byKey(const Key('auth-password')), 'bad');
    await tester.tap(find.byKey(const Key('auth-sign-in')));
    await flush(tester);

    expect(find.byKey(const Key('auth-error')), findsOneWidget);
    expect(find.text('Email hoặc mật khẩu không đúng.'), findsOneWidget);
    expect(find.byKey(const Key('auth-sign-in')), findsOneWidget);
  });

  testWidgets('signs out from the profile state', (tester) async {
    final h = harness();
    h.auth.emit(const AuthUser(uid: 'uid-1', email: 'traveler@vivugo.test'));
    await pumpAuthView(tester, h.session);

    expect(find.byKey(const Key('auth-sign-out')), findsOneWidget);

    await tester.tap(find.byKey(const Key('auth-sign-out')));
    await flush(tester);

    expect(h.auth.signOutCalls, 1);
    expect(h.session.status, SessionStatus.unauthenticated);
    expect(find.byKey(const Key('auth-sign-in')), findsOneWidget);
  });

  testWidgets('shows a session error when the backend exchange fails',
      (tester) async {
    final h = harness(sessionStatus: 500);
    h.auth.emit(const AuthUser(uid: 'uid-1', email: 'a@b.c'));
    await pumpAuthView(tester, h.session);

    expect(h.session.status, SessionStatus.error);
    expect(find.text(sessionUnavailableMessage), findsOneWidget);
    expect(find.byKey(const Key('auth-sign-in')), findsOneWidget);
  });
}
