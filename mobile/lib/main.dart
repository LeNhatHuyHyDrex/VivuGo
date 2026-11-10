import 'dart:async';

import 'package:firebase_core/firebase_core.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'app/router.dart';
import 'core/auth/session.dart';
import 'core/providers.dart';
import 'core/push/push_service.dart';
import 'features/notifications/notifications_screen.dart'
    show notificationsProvider;
import 'core/theme/app_theme.dart';
import 'firebase_options.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  SystemChrome.setEnabledSystemUIMode(SystemUiMode.edgeToEdge);
  SystemChrome.setSystemUIOverlayStyle(const SystemUiOverlayStyle(
    systemNavigationBarColor: Colors.transparent,
    statusBarColor: Colors.transparent,
  ));

  final results = await Future.wait([
    SharedPreferences.getInstance(),
    initializeDateFormatting('vi_VN'),
    Firebase.initializeApp(options: DefaultFirebaseOptions.currentPlatform),
  ]);

  runApp(ProviderScope(
    overrides: [
      sharedPrefsProvider.overrideWithValue(results[0] as SharedPreferences),
      authGatewayProvider.overrideWithValue(FirebaseAuthGateway()),
    ],
    child: const VivuGoApp(),
  ));
}

class VivuGoApp extends ConsumerStatefulWidget {
  const VivuGoApp({super.key, this.router});

  /// Injected in tests; production builds the app router once.
  final GoRouter? router;

  @override
  ConsumerState<VivuGoApp> createState() => _VivuGoAppState();
}

class _VivuGoAppState extends ConsumerState<VivuGoApp> {
  late final GoRouter _router = widget.router ?? buildRouter();
  StreamSubscription<PushEvent>? _pushSub;

  @override
  void initState() {
    super.initState();
    final push = ref.read(pushServiceProvider);
    push.attach(_router);
    // A push arrived while the app is open: refresh the inbox.
    _pushSub = push.events.listen((_) => ref.invalidate(notificationsProvider));
    if (ref.read(sessionProvider).isAuthenticated) unawaited(push.start());
  }

  @override
  void dispose() {
    _pushSub?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final mode = ref.watch(themeModeProvider);
    ref.listen(sessionProvider.select((s) => s.isAuthenticated), (_, signedIn) {
      if (signedIn) unawaited(ref.read(pushServiceProvider).start());
    });
    return MaterialApp.router(
      title: 'VivuGo',
      debugShowCheckedModeBanner: false,
      theme: AppTheme.light(),
      darkTheme: AppTheme.dark(),
      themeMode: mode,
      themeAnimationDuration: const Duration(milliseconds: 300),
      routerConfig: _router,
      scaffoldMessengerKey: rootMessengerKey,
      locale: const Locale('vi', 'VN'),
      supportedLocales: const [Locale('vi', 'VN'), Locale('en')],
      localizationsDelegates: const [
        GlobalMaterialLocalizations.delegate,
        GlobalWidgetsLocalizations.delegate,
        GlobalCupertinoLocalizations.delegate,
      ],
    );
  }
}
