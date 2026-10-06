# DECISIONS.md — VivuGo Coordination Decisions & Conflicts

> This is a coordination record, not a replacement for official ADRs. Official architecture decisions remain in `docs/architecture/adr/`.

## Decision D-001 — Roles are repository-defined

- **Date:** 2026-09-19
- **Decision:** Agent role is determined by `agent/TASK_BOARD.md` and `agent/AGENT_COORDINATION.md`, never by model/provider name.
- **Reason:** Host agent and underlying model are different concepts. File-defined ownership prevents accidental cross-domain work.
- **Impact:** Every task claim must name WorkBuddy, DeepSeek, or Shared and identify file/subtask scope.

## Decision D-002 — Ownership mapping 00–45 follows the requested allocation

- **Date:** 2026-09-19
- **Decision:** Use the explicit user mapping in `TASK_BOARD.md`: backend/data/security/infra → DeepSeek; UI/Figma/mobile/web visual → WorkBuddy; cross-domain → Shared.
- **Reason:** This preserves domain boundaries and does not change roadmap business content.
- **Impact:** Shared phases require primary/secondary ownership; neither agent may redesign the other domain.

## Decision D-003 — Phase 11 remains partial, not falsely DONE

- **Date:** 2026-09-19
- **Decision:** Keep Phase 11 PARTIAL until the P0 schema is applied to a real Supabase database and seed/migration up-down checks pass.
- **Evidence:** `prisma validate`, `format`, and `generate` pass. `cau hinh.txt` contains the Supabase project URL and keys, but no `DATABASE_URL` or `DIRECT_URL`; the ignored local backend environment points to localhost and is not a substitute.
- **Required resolver:** WorkBuddy AI needs the real Supabase pooler/direct connection strings in ignored runtime configuration. This is an external credential dependency, not a DeepSeek dependency.

## Decision D-004 — Runbook duplicate headings are a documentation conflict

- **Date:** 2026-09-19
- **Conflict:** `Lo_trinh_code_chi_tiet.md` contains duplicate `## Phiên 16` headings and duplicate blocks for `## Phiên 30`, `## Phiên 31`, `## Phiên 32`, and `## Phiên 33`.
- **Decision:** Do not silently merge or delete either block in this coordination task. Treat the roadmap checklist plus both runbook blocks as source material and record the conflict here.
- **Required resolver:** Project owner/roadmap maintainer must reconcile the runbook in a later documentation task.

## Decision D-005 — Phase 13 checklist/source mismatch

- **Date:** 2026-09-19
- **Conflict:** `Lo_trinh_code.md` still shows Phase 13 unchecked, while mobile scaffold code exists from later mobile work and Flutter SDK has now been installed at `C:/Users/ASUS/flutter` (Flutter 3.47.5 / Dart 3.13.4).
- **Decision:** Keep Phase 13 IN_PROGRESS until WorkBuddy runs the required Flutter verification and resolves Firebase client configuration requirements. Do not mark DONE based on code presence alone.
- **Required resolver:** WorkBuddy; required config includes Android package name, SHA-1/SHA-256, and client config files.

## Decision D-006 — In-memory repositories are implementation gaps, not architecture rewrites

- **Date:** 2026-09-19
- **Conflict:** Several backend domains (claims, bookings, payments, listings, trips) still use in-memory repositories in parts of the implementation, while the target architecture requires Prisma/PostgreSQL persistence.
- **Decision:** Record as follow-up implementation work under the assigned DeepSeek phases. Do not redesign architecture or migrate DB during coordination setup.
- **Required resolver:** DeepSeek, cross-checking `docs/database/ERD.md`, API contracts, and existing tests before replacing each repository.

## Decision D-009 — WorkBuddy AI was the primary execution agent (historical)

- **Date:** 2026-09-19
- **Decision:** Historical WorkBuddy AI work could take over tasks previously attributed to DeepSeek. DeepSeek Harness remains inactive.
- **Reason:** This preserved progress before the project-owner reassignment on 2026-10-06.
- **Impact:** The decision is retained as history; current ownership is superseded by D-016.

## Decision D-017 — Localgo becomes the canonical monorepo public web client

- **Date:** 2026-10-06
- **Decision:** The canonical public client is now the Localgo Vite/React application under `web/`. The previous root Next.js client was moved to `web-reference-next/` and remains recoverable for rollback/reference; it is not built or served by the public-web scripts.
- **Reason:** The project owner explicitly requested that all active work remain inside the single `VivuGo` directory and that the cloned Localgo interface itself be used as the public UI.
- **Scope:** The migration copies Localgo source/assets/configuration without `node_modules`, build output, local env files, or credentials. Root workspace scripts, Docker web serving, README, environment strategy, and product context now describe the Vite client. Backend, admin, partner, mobile, auth authority, API contracts, and security boundaries remain unchanged except for the client integration fixes documented in this slice.
- **Rollback:** Restore `web/` from `web-reference-next/` or use Git history; no old web source was deleted.
- **Verification required:** Canonical web typecheck/lint/build plus backend focused/full tests and build must pass before this decision is treated as release-ready. No push is performed by this decision.

## Decision D-016 — Claude Code primary and Localgo is the staged public client

- **Date:** 2026-10-06
- **Decision:** Claude Code is the current primary execution agent. The cloned Vite/React Localgo app at `VivuGo-localgo-ui/localgo-web` is the primary public client for staged integration, preserving its existing glassmorphism, motion, imagery, interactions, and theme. The root Next.js `web/` app remains available as a compatibility/reference client until a separately verified parity and retirement decision.
- **Reason:** The project owner explicitly reassigned primary operation to Claude Code and required using the cloned interface itself rather than recreating its style in another application.
- **Constraints:** Existing root `web/` and `mobile/` locks are not silently overridden; they must be explicitly re-scoped before modification. Backend authority, Firebase/RBAC, provenance, bookability, inventory, payment/webhook, and security rules remain unchanged. Missing credentials and unmet verification DoD remain blockers.
- **Discovery rule:** SerpApi is the required external discovery provider. SerpApi records remain `EXTERNAL_DISCOVERY` / `DISCOVERY_ONLY`; provider labels must not claim Google Places unless the record actually came from Google Places.
- **AI route compatibility:** Existing `/v1/ai/control*` routes remain supported while the documented `/v1/admin/ai/*` route naming is reconciled in a later scoped API decision; no client may silently assume the unimplemented route family.

## Decision D-008 — Phase 38 allocation conflicts with the detailed roadmap

- **Date:** 2026-09-19
- **Conflict:** `agent/TASK_BOARD.md` defines Phase 38 as Shared “Performance optimization & caching” with dependency 35, while `Lo_trinh_code_chi_tiet.md` defines Phiên 38 as “Review eligibility và profile.” The board also lacks the explicit Primary/Secondary file and subtask boundary required for a Shared claim.
- **Decision:** Do not claim, change status, or implement Phase 38 until the project owner/roadmap maintainer reconciles the task definition and records a WorkBuddy/DeepSeek file-subtask split.
- **Impact:** When WorkBuddy resumes while Phases 13 and 41 are blocked, Phase 38 is not an eligible fallback despite Phase 35 being DONE. The agent must report no safely claimable WorkBuddy task rather than bypass the shared-task protocol.
- **Required resolver:** Project owner/roadmap maintainer; update the board/runbook mapping and explicit Shared scope.

## Decision D-007 — No feature implementation in coordination setup

- **Date:** 2026-09-19
- **Decision:** This task creates/updates coordination documentation only. No UI, backend logic, schema, migration, dependency, or architecture changes are made.
- **Impact:** Feature work starts only after an agent claims a READY task through the workflow.

## Decision D-010 — Board numbering is the execution source of truth for deployment

- **Date:** 2026-09-20
- **Conflict:** `Lo_trinh_code_chi_tiet.md` names the CI/CD runbook section “Phiên 42”, while `agent/TASK_BOARD.md` names the deployment/CI task Phase 40 and reserves Phase 42 for final backend migration and seed data.
- **Decision:** Keep the board numbering unchanged for execution. Record the CI/CD work as Phase 40, and do not treat the roadmap section number as permission to mark Phase 42 migration work complete.
- **Impact:** Phase 40 is `PARTIAL`; Phase 42 is `BLOCKED` until reviewed Prisma migrations/seed and real database connection strings exist.

## Decision D-011 — AI/trip-group persistence uses the schema as-is; gaps are recorded, not patched

- **Date:** 2026-09-20
- **Context:** Completing Prisma persistence for the remaining in-memory AI and trip-grouping services without changing the schema, routes, or UI.
- **Decisions:**
  1. Trip grouping persists through `trip_groups` + `trips.trip_group_id` / `trips.fingerprint` / `trips.fingerprint_version` / `trip_groups.member_count`. `TripGroupService` keeps an in-memory path only when `PrismaService` is not injected (unit tests).
  2. AI control configuration persists as JSON in `system_settings` under `ai.control.config`, the same approach as `weather.provider.config`. The `ai_providers` / `ai_models` / `ai_prompts` / `ai_tool_policies` tables cannot represent the full snapshot: `ai_models` has no temperature column, `ai_tool_policies` has no allowed-actors/retries/schema-version columns, and `ai_prompts.created_by` is a NOT NULL user FK the unauthenticated control endpoints cannot supply.
  3. Planner traces persist to `ai_runs` (the ERD §10 trace store) only when an authenticated actor is available, because `ai_runs.user_id` and `ai_prompts.created_by` are NOT NULL user FKs. Anonymous calls keep the bounded in-memory trace window. `AiController` reads the optional actor from the already-registered global `OptionalAuthGuard`; no guard was added and anonymous access is unchanged.
- **Known schema gaps (not patched in this slice):**
  - No trip-verification-evidence table. `trips.is_verified` / `trips.verified_reason` only hold a status mirror, so `TripGroupService` verification evidence remains in memory and is not restart-safe.
  - `system_settings.updated_by` is left null for AI-control writes because those endpoints have no actor.
- **Reason:** AGENTS.md forbids schema/architecture changes and UI work inside this backend slice, and requires conflicts/limitations to be recorded rather than resolved unilaterally.
- **Required resolver:** Project owner/roadmap maintainer decides whether to add a trip-verification-evidence table, actor attribution on the AI-control endpoints, and AI metric aggregation from `ai_runs` / `ai_usage_daily`.

## Decision D-012 — Admin/Partner UI integrates only against endpoints that exist

- **Date:** 2026-09-20
- **Context:** Wiring the remaining Admin and Partner pages to the authenticated `apiClient`, matching the earlier public-web traveler integration slice.
- **Conflict:** `docs/api/API_CONTRACT.md` §2.8–2.10 documents a full Admin/Partner surface, but the backend implements only a subset. Implemented and reachable from the portals: `GET/POST /v1/ai/control*`, `GET/PATCH /v1/admin/weather*`, `POST /v1/partner/claims`, `GET /v1/partner/claims/:id`, `POST /v1/partner/claims/:id/submit`, and `/v1/partner/accommodations/:id/{readiness,room-types,activate,suspend,policies}`. Not implemented: `/v1/admin/overview`, `/v1/admin/claims*`, `/v1/admin/bookings*`, `/v1/admin/payments*`, `/v1/partner/bookings*`, `GET /v1/partner/accommodations` (index), `POST /v1/partner/claims/:id/evidence`, and `POST /v1/partner/places/search`.
- **Additional gap:** `ClaimController` and `ListingController` derive the acting partner from the `x-user-id` header with a `demo-partner-user` fallback instead of the Firebase bearer token, which `docs/api/RBAC_MATRIX.md` §3.3 forbids. Authenticated portal requests therefore cannot yet be scoped to the signed-in partner.
- **Decision:** Wire the pages to the endpoints that exist; for the rest, render explicit loading / error / empty / "endpoint not available" states that name the missing route, and never fabricate data or flip booking/claim state in local memory. Do not add or re-scope backend endpoints in this slice, and do not send client-supplied identity headers to work around the token-scoping gap.
- **Impact:** Admin AI Control and Admin Weather settings are fully functional; the Admin dashboard shows real AI + weather signals; Admin claims/bookings and the Partner booking inbox are honest "pending endpoint" states; Partner listings and claim work once the backend scopes `/v1/partner/*` to the bearer token.
- **Required resolver:** Project owner decides whether the next slice implements the documented Admin/Partner read + review endpoints and moves `/v1/partner/*` actor resolution onto the authenticated user.

## Decision D-013 — Admin/Partner read + review endpoints reuse seeded permissions and token-derived scope

- **Date:** 2026-09-20
- **Context:** Implementing the documented Admin/Partner read + review endpoints that the portals already call (`GET /v1/admin/overview`, `/v1/admin/claims*`, `/v1/admin/bookings*`, `/v1/admin/payments*`, `GET /v1/partner/accommodations`, `/v1/partner/bookings*`) and moving `/v1/partner/*` off the `x-user-id` header, without a schema or migration change.
- **Decisions:**
  1. **Permission keys come from the seeded set only.** `docs/api/RBAC_MATRIX.md` §2.5 grants ADMIN the right to read every claim, but §4 defines no `claim.read.global` key. Rather than invent a permission (which would need a seed + role change), `GET /v1/admin/claims` is gated on `claim.approve.global` — the review permission for that queue — mirroring the existing `WeatherAdminController`, which reads configuration under `settings.manage.global`. All other new routes use existing seeded keys: `analytics.read.global`, `claim.reject.global`, `claim.request_info.global`, `booking.read.global`, `payment.read.global`, `payment.reconcile.global`, `accommodation.manage.own_property`, `booking.read.property`.
  2. **Partner scope is derived from the bearer token.** `ClaimController` and `ListingController` now use `@CurrentUser()` and pass the authenticated `user.id` to the services, which resolve the partner profile and filter in the query. The `x-user-id` header and the `demo-partner-user` fallback are removed, per RBAC §3.3. The services keep their existing `partnerUserId` parameter shape, so partner ownership stays enforced inside the service + query layer (RBAC §3.1 layer 3).
  3. **`POST /v1/partner/accommodations/:id/suspend` is gated on `accommodation.manage.own_property`.** RBAC §2.5 lists "Suspend listing" as ADMIN-only and the partner contract in API_CONTRACT §2.8 lists only `activate`, yet the portal already exposes a partner suspend action and the endpoint pre-existed. Gating it on the partner's own-property manage permission preserves the existing route without granting a new cross-partner capability.
  4. **Claim `request-info` uses `NEED_MORE_INFO`.** The persisted enum already has `NEED_MORE_INFO`; it maps back to the domain `IN_REVIEW` for the portals. `addEvidence`, `submit` and `review` now accept `NEED_MORE_INFO` so an information request is actually answerable and re-reviewable instead of dead-ending the claim.
  5. **RBAC §7 audit rows are written to `audit_logs`.** Claim approve/reject/request-info and payment reconcile now write an `audit_logs` row (`claim.approve.global`, `claim.reject.global`, `claim.request_info.global`, `payment.reconcile.global`) through a shared `common/audit-log.ts` helper, in addition to the existing domain audit events. The helper skips non-uuid actors/targets because `audit_logs.actor_id` / `target_id` are uuid columns.
  6. **Manual payment reconcile marks the payment SUCCESS and the booking PAID** via the normal booking state machine with `actorType = ADMIN`. Per RBAC §2.4 payment confirmation comes only from a verified webhook or an admin reconcile; the endpoint refuses an already-reconciled payment and a booking that is no longer awaiting payment.
- **Reason:** AGENTS.md forbids schema/migration/architecture changes in this slice and requires conflicts to be recorded rather than resolved unilaterally; the portals already define the request/response shapes, so the backend was implemented to those shapes.
- **Impact:** The Admin dashboard, claim queue, booking/payment operations, partner listing index and partner booking inbox are now live against the local backend. `POST /v1/partner/claims/:id/evidence` and `POST /v1/partner/places/search` remain unimplemented and still render an explicit "not available" state.
- **Required resolver:** Project owner/roadmap maintainer should decide whether to add a dedicated `claim.read.global` permission to `docs/api/RBAC_MATRIX.md` §4 and `prisma/seed.mjs`, and whether partner-initiated `suspend` should be removed from the partner surface to match RBAC §2.5.


## Decision D-014 — Map rendering is provider-gated; the backend publishes provider state honestly

- **Date:** 2026-09-20
- **Context:** Finishing local maps/location/weather so web and mobile render a real provider basemap where configured, and otherwise state the limitation instead of faking a map.
- **Conflict:** `Lo_trinh_code_chi_tiet.md` Phiên 17 recorded "Không dùng Google Maps/Mapbox/OSM trực tiếp" and Phiên 19 named a Tencent Maps proxy. In contrast, `.env.example` §5 documents the Google Maps Platform key set (`GOOGLE_MAPS_API_KEY_WEB` `[WEB-PUB]`, `GOOGLE_PLACES_API_KEY_MOBILE` `[MOBILE]`), `mobile/pubspec.yaml` already depends on `google_maps_flutter: ^2.10.0`, `mobile/dart_define.dev.json` already carries `GOOGLE_MAPS_API_KEY`, and the roadmap's missing-config table lists "Google Maps JS key (web) + Routes key" as a Phiên 17–19 item.
- **Decisions:**
  1. **Provider-gated rendering, no fake map.** Mobile renders a real `GoogleMap` only when `GOOGLE_MAPS_API_KEY` is present in the build (dependency + key both exist locally). Web renders the Google Maps JS SDK only when `NEXT_PUBLIC_MAP_PROVIDER=GOOGLE_MAPS` **and** `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` are set (neither exists locally). In every other case both clients render an explicit "no provider basemap" surface that plots the real catalog coordinates.
  2. **The backend states provider configuration honestly.** `GET /v1/map/markers` now returns `provider` + `providerConfigured` derived from `MAP_PROVIDER` (default `NONE`) instead of the previous hardcoded `TENCENT_MAPS_PROXY` label that implied a proxy that did not exist. `NONE` is a valid, explicit state. `TENCENT_MAPS_PROXY` remains an accepted value for a future compliant proxy.
  3. **No credential is invented or committed.** The web key is a public, HTTP-referrer-restricted `NEXT_PUBLIC_*` value. The Android `com.google.android.geo.API_KEY` is a manifest placeholder fed from the gitignored `android/local.properties` or the `GOOGLE_MAPS_API_KEY` environment variable; the `mobile/dart_define*.json` files stay gitignored.
  4. **Marker filtering follows the documented contract.** `/v1/map/markers` accepts `radius_km` or an explicit `min_lat/min_lng/max_lat/max_lng` bbox plus `type`/`bookable_only`/`limit`, and validates them (400 on non-numeric or inverted bounds).
- **Reason:** The user-facing requirement is to render a provider map where configured and otherwise make the limitation explicit; the repository already carries the Google Maps dependency and mobile key, so refusing all Google Maps rendering would contradict the actual configuration. AGENTS.md requires the doc/source conflict to be recorded rather than resolved silently.
- **Impact:** Phiên 17's blanket "no Google Maps" note is superseded for provider-gated rendering; the local default renders the explicit limitation surface. Weather panels on web and mobile are wired to `/v1/weather` with loading/error/stale/fallback/source states.
- **Required resolver:** Project owner confirms the final map provider (Google Maps vs Tencent Maps proxy) and supplies `GOOGLE_MAPS_API_KEY_WEB` if web Google Maps rendering is wanted; also supplies the native Android key via gitignored config.

## Decision D-018 — Identity management: no hard-delete; "remove admin" = role revocation + optional suspension

- **Date:** 2026-10-07
- **Decision:** The VivuGo platform does not expose a hard user-deletion operation through the Admin identity UI or the backend OWNER/RBAC API. "Removing" an ADMIN or OWNER is implemented as revoking the relevant role assignment via `POST /v1/admin/identity/users/:id/roles/revoke`, and—when operationally required—suspending the account via `POST /v1/admin/identity/users/:id/status` with `{ status: "SUSPENDED" }`. The user record, audit history, and any remaining roles are preserved. The backend refuses to revoke a user's last role (service-level guard) and refuses suspension by anyone other than an OWNER.
- **Reason:** Hard deletion of user records violates audit and retention obligations (bookings, payments, reviews, claims reference the user row). Destroying RBAC history obscures privilege-escalation forensics. The existing backend service already enforces this; the UI is aligned to it.
- **Impact:** The Admin identity page exposes Grant / Revoke / Suspend / Reactivate only. No delete button is rendered. The confirmation dialog explains that revoking a role does not delete the user record.
- **Hierarchy enforced at backend (UI is convenience only):**
  - OWNER may grant/revoke USER, PARTNER, ADMIN, OWNER.
  - Normal ADMIN may grant/revoke USER, PARTNER only.
  - Only OWNER may suspend or reactivate an account.
  - ADMIN cannot self-escalate (grantRole rejects callerRoles=ADMIN, role=ADMIN/OWNER targeting self).
  - Backend rejects revocation of the user's last role.
- **Required resolver:** If a retention/deletion policy is formally adopted, a separate ADR and database-level cascade strategy are needed before adding a soft-delete endpoint.

## Decision D-019 — Trending fallback cards must not navigate to fabricated attraction IDs

- **Date:** 2026-10-07
- **Decision:** Static fallback entries in `TrendingSection` (shown when `GET /v1/highlights/featured` returns empty or fails) must never set `id` to a made-up numeric value (e.g. 9991, 8881). All eight default entries now carry `isFallback: true` and no `id`. The marquee card `onClick` is conditional: it fires `navigate('/attraction/:id')` only when `!item.isFallback && item.id !== undefined && String(item.id).trim().length > 0`. Fallback cards receive `styles.nonInteractive` (`cursor: default`). API-backed items retain their real backend `id` and can navigate normally.
- **Reason:** Fabricated IDs produce 404/500 errors and mislead users into believing the fallback images represent real catalog records. AGENTS.md forbids inventing backend data.
- **Impact:** Fallback marquee cards are visual-only discovery inspiration. They preserve the full Framer Motion hover-scale and infinite-marquee animation. Non-navigable affordance is communicated via cursor style; no text label is added to avoid cluttering the cinematic UI.
- **Known limitation:** Until the backend attraction catalog is populated with real data, all trending cards will be non-navigable fallbacks.

## Decision D-015 — Claim evidence uses the private proxy upload; metadata registration replaces provider upload

- **Date:** 2026-09-20
- **Context:** Completing the local partner claim evidence flow: `POST /v1/partner/claims/:id/evidence` (API_CONTRACT §3B) plus the partner claim wizard that uploads evidence with real progress/error states. No deployment.
- **Conflict:** The task brief asked for the claim evidence endpoint to use the "Cloudinary signed upload" pattern and the UI to "request signature / upload / attach", while `docs/api/API_CONTRACT.md` §3B mandates a `multipart/form-data` **proxy** upload for claim evidence with server-side magic-byte validation, and `backend/src/media/media.types.ts` states `CLAIM` is intentionally excluded from the public signed direct-upload owner types. `docs/api/API_CONTRACT.md` §1 (line 16) allows both upload modes in general.
- **Decision:**
  1. **The claim evidence endpoint is a proxy multipart upload.** `POST /v1/partner/claims/:id/evidence` accepts `multipart/form-data` (`file` + `kind`), gated on the seeded `claim.evidence.manage.own` permission, with the acting partner resolved from the bearer token (`@CurrentUser()` → `user.id`) and ownership enforced in the service (cross-partner claim → `404`).
  2. **The server never trusts client-declared type or a client-supplied Cloudinary `public_id`.** The service re-derives the MIME type from magic bytes (`%PDF-`, JPEG `FF D8 FF`, PNG signature, `RIFF…WEBP`), requires it to match the declared MIME/extension pair, enforces size ≤ `UPLOAD_MAX_SIZE_MB` (default 10 MB) and ≤ 10 files/claim, then writes `media_assets` + `claim_evidence` (SHA-256 in the note) in one transaction with an `EVIDENCE_UPLOADED` audit event.
  3. **Metadata registration replaces provider upload locally.** Because the Cloudinary private-delivery/confirm wiring is still open provider work, the endpoint stores a server-generated private object key (`private/claims/<claim_id>/<uuid>`) in `MediaAsset.cloudinaryPublicId` / `secureUrl` instead of uploading to Cloudinary. This is the "metadata registration as schema/provider allows" branch: it keeps evidence private and requires real, validated bytes, so there is no path to register fabricated evidence metadata. A JSON/`public_id` "confirm" body was deliberately **not** added, because without the Cloudinary Admin API a client-asserted `public_id` cannot be safely confirmed.
  4. **The portal uploads through the backend proxy with real progress.** The partner wizard (`partner/src/app/claim/page.tsx`) uses a new `apiClient.upload()` (XHR) helper that reports per-file progress, retries on failure, and refreshes the claim's evidence list from the response. No direct-to-Cloudinary client upload is performed.
- **Reason:** AGENTS.md forbids schema/architecture changes and requires doc/source conflicts to be recorded rather than resolved silently; API_CONTRACT §3B and `media.types.ts` are explicit that claim evidence is a private proxy upload, and the roadmap DoD requires server-side magic-byte validation, which is impossible when the server never sees the bytes.
- **Impact:** `POST /v1/partner/claims/:id/evidence` is now implemented; the partner claim wizard uploads real evidence and the "endpoint not available" copy is gone. `UPLOAD_MAX_SIZE_MB` now governs both the generic media ticket and claim evidence. Evidence is private and partner-scoped.
- **Known limitations (not patched in this slice):** Cloudinary upload/confirm and short-TTL signed evidence URLs remain provider-wiring work; the transport layer caps a single multipart body at 25 MB regardless of `UPLOAD_MAX_SIZE_MB`; no malware/AV scan (magic bytes + size + private storage + claim status are the current mitigations); `ClaimEvidence.note` carries the filename/MIME/SHA-256 because there is no dedicated column.
- **Required resolver:** Project owner/roadmap maintainer decides when the Cloudinary provider wiring (private upload + signed TTL URL) and an optional AV scan are scheduled; no credential was added or changed.
