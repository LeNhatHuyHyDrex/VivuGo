import 'dart:async';

import 'package:firebase_auth/firebase_auth.dart' as firebase;
import 'package:flutter/foundation.dart';

import 'api_client.dart';

/// Lifecycle of the VivuGo session behind the Firebase credential.
enum SessionStatus { loading, authenticated, unauthenticated, error }

/// Minimal Firebase user projection, so UI and state stay testable without a
/// live Firebase app.
@immutable
class AuthUser {
  const AuthUser({required this.uid, this.email});

  final String uid;
  final String? email;
}

/// Backend-provisioned VivuGo profile (`POST /v1/auth/session` -> `data`).
@immutable
class SessionProfile {
  const SessionProfile({
    required this.id,
    this.email,
    this.displayName,
    this.roles = const <String>[],
    this.status,
  });

  factory SessionProfile.fromJson(Map<String, dynamic> json) => SessionProfile(
        id: '${json['id'] ?? ''}',
        email: json['email'] as String?,
        displayName: json['displayName'] as String?,
        roles: (json['roles'] as List<dynamic>? ?? const <dynamic>[])
            .map((role) => '$role')
            .toList(growable: false),
        status: json['status'] as String?,
      );

  final String id;
  final String? email;
  final String? displayName;
  final List<String> roles;
  final String? status;

  bool hasRole(String role) => roles.contains(role);
}

/// Auth surface used by [SessionController].
///
/// Keeping it abstract lets widget tests drive sign-in/sign-out without a
/// Firebase app while production uses [FirebaseAuthGateway].
abstract class AuthGateway {
  Stream<AuthUser?> authStateChanges();
  AuthUser? get currentUser;
  Future<String?> idToken({bool forceRefresh = false});
  Future<AuthUser> signIn({required String email, required String password});
  Future<AuthUser> register({
    required String email,
    required String password,
    String? displayName,
  });
  Future<void> signOut();
}

/// Firebase-backed [AuthGateway].
class FirebaseAuthGateway implements AuthGateway {
  FirebaseAuthGateway([firebase.FirebaseAuth? auth])
      : _auth = auth ?? firebase.FirebaseAuth.instance;

  final firebase.FirebaseAuth _auth;

  @override
  Stream<AuthUser?> authStateChanges() => _auth.authStateChanges().map(_map);

  @override
  AuthUser? get currentUser => _map(_auth.currentUser);

  @override
  Future<String?> idToken({bool forceRefresh = false}) async =>
      _auth.currentUser?.getIdToken(forceRefresh);

  @override
  Future<AuthUser> signIn(
          {required String email, required String password}) async =>
      _map((await _auth.signInWithEmailAndPassword(
        email: email,
        password: password,
      ))
          .user)!;

  @override
  Future<AuthUser> register({
    required String email,
    required String password,
    String? displayName,
  }) async {
    final credential = await _auth.createUserWithEmailAndPassword(
      email: email,
      password: password,
    );
    final name = displayName?.trim();
    if (name != null && name.isNotEmpty) {
      await credential.user?.updateDisplayName(name);
    }
    return _map(credential.user)!;
  }

  @override
  Future<void> signOut() => _auth.signOut();

  AuthUser? _map(firebase.User? user) =>
      user == null ? null : AuthUser(uid: user.uid, email: user.email);
}

const Map<String, String> _authErrorMessages = <String, String>{
  'invalid-credential': 'Email hoặc mật khẩu không đúng.',
  'invalid-email': 'Địa chỉ email không hợp lệ.',
  'user-not-found': 'Email hoặc mật khẩu không đúng.',
  'wrong-password': 'Email hoặc mật khẩu không đúng.',
  'user-disabled': 'Tài khoản này đã bị khoá.',
  'email-already-in-use': 'Email này đã được đăng ký.',
  'weak-password': 'Mật khẩu quá yếu (tối thiểu 6 ký tự).',
  'operation-not-allowed': 'Phương thức đăng nhập bằng email chưa được bật.',
  'too-many-requests':
      'Bạn đã thử quá nhiều lần. Vui lòng đợi một lát rồi thử lại.',
  'network-request-failed':
      'Không thể kết nối Firebase. Hãy kiểm tra kết nối mạng.',
};

/// Maps a Firebase auth error code (with or without the `auth/` prefix) to a
/// user-facing Vietnamese message.
String authErrorMessageForCode(String code) =>
    _authErrorMessages[code.replaceFirst('auth/', '')] ??
    'Không thể xác thực. Vui lòng thử lại.';

/// Maps an auth/session failure to a user-facing Vietnamese message.
String describeAuthError(Object error) {
  if (error is firebase.FirebaseAuthException) {
    return authErrorMessageForCode(error.code);
  }
  if (error is ApiException) return error.message;
  return 'Không thể xác thực. Vui lòng thử lại.';
}

const String sessionUnavailableMessage =
    'Không thể khởi tạo phiên VivuGo. Kiểm tra backend đang chạy.';
const String sessionExpiredMessage =
    'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.';

/// Owns the Firebase auth lifecycle and the VivuGo session.
///
/// Mirrors `admin/src/lib/session.tsx`: watches auth state, exchanges the ID
/// token through `POST /v1/auth/session`, and exposes the provisioned profile
/// plus [SessionStatus] to the shell.
class SessionController extends ChangeNotifier {
  SessionController({required AuthGateway auth, required ApiClient api})
      : _auth = auth,
        _api = api;

  final AuthGateway _auth;
  final ApiClient _api;
  StreamSubscription<AuthUser?>? _subscription;
  bool _disposed = false;

  SessionStatus _status = SessionStatus.loading;
  SessionProfile? _profile;
  String? _error;

  SessionStatus get status => _status;
  SessionProfile? get profile => _profile;
  String? get error => _error;
  bool get isAuthenticated => _status == SessionStatus.authenticated;

  /// Notifies listeners unless the controller has been disposed, so in-flight
  /// session exchanges cannot fire after teardown.
  void _notify() {
    if (_disposed) return;
    notifyListeners();
  }

  /// Subscribes to Firebase auth state. Safe to call more than once.
  void start() {
    _subscription ??= _auth.authStateChanges().listen(_onAuthStateChanged);
  }

  void _onAuthStateChanged(AuthUser? user) {
    if (user == null) {
      _profile = null;
      _error = null;
      _status = SessionStatus.unauthenticated;
      _notify();
      return;
    }
    _profile = null;
    _error = null;
    _status = SessionStatus.loading;
    _notify();
    unawaited(_establishSession());
  }

  Future<void> _establishSession() async {
    try {
      final payload =
          await _api.post('/auth/session', const <String, dynamic>{});
      final data = payload['data'];
      _profile =
          data is Map<String, dynamic> ? SessionProfile.fromJson(data) : null;
      _error = null;
      _status = SessionStatus.authenticated;
    } on ApiException catch (exception) {
      _profile = null;
      _error = exception.isUnauthorized
          ? sessionExpiredMessage
          : sessionUnavailableMessage;
      _status = SessionStatus.error;
    } catch (_) {
      _profile = null;
      _error = sessionUnavailableMessage;
      _status = SessionStatus.error;
    }
    _notify();
  }

  Future<bool> signIn({required String email, required String password}) =>
      _authenticate(
          () => _auth.signIn(email: email.trim(), password: password));

  Future<bool> register({
    required String email,
    required String password,
    String? displayName,
  }) =>
      _authenticate(() => _auth.register(
            email: email.trim(),
            password: password,
            displayName: displayName,
          ));

  Future<bool> _authenticate(Future<AuthUser> Function() action) async {
    _error = null;
    try {
      await action();
      return true;
    } catch (error) {
      _error = describeAuthError(error);
      _profile = null;
      _status = SessionStatus.unauthenticated;
      _notify();
      return false;
    }
  }

  Future<void> signOut() async {
    await _auth.signOut();
    _profile = null;
    _error = null;
    _status = SessionStatus.unauthenticated;
    _notify();
  }

  /// Re-runs the backend session exchange for the current Firebase user.
  Future<void> reload() async {
    if (_auth.currentUser == null) {
      _profile = null;
      _error = null;
      _status = SessionStatus.unauthenticated;
      _notify();
      return;
    }
    _status = SessionStatus.loading;
    _error = null;
    _notify();
    await _establishSession();
  }

  @override
  void dispose() {
    _disposed = true;
    unawaited(_subscription?.cancel());
    _subscription = null;
    super.dispose();
  }
}
