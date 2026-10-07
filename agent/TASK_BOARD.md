# TASK_BOARD.md — VivuGo Phase Allocation

> **Rule:** Primary owner is Claude Code for all phases unless a current task explicitly records another scoped owner. WorkBuddy AI attribution is historical. DeepSeek Harness is inactive historical attribution only. See `AGENT_COORDINATION.md` §2–4.

## Legend

- **Owner:** Claude Code = primary owner for all domains · WorkBuddy AI = historical attribution · DeepSeek Harness = inactive historical attribution
- **Status:** DONE ✅ · IN_PROGRESS 🔄 · READY ▫️ · TODO ⬜ · BLOCKED 🚫 · PARTIAL ⚠️
- **Dependency:** Phase(s) that must be DONE before this can start

---

## Phase Allocation Table

| Phase | Task | Primary | Secondary | Status | Dependency | Main Files |
|-------|------|---------|-----------|--------|------------|------------|
| 00 | Project scaffold & config | WorkBuddy AI (historical: DeepSeek) | — | DONE | — | `package.json`, `.gitignore`, `.node-version`, `scripts/` |
| 01 | Design system & tokens | WorkBuddy | — | DONE | 00 | `docs/design/DESIGN_TOKENS.md`, `docs/design/VIVUGO_UI_UX_DESIGN_SYSTEM.md` |
| 02 | Figma inventory & screen ID registry | WorkBuddy | — | DONE | 00 | `docs/ux/SCREEN_ID_REGISTRY.md`, `docs/figma-assets/*.png` |
| 03 | Sample UI components (Button/Card/Status/Timeline) — AA contrast | WorkBuddy | — | DONE | 01, 02 | `web/src/components/ui/`, `admin/src/components/ui/` |
| 04 | Backend skeleton & env validation | WorkBuddy AI (historical: DeepSeek) | — | DONE | 00 | `backend/src/main.ts`, `backend/src/app.module.ts`, `backend/src/common/` |
| 05 | Prisma schema & DB extensions design | WorkBuddy AI (historical: DeepSeek) | — | DONE | 04 | `backend/prisma/schema.prisma`, `docs/database/ERD.md` |
| 06 | ERD finalization & relationship mapping | WorkBuddy AI (historical: DeepSeek) | — | DONE | 05 | `docs/database/ERD.md`, `backend/prisma/schema.prisma` |
| 07 | RBAC matrix & permission design | WorkBuddy AI (historical: DeepSeek) | — | DONE | 05 | `docs/api/RBAC_MATRIX.md`, `docs/api/API_CONTRACT.md` |
| 08 | API contract & endpoint specification | WorkBuddy AI (historical: DeepSeek) | — | DONE | 07 | `docs/api/API_CONTRACT.md` |
| 09 | Monorepo scaffold (web/admin/partner/mobile) | WorkBuddy AI (historical: DeepSeek) | — | DONE | 00 | `web/`, `admin/`, `partner/`, `mobile/`, `infrastructure/` |
| 10 | Backend foundation (validation, swagger, logging, middleware) | WorkBuddy AI (historical: DeepSeek) | — | DONE | 04 | `backend/src/common/`, `backend/src/main.ts` |
| 11 | Prisma schema P0 — apply to Supabase | WorkBuddy AI | — | PARTIAL | 09, 10 | `backend/prisma/schema.prisma` |
| 12 | Firebase Auth + RBAC enforcement | WorkBuddy AI (historical: DeepSeek) | — | DONE | 10, 11 | `backend/src/auth/` |
| 13 | Flutter app scaffold & verification | WorkBuddy | — | IN_PROGRESS | 09 | `mobile/` |
| 14 | Web shell & navigation (Next.js App Router) | WorkBuddy | — | DONE | 09, 01 | `web/src/app/`, `web/src/components/` |
| 15 | NestJS module structure (core domain modules) | WorkBuddy AI (historical: DeepSeek) | — | DONE | 10 | `backend/src/modules/` |
| 16 | Mobile onboarding & auth UI (Flutter) | WorkBuddy | — | PARTIAL | 13, 01 | `mobile/lib/` |
| 17 | Web booking flow UI | WorkBuddy | — | DONE | 14, 08 | `web/src/app/booking/`, `web/src/components/booking/` |
| 18 | Mobile booking flow UI (Flutter) | WorkBuddy | — | DONE | 16, 08 | `mobile/lib/booking/` |
| 19 | Maps & Weather adapter integration (backend) | WorkBuddy AI (historical: DeepSeek) | — | PARTIAL | 08, 15 | `backend/src/modules/maps/`, `backend/src/modules/weather/` |
| 20 | Cloudinary media upload (backend + integration) | WorkBuddy AI (historical: DeepSeek) | — | PARTIAL | 08, 15 | `backend/src/modules/media/` |
| 21 | Admin dashboard UI | WorkBuddy | — | DONE | 14 | `admin/src/app/`, `admin/src/components/` |
| 22 | Admin moderation & management flows | WorkBuddy | — | DONE | 21, 08 | `admin/src/app/`, `backend/src/modules/admin/` |
| 23 | Accommodation & catalog domain (backend) | WorkBuddy AI (historical: DeepSeek) | — | DONE | 11, 15 | `backend/src/modules/catalog/` |
| 24 | Booking domain (backend) — state machine + inventory | WorkBuddy AI (historical: DeepSeek) | — | DONE | 11, 15, 08 | `backend/src/modules/booking/` |
| 25 | Payment domain (backend) — PayOS + webhook + reconcile | WorkBuddy AI (historical: DeepSeek) | — | DONE | 24, 08 | `backend/src/modules/payment/` |
| 26 | Partner domain (backend) — scope enforcement | WorkBuddy AI (historical: DeepSeek) | — | DONE | 11, 15, 07 | `backend/src/modules/partner/` |
| 27 | Partner portal UI | WorkBuddy | — | DONE | 14, 26 | `partner/src/app/`, `partner/src/components/` |
| 28 | Community & social features (full-stack) | WorkBuddy | — | DONE | 17, 23 | `web/src/app/community/`, `backend/src/modules/community/` |
| 29 | Trips domain (backend) — lifecycle, fingerprint, moderation | WorkBuddy AI (historical: DeepSeek) | — | DONE | 11, 15 | `backend/src/modules/trips/` |
| 30 | AI Operator domain (backend) — tools, grounding, permission bundle | WorkBuddy AI (historical: DeepSeek) | — | DONE | 29, 07, 08 | `backend/src/modules/ai/` |
| 31 | AI chat UI (mobile) | WorkBuddy | — | DONE | 16, 30 | `mobile/lib/ai/` |
| 32 | AI chat UI (web) | WorkBuddy | — | DONE | 14, 30 | `web/src/app/ai/`, `web/src/components/ai/` |
| 33 | Notifications & real-time (full-stack) | WorkBuddy | — | DONE | 15, 21 | `backend/src/modules/notification/`, `web/src/components/` |
| 34 | Deep links & offline cache (mobile) | WorkBuddy | — | PARTIAL | 13, 18 | `mobile/lib/` |
| 35 | E2E integration & cross-platform QA | WorkBuddy AI | — | DONE | 33 | `e2e/`, `backend/test/` |
| 36 | "Use This Trip" web feature (derived trip from community) | WorkBuddy | — | PARTIAL | 29, 17 | `web/src/app/trips/`, `backend/src/modules/trips/` |
| 37 | AI Operator controller routes (backend) | WorkBuddy AI (historical: DeepSeek) | — | DONE | 30 | `backend/src/modules/ai/` |
| 38 | Performance optimization & caching (full-stack) | WorkBuddy | — | TODO | 35 | `web/`, `backend/`, `mobile/` |
| 39 | Security hardening (backend) | WorkBuddy AI | — | PARTIAL | 12, 25, 37 | `backend/src/common/`, `backend/src/modules/` |
| 40 | Deployment & CI/CD pipeline | WorkBuddy AI (historical: DeepSeek) | — | PARTIAL | 35, 39 | `infrastructure/`, `.github/`, `Dockerfile` |
| 41 | Design polish & micro-interactions | WorkBuddy | — | PARTIAL | 35 | `web/src/components/`, `mobile/lib/` |
| 42 | Final backend migration & seed data | WorkBuddy AI (historical: DeepSeek) | — | PARTIAL | 11, 40 | `backend/prisma/` |
| 43 | Figma-to-code parity audit | WorkBuddy | — | TODO | 35, 41 | `docs/figma-assets/`, `web/`, `mobile/` |
| 44 | Pre-launch QA & accessibility audit | WorkBuddy AI | — | TODO | 38, 41, 43 | `e2e/`, `docs/` |
| 45 | Release & documentation finalization | WorkBuddy AI | — | TODO | 44 | `README.md`, `CONTRIBUTING.md`, `docs/` |
| C-2026-10-06 | Identity management + stays/trending truthfulness continuation | Claude Code | — | DONE ✅ | Existing auth/catalog contracts | `admin/src/app/identity/`, `admin/src/app/layout.tsx`, `web/src/services/staysService.ts`, `web/src/pages/Stays/`, `web/src/pages/Explore/components/TravelCard/`, `web/src/pages/Home/components/TrendingSection/`, coordination/docs |
| C-2026-10-07-WEB1 | Web slice 1 — demo catalog seed + trending/detail nối catalog thật + anime.js/GSAP animations + role-based navigation fix | Claude Code | — | DONE ✅ | Existing catalog contract, C-2026-10-06 | `backend/prisma/seed.mjs`, `backend/src/catalog/catalog.service.ts`, `backend/src/catalog/catalog.service.spec.ts`, `web/src/pages/Home/components/TrendingSection/`, `web/src/pages/DestinationDetail/`, `web/src/services/staysService.ts`, `web/src/hooks/useAnime.ts`, `web/src/hooks/useGsap.ts`, `web/src/utils/animations.ts`, `web/src/components/ui/AnimatedCard.tsx`, `web/src/components/ui/ScrollFadeIn.tsx`, `web/src/components/Layout/Navbar/Navbar.tsx`, `.env.example`, coordination/docs |

---

## Notes on Statuses

### PARTIAL — blocked items

- **Phase 11 (WorkBuddy AI takeover; historical DeepSeek):** `prisma validate` ✅, `format` ✅, `generate` ✅. **BLOCKED** on applying schema to Supabase — needs real `DATABASE_URL` (pooler port 6543) + `DIRECT_URL` (direct port 5432). `cau hinh.txt` was audited and contains Supabase project URL/keys but no database connection strings. Local `backend/.env.local` points to localhost and is not a substitute. Items 4/5 `[-]`.
- **Phase 13 (WorkBuddy):** Flutter SDK installed (`C:/Users/ASUS/flutter`, Flutter 3.47.5 / Dart 3.13.4). Scaffold code exists. **BLOCKED** on Firebase client config (Android package name, SHA-1/SHA-256, `google-services.json`/`GoogleService-Info.plist`).
- **Phase 16 (WorkBuddy):** Mobile onboarding/auth UI code exists from Phase 16/17/27/31 work, but verification incomplete (Flutter SDK was missing until now). Needs re-verification run.
- **Phase 19 (WorkBuddy AI takeover; historical DeepSeek):** Google Places API key present in `cau hinh.txt`; Weather API key present. Provider smoke test pending real HTTP verification. Items 3/4 `[-]`.
- **Phase 20 (WorkBuddy AI takeover; historical DeepSeek):** Cloudinary credentials present. Signed upload verification pending. Item 3 `[-]`.
- **Phase 34 (WorkBuddy AI takeover; historical DeepSeek):** Deep links & offline cache partially implemented. Item 3 `[-]`.
- **Phase 36 (WorkBuddy AI takeover; historical Shared):** Controller `actorId` fix applied; typecheck + tests pass for backend portion. Web UI "Use This Trip" component pending visual verification. Item 3 `[-]`.

### TODO — not started

- **Phase 38, 43–45:** Not started. Dependencies vary. Phase 40 and Phase 42 have the explicit statuses recorded below.

### Current CI/CD and database status

- **Phase 40:** `PARTIAL`. Repository CI, Docker build definitions, health checks, backup/restore guards, and rollback documentation are present and locally verified where the host supports the tools. Real Vercel/VPS/HTTPS evidence and rollback rehearsal are still missing.
- **Phase 42:** `PARTIAL`. Initial migration is applied and the opt-in demo seed is idempotent. A real catalog seed with verified provenance, clean-database/up-down rehearsal, and production restore evidence remain.

### Auto-resume eligibility audit

This note records eligibility without changing ownership, dependencies, or status:

- **Phase 39 — Security hardening (WorkBuddy AI takeover):** `IN_PROGRESS`; dependencies 12, 25, and 37 are `DONE`. WorkBuddy AI claimed it after Phase 11 was verified as externally blocked.
- **Phase 38 — Performance optimization (WorkBuddy AI primary takeover):** dependency 35 is `DONE`; the board/runbook meaning conflict must be reconciled before implementation.
- **Phase 40, 42, 43, 44, and 45:** not eligible because at least one dependency remains incomplete.

The audit does not automatically convert `TODO` rows to `READY`; the claiming agent must follow `AGENT_COORDINATION.md` and `WORKFLOW.md`.
