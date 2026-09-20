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

## Decision D-009 — WorkBuddy AI is the primary execution agent

- **Date:** 2026-09-19
- **Decision:** WorkBuddy AI may take over every project domain and task historically attributed to DeepSeek. Claude Code is optional backup. DeepSeek Harness is inactive for current execution.
- **Reason:** The project owner explicitly requested that VivuGo not wait for DeepSeek runtime/Web/CLI availability.
- **Constraint:** This removes agent availability as a blocker, not real external dependencies. Missing credentials, unresolved docs conflicts, failing tests, and unmet DoD remain valid blockers.
- **Impact:** Current task ownership and handoffs are updated to WorkBuddy AI while historical DeepSeek attribution remains visible for traceability.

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
