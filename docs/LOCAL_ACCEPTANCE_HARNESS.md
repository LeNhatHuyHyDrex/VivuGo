# VivuGo local acceptance harness

Non-deployment acceptance harness for the local stack. It runs read-only API checks against the
running backend, verifies the unauthenticated authorization boundary, optionally exercises the
authenticated trip/booking/payment/notification flows, and can run representative build checks for
`backend`, `web`, `admin`, `partner`, and `mobile`.

It is the automated companion to `docs/LOCAL_MANUAL_TEST_CHECKLIST.md`: the checklist stays a
human-driven, screenshot-oriented pass, while this harness produces repeatable pass/fail evidence.
Neither replaces the other, and the harness never changes product behavior.

## Run

```bash
# API + frontend reachability (fast)
npm run acceptance:local

# API + build/compile checks (backend, web, admin, partner, mobile)
npm run acceptance:local:builds
```

Direct invocation, with the available options:

```bash
node scripts/local-acceptance.mjs [options]

#   --with-builds            add build/compile checks
#   --start-backend[=PORT]   build if needed, spawn an isolated backend, test it, then stop it
#   --only=api|builds        restrict the run to one phase
#   --json                   emit machine-readable JSON
```

## Coverage

| Group | Area | Examples |
| ----- | ---- | -------- |
| A | Backend health | `/health/live`, `/health/ready` (real `SELECT 1`), `/docs`, `/docs-json` |
| B | Catalog | list, city filter, detail by slug, unknown slug `404`, `bookable_only` |
| C | Weather | normalized provider response, invalid date `400`, invalid coordinates `400` |
| D | Maps/location | `/v1/map/markers` provider + `providerConfigured` contract, invalid radius `400` |
| E | AI | `catalog.search` grounding, planner generation + provenance, traces, `weather.get` tool |
| F | Availability | nights/units/price quote, `rooms=0` `409`, inverted range `409`, over-capacity, unknown room `404` |
| G | RBAC gates | anonymous `401` for `/v1/auth/me`; `404`-by-design for permission-gated routes (RBAC §3.5) |
| H | Authenticated | session, trip create/list/detail, booking idempotency replay, mock payment, notifications |
| I | Frontends | traveler web / admin / partner reachability |
| J | Builds | backend `nest build`, `web`/`admin`/`partner` production build, Flutter `analyze` + `test` |

## Authenticated flows

Group H needs a real Firebase ID token. The harness does **not** invent, mint, or store credentials.
Supply one for a single command:

```bash
# bash
VIVUGO_TEST_ID_TOKEN="<id-token>" npm run acceptance:local
```

Obtain the token from the Firebase client SDK for a local test account (sign in through the web or
mobile client, then read the ID token from the client). Never commit it, paste it into documentation,
or place it in `.env` files that are tracked. When the variable is absent, group H is reported as
`SKIP` with an explicit reason instead of silently passing.

## Isolated backend mode

`--start-backend` builds `backend` if `backend/dist` is missing, starts a throwaway instance on a
spare port (default `3100`) from the current source, runs the API groups against it, and stops it
afterwards. This validates the working tree without disturbing a backend that is already running on
`3000`.

```bash
node scripts/local-acceptance.mjs --start-backend
```

Use it whenever a long-running local backend may be stale. If `/v1/map/markers` is missing the
`providerConfigured` field, the running process predates the current contract and should be restarted
or tested through `--start-backend`.

## Result statuses and exit codes

| Status | Meaning |
| ------ | ------- |
| `PASS` | The check met its expectation. |
| `FAIL` | The check did not meet its expectation. The summary lists each failure with its evidence. |
| `BLOCKED` | The environment prevented the check (missing provider, host file-deletion guard). Not a source failure, but not a pass either. |
| `SKIP` | The check was intentionally not run (no ID token, service not started, tool missing). |

Exit code `0` means no `FAIL`. Exit code `1` means at least one `FAIL`. Exit code `2` means the
harness itself could not run (for example, the backend did not become ready).

## Environment

| Variable | Default | Purpose |
| -------- | ------- | ------- |
| `BACKEND_URL` | `http://localhost:3000` | Backend under test |
| `WEB_URL` / `ADMIN_URL` / `PARTNER_URL` | `3001` / `3002` / `3003` | Frontend reachability |
| `VIVUGO_TEST_ID_TOKEN` | unset | Enables group H |
| `FLUTTER_BIN` | `flutter` | Flutter executable when it is not on `PATH` |
| `ACCEPTANCE_TIMEOUT_MS` | `10000` | Per-request timeout |
| `ACCEPTANCE_BACKEND_PORT` | `3100` | Port used by `--start-backend` |

## Known local limitations

- The host file-deletion guard blocks `rimraf dist` / `.next` cleanup. The backend build check falls
  back to `npx nest build` and is reported as `BLOCKED` when the guard triggers; the Next.js apps
  fall back to `npm run typecheck`. This is an environment constraint, not a source error.
- Frontend reachability (`I1`–`I3`) reports `SKIP` when the dev servers are not running. Start them
  with `npm run web:dev`, `npm run admin:dev`, and `npm run partner:dev` for a full run.
- `E3` asserts the planner still works for the in-memory demo city (`Đà Nẵng`). It exists to separate
  "planner broken" from "planner not grounded in the persisted catalog", which is what `E1`/`E2`
  measure.
