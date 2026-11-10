# CURRENT_WORK.md

> **Rule:** If a task is being worked by another agent, do NOT modify those files. Check this file before claiming any task.

---

# GLOBAL PROJECT STATE

This section describes active coordination state.
It must not be confused with historical roadmap progress.

## Active Tasks

| Phase | Owner                | Status          | Task                                                                                                                         |
| ----- | -------------------- | --------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| C-2026-10-06 | Claude Code | DONE ✅ | Identity management + stays/trending truthfulness continuation — completed 2026-10-07 |
| C-2026-10-07-WEB1 | Claude Code | DONE ✅ | Web slice 1 — demo catalog seed (Da Nang/Hoi An/Hue) + trending/detail backed by real catalog API + anime.js/GSAP animations integrated |
| Public | Claude Code          | DONE            | Localgo Vite client consolidated into canonical `web/`; prior Next.js client preserved at `web-reference-next/` |
| 11    | Claude Code (historical WorkBuddy evidence) | DONE           | Prisma schema/migration applied to configured local Supabase runtime; idempotent demo seed verified                         |
| 39    | WorkBuddy AI         | PARTIAL        | PII/secret redaction, guards, limiter hardening, CI audit done; provider-console and release evidence remain               |
| 13    | WorkBuddy AI         | PARTIAL        | Flutter scaffold, auth, API client, notifications, maps/weather UI; analyze/tests/debug APK pass, device/emulator verification remains |
| 41    | WorkBuddy AI         | PARTIAL        | Web/admin/partner audit done; Flutter/device accessibility/performance verification remains                                |
| 40    | Codex takeover slice | PARTIAL        | Repository CI/CD and Docker readiness verified; real deployment evidence intentionally excluded from current scope          |
| C-2026-10-08-LOCALGO-UPGRADE | Claude Code | IN_PROGRESS 🔄 | Canonical Localgo catalog-backed Home, Explore, Stays, detail, and provider-truthfulness upgrade; fresh Home/Explore/Stays/detail browser smoke is green after removing the Explore news endpoint dependency and adding honest catalog image placeholders. Backend and canonical `web/` only. Prisma/seed runtime remains blocked by missing non-production DB URLs; web lint retains inherited Localgo baseline errors. |
| O-2026-10-09-SIXFIX | OpenCode (user-requested takeover) | DONE ✅ | Six-fix truthfulness completion per `C:/Users/ASUS/.claude/plans/cheerful-fluttering-gem.md`: demo `son-tra-retreat` DISCOVERY_ONLY everywhere, controller filter validation + 400 INVALID_FILTER, truthful/accessible gallery, route-reactive detail fetch, honest rating, `/catalog/:slug` navigation. Backend catalog+location specs 15/15 PASS, backend typecheck/build PASS, `node --check` seed PASS, web typecheck/build PASS, `git diff --check` clean. Browser smoke + Prisma seed execution remain for owner (DB URLs still missing). |
| O-2026-10-09-UXRESTORE | OpenCode (user request) | DONE ✅ | Clone-UI restore + discovery + auth: Trending back to single framer-motion marquee (GSAP/anime.js triple-engine removed), Explore news remounted (D-020 overridden by owner), catalog discovery on q-or-city with address-aware city match, register auto-login + Firebase error messages + PrivateRoute retry UI + guard not-configured warning. Catalog+auth specs 92/92 PASS, both typechecks/builds PASS, `git diff --check` clean. Needs owner: Firebase web config + Google provider + real browser smoke. |
| O-2026-10-09-HUMANCOPY | OpenCode (user request) | DONE ✅ | Human Stays copy (Google-fact descriptions, phone/website, `Nguồn: Google Maps`), right-aligned filter popover, stale `:3010` server diagnosed + rebooted. Catalog spec 10/10, typechecks/build PASS, browser screenshots verified. Owner still must: Google OAuth origins + Firebase authorized domains + Email/Password provider + rotate exposed password. |
| O-2026-10-10-AIPLANFLOW | OpenCode + 3 audit subagents (user request) | DONE ✅ | Real LLM planning wired (Claude/9Router orders grounded candidates, numeric refs, tolerant envelope parsing, fail-closed fallback), trip create-first save, honest placeholders, session-source fixes, trip UUID hardening. Full backend suite 47/47 (363 tests) PASS, web typecheck/build PASS, live 9Router plan verified. Test accounts/trips cleaned. Owner retests planner → detail → save in browser. |
| O-2026-10-10-AIBUDGETANDSAVE | OpenCode (user request) | DONE ✅ | Resolved budget review Network Error (dev CORS tolerance + proxy targets) and trip saving error (TripService foreign key existence check + destination fallback + customize/publish route alignment). Backend trip test suites 5/5 PASS, web & backend production builds PASS. |
| N-2026-10-10-NEWSAPI | — | DONE ✅ | Superseded: OpenCode implemented the News module directly (O-2026-10-10-NEWSMOD). Locks released. |
| C-2026-10-11-PLANFLOW | Claude Code | DONE ✅ | Planner→Detail→Save rework: single lodging, scheduled days, snapshot persistence, honest prices, Dashboard per-trip budget/insight, location accuracy. Backend + web tests/builds PASS; logged-in browser smoke remains for owner. |
| C-2026-10-12-MOBILE-REBUILD | Claude Code (lead Opus + Opus/Sonnet/Haiku subagents, owner-requested) | DONE ✅ (113 tests + real-device QA on S21 Ultra; AI provider timeout = owner config) | Rebuild Flutter `mobile/` from scratch to mirror every web feature with web look (light/dark), phone-first UX, real backend. Phase 13 mobile scope re-scoped from WorkBuddy to Claude by owner request. FILES LOCKED: `mobile/**` (old app moved to `mobile/legacy_v1/`). Guide: `mobile/REBUILD_GUIDE.md`. |
| W-2026-10-10-UIHONESTY | Claude Code (Orca worktree vivugo-news-api-2, user-approved) | IN_PROGRESS 🔄 | Honesty cleanup of Dashboard + Review pages. FILES LOCKED for Claude: `web/src/pages/Dashboard/**`, `web/src/pages/Review/**` ONLY (read-only elsewhere, never touch shared services/components). No secrets, no commits outside its branch, typecheck must pass. OpenCode reviews diff before merge. |
| C-2026-11-09-P0FIX | Claude Code (lead + Sonnet subagents, owner-requested) | DONE ✅ | P0 fixes from the 2026-11-09 audit (web + mobile); locks released. Evidence in HANDOFF. Owner: test real sign-in return flows. |

## READY Tasks

List only tasks whose dependencies are satisfied.

- **Localgo Stage 1:** Firebase-backed session shell and `/v1` profile/preferences integration in `VivuGo-localgo-ui/localgo-web/src/`; no root `web/` or `mobile/` changes.
- **UI video-reference slice:** historical WorkBuddy task remains pending until its file scope is explicitly re-scoped.

_No deployment task is active. Backend/mobile local verification is strong. Frontend reachability is blocked by the host safe-delete guard terminating Next.js dev/build cleanup. Remaining local verification depends on a real Firebase ID token for authenticated acceptance, browser/manual runs for the three frontends, and Android emulator/device checks. Production deploy, DNS, HTTPS and VPS/Vercel evidence are intentionally out of scope._

## BLOCKED Tasks

List the active blocked tasks and their blockers.

| Phase | Owner               | Blocker                                                                                                                 | Needed From                                | Resolving Config/File                                                                                 |
| ----- | ------------------- | ----------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ | ----------------------------------------------------------------------------------------------------- |
| 11    | WorkBuddy AI        | `backend/.env.local` has `localhost:5432`; real Supabase `DATABASE_URL`/`DIRECT_URL` with password are not configured   | Project owner / Supabase connection dialog | Put real values only in ignored `backend/.env.local`                                                  |
| 13    | WorkBuddy (partial) | Firebase client config missing (Android package name, SHA-1/SHA-256, `google-services.json`/`GoogleService-Info.plist`) | Project owner / Firebase console           | `mobile/android/app/google-services.json`, `mobile/ios/Runner/GoogleService-Info.plist`               |
| 42    | WorkBuddy AI        | Prisma migrations and seed are absent; verified Supabase `DATABASE_URL`/`DIRECT_URL` are unavailable                    | Project owner / Supabase connection dialog | Ignored `backend/.env.local`, then reviewed `backend/prisma/migrations/` and `backend/prisma/seed.ts` |

## Historical Progress

Historical roadmap phases do NOT define the current active phase.

The active task is determined by:

1. `TASK_BOARD.md`
2. `CURRENT_WORK.md`
3. dependency state

## Auto-Resume Rule

When an agent resumes the project, it must not assume that the currently listed task is the only task available.

If the current task is `BLOCKED`, the agent must scan the entire `TASK_BOARD.md` for other eligible tasks owned by itself. It must ignore another agent's exclusive tasks, incomplete dependencies, and any task that would require bypassing a blocker. Only if no eligible task exists should the agent report `IDLE`.

WorkBuddy AI may own multiple phases simultaneously. Historical handoffs may mention DeepSeek, but DeepSeek is inactive and never a current execution dependency. Completed phases live in `HANDOFF.md` and the roadmap checklist; they are history, not current work.

---

## Format

Each active task must record: **Agent / Task / Phase / Status / Started / Files being modified / Dependencies / Expected handoff**.

---

## Active Tasks — Historical Locks

The entries below are retained for traceability. Current execution is the C-2026-10-08-LOCALGO-UPGRADE task in the global state table above.

### 0. WorkBuddy AI — Video-reference UI adaptation

| Field | Value |
| --- | --- |
| **Agent** | WorkBuddy AI |
| **Task** | Adapt selected-location planning patterns from the isolated video prototype into web Explore and mobile Explore without copying desktop layout |
| **Phase** | 41 / local UI slice |
| **Status** | PARTIAL — Explore selection dock completed; planner handoff and mobile bottom-sheet itinerary remain |
| **Started** | 2026-10-05 |
| **Files being modified** | `web/src/app/explore/page.tsx`, `web/src/components/explore/explore-results.tsx`, `mobile/lib/main.dart` |
| **Dependencies** | Existing catalog/map/planner contracts; no architecture change |
| **Expected handoff** | Continue with selected IDs in planner request and mobile planner map + draggable sheet |

### 1. WorkBuddy — Flutter scaffold & verification

| Field                    | Value                                                                                                                                |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| **Agent**                | WorkBuddy                                                                                                                            |
| **Task**                 | Flutter app scaffold & SDK verification                                                                                              |
| **Phase**                | 13                                                                                                                                   |
| **Status**               | BLOCKED/PARTIAL                                                                                                                      |
| **Started**              | 2026-09-19                                                                                                                           |
| **Files being modified** | `mobile/pubspec.yaml`, `mobile/lib/`, `mobile/android/`, `mobile/ios/` (no changes while blocked)                                    |
| **Dependencies**         | Phase 09 (monorepo scaffold) — DONE. Blocked on Firebase client config (Android package name, SHA-1/SHA-256, `google-services.json`) |
| **Expected handoff**     | WorkBuddy AI continues backend/API integration directly; no DeepSeek handoff required                                                |

### 2. WorkBuddy AI — Security hardening takeover (Phase 39)

| Field                    | Value                                                                                                                                                                                                                                                 |
| --- | --- |
| **Agent** | WorkBuddy AI |
| **Task** | Security hardening audit and implementation in `backend/src/common/` and backend modules |
| **Phase** | 39 |
| **Status** | PARTIAL |
| **Started** | 2026-09-19 |
| **Files being modified** | `backend/src/common/`, `backend/src/auth/`, `backend/src/main.ts`, `.env.example`, `.github/` |
| **Dependencies** | Phases 12, 25, and 37 — DONE |
| **Completed slice** | PII/secret redaction utility + tests; actual RolesGuard/Firebase guard tests; limiter TTL cleanup, env limits, health bypass and trust-proxy wiring; npm audit script, Dependabot config and CI audit job. TypeScript and 19 suites / 102 tests pass. |
| **Remaining slices** | Provider key restrictions, RLS confirmation, external quota alerts, container/history evidence, and production multi-instance rate-limit store. |
| **Blocker** | Remaining items require external provider consoles or broader release/security evidence; not blocked by inactive agents. |
| **Expected handoff** | WorkBuddy AI continues the remaining security audit when external provider evidence and release scope are available |

### 3. WorkBuddy — Accessibility, performance and animation polish (Phase 41)

| Field                    | Value                                                                                                                                            |
| --- | --- |
| **Agent** | WorkBuddy |
| **Task** | Complete remaining Flutter/device accessibility and performance verification |
| **Phase** | 41 |
| **Status** | BLOCKED |
| **Started** | 2026-09-19 |
| **Files being modified** | `mobile/` (verification only; no changes while blocked) |
| **Dependencies** | Phase 35 — DONE. Web/admin/partner portion complete. Remaining Flutter/device verification is blocked by Phase 13 Firebase client configuration. |
| **Expected handoff** | Resume verification after Firebase client configuration is supplied; then close Phase 41 DoD |

### 4. WorkBuddy — Shared Phase 38 candidate (not claimable)

| Field                    | Value                                                                                                                                                                          |
| --- | --- |
| **Agent** | WorkBuddy / Shared Primary candidate |
| **Task** | Phase 38 board/runbook conflict requires owner resolution before claim |
| **Phase** | 38 |
| **Status** | BLOCKED — documentation conflict |
| **Started** | 2026-09-19 |
| **Files being modified** | None |
| **Dependencies** | Board says Phase 35 DONE; detailed runbook maps Phiên 38 to review eligibility/profile, not performance optimization/caching. Shared Primary/Secondary boundaries are missing. |
| **Expected handoff** | Project owner/roadmap maintainer must reconcile the board and runbook before any claim |

### 5. WorkBuddy AI takeover — Supabase schema push (Phase 11 completion)

| Field                    | Value                                                                                                     |
| --- | --- |
| **Agent** | WorkBuddy AI |
| **Task** | Take over Phase 11: verify configuration, apply Prisma schema, seed data, and migration checks |
| **Phase** | 11 |
| **Status** | BLOCKED — external DB credential audit complete; live DB work cannot proceed without real URLs |
| **Started** | 2026-09-19 |
| **Files being modified** | `backend/prisma/` and ignored `backend/.env.local` only when real connection strings are available |
| **Dependencies** | Schema validates locally. `cau hinh.txt` contains Supabase project URL/keys but no `DATABASE_URL` or `DIRECT_URL`; local env points to localhost and is not a substitute. |
| **Expected handoff** | WorkBuddy will resume as soon as the real Supabase pooler/direct URLs are present in ignored runtime configuration; no DeepSeek handoff required |

---

## Recently Completed (context for next agent)

### Historical — DeepSeek Firebase Auth + RBAC enforcement (Phase 12)

| Field | Value |
| --- | --- |
| **Agent** | DeepSeek |
| **Task** | Firebase Auth integration + RBAC guards |
| **Phase** | 12 |
| **Status** | DONE |
| **Completed** | 2026-09-19 |
| **Files changed** | `backend/src/auth/` (8 new files), `backend/src/app.module.ts`, `backend/src/common/express.d.ts`, `backend/tsconfig.json`, `backend/package.json` |
| **Tests** | 15 suites, 84/84 PASS. Typecheck: 0 errors |
| **Handoff to** | WorkBuddy AI (current primary; mobile and backend can continue directly) |

See `HANDOFF.md` for details.

---

## File Lock Notice

The following files are being modified and should NOT be touched by the other agent until handoff:

- **Claude Code holds:** no current exclusive lock; C-2026-10-06 work is complete and released.
- **WorkBuddy AI holds:** no current exclusive lock; historical root `web/`/`mobile/` work is released and must not be treated as an active dependency.
- **DeepSeek Harness holds:** none; historical ownership does not create a lock.

## Verified State Override — 2026-09-20

- Phase 11 is no longer blocked on database credentials: the Supabase connection was verified with a read-only query, the initial Prisma migration was applied, and migration status is up to date. Migration rehearsal and complete catalog seed remain open.
- Phase 42 is `PARTIAL`: `backend/prisma/migrations/202609200001_init/` and `backend/prisma/seed.mjs` exist; the opt-in seed ran twice without duplication. No real catalog records were invented.

The older blocked rows above are historical context and are superseded by this verified-state override: Phase 11 has a live migration/status verification, while Phase 42 remains PARTIAL because deployment, catalog provenance, backup/restore, and non-destructive rehearsal evidence are still open.

## User-directed Local Release Candidate Slice — 2026-09-20

- **Agent:** WorkBuddy AI
- **Status:** IN_PROGRESS
- **Scope:** Connect public Explore and AI Planner/Itinerary flows to the local backend; document the evidence-based feature audit and manual checklist.
- **Files changed:** `web/src/app/explore/page.tsx`, `web/src/app/planner/page.tsx`, `web/src/app/itinerary/page.tsx`, `web/src/app/layout.tsx`, `web/src/app/page.tsx`, `web/src/app/not-found.tsx`, `README.md`, `docs/LOCAL_RELEASE_CANDIDATE_AUDIT.md`, `docs/LOCAL_MANUAL_TEST_CHECKLIST.md`.
- **Verification:** Workspace typecheck, backend tests (19 suites / 102 tests), backend build, web/admin/partner builds, format check, and local backend catalog/planner/availability smoke checks pass. Weather provider, Prisma migration status, AI provider smoke, Firebase auth, and Flutter device verification remain blocked or partial as documented.
- **Non-scope:** VPS, Vercel, DNS, HTTPS, production deployment, and unrelated infrastructure work.

## Weather Provider Manager — 2026-09-20

- **Agent:** WorkBuddy AI
- **Status:** PARTIAL
- **Scope:** Open-Meteo default provider, WeatherAPI secondary provider, normalized weather response, provider-aware cache, automatic fallback, persisted `system_settings` configuration, protected Admin API/UI, Traveler place weather panel, and AI tool integration.
- **Verification:** Backend typecheck passed; 25 suites / 120 tests passed; Open-Meteo passed through `/v1/weather`; `weather.get` passed through `WeatherService`; WeatherAPI direct smoke passed without logging credentials; unauthenticated Admin config request was denied.
- **Blockers:** Current ignored Prisma URLs still target unreachable local PostgreSQL, so provider selection persistence cannot be smoke-tested against the database. Admin Firebase client/session is not wired, so the UI cannot yet obtain the bearer token required by the protected endpoints.
- **Non-scope:** No deployment, commit, push, or production provider configuration.

## Database/catalog continuation — 2026-09-20

- **Status:** IN_PROGRESS/PARTIAL.
- **Completed:** Supabase pooler configuration verified locally; Prisma migration status is up to date; `/health/ready` now performs a real database probe; seed is idempotent; public catalog reads persisted Prisma rows with demo fallback.
- **Evidence:** Backend typecheck/build PASS; 25 suites / 121 tests PASS; persisted catalog endpoint smoke PASS; secret/config files remain ignored.
- **Remaining:** Persist booking, availability, trips, payment, claims/listings, and community domains; wire authenticated Firebase sessions for Admin/Partner/Traveler.

## Booking & Payment Prisma persistence — 2026-09-20

- **Agent:** WorkBuddy AI
- **Status:** DONE (local slice).
- **Scope:** Replace in-memory `BookingService`/`PaymentService` storage with Prisma-backed persistence on the existing schema, preserving routes, domain types, transactional holds, and idempotency.
- **Files changed:** `backend/src/booking/{booking.service.ts,booking.controller.ts,booking.module.ts,booking.service.spec.ts,booking.module.spec.ts}`, `backend/src/payments/{payment.service.ts,payment.controller.ts,payment.module.ts,payment.service.spec.ts}`.
- **Verification:** Backend typecheck PASS; 26 suites / 160 tests PASS; backend build PASS.
- **Non-scope:** No deployment, web, mobile, schema/migration, or seed changes. Live database smoke not run in this session.

## Admin/Partner local auth & session UX — 2026-09-20

- **Agent:** WorkBuddy AI
- **Status:** DONE (local slice).
- **Scope:** Firebase email sign-in/sign-out, a session-aware route gate, and an authenticated API client with Firebase ID token injection for the Admin and Partner portals. Reuses the existing backend `POST /v1/auth/session` contract.
- **Files changed:** `admin/src/lib/{api-client.ts,session.tsx}` (new), `admin/src/components/auth-gate.tsx`, `admin/src/app/layout.tsx`, `admin/src/app/weather-settings/page.tsx`, `partner/src/lib/{api-client.ts,session.tsx}` (new), `partner/src/components/auth-gate.tsx`, `partner/src/app/layout.tsx`, `partner/src/app/weather-settings/page.tsx`, `.env.example`.
- **Verification:** Admin and Partner typecheck PASS; Admin and Partner ESLint PASS; Admin and Partner production build PASS. No unit-test runner is configured in `admin`/`partner`, so verification is typecheck + lint + build.
- **Non-scope:** No deployment, backend, schema, or route-contract changes; live sign-in against a running backend/Firebase was not exercised.

## Mobile local auth & session integration — 2026-09-20

- **Agent:** WorkBuddy AI
- **Status:** DONE (local slice).
- **Scope:** Firebase email login/register/logout UI, a session controller mirroring the Admin/Partner pattern, and an authenticated API client with Firebase ID token injection for the Flutter app. Reuses the existing backend `POST /v1/auth/session` contract and preserves the existing navigation shell. Also corrects the Trips call to `GET /v1/trips`, which derives the owner from the bearer token rather than a query parameter.
- **Files changed:** `mobile/lib/{api_client.dart,session.dart,auth_view.dart}` (new), `mobile/lib/main.dart`, `mobile/test/widget_test.dart`, `mobile/test/{api_client_test.dart,auth_view_test.dart,session_controller_test.dart,support/fake_auth.dart}` (new).
- **Verification:** `flutter analyze` PASS (0 issues); `flutter test` PASS (28 tests across 4 suites). No device/emulator build.
- **Non-scope:** No deployment, backend, schema, route-contract, or seed changes; live sign-in against a running backend/Firebase was not exercised. Phase 13 Firebase client config and Phase 41 device verification remain blocked on external configuration.

## Trip-group + AI Prisma persistence — 2026-09-20

- **Agent:** WorkBuddy AI
- **Status:** DONE (local slice).
- **Scope:** Replace the remaining in-memory AI and trip-grouping storage with Prisma-backed persistence on the existing schema, preserving routes, controller contracts and the existing tests.
- **Files changed:** `backend/src/trips/trip-group.service.ts`, `backend/src/trips/trip-group.service.spec.ts`, `backend/src/trips/trip.module.spec.ts` (new), `backend/src/ai/ai-control.service.ts`, `backend/src/ai/ai-control.controller.ts`, `backend/src/ai/ai-control.service.spec.ts`, `backend/src/ai/ai.module.spec.ts` (new), `backend/src/ai/planner.service.ts`, `backend/src/ai/planner.service.spec.ts`, `backend/src/ai/ai.controller.ts`, `agent/DECISIONS.md`.
- **Verification:** Backend typecheck PASS; 28 suites / 182 tests PASS; backend build PASS; ESLint PASS on `src/ai` and `src/trips`. 15 new tests cover the Prisma grouping path, the persisted control snapshot, `ai_runs` traces, and module wiring (proving `PrismaService` is injected rather than silently falling back).
- **Persistence map:** grouping → `trip_groups` + `trips.trip_group_id`/`fingerprint`/`fingerprint_version`; AI control config → `system_settings['ai.control.config']`; planner traces → `ai_runs` (authenticated actors only).
- **Limitations:** No trip-verification-evidence table (verification stays in memory); `ai_runs.user_id` / `ai_prompts.created_by` are NOT NULL user FKs so anonymous planner calls keep the in-memory trace window; `ai_*` tables cannot hold the full control snapshot; `system_settings.updated_by` is null (no actor on the AI-control endpoints). See `agent/DECISIONS.md` D-011.
- **Non-scope:** No deployment, schema/migration, seed, web/mobile UI, or route-contract changes; no live database smoke in this session.

## Web traveler community/trips/bookings/checkout integration — 2026-09-20

- **Agent:** WorkBuddy AI
- **Status:** DONE (local slice).
- **Scope:** Replace the remaining demo/local-only behavior in the public web traveler flows with authenticated backend API calls against the existing controller contracts, and add loading/error/empty states. Excludes deploy.
- **Files changed:** `web/src/lib/api-client.ts`, `web/src/app/community/page.tsx`, `web/src/app/bookings/page.tsx`, `web/src/app/checkout/page.tsx`, `web/src/app/itinerary/page.tsx`, `web/src/app/accommodations/[slug]/page.tsx`.
- **Verification:** web `npm run typecheck` PASS; web `npm run lint` PASS; web `npm run build` PASS.
- **Limitations:** `room-demo-garden` remains the only room type the public checkout can reference because no public room-type listing endpoint exists; the community feed author is rendered as a stable `@<ownerId>` handle because `CommunityEntry` does not expose a display name; `trip` ratings remain in memory on the backend by design.

## Localgo canonical web migration — 2026-10-06

- **Agent:** Claude Code
- **Status:** STAGED — staging complete: 515 files staged (119 tracked + 396 new Localgo web files + 52 reference-web + 197 project files). Secret/generated-file scans clean; staged `firebase-config.json` excluded. Updating HANDOFF.md evidence; commit pending.
- **Scope:** Consolidated the cloned Localgo Vite/React client into `web/`; preserved the prior Next.js client under `web-reference-next/`; integrated Firebase session/profile/password-reset behavior; removed unsupported favorites and phone-profile assumptions; updated root scripts, docs, and static Vite/Nginx serving.
- **Verification:** Canonical web `npm run typecheck` PASS; `npm run build` PASS; migration-touched web files targeted ESLint PASS. Full web lint remains failing with approximately 424 inherited Localgo errors and is documented as a pre-existing baseline issue. Backend `tsc --noEmit`, `nest build`, and Jest completed; admin and partner typecheck/build PASS.
- **Known issues:** Favorites backend routes are absent, so the client shows an explicit unavailable state. Sass deprecation and unresolved runtime asset warnings remain non-blocking. No live Firebase acceptance, Docker image build, mobile device verification, commit, or push.
- **Remaining work:** Review untracked/generated files, confirm the package-lock dependency delta, update the roadmap/decision/handoff evidence, stage only the intended migration candidate, run secret/generated-file scans, then create a local commit with the required attribution. Do not push.
