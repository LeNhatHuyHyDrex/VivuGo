# AGENTS.md — VivuGo Agent Rules

## Must-read before work

Every agent must read these files before claiming or modifying a task:

1. `PROJECT_CONTEXT_VivuGo.md`
2. `Lo_trinh_code.md`
3. The relevant complete section of `Lo_trinh_code_chi_tiet.md`
4. `agent/TASK_BOARD.md`
5. `agent/CURRENT_WORK.md`
6. `agent/HANDOFF.md`
7. Relevant `docs/` architecture, API, database, UX, and design documents

## Agent operating mode

**Primary agent: Claude Code.** Claude Code may implement and test the entire repository: Flutter, the Localgo public client, Next.js web/admin/partner, NestJS, Prisma, PostgreSQL/PostGIS, authentication, authorization, APIs, AI, maps, weather, booking, payment, community, reviews, notifications, security, testing, deployment, and documentation.

**Former primary: WorkBuddy AI.** WorkBuddy's historical implementation and handoff records remain useful evidence, but WorkBuddy is no longer an active execution dependency. Existing file locks must be explicitly re-scoped before Claude touches those files.

**Currently inactive: DeepSeek Harness.** DeepSeek history remains in handoffs and decisions for traceability, but no current task may require DeepSeek to proceed. Do not wait for DeepSeek or use DeepSeek availability as a blocker.

Ownership is repository-defined, not model-defined. `TASK_BOARD.md` and `AGENT_COORDINATION.md` remain the source of current ownership, while historical handoff attribution is not an active dependency.

Shared tasks must explicitly define Claude Code's Primary scope and any optional reviewer/backup scope before implementation.

## Non-negotiable rules

- WorkBuddy AI is the primary agent and may take over tasks historically assigned to inactive DeepSeek, while preserving the task's architecture, business rules, dependency, security, and DoD requirements.
- Do not perform an optional backup agent's task unless explicitly assigned; inactive DeepSeek attribution is historical, not a current dependency.
- Do not redesign the architecture without an accepted ADR/recorded decision.
- Do not rewrite backend architecture while doing visual/UI work.
- Do not redesign Figma/UI while doing backend/data/security work.
- Figma is the visual source of truth.
- `PROJECT_CONTEXT_VivuGo.md` is the product/business source of truth.
- The roadmap is the execution source of truth.
- Git is the implementation-history source of truth.
- Do not skip phase dependencies.
- Do not mark a phase DONE without implementation and required tests/build/verification passing.
- Cross-check the checklist, detailed runbook, actual source, Git status/history, and tests.
- If docs conflict with source, record the conflict in `agent/DECISIONS.md` and `agent/HANDOFF.md`; do not choose unilaterally.

## Secrets and credentials

- Never print API keys, passwords, tokens, private keys, or connection strings.
- Never commit `cau hinh.txt` or `firebase_cauhinh/`.
- Do not place secrets in screenshots, logs, test output, or documentation.
- Local config may be read only when the claimed phase requires it.
- Follow ADR-000; do not rotate credentials during development.

## File safety

- Do not mass-delete source files.
- If more than 10 files must be deleted, first list every file, explain the impact, and wait for explicit user confirmation.
- Do not use Full Access to bypass confirmation.
- Never delete the `.workbuddy-ai` project data folder.

## Task lifecycle

Use the statuses `TODO`, `READY`, `IN_PROGRESS`, `BLOCKED`, and `DONE` in `agent/TASK_BOARD.md`.

- TODO becomes READY only when every dependency is DONE.
- READY is claimed by exactly one owner, or by an explicitly scoped Shared Primary/Secondary pair.
- BLOCKED must name the blocker, resolver, required file/config, and resolving phase.
- DONE requires evidence in the board and a handoff entry.

Follow `agent/WORKFLOW.md`:

> READ → AUDIT → CLAIM TASK → PLAN → IMPLEMENT → TEST → UPDATE ROADMAP → HANDOFF → NEXT AGENT

## Coordination files

- `agent/AGENT_COORDINATION.md` — roles and source-of-truth hierarchy
- `agent/TASK_BOARD.md` — phase allocation and status
- `agent/CURRENT_WORK.md` — active tasks and file locks
- `agent/HANDOFF.md` — completed work and next-agent context
- `agent/DECISIONS.md` — decisions and documented conflicts
- `agent/WORKFLOW.md` — required workflow
