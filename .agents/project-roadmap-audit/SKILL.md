---
name: project-roadmap-audit
description: Audit a whole software project (all Markdown docs, config/secret files, design files such as Figma) and then produce a resumable multi-session coding roadmap consisting of a checklist file plus a detailed per-session runbook file. Use this skill when the user asks to "read the whole project and tell me what to improve", asks for a "lộ trình code" / coding roadmap / session-by-session work plan, asks how to continue work across many future chat sessions, or wants a design audit feeding into an implementation plan. Also use it when resuming such a roadmap in a later session ("read the roadmap and do the next session").
agent_created: true
---

# Project Roadmap Audit

## Overview

Turn an unbuilt or partially built project into two durable planning artifacts:

1. A **checklist roadmap** — many numbered sessions, each with a stable ID, status markers, milestones, and a resume protocol.
2. A **detailed runbook** — one section per session containing scope, files to touch, UI/motion specs, skills to load, config the user must supply, tests, and a Definition of Done.

The two files must be designed so a *future* agent with zero conversation history can pick up the next session and continue coherently.

## When to use

- User asks to understand/audit an entire project before coding.
- User asks for a coding roadmap, work breakdown, or "chia công việc thành nhiều phiên".
- User asks how to keep long-running work coherent across many chat sessions.
- User supplies a design file (Figma) and wants the design audited and folded into the plan.
- A later session resumes an existing roadmap.

## Core rules

**Never write secrets into the deliverables.** Roadmaps are meant to be committed. Refer to configuration by *variable name and purpose* only. If the user pastes a live token in chat, tell them to rotate it and keep it out of the files.

**Read before judging.** Do not infer project state from a summary. Read the canonical context file, then the rest.

**Do not invent progress.** Checklist state must reflect verified code/tests, not intent.

**Separate facts from recommendations.** Label what the project *is* versus what you *suggest changing*.

## Workflow

### Step 1 — Identify the canonical context document

Look for a top-level context/spec file (e.g. `PROJECT_CONTEXT_*.md`, `README.md`, `SPEC.md`). Read it fully first. Everything else is cross-checked against it.

### Step 2 — Read the whole documentation surface

Recursively enumerate every `*.md` in the workspace. Delegate the bulk read to an Explore/general-purpose subagent when the count is large (hundreds of files is normal once skills/docs are included) and ask it to return a structured report. Require the subagent to:

- Summarize vision, actors, modules, and business flows.
- List stack and expected repo structure.
- List external integrations by **variable name only**.
- Report documentation contradictions, duplicate IDs, missing decisions.
- Produce a P0/P1/P2 improvement list.
- Propose a phase/session breakdown.
- Explicitly confirm no secret value was reproduced.

### Step 3 — Inspect configuration and secret-bearing files carefully

Read config files for **structure and variable names**, never values. For service-account JSON, report only the field names present. If real-looking credentials sit in the workspace, treat them as compromised: flag rotation, `.gitignore`, and `.env.example` as a P0 item in the roadmap.

### Step 4 — Audit the design source

For Figma, prefer the read-only REST API with a Personal Access Token held in an environment variable. See `references/figma-readonly-export.md` for the working procedure and `scripts/export_figma_frames.py` for the exporter.

Render every top-level frame to PNG and actually look at each image. Judge per screen: hierarchy, density, typography count, color discipline, state coverage, accessibility, responsive behaviour, and motion.

Design audits must always produce:

- A frame inventory table (name → node ID → assessment).
- Strengths and P0/P1 gaps.
- A **token layer** proposal (primitive → semantic → component).
- A **motion specification**: duration tokens, easing, per-feature patterns, and reduced-motion behaviour.

If the design file has no published components or variables, say so explicitly — the design is not implementation-ready even if it looks good.

### Step 5 — Answer environment questions concretely

When the project spans mobile, answer the "how do I test this" question with an actual toolchain list (SDK, emulator/device setup, IDE extensions, verification commands) and the network caveats that trip people up — e.g. Android emulators reach the host via `10.0.2.2`, not `localhost`; physical devices need LAN IP or an HTTPS tunnel.

### Step 6 — Write the checklist roadmap

Follow the structure in `references/roadmap-template.md`. Requirements:

- Sessions numbered from `00`, grouped into phases with an explicit exit criterion per phase.
- Each session is one coherent deliverable — not one file, not an entire subsystem.
- Each session has 3–7 concrete checklist items.
- Status markers `[ ]` / `[-]` / `[x]` / `[!]` defined up front, with a rule that `[x]` requires verified tests.
- A milestone control section rolling phases up.
- A **resume protocol** section: exact instructions for a future agent to find the next session.
- Never embed secrets; reference config by name.

### Step 7 — Write the detailed runbook

One section per session, matching IDs exactly. Each section should carry:

- Objective in one line.
- Concrete work: modules, files, contracts, endpoints, schema.
- For UI sessions: layout intent, component breakdown, and motion behaviour.
- Which project skills to load for that session.
- Config the user must supply, by variable name.
- Tests to write/run.
- Definition of Done.
- A blank session log block to fill in afterwards.

Also include the project understanding, the design audit, the environment/testing answer, the consolidated "what the user must supply" list, and a global Definition of Done.

### Step 8 — Verify

- Session IDs and counts match across both files.
- Grep both files for token patterns (`figd_`, `BEGIN PRIVATE KEY`, `API_KEY=`, `SECRET=`) and confirm zero matches.
- Confirm every recommendation traces to something you actually read.

### Step 9 — Hand off

Present both files. Summarize: what the project is, the top P0 blockers, how to test, and the exact sentence the user can say later to resume.

## Resuming a roadmap in a later session

1. Read the canonical context file.
2. Read the checklist; find the first `[ ]` session not blocked by `[!]`.
3. Read that session's runbook section.
4. Verify actual repo state against the previous session's log — never trust the checklist alone.
5. Mark `[-]`, implement, test, log, then mark `[x]` only if the DoD passed.

## Resources

- `references/roadmap-template.md` — the exact structure to reproduce for the two deliverable files.
- `references/figma-readonly-export.md` — read-only Figma access procedure, including the working REST/PAT path and the failure modes to avoid.
- `scripts/export_figma_frames.ps1` — verified working on Windows: inventory + PNG export using a token from an environment variable. Read-only.
- `scripts/export_figma_frames.py` — portable equivalent with no third-party dependencies.
