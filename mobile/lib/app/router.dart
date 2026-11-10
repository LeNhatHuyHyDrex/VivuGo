import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../features/auth/auth_screen.dart';
import '../features/auth/forgot_password_screen.dart';
import '../features/booking/booking_detail_screen.dart';
import '../features/booking/booking_screen.dart';
import '../features/booking/my_bookings_screen.dart';
import '../features/booking/my_reservations_screen.dart';
import '../features/chat/chat_screen.dart';
import '../features/community/community_screen.dart';
import '../features/community/community_trip_screen.dart';
import '../features/detail/catalog_detail_screen.dart';
import '../features/explore/explore_screen.dart';
import '../features/home/home_screen.dart';
import '../features/news/news_compose_screen.dart';
import '../features/news/news_detail_screen.dart';
import '../features/news/news_screen.dart';
import '../features/notifications/notifications_screen.dart';
import '../features/partner/partner_apply_screen.dart';
import '../features/planner/planner_screen.dart';
import '../features/profile/edit_profile_screen.dart';
import '../features/profile/favorites_screen.dart';
import '../features/profile/my_reviews_screen.dart';
import '../features/profile/preferences_screen.dart';
import '../features/profile/profile_screen.dart';
import '../features/profile/survey_screen.dart';
import '../features/samples/samples_screen.dart';
import '../features/settings/settings_screen.dart';
import '../features/stays/stays_screen.dart';
import '../features/trips/trip_detail_screen.dart';
import '../features/trips/trips_screen.dart';
import 'shell.dart';

final rootNavigatorKey = GlobalKey<NavigatorState>();

/// Route map. Tabs live in the [StatefulShellRoute]; everything else is pushed
/// full-screen above the bottom bar on the root navigator.
///
/// | Path | Screen |
/// |---|---|
/// | /home, /explore, /trips, /profile | tabs |
/// | /stays?city=&q= | Lưu trú |
/// | /catalog/:slug | place / restaurant / stay detail |
/// | /booking/:slug | stay booking flow · /bookings, /bookings/:id |
/// | /reservations | my restaurant table reservations |
/// | /planner?destination=&budget=&guests= | AI planner |
/// | /trips/:id (id=preview + extra) | itinerary detail |
/// | /samples | sample itineraries · /community?tab= · /community/:tripId |
/// | /news · /news/compose?edit= · /news/:id |
/// | /auth?from=&mode=register · /forgot-password |
/// | /profile/edit · /favorites · /reviews/mine · /preferences · /notifications · /chat · /partner · /settings |
GoRouter buildRouter() => GoRouter(
      navigatorKey: rootNavigatorKey,
      initialLocation: '/home',
      routes: [
        GoRoute(path: '/', redirect: (_, __) => '/home'),
        StatefulShellRoute.indexedStack(
          builder: (context, state, shell) => AppShell(shell: shell),
          branches: [
            StatefulShellBranch(routes: [
              GoRoute(path: '/home', builder: (_, __) => const HomeScreen()),
            ]),
            StatefulShellBranch(routes: [
              GoRoute(
                path: '/explore',
                builder: (_, s) => ExploreScreen(
                  initialType: s.uri.queryParameters['type'],
                  query: s.uri.queryParameters['q'],
                  city: s.uri.queryParameters['city'],
                ),
              ),
            ]),
            StatefulShellBranch(routes: [
              GoRoute(path: '/trips', builder: (_, __) => const TripsScreen()),
            ]),
            StatefulShellBranch(routes: [
              GoRoute(
                  path: '/profile', builder: (_, __) => const ProfileScreen()),
            ]),
          ],
        ),
        _push(
            '/stays',
            (s) => StaysScreen(
                city: s.uri.queryParameters['city'],
                query: s.uri.queryParameters['q'])),
        _push('/catalog/:slug',
            (s) => CatalogDetailScreen(slug: s.pathParameters['slug']!)),
        _push('/booking/:slug',
            (s) => BookingScreen(slug: s.pathParameters['slug']!)),
        _push('/bookings', (_) => const MyBookingsScreen()),
        _push('/bookings/:id',
            (s) => BookingDetailScreen(id: s.pathParameters['id']!)),
        _push('/reservations', (_) => const MyReservationsScreen()),
        _push('/planner', (s) {
          final q = s.uri.queryParameters;
          return PlannerScreen(
            destination: q['destination'],
            budget: int.tryParse(q['budget'] ?? ''),
            guests: int.tryParse(q['guests'] ?? ''),
          );
        }),
        _push(
            '/trips/:id',
            (s) =>
                TripDetailScreen(id: s.pathParameters['id']!, draft: s.extra)),
        _push('/samples', (_) => const SamplesScreen()),
        _push(
            '/community',
            (s) => CommunityScreen(
                initialTab:
                    int.tryParse(s.uri.queryParameters['tab'] ?? '') ?? 0)),
        _push('/community/:tripId',
            (s) => CommunityTripScreen(tripId: s.pathParameters['tripId']!)),
        _push('/news', (_) => const NewsScreen()),
        _push('/news/compose',
            (s) => NewsComposeScreen(editId: s.uri.queryParameters['edit'])),
        _push(
            '/news/:id', (s) => NewsDetailScreen(id: s.pathParameters['id']!)),
        _push(
            '/auth',
            (s) => AuthScreen(
                  from: s.uri.queryParameters['from'],
                  register: s.uri.queryParameters['mode'] == 'register',
                ),
            fullscreenDialog: true),
        _push('/forgot-password', (_) => const ForgotPasswordScreen()),
        _push('/profile/edit', (_) => const EditProfileScreen()),
        _push('/favorites', (_) => const FavoritesScreen()),
        _push('/reviews/mine', (_) => const MyReviewsScreen()),
        _push('/preferences', (_) => const PreferencesScreen()),
        _push('/survey', (_) => const SurveyScreen()),
        _push('/notifications', (_) => const NotificationsScreen()),
        _push('/chat', (_) => const ChatScreen(), fullscreenDialog: true),
        _push('/partner', (_) => const PartnerApplyScreen()),
        _push('/settings', (_) => const SettingsScreen()),
      ],
      errorBuilder: (context, state) => Scaffold(
        appBar: AppBar(),
        body: const Center(child: Text('Không tìm thấy trang')),
      ),
    );

GoRoute _push(String path, Widget Function(GoRouterState state) build,
        {bool fullscreenDialog = false}) =>
    GoRoute(
      path: path,
      parentNavigatorKey: rootNavigatorKey,
      pageBuilder: (context, state) => fullscreenDialog
          ? MaterialPage(
              key: state.pageKey, fullscreenDialog: true, child: build(state))
          : MaterialPage(key: state.pageKey, child: build(state)),
    );
