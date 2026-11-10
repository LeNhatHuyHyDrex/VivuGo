# VivuGo Mobile — Rebuild Guide (C-2026-10-12-MOBILE-REBUILD)

Goal: port **every feature of the web client (`web/`)** to Flutter with the **same visual identity** (teal brand, Plus Jakarta Sans, soft cards, glass, light + dark), redesigned for phones: one-hand reach, bottom sheets instead of modals/popovers, large touch targets, pull-to-refresh, skeleton loading, smooth transitions, haptics. Talks to the real NestJS backend (`/v1`).

The old app was moved (not deleted) to `mobile/legacy_v1/` — read it only for reference, never import it.

## Layout

```
lib/
  main.dart                 Firebase + prefs init, MaterialApp.router (light/dark)
  app/router.dart           ALL routes (go_router) — owner: lead only
  app/shell.dart            floating glass bottom bar: Trang chủ · Khám phá · (AI) · Chuyến đi · Tài khoản
  core/api/api_client.dart  ApiClient (get/post/patch/put/delete, Firebase token, error envelope → ApiException, withTimeout)
  core/api/json.dart        defensive readers: asMap, asMapList, str, strOrNull, numOrNull, intOrNull, dataList, dataMap…
  core/auth/session.dart    SessionController (Firebase ⇄ POST /auth/session)
  core/providers.dart       sharedPrefsProvider, authGatewayProvider, apiClientProvider, sessionProvider, themeModeProvider
  core/theme/tokens.dart    VBrand, VSpace, VRadius, VColors (context.vc), context.tt, context.isDark
  core/theme/app_theme.dart Material themes
  core/utils/format.dart    formatVnd, formatVndCompact, formatDate, formatDateTime, formatWeekday, timeAgo, isoDate
  core/widgets/widgets.dart ← import this: VButton, VIconButton, TapScale, VCard, GlassPanel, NetImage, Skeleton,
                              SkeletonList, StatusView, EmptyView, ErrorView, AsyncView, SignInRequired, showSnack,
                              SectionHeader, VChip, ChipRow, VBadge, RatingPill, Stepper2, VAppBar, BottomActionBar,
                              VMap/VMapMarker/MapController/LatLng (OSM, dark tiles in dark mode)
  core/widgets/catalog_card.dart  CatalogCard, CatalogTile, FavoriteButton, BookabilityBadge, openCatalogItem
  data/catalog.dart         CatalogItem/CatalogType/Bookability/CatalogQuery, catalogListProvider(query), catalogDetailProvider(slug)
  data/favorites.dart       favoritesProvider (optimistic toggle)
  features/<feature>/…      one folder per feature (screens, widgets, repository, models)
test/support/test_app.dart  pumpScreen(tester, widget, backend: FakeBackend({...}), signedIn: true)
```

## Rules for every agent

1. **Only edit files inside your assigned folders.** `core/`, `data/`, `app/`, `pubspec.yaml`, `main.dart`, Android/iOS config belong to the lead. If you need a change there (new dependency, shared widget fix, new route), put a local version in your feature folder and list the request in your final report. Never run `flutter pub add`.
2. **Keep the stub class names and constructor signatures** in your screen files — the router depends on them. You may add files freely inside your folder.
3. **Look**: always use tokens (`context.vc.*`, `VBrand.*`, `context.tt.*`), never hard-coded greys/whites, so dark mode works. Test both themes. Gutter = `VSpace.gutter` (16). Cards radius 20, pills for buttons/chips. Tab screens (home/explore/trips/profile) draw behind the floating nav bar: end scrollables with `SizedBox(height: VSpace.navClearance)` padding.
4. **Mobile UX**: thumb-friendly (≥ 44 px targets), primary action in a `BottomActionBar` or sticky bottom; filters/forms in `showModalBottomSheet(isScrollControlled: true, useSafeArea: true)`; `RefreshIndicator` on lists; skeletons while loading; `AsyncView` for errors with retry; keyboard-safe forms (`SingleChildScrollView` + `MediaQuery.viewInsets`); `Hero` for images going to detail; subtle `flutter_animate` entrance (`.animate().fadeIn(duration: 250.ms).slideY(begin: .05)`) — keep it smooth, no heavy animations on long lists (only first ~6 items).
5. **Honest data (project rule D-023)**: never invent ratings, prices, photos, reviews, availability, or open/closed states. Missing → hide it or show "Chưa cập nhật". `DISCOVERY_ONLY` items show "Chỉ tham khảo" and can't be booked. VND has no minor unit (never divide by 100).
6. **Backend contract**: read the matching web service in `web/src/services/*.ts(x)` and the NestJS controller/service in `backend/src/**` to get exact request/response shapes. Prefer the endpoints that exist in the controllers (legacy web services call some routes that no longer exist — skip those features or use the real replacement). The dev backend runs at `http://localhost:3000/v1` — you may `curl` public GET endpoints to see real payloads. Don't call mutating endpoints against it.
7. **State**: Riverpod (`flutter_riverpod` 2.x, no codegen). Put API calls in a small repository class per feature with a `Provider`, screens use `FutureProvider.autoDispose(.family)` / `AsyncNotifier`. Auth: `ref.watch(sessionProvider).isAuthenticated`; show `SignInRequired(from: '/route')` for gated screens.
8. **Navigation**: `context.push('/path')` (see the table in `app/router.dart`). Pass complex objects only via `extra` where the router already supports it.
9. **Text**: Vietnamese UI copy, natural and short.
10. **Quality gate before you finish**: `flutter analyze lib/features/<yours> test/features/<yours>` = 0 issues; write widget tests in `test/features/<feature>/` using `pumpScreen` + `FakeBackend` (happy path + empty/error state at least); `flutter test test/features/<feature>` passes. Do not run the whole suite's analyze/fix on other folders.
11. **Secrets**: never print or commit keys; don't read `cau hinh.txt`, `firebase_cauhinh/`, `.env*`, `dart_define*.json`.
12. Don't commit. Don't touch `agent/*.md` (lead updates the board).
