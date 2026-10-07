# VivuGo — Full Requirements Execution Plan

Date: 2026-10-04
Owner: WorkBuddy AI (primary coordinator)
Scope: Flutter mobile, NestJS API, Supabase/Prisma, partner/admin trust workflow, QA and Android release.

## Executive decision

The current app is a debug release candidate, not a full release. We will not ship an APK until the release gates in this document are proven with a real Firebase test account, real database data, and a physical Android smoke test.

The work is split into vertical slices. Each slice must finish with code, automated tests, and a manual acceptance record. A feature is not considered complete because a screen renders or a unit test passes.

## Current audit verdict

- Flutter analyze: PASS.
- Flutter tests: PASS (50 tests).
- Debug APK build/install: PASS on SM G998U1.
- Backend health/database/catalog/map smoke: PASS locally.
- Full authenticated mobile E2E: NOT PASS.
- Itinerary replace/reorder/editor UX: NOT COMPLETE.
- Payment QR and payment state UX: NOT COMPLETE.
- Reviews, push/email, partner verification, and release signing: NOT COMPLETE.
- API contract has documented/source mismatches that must be reconciled before broad E2E.

## Delivery gates

### Gate 0 — Baseline and contract freeze

1. Preserve the current working tree as an explicit baseline; do not mix release work with unrelated legacy changes.
2. Produce one endpoint matrix used by mobile, backend, and tests.
3. Resolve documented/source mismatches, especially:
   - `/v1/me` versus `/v1/auth/me`;
   - trips list path and authenticated ownership;
   - room-type availability path;
   - planner request/response shape;
   - booking cancellation/confirmation semantics;
   - webhook raw-body signature verification;
   - payment mock behavior and production guard.
4. Add an HTTP acceptance harness that runs against a configured local backend and never logs tokens or secrets.

Exit evidence: contract matrix committed, backend typecheck/build/tests pass, negative authorization tests pass, acceptance harness can fail clearly when Firebase/DB is unavailable.

### Gate 1 — Trustworthy catalog, maps, weather, and auth

1. Use only persisted catalog records with provenance and freshness.
2. Verify Google Place/external source identity before a partner can claim a listing.
3. Keep discovery-only, verified partner, bookable, stale, and unavailable states visibly distinct.
4. Complete Firebase mobile session provisioning and refresh/logout behavior.
5. Verify map provider and Android key restrictions on the physical device.
6. Verify weather loading, stale, fallback, timeout, and provider-unavailable states.

Exit evidence: physical-device auth → session provisioning → Explore → map marker → weather smoke; no fake success state.

### Gate 2 — Planner and itinerary editor (highest mobile UX priority)

Implement TP-09/TP-10/TP-11 on mobile:

- day tabs and route ribbon;
- item cards with time, duration, source, freshness, and warning;
- remove item;
- replace item from grounded catalog candidates;
- add a favorite/selected item;
- reorder items;
- change budget/time constraints;
- ask AI to optimize;
- show proposed diff before applying;
- accept/reject each change or all changes;
- preserve the last valid plan when a new proposal fails validation;
- save as original trip or derived trip without mutating a source community trip.

Backend must validate every entity reference and ownership change. Mobile must never invent a replacement place.

Exit evidence: automated widget tests for remove/replace/reorder/diff/error states plus physical-device manual flow from generation through save and reload.

### Gate 3 — Booking and payment vertical slice

Implement BK-01 through BK-14 on mobile:

1. Select accommodation and room type.
2. Select check-in/check-out, adults, children, and room count.
3. Query availability and show every date in the range.
4. Recheck price and inventory before creating booking.
5. Use idempotency for create booking and payment.
6. Show booking review and transparent VND breakdown.
7. Render sandbox VietQR/payment payload as a clear payment screen.
8. Show pending verification; never mark success from a client flag.
9. Handle failed, expired, delayed webhook, price changed, and inventory changed states.
10. Show confirmation, booking code, detail, timeline, and cancel request.
11. Refresh/reopen the app and recover the booking state from backend.

Exit evidence: backend state-machine/concurrency tests plus mobile widget tests and physical-device sandbox booking run.

### Gate 4 — Trips, reviews, community, and notifications

1. Trips hub/detail/customization/reload.
2. Completed-booking review eligibility.
3. Review/rating/media moderation hooks.
4. Community feed, like, comment, follow, report, and Use This Trip.
5. FCM token registration and push permission states.
6. In-app notification read state and deep link to booking/trip.
7. Transactional email templates for booking, payment, cancellation, and recovery.

Exit evidence: authenticated traveler E2E, authorization tests for private/foreign resources, notification failure does not roll back booking.

### Gate 5 — Partner and admin trust workflow

1. Partner selects exact external Place ID.
2. Partner submits identity/evidence/media.
3. Admin compares provider data, GPS/evidence, and conflict state.
4. Admin approve/reject/request-more-info with audit trail.
5. Listing readiness requires profile, media, rooms, rates, inventory, and policies.
6. Only verified + ready + active listings receive `can_book=true`.
7. Partner manages room, price, inventory, policy, booking inbox, and review response.
8. Admin manages catalog, booking, payment reconciliation, moderation, audit.

Exit evidence: partner and admin role E2E using separate Firebase accounts; cross-tenant access returns 404/403 as specified.

### Gate 6 — Hardening, accessibility, performance, and release

1. Flutter semantics, labels, focus order, text scale, large font, contrast, 44dp targets.
2. Reduced-motion behavior and no animation-dependent functionality.
3. Offline/network timeout/retry states.
4. Image caching and list performance.
5. Secret/key restriction and bundle scan.
6. Android release signing with a non-debug key.
7. Release APK/AAB checksum and install test on SM G998U1.
8. Full S0–S6 regression checklist completed.

Exit evidence: release APK only after every P0 gate is PASS and unresolved issues are explicitly classified as non-blocking P1/P2.

## Worker coordination model

WorkBuddy AI is the primary owner. Workers may be assigned scoped tasks, but no two coding workers edit the same files in the same worktree. The coordinator integrates and runs the final gates.

### Wave A — completed audit

- Mobile requirements audit: completed.
- Backend/API audit: completed.
- Release/QA audit: completed.

### Wave B — contract and test foundation

- Backend/API contract alignment and HTTP acceptance harness.
- Mobile test plan and test fixtures for planner, booking, payment, notifications, and accessibility.
- External configuration checklist and release evidence template.

### Wave C — traveler P0 implementation

- Mobile itinerary editor and grounded replacement flow.
- Mobile booking/payment/QR state flow.
- Auth onboarding and profile/session recovery.

### Wave D — traveler completion

- Trips detail/customization and community mobile.
- Reviews eligibility/composer/moderation.
- FCM, in-app deep links, and transactional email.

### Wave E — supply trust and operations

- Partner verification and listing readiness.
- Admin catalog/claim/review/payment operations.
- Provider restrictions and audit hardening.

### Wave F — release

- Automated E2E and negative authorization suite.
- Physical-device test matrix.
- Release signing, APK/AAB, checksum, and handoff.

## Non-negotiable external inputs

The coordinator cannot safely fabricate these values:

- Firebase test traveler, partner, and admin accounts;
- Firebase Android SHA-1/SHA-256 and final package/signing policy;
- confirmed Supabase runtime URLs in ignored environment configuration;
- Google Maps/Places restrictions and billing/quota settings;
- Cloudinary, PayOS sandbox, email provider, and FCM project configuration;
- VPS/Vercel/DNS/HTTPS access if deployment is required;
- decision whether iOS is in release scope.

No secret should be pasted into chat or committed. The owner only needs to place values in the ignored local/provider configuration locations documented by `docs/ENVIRONMENT_STRATEGY.md`.

## Release definition

The final APK is deliverable only when:

- all P0 mobile screens have a tested success, loading, empty, error, offline, and permission state;
- all P0 user flows pass with a real Firebase account;
- booking/payment status is backend-authoritative;
- every itinerary item and replacement is grounded to catalog data;
- partner claims cannot impersonate another business;
- automated tests, builds, and physical-device smoke pass;
- release signing is non-debug;
- known issues and test evidence are written in the handoff.
