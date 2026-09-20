# WORKFLOW.md — VivuGo Agent Workflow

WorkBuddy AI follows this order as the primary agent. Claude Code is optional backup; DeepSeek Harness is inactive for current execution. No step may be skipped silently.

## READ → AUDIT → IDENTIFY ROLE → CHECK CURRENT TASK → CLAIM TASK → PLAN → IMPLEMENT → TEST → UPDATE ROADMAP → HANDOFF → NEXT AGENT

### 1. READ

Before touching files, read:

1. `AGENTS.md` (root)
2. `PROJECT_CONTEXT_VivuGo.md`
3. `Lo_trinh_code.md`
4. The complete relevant section of `Lo_trinh_code_chi_tiet.md`
5. `agent/TASK_BOARD.md`
6. `agent/CURRENT_WORK.md`
7. `agent/HANDOFF.md`
8. Relevant files in `docs/`, especially ADRs, ERD, API contract, RBAC matrix, and design tokens

Also read `cau hinh.txt` / `firebase_cauhinh/` only when the phase explicitly requires configuration. Never print secrets.

### 2. AUDIT

Cross-check, before implementation:

- Roadmap checklist versus detailed runbook
- Current source files and actual behavior
- Git status and recent history
- Existing tests and build scripts
- Figma for visual work
- API/RBAC/ERD/architecture docs for backend work
- Active file locks in `CURRENT_WORK.md`
- **Active task state:** identify your agent's active task, READY tasks, and BLOCKED tasks from `CURRENT_WORK.md` GLOBAL PROJECT STATE. Do not infer "current phase" from historical roadmap progression.

If source and docs conflict, stop and record the conflict in `DECISIONS.md` and `HANDOFF.md`; do not decide silently.

### 3. IDENTIFY ROLE AND CHECK CURRENT TASK

Before claiming work, determine:
- your role/owner from `TASK_BOARD.md` and `AGENT_COORDINATION.md`
- your current `IN_PROGRESS` or `BLOCKED` task from `CURRENT_WORK.md`
- the task status (`TODO`, `READY`, `IN_PROGRESS`, `BLOCKED`, `DONE`)
- dependencies and blockers
- active file locks held by either agent

Do not describe a historical roadmap phase as the current active phase. The project may have multiple phases active simultaneously — one per agent. Check `CURRENT_WORK.md` GLOBAL PROJECT STATE first.

When the user says `Tiếp tục` or `Tiếp tục làm việc theo lộ trình VivuGo`:

1. If the agent's current task is `IN_PROGRESS` and not blocked, continue it.
2. If the agent's current task is `BLOCKED`, scan the complete `TASK_BOARD.md` for other tasks WorkBuddy can own or take over.
3. Ignore historical DeepSeek ownership as a dependency; inspect source, prerequisites, credentials, and DoD directly.
4. Exclude only tasks with incomplete real dependencies, missing external credentials, unresolved documentation conflicts, or an undefined Shared-task boundary. Never exclude a task merely because its historical owner was DeepSeek.
5. Prefer the earliest eligible task in roadmap order.
6. If an eligible task exists, report the current blocker and alternative task, then claim the alternative and continue.
7. If none exists, report `IDLE` and name the exact external blocker, missing credential, unresolved conflict, or missing scope.

A blocked current task does not mean the project has no work. The scan must happen before reporting `IDLE`.

### 4. CLAIM TASK

Before claiming work, determine:
- your active task for the current agent (from `CURRENT_WORK.md`)
- owner (from `TASK_BOARD.md`)
- status (`TODO`, `READY`, `IN_PROGRESS`, `BLOCKED`, `DONE`)
- dependencies (all must be `DONE` before claiming)
- blockers (if any, record in `CURRENT_WORK.md` BLOCKED section)

Choose only a `READY` task, or a `TODO` task whose dependencies are all `DONE` and which the coordination rules permit the agent to promote/claim. Do not bypass dependencies or change ownership to avoid idling.
- Confirm no other agent owns the files in `CURRENT_WORK.md`.
- Update `TASK_BOARD.md` status to `IN_PROGRESS` only when the claim is valid.
- Update `CURRENT_WORK.md` with Agent, Task, Phase, Status, Started, Files, Dependencies, and Expected handoff.
- Ownership is file-defined, not model-defined.

### 5. PLAN

Write a short implementation plan before coding:

- Scope and non-scope
- Files to change
- API/database/UI impact
- Tests and DoD
- Dependency or blocker handling

Do not rewrite architecture, business rules, or Figma without an explicit recorded decision.

### 6. IMPLEMENT

- Work only inside the claimed scope.
- Preserve existing business rules and API contracts unless the roadmap/ADR explicitly requires a change.
- Do not skip dependencies.
- Do not add packages unless necessary and justified.
- Never expose secrets in source, logs, screenshots, commits, or reports.
- Never delete source files casually; >10 deletions require a list and explicit confirmation.

### 7. TEST

Run the narrowest relevant checks, then broader checks where practical:

- Typecheck
- Unit tests
- Integration/e2e tests
- Lint/format
- Build
- Visual/screenshot/device verification for UI work
- Migration/schema validation for DB work

A task cannot become DONE when required tests fail or verification is missing. Record genuine blockers as BLOCKED/PARTIAL with the resolver and needed config.

### 8. UPDATE ROADMAP

After implementation and tests:

- Update `Lo_trinh_code.md` only with truthful `[ ]`, `[-]`, `[x]`, or `[!]` status.
- Append `**Nhật ký phiên**` to `Lo_trinh_code_chi_tiet.md` for a completed session.
- Update `TASK_BOARD.md` status and evidence.
- Do not tick `[x]` until the phase DoD is genuinely met.

### 9. HANDOFF

Update `HANDOFF.md` with:

- Completed
- Files changed
- API changes
- Database changes
- UI changes
- Tests
- Build
- Known issues
- Remaining work
- Next agent
- Next phase

Release file locks in `CURRENT_WORK.md` after handoff and identify the next READY task.

### 10. NEXT AGENT

The next agent must read the handoff, verify the claimed test results, check dependencies, and claim the next READY task. It must not assume a task is complete because the checklist says so.

## Shared-task protocol

1. Primary declares the shared subtask and files.
2. Secondary waits for the Primary handoff before changing Primary-owned files.
3. Primary and Secondary test their portions independently.
4. Shared phase becomes DONE only when both portions meet DoD.
5. Conflicts go to `DECISIONS.md`; no unilateral cross-domain changes.
