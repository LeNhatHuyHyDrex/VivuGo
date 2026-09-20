# CURRENT_WORK.md

> **Rule:** If a task is being worked by another agent, do NOT modify those files. Check this file before claiming any task.

---

# GLOBAL PROJECT STATE

This section describes active coordination state.
It must not be confused with historical roadmap progress.

## Active Tasks

| Phase | Owner | Status | Task |
|---|---|---|---|
| 11 | WorkBuddy AI | BLOCKED | Phase 11 takeover — `backend/.env.local` still has localhost placeholders; real Supabase connection strings not configured |
| 39 | WorkBuddy AI | PARTIAL | Security hardening — PII/secret redaction + guard tests + limiter hardening + CI audit done; provider-console items deferred |
| 13 | WorkBuddy AI | BLOCKED/PARTIAL | Flutter foundation / client setup |
| 41 | WorkBuddy AI | BLOCKED/PARTIAL | Accessibility, performance and animation polish — web/admin/partner portion complete; Flutter verification pending |
| 40 | Codex takeover slice | PARTIAL | Repository CI/CD and Docker readiness verified; real deployment evidence remains external |

## READY Tasks

List only tasks whose dependencies are satisfied.

_(none currently — WorkBuddy owns all phases, but Phase 11 needs an external Supabase credential; Phase 13/41 need Firebase client config; Phase 38 remains blocked by the board/runbook conflict.)_

## BLOCKED Tasks

List the active blocked tasks and their blockers.

| Phase | Owner | Blocker | Needed From | Resolving Config/File |
|-------|-------|---------|-------------|------------------------|
| 11 | WorkBuddy AI | `backend/.env.local` has `localhost:5432`; real Supabase `DATABASE_URL`/`DIRECT_URL` with password are not configured | Project owner / Supabase connection dialog | Put real values only in ignored `backend/.env.local` |
| 13 | WorkBuddy (partial) | Firebase client config missing (Android package name, SHA-1/SHA-256, `google-services.json`/`GoogleService-Info.plist`) | Project owner / Firebase console | `mobile/android/app/google-services.json`, `mobile/ios/Runner/GoogleService-Info.plist` |
| 42 | WorkBuddy AI | Prisma migrations and seed are absent; verified Supabase `DATABASE_URL`/`DIRECT_URL` are unavailable | Project owner / Supabase connection dialog | Ignored `backend/.env.local`, then reviewed `backend/prisma/migrations/` and `backend/prisma/seed.ts` |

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

## Active Tasks

### 1. WorkBuddy — Flutter scaffold & verification

| Field | Value |
|-------|-------|
| **Agent** | WorkBuddy |
| **Task** | Flutter app scaffold & SDK verification |
| **Phase** | 13 |
| **Status** | BLOCKED/PARTIAL |
| **Started** | 2026-09-19 |
| **Files being modified** | `mobile/pubspec.yaml`, `mobile/lib/`, `mobile/android/`, `mobile/ios/` (no changes while blocked) |
| **Dependencies** | Phase 09 (monorepo scaffold) — DONE. Blocked on Firebase client config (Android package name, SHA-1/SHA-256, `google-services.json`) |
| **Expected handoff** | WorkBuddy AI continues backend/API integration directly; no DeepSeek handoff required |

### 2. WorkBuddy AI — Security hardening takeover (Phase 39)

| Field | Value |
|-------|-------|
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

| Field | Value |
|-------|-------|
| **Agent** | WorkBuddy |
| **Task** | Complete remaining Flutter/device accessibility and performance verification |
| **Phase** | 41 |
| **Status** | BLOCKED |
| **Started** | 2026-09-19 |
| **Files being modified** | `mobile/` (verification only; no changes while blocked) |
| **Dependencies** | Phase 35 — DONE. Web/admin/partner portion complete. Remaining Flutter/device verification is blocked by Phase 13 Firebase client configuration. |
| **Expected handoff** | Resume verification after Firebase client configuration is supplied; then close Phase 41 DoD |

### 4. WorkBuddy — Shared Phase 38 candidate (not claimable)

| Field | Value |
|-------|-------|
| **Agent** | WorkBuddy / Shared Primary candidate |
| **Task** | Phase 38 board/runbook conflict requires owner resolution before claim |
| **Phase** | 38 |
| **Status** | BLOCKED — documentation conflict |
| **Started** | 2026-09-19 |
| **Files being modified** | None |
| **Dependencies** | Board says Phase 35 DONE; detailed runbook maps Phiên 38 to review eligibility/profile, not performance optimization/caching. Shared Primary/Secondary boundaries are missing. |
| **Expected handoff** | Project owner/roadmap maintainer must reconcile the board and runbook before any claim |

### 5. WorkBuddy AI takeover — Supabase schema push (Phase 11 completion)

| Field | Value |
|-------|-------|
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
|-------|-------|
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

- **WorkBuddy AI holds:** all project files as primary agent, subject to the active task scope and roadmap DoD.
- **Claude Code holds:** none unless explicitly assigned.
- **DeepSeek Harness holds:** none; historical ownership does not create a lock.

## Verified State Override — 2026-09-20

- Phase 11 is no longer blocked on database credentials: the Supabase connection was verified with a read-only query, the initial Prisma migration was applied, and migration status is up to date. Migration rehearsal and complete catalog seed remain open.
- Phase 42 is `PARTIAL`: `backend/prisma/migrations/202609200001_init/` and `backend/prisma/seed.mjs` exist; the opt-in seed ran twice without duplication. No real catalog records were invented.

The older blocked rows above are historical context and are superseded by this verified-state override: Phase 11 has a live migration/status verification, while Phase 42 remains PARTIAL because deployment, catalog provenance, backup/restore, and non-destructive rehearsal evidence are still open.
