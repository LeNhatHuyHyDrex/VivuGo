# VivuGo local release-candidate status — 2026-09-21

## PASS

- Media route ordering fixed: static Admin moderation routes now precede the generic public owner route.
- Backend media workflow is implemented locally: Partner sign/confirm scope, Cloudinary metadata verification, persisted gallery state, cover/order/archive operations, Admin approval/rejection with required reason, and public filtering/order behavior.
- Partner gallery UI includes authenticated loading, direct signed Cloudinary upload, real progress, preview, retry-visible failure state, moderation status/rejection reason, cover, reorder, and archive actions.
- Admin media moderation UI and navigation are implemented with queue filtering, accommodation filter, large preview, approval/rejection dialog, rejection reason validation, loading/empty/error/retry states.
- Backend typecheck, tests, and build: pass.
- Fresh backend acceptance harness against configured local Supabase runtime: **33 PASS, 0 FAIL, 8 SKIP**.
- Acceptance public/persisted checks: health/readiness, Swagger, catalog filters/detail, weather normalization, map contract and radius validation, grounded AI search/planner, availability, anonymous RBAC gates.
- Flutter `analyze`: pass, no issues.
- Flutter full `test`: pass, **51 tests**.
- Notification widget tests: pass, **6 tests**, covering loading, success, empty, error/retry, mark-read, refresh-after-mark-read.
- Flutter debug Android APK: pass with JDK 21; output `mobile/build/app/outputs/flutter-apk/app-debug.apk`.
- Web/admin/partner typecheck: pass.
- Firebase wiring inspection: web/admin/mobile client configuration is present; Android `google-services.json` is present; backend Firebase Admin verification and role-based guards are wired.
- Local database persistence: acceptance read paths returned persisted seeded catalog and inventory data; readiness database check passed.

## FAIL

- Backend production build command did not complete because its prebuild cleanup was stopped by `SAFE_DELETE_BULK_CONFIRM_REQUIRED`; this is an environment cleanup failure, not a TypeScript compilation failure.


## BLOCKED

- Live Cloudinary upload/provider verification was not performed; no authenticated Partner session was available to execute the UI flow. No fake `MediaAsset` records were inserted.
- Firebase-authenticated Partner/Admin moderation E2E was not performed; no real test account/session interaction was available and no token was invented or bypassed.
- Normal Prisma client generation remains blocked by the Windows/WorkBuddy EPERM rename guard; `prisma generate --no-engine` passed and refreshed generated types without replacing the locked native engine.
- Browser verification remains blocked: the requested Playwright CLI was not available in PATH, and the known Next.js Safe-Delete Guard blocks portal build/dev cleanup.

- Web/admin/partner direct `next build`: source compilation, lint/type validation, and static page generation complete, then the WorkBuddy host safe-delete guard blocks Next.js cleanup of generated `.next/.../export` output. This is environment/tooling cleanup failure, not a TypeScript or application compilation error. The three builds were retried with clean alternate output directories and reached the same cleanup guard. The same guard terminates all three `next dev` processes while cleaning `.next/trace`, so browser reachability cannot be validated in this environment. Investigation confirmed injected WorkBuddy safe-delete environment variables, no listening portal ports or Node processes, writable generated directories, and trace files available for exclusive read/write access; there is no evidence of a Windows lock or permission failure.
- Android doctor reports missing Android SDK command-line tools. APK build still succeeds with the installed SDK/JDK.
- Backend authenticated acceptance requires a real Firebase ID token; no token was invented or bypassed.
- iOS Firebase client plist is absent, so iOS Firebase/device verification is blocked.

## NOT TESTED

- Manual full acceptance checklist remains intentionally NOT TESTED. See `docs/LOCAL_MANUAL_TEST_CHECKLIST.md`.
- Traveler Web, Admin, Partner browser sessions could not remain running: each `next dev` process started successfully, then was terminated by the same safe-delete guard during `.next/trace` cleanup.
- Firebase login/session persistence and authenticated Traveler/Admin/Partner flows were not exercised end-to-end.
- Android emulator/physical-device interaction, permissions, accessibility, and performance were not manually verified.
- Provider-console verification for Google Maps, Cloudinary, PayOS, email, and external AI credentials was not performed.
- Review every manual feature listed in the checklist: auth, Explore/maps, weather settings, planner/itinerary, accommodation, booking/payment, trips, community, reviews, notifications, claim/evidence flows.

## Environment note

The original Android build failure was an invalid `JAVA_HOME` pointing to JDK 8. Using the installed JDK 21 resolved it. No deployment, commit, push, reset, or revert was performed.
