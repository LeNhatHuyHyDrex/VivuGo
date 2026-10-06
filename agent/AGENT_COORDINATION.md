# AGENT_COORDINATION.md — VivuGo Multi-Agent Coordination

> **Quy tắc tối thượng:** Không được xác định vai trò bằng tên model. Vai trò được xác định bởi `TASK_BOARD.md` và `AGENT_COORDINATION.md`.

## 1. Source of Truth (thứ tự ưu tiên)

| # | Source | Role |
|---|--------|------|
| 1 | **Figma** | Visual source of truth — layout, spacing, color, component structure, icon |
| 2 | **PROJECT_CONTEXT_VivuGo.md** | Product & business source of truth — requirements, scope, personas |
| 3 | **Lo_trinh_code.md + Lo_trinh_code_chi_tiet.md** | Execution source of truth — roadmap phases, DoD, session protocol |
| 4 | **Git** | Implementation history source of truth — what is actually in the codebase |
| 5 | **docs/** | Supplementary — architecture ADRs, ERD, API contract, RBAC matrix, design tokens |

If docs and source conflict, do NOT choose unilaterally — record conflict in `DECISIONS.md` and `HANDOFF.md`.

## 2. Agent operating mode

### Primary agent — Claude Code

Claude Code is the active primary agent and may implement, test, and document the entire repository, including the Localgo public client, Next.js web, admin/partner, mobile, NestJS backend, Prisma/PostgreSQL/PostGIS, authentication, APIs, AI, booking/payment, media, security, testing, deployment, and documentation.

Claude must preserve the existing architecture, business rules, API contracts, ADRs, security rules, and roadmap DoD. Primary-agent status does not authorize skipping dependencies or marking incomplete work DONE.

### Former primary — WorkBuddy AI

WorkBuddy AI's implementation and handoff records remain historical context. WorkBuddy is no longer an active execution dependency. Existing locks must be explicitly released or re-scoped before Claude modifies previously owned files.

### Currently inactive — DeepSeek Harness

DeepSeek Harness is inactive for current execution. Its historical implementation and handoff records remain for traceability, but no task may require DeepSeek to continue. WorkBuddy must not wait for DeepSeek, use DeepSeek availability as a blocker, or leave a task blocked solely because DeepSeek is inactive.

Historical references to DeepSeek in `TASK_BOARD.md`, `HANDOFF.md`, and `DECISIONS.md` describe prior attribution unless the current state explicitly reassigns the task.

## 3. Ownership Rules

1. Claude Code is the primary owner and may take over any phase, including phases historically attributed to WorkBuddy or DeepSeek.
2. WorkBuddy AI is historical context, not a current execution dependency; prior locks must be explicitly re-scoped.
3. DeepSeek is inactive for current execution; historical attribution does not create a dependency.
4. WorkBuddy must not wait for DeepSeek or leave work blocked solely because DeepSeek is unavailable.
5. WorkBuddy must preserve actual external dependencies, required credentials, architecture constraints, business rules, and phase DoD.
6. Shared tasks must explicitly define Claude Code's Primary scope and any optional backup/reviewer scope before implementation.
7. Historical attribution in handoffs is not current ownership. Current ownership is determined by the active task state and this operating mode.

## 4. Current Active Work vs Historical Roadmap

The project does not have one single "Current Phase" number.

Roadmap phase numbers describe historical project progression. Active work is determined by task ownership and dependency state, not by scanning the roadmap for the highest completed number.

Agents MUST NOT infer the current active work from:
- the highest completed phase number in the roadmap
- an old roadmap section title
- a historical handoff entry
- a previous session's context

Agents MUST determine active work from:
1. `TASK_BOARD.md` — overall allocation and status
2. `CURRENT_WORK.md` — what each agent is actively doing right now
3. dependency state — whether prerequisites are DONE

If multiple agents have active tasks, multiple phases may be active simultaneously. Use these terms precisely:

| Term | Meaning |
|------|---------|
| **Historical Roadmap Progress** | Completed or recorded roadmap phases. These are history, not active work. |
| **Active Task / Current Active Work** | A task listed in `CURRENT_WORK.md` with status `IN_PROGRESS` or `BLOCKED`. |
| **READY Task** | A task in `TASK_BOARD.md` whose dependencies are all DONE and which no agent has claimed yet. |
| **BLOCKED Task** | An active task that cannot proceed; its blocker, resolver, required config/file, and resolving phase must be recorded. |
| **Next Available Task** | The READY task selected after checking file locks and ownership. |

## 5. Dependency Rules

The status `PARTIAL` is a progress annotation in the board; the active coordination state must still identify whether the task is `IN_PROGRESS` or `BLOCKED`.

| Status | Meaning | Transition |
|--------|---------|------------|
| TODO | Not yet started, dependency not met | → READY when all dependencies DONE |
| READY | Dependencies met, can be claimed | → IN_PROGRESS when agent claims |
| IN_PROGRESS | Being worked on | → DONE when DoD met |
| BLOCKED | Cannot proceed | Must record: blocker description, who needed, which file/config, which phase resolves |
| DONE | Completed, DoD verified | — |

- **No bypass:** if a dependency is not DONE, the task remains TODO or BLOCKED.
- **BLOCKED** must include: (1) what is blocking, (2) which agent can resolve it, (3) which file/config is needed, (4) which phase will resolve it.

## Auto-Resume Task Selection

When the user says:

> Tiếp tục làm việc theo lộ trình VivuGo

or gives an equivalent "continue" instruction, the agent MUST interpret it as:

> Continue the work permitted for this agent according to the current coordination state.

The agent MUST:

1. Read `AGENTS.md`.
2. Read `TASK_BOARD.md`.
3. Read `CURRENT_WORK.md`.
4. Identify its own role/owner from repository coordination files.
5. Check the current `IN_PROGRESS` task owned by itself.
6. If that task is not `BLOCKED`, continue it.
7. If that task is `BLOCKED`, scan all roadmap tasks and evaluate only tasks owned by the current agent.
8. Ignore tasks owned exclusively by another agent and ignore tasks whose dependencies are incomplete.
9. Identify tasks whose dependencies are all `DONE` and which can safely become `READY`.
10. Select the earliest eligible task according to roadmap order.
11. If an eligible task exists, report it, claim it, update coordination state, and begin implementation.
12. If no eligible task exists, report `IDLE` and clearly state why no eligible task exists.

A blocked current task is not evidence that the project has no work:

```text
Current task BLOCKED
        ↓
Scan all tasks owned by this agent
        ↓
Independent eligible task?
   ↓                 ↓
  YES                NO
   ↓                  ↓
READY / claim       IDLE with reason
```

Selection priority is:

1. The agent's own `IN_PROGRESS` task, unless `BLOCKED`.
2. The agent's own `READY` task.
3. The agent's own `TODO` task whose dependencies are all `DONE` and which is eligible to become `READY`.
4. A Shared task with an explicitly scoped portion belonging to the agent, only when the Shared-task protocol permits the claim.

The agent MUST NOT bypass dependencies, take another agent's exclusive task, change ownership merely to avoid being idle, or mark a task `READY` unless its dependencies are actually satisfied.

For a blocked-task handoff, the agent must report before claiming a new task:

```text
Current task:
Phase NN — BLOCKED

Alternative eligible task:
Phase XX — READY / eligible to become READY

Reason:
Phase XX does not depend on the blocked task.

I will continue with Phase XX.
```

### Auto-Resume simulation cases

- **Case A — own task available:** WorkBuddy has an `IN_PROGRESS` task that is not blocked → WorkBuddy continues that task.
- **Case B — current task blocked, alternative exists:** DeepSeek has Phase 11 `BLOCKED`, and Phase 39 has dependencies 12, 25, and 37 `DONE` → DeepSeek selects Phase 39 in roadmap order among eligible DeepSeek tasks, without changing ownership or bypassing Phase 11.
- **Case C — current task blocked, no alternative:** DeepSeek has Phase 11 `BLOCKED`, and no other DeepSeek-owned task has all dependencies `DONE` → DeepSeek reports `IDLE` with the exact dependency/blocker reason.

## 6. Secret Rule

- Never print API key / password / token in output, logs, or screenshots.
- Never commit `cau hinh.txt` or `firebase_cauhinh/`.
- Reading local config is allowed when a phase requires it (e.g., Phiên 11 DB setup).
- Follow ADR-000: no key rotation during development.

## 7. Mass-Delete Rule

- If >10 files need deletion: list first, explain impact, wait for explicit confirmation.
- Do not use Full Access to bypass confirmation.

## 8. Roadmap Rule

- Do not rely on checklist alone. Cross-check `Lo_trinh_code.md` + `Lo_trinh_code_chi_tiet.md` + source code + Git history + tests.
- If docs and source conflict → record in `DECISIONS.md` / `HANDOFF.md`; do NOT choose unilaterally.

## 9. Coordination Files

| File | Purpose |
|------|---------|
| `agent/AGENT_COORDINATION.md` | This file — roles, rules, source-of-truth hierarchy |
| `agent/TASK_BOARD.md` | Phase × agent allocation table with status & dependencies |
| `agent/CURRENT_WORK.md` | What each agent is doing right now (active coordination state) |
| `agent/HANDOFF.md` | Last completed handoff summary |
| `agent/DECISIONS.md` | Architecture decisions and conflict records |
| `agent/WORKFLOW.md` | Standard step-by-step workflow for both agents |
| `AGENTS.md` (root) | Agent rules — must-read before any work session |
