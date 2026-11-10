import 'dart:async';
import 'dart:io' show Platform;

import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../api/api_client.dart';
import '../providers.dart';
import '../theme/tokens.dart';

/// A push the user received or tapped (FCM `notification` + `data`).
@immutable
class PushEvent {
  const PushEvent({this.title, this.body, this.deepLink});
  final String? title;
  final String? body;

  /// App route to open, e.g. `/bookings/<id>` (sent by the backend as data.deepLink).
  final String? deepLink;
}

/// Everything the app needs from FCM, abstract so tests don't need Firebase.
abstract class PushGateway {
  /// Asks for the notification permission (Android 13+/iOS). True when granted.
  Future<bool> requestPermission();
  Future<String?> token();
  Stream<String> onTokenRefresh();

  /// A push arrived while the app is open.
  Stream<PushEvent> onForeground();

  /// The user tapped a push (app in background).
  Stream<PushEvent> onOpened();

  /// The push that cold-started the app, if any.
  Future<PushEvent?> initialMessage();
  Future<void> deleteToken();
}

class FirebasePushGateway implements PushGateway {
  FirebasePushGateway([FirebaseMessaging? messaging])
      : _fcm = messaging ?? FirebaseMessaging.instance;
  final FirebaseMessaging _fcm;

  static PushEvent _event(RemoteMessage m) => PushEvent(
        title: m.notification?.title,
        body: m.notification?.body,
        deepLink: m.data['deepLink'] as String?,
      );

  @override
  Future<bool> requestPermission() async {
    final settings = await _fcm.requestPermission();
    return settings.authorizationStatus == AuthorizationStatus.authorized ||
        settings.authorizationStatus == AuthorizationStatus.provisional;
  }

  @override
  Future<String?> token() => _fcm.getToken();

  @override
  Stream<String> onTokenRefresh() => _fcm.onTokenRefresh;

  @override
  Stream<PushEvent> onForeground() => FirebaseMessaging.onMessage.map(_event);

  @override
  Stream<PushEvent> onOpened() =>
      FirebaseMessaging.onMessageOpenedApp.map(_event);

  @override
  Future<PushEvent?> initialMessage() async {
    final m = await _fcm.getInitialMessage();
    return m == null ? null : _event(m);
  }

  @override
  Future<void> deleteToken() => _fcm.deleteToken();
}

final pushGatewayProvider =
    Provider<PushGateway>((ref) => FirebasePushGateway());

/// Key of the app-wide ScaffoldMessenger, so a foreground push can show a banner on any screen.
final rootMessengerKey = GlobalKey<ScaffoldMessengerState>();

/// Registers this device for push while signed in, shows foreground pushes as a banner and
/// opens the right screen when one is tapped.
class PushService {
  PushService(this._ref);
  final Ref _ref;

  GoRouter? _router;
  String? _token;
  final List<StreamSubscription<Object?>> _subs = [];
  bool _started = false;
  final _events = StreamController<PushEvent>.broadcast();

  /// Pushes received while the app is open (lets screens refresh their data).
  Stream<PushEvent> get events => _events.stream;

  /// Called once from the app root with the live router.
  void attach(GoRouter router) {
    _router = router;
    unawaited(_openInitialMessage());
  }

  /// Starts when a user is signed in (idempotent).
  Future<void> start() async {
    if (_started) return;
    _started = true;
    try {
      final gateway = _ref.read(pushGatewayProvider);
      if (!await gateway.requestPermission()) {
        _started = false; // asked again next sign-in
        return;
      }
      final token = await gateway.token();
      if (token != null) await _register(token);
      _subs
        ..add(gateway.onTokenRefresh().listen((t) => unawaited(_register(t))))
        ..add(gateway.onForeground().listen(_showBanner))
        ..add(gateway.onOpened().listen(_open));
    } catch (e) {
      _started = false;
      debugPrint('push start failed: $e');
    }
  }

  static String get _platform {
    if (kIsWeb) return 'android';
    return Platform.isIOS ? 'ios' : 'android';
  }

  Future<void> _register(String token) async {
    _token = token;
    try {
      await _ref
          .read(apiClientProvider)
          .post('/me/push-tokens', {'token': token, 'platform': _platform});
    } on ApiException catch (e) {
      debugPrint('push token registration failed: ${e.message}');
    }
  }

  /// Best effort, must run while the session is still valid (before sign-out).
  Future<void> unregister() async {
    for (final s in _subs) {
      await s.cancel();
    }
    _subs.clear();
    _started = false;
    final token = _token;
    _token = null;
    if (token == null) return;
    try {
      await _ref
          .read(apiClientProvider)
          .delete('/me/push-tokens/${Uri.encodeComponent(token)}');
    } catch (_) {
      // The backend also deactivates dead tokens on the next failed send.
    }
  }

  Future<void> _openInitialMessage() async {
    try {
      final event = await _ref.read(pushGatewayProvider).initialMessage();
      if (event != null) _open(event);
    } catch (_) {}
  }

  void _open(PushEvent event) {
    final link = event.deepLink;
    if (link != null && link.startsWith('/')) _router?.push(link);
  }

  void _showBanner(PushEvent event) {
    _events.add(event);
    final messenger = rootMessengerKey.currentState;
    if (messenger == null) return;
    messenger
      ..hideCurrentSnackBar()
      ..showSnackBar(SnackBar(
        duration: const Duration(seconds: 6),
        content: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisSize: MainAxisSize.min,
            children: [
              if (event.title != null)
                Text(event.title!,
                    style: const TextStyle(fontWeight: FontWeight.w800)),
              if (event.body != null)
                Text(event.body!, maxLines: 2, overflow: TextOverflow.ellipsis),
            ]),
        action: event.deepLink == null
            ? null
            : SnackBarAction(
                label: 'Xem',
                textColor: VBrand.primary,
                onPressed: () => _open(event)),
      ));
  }
}

final pushServiceProvider = Provider<PushService>((ref) => PushService(ref));
