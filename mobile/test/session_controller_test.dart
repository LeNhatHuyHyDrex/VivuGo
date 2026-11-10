import 'package:flutter_test/flutter_test.dart';
import 'package:vivugo/core/auth/session.dart';

import 'support/fake_auth.dart';

void main() {
  group('authErrorMessageForCode', () {
    test('maps known Firebase codes with and without the auth/ prefix', () {
      expect(authErrorMessageForCode('invalid-credential'),
          'Email hoặc mật khẩu không đúng.');
      expect(authErrorMessageForCode('auth/invalid-credential'),
          'Email hoặc mật khẩu không đúng.');
      expect(authErrorMessageForCode('email-already-in-use'),
          'Email này đã được đăng ký.');
      expect(authErrorMessageForCode('weak-password'),
          'Mật khẩu quá yếu (tối thiểu 6 ký tự).');
    });

    test('falls back for unknown codes', () {
      expect(authErrorMessageForCode('something-else'),
          'Không thể xác thực. Vui lòng thử lại.');
    });
  });

  group('SessionController', () {
    late FakeAuthGateway auth;
    late SessionController session;

    setUp(() {
      auth = FakeAuthGateway();
      session = SessionController(auth: auth, api: sessionApiClient());
      session.start();
    });

    tearDown(() async {
      session.dispose();
      await auth.dispose();
    });

    test('starts in the loading state', () {
      expect(session.status, SessionStatus.loading);
      expect(session.profile, isNull);
    });

    test('establishes the profile after a signed-in auth event', () async {
      auth.emit(const AuthUser(uid: 'uid-1', email: 'traveler@vivugo.test'));
      await pumpEventQueue();

      expect(session.status, SessionStatus.authenticated);
      expect(session.isAuthenticated, isTrue);
      expect(session.profile?.id, 'user-1');
      expect(session.profile?.displayName, 'VivuGo Traveler');
      expect(session.profile?.hasRole('USER'), isTrue);
      expect(session.error, isNull);
    });

    test('becomes unauthenticated when Firebase signs out', () async {
      auth.emit(const AuthUser(uid: 'uid-1', email: 'traveler@vivugo.test'));
      await pumpEventQueue();
      expect(session.status, SessionStatus.authenticated);

      auth.emit(null);
      await pumpEventQueue();

      expect(session.status, SessionStatus.unauthenticated);
      expect(session.profile, isNull);
    });

    test('reports a mapped error when sign-in fails', () async {
      auth.signInError = FakeFirebaseAuthException('invalid-credential');

      final ok = await session.signIn(email: 'a@b.c', password: 'bad');

      expect(ok, isFalse);
      expect(session.status, SessionStatus.unauthenticated);
      expect(session.error, 'Email hoặc mật khẩu không đúng.');
    });

    test('clears the error after a successful sign-in', () async {
      auth.signInError = FakeFirebaseAuthException('invalid-credential');
      await session.signIn(email: 'a@b.c', password: 'bad');
      expect(session.error, isNotNull);

      auth.signInError = null;
      final ok = await session.signIn(email: 'a@b.c', password: 'good');
      await pumpEventQueue();

      expect(ok, isTrue);
      expect(session.status, SessionStatus.authenticated);
      expect(session.error, isNull);
    });

    test('signs out and clears the profile', () async {
      auth.emit(const AuthUser(uid: 'uid-1', email: 'traveler@vivugo.test'));
      await pumpEventQueue();

      await session.signOut();
      await pumpEventQueue();

      expect(auth.signOutCalls, 1);
      expect(session.status, SessionStatus.unauthenticated);
      expect(session.profile, isNull);
    });

    test('surfaces a session error when the exchange fails', () async {
      final failingAuth = FakeAuthGateway();
      final failing = SessionController(
        auth: failingAuth,
        api: sessionApiClient(statusCode: 500),
      )..start();
      addTearDown(() async {
        failing.dispose();
        await failingAuth.dispose();
      });

      failingAuth.emit(const AuthUser(uid: 'uid-1', email: 'a@b.c'));
      await pumpEventQueue();

      expect(failing.status, SessionStatus.error);
      expect(failing.error, sessionUnavailableMessage);
    });
    test('sendPasswordReset returns null on success, message on failure',
        () async {
      expect(await session.sendPasswordReset(' a@b.vn '), isNull);
      expect(auth.resetEmails, ['a@b.vn']);
      auth.resetError = FakeFirebaseAuthException('invalid-email');
      expect(
          await session.sendPasswordReset('x'), 'Địa chỉ email không hợp lệ.');
    });
  });
}
