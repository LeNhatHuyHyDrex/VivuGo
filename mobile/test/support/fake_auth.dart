import 'dart:async';
import 'dart:convert';

import 'package:firebase_auth/firebase_auth.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:vivugo/core/api/api_client.dart';
import 'package:vivugo/core/auth/session.dart';

/// Profile payload the backend returns from `POST /v1/auth/session`.
const Map<String, dynamic> demoProfileJson = <String, dynamic>{
  'id': 'user-1',
  'email': 'traveler@vivugo.test',
  'displayName': 'VivuGo Traveler',
  'roles': <String>['USER'],
  'status': 'ACTIVE',
};

/// In-memory [AuthGateway] so auth UI can be driven without a Firebase app.
class FakeAuthGateway implements AuthGateway {
  FakeAuthGateway({AuthUser? user}) : _user = user;

  final StreamController<AuthUser?> _controller =
      StreamController<AuthUser?>.broadcast();
  AuthUser? _user;

  int signInCalls = 0;
  int registerCalls = 0;
  int signOutCalls = 0;
  Object? signInError;
  Object? registerError;
  int googleCalls = 0;
  Object? googleError;

  /// Set to false to simulate dismissing the Google chooser.
  bool googleAccepts = true;
  Object? resetError;
  final List<String> resetEmails = <String>[];

  @override
  Stream<AuthUser?> authStateChanges() => _controller.stream;

  @override
  AuthUser? get currentUser => _user;

  @override
  Future<String?> idToken({bool forceRefresh = false}) async =>
      _user == null ? null : 'fake-token-${_user!.uid}';

  @override
  Future<AuthUser> signIn(
      {required String email, required String password}) async {
    signInCalls++;
    if (signInError != null) throw signInError!;
    return _emit(AuthUser(uid: 'uid-signin', email: email));
  }

  @override
  Future<AuthUser> register({
    required String email,
    required String password,
    String? displayName,
  }) async {
    registerCalls++;
    if (registerError != null) throw registerError!;
    return _emit(AuthUser(uid: 'uid-register', email: email));
  }

  @override
  Future<AuthUser?> signInWithGoogle() async {
    googleCalls++;
    if (googleError != null) throw googleError!;
    if (!googleAccepts) return null;
    return _emit(
        const AuthUser(uid: 'uid-google', email: 'google.user@gmail.com'));
  }

  @override
  Future<void> signOut() async {
    signOutCalls++;
    _user = null;
    _controller.add(null);
  }

  @override
  Future<void> sendPasswordReset(String email) async {
    if (resetError != null) throw resetError!;
    resetEmails.add(email);
  }

  /// Pushes an auth-state change to subscribers.
  void emit(AuthUser? user) {
    _user = user;
    _controller.add(user);
  }

  AuthUser _emit(AuthUser user) {
    emit(user);
    return user;
  }

  Future<void> dispose() => _controller.close();
}

/// Subclass used to reproduce Firebase error codes in tests without a live
/// Firebase app. The base constructor is `@protected`, so a subclass is the
/// only supported way to construct it.
class FakeFirebaseAuthException extends FirebaseAuthException {
  FakeFirebaseAuthException(String code) : super(code: code);
}

/// Builds an [ApiClient] whose requests resolve through [MockClient].
///
/// `/auth/session` answers with [demoProfileJson] (or [statusCode] failure),
/// every other path answers with an empty `data` list.
ApiClient sessionApiClient({
  Map<String, dynamic>? profile = demoProfileJson,
  int statusCode = 200,
  void Function(http.Request request)? onRequest,
}) =>
    ApiClient(
      baseUrl: 'http://localhost:3000',
      tokenProvider: ({bool forceRefresh = false}) async => 'test-token',
      httpClient: MockClient((request) async {
        onRequest?.call(request);
        const jsonHeaders = {'content-type': 'application/json; charset=utf-8'};
        if (statusCode != 200) {
          return http.Response(
            jsonEncode({
              'error': {'code': 'INTERNAL', 'message': 'Lỗi máy chủ'},
            }),
            statusCode,
            headers: jsonHeaders,
          );
        }
        if (request.url.path.endsWith('/auth/session')) {
          return http.Response(
            jsonEncode({'data': profile}),
            200,
            headers: jsonHeaders,
          );
        }
        return http.Response(
          jsonEncode({'data': <dynamic>[]}),
          200,
          headers: jsonHeaders,
        );
      }),
    );
