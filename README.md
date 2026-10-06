# VivuGo — AI-Powered Travel Platform

> Modern travel platform with AI trip planning, booking, community trips, and partner management.
> Built with Flutter (mobile), Localgo Vite/React (public web), Next.js (admin/partner), and NestJS (backend).

## Architecture Overview

```
VivuGo Monorepo
├── mobile/          # Flutter 3.29+ (Dart, Riverpod, GoRouter)
├── web/             # Localgo Vite/React public client (glassmorphism + motion preserved)
├── web-reference-next/ # Preserved Next.js public client for rollback/reference
├── admin/           # Next.js 15 — admin dashboard
├── partner/         # Next.js 15 — partner portal
├── backend/         # NestJS 11 (TypeScript, Prisma, PostgreSQL/PostGIS)
├── infrastructure/  # Docker, deployment configs
├── scripts/         # Utility scripts
└── docs/            # Architecture, ERD, API contract, design tokens
```

## Prerequisites

| Tool | Version | Notes |
|------|---------|-------|
| Node.js | >=22.15.0 | LTS recommended; use `.nvmrc` or `.node-version` |
| npm | >=10.9.0 | comes with Node.js 22 |
| Flutter | >=3.29.0 | stable channel |
| Dart | >=3.6.0 | bundled with Flutter |
| PostgreSQL | 15+ with PostGIS | local dev or Supabase |
| Git | latest | for version control |

## Quick Start

### 1. Clone & install dependencies

```bash
git clone <repo-url>
cd VivuGo
npm ci          # installs root + workspaces (web, admin, partner, backend)
```

### 2. Environment configuration

**Critical:** Copy the environment templates and fill in your values:

```bash
# Backend (NEVER commit .env.local — it's in .gitignore)
cp .env.example backend/.env.local
# Edit backend/.env.local: add DATABASE_URL, SUPABASE_SECRET_KEY, etc.

# Public Localgo web (Vite)
cp web/.env.example web/.env.local

# Admin and partner portals
cp .env.example admin/.env.local
cp .env.example partner/.env.local

# Mobile (Flutter uses dart-define, NOT .env files)
# mobile/dart_define.dev.json is already generated from cau hinh.txt
# Run: flutter run --dart-define-from-file=mobile/dart_define.dev.json
```

**Environment variable scopes:**

| Scope | File | Contains |
|-------|------|----------|
| `[BACKEND]` | `backend/.env.local` | DB connection, Firebase Admin, Cloudinary secret, payment keys, AI key |
| `[WEB-PUB]` | `web/.env.local` | `VITE_*` only — visible in browser bundle |
| `[WEB-SRV]` | `admin/.env.local`, `partner/.env.local` | Server-side secrets for those apps |
| `[MOBILE]` | `mobile/dart_define.dev.json` | Compile-time constants ONLY — no secrets |
| Source of truth | `cau hinh.txt` + `firebase_cauhinh/` | Local credential store (gitignored) |

Full strategy: see `docs/ENVIRONMENT_STRATEGY.md`.

### 3. Start development servers

```bash
# Terminal 1: Backend (port 3000)
npm run backend:dev

# Terminal 2: Web public (port 3001)
npm run web:dev

# Terminal 3: Admin dashboard (port 3002)
npm run admin:dev

# Terminal 4: Partner portal (port 3003)
npm run partner:dev

# Terminal 5: Mobile (Flutter)
cd mobile
flutter pub get
flutter run --dart-define-from-file=dart_define.dev.json
```

### 4. Database (first time only)

```bash
# Generate Prisma client
cd backend && npx prisma generate

# Run migrations
npm run db:migrate

# Seed demo data
npm run db:seed

# Open Prisma Studio (browser GUI)
npm run db:studio
```

## App Ports (local development)

| App | Port | URL |
|-----|------|-----|
| Backend API | 3000 | http://localhost:3000 |
| Public Web | 3010 | http://localhost:3010 |
| Admin Dashboard | 3002 | http://localhost:3002 |
| Partner Portal | 3003 | http://localhost:3003 |
| Mobile (emulator) | — | uses `10.0.2.2:3000` for API |

## Testing

```bash
# All workspace tests
npm test

# Backend tests with coverage
cd backend && npm run test:cov

# Flutter tests
cd mobile && flutter test

# Type checking
npm run typecheck

# Lint + format check
npm run format:check && npm run lint

# Flutter static analysis
cd mobile && flutter analyze
```

## CI/CD

GitHub Actions workflow at `.github/workflows/ci.yml` runs on every push/PR to `main`:

1. **Secret scan** (gitleaks) — blocks if credentials found
2. **Lint & format** — Prettier + ESLint
3. **Type check** — TypeScript strict mode
4. **Backend tests** — Jest with PostgreSQL service container
5. **Flutter analysis** — dart analyzer
6. **Build check** — all 4 Node.js apps compile

## Project Documentation

| Document | Path | Purpose |
|----------|------|---------|
| Project Context | `PROJECT_CONTEXT_VivuGo.md` | Vision, actors, modules, tech stack |
| Code Roadmap (checklist) | `Lo_trinh_code.md` | 46 sessions, 9 phases, 8 milestones |
| Code Roadmap (detailed) | `Lo_trinh_code_chi_tiet.md` | Runbook per session with DoD |
| System Architecture | `docs/architecture/SYSTEM_ARCHITECTURE.md` | Diagrams, boundaries, deployment |
| State Machines | `docs/architecture/STATE_MACHINES.md` | Booking/payment/inventory lifecycles |
| AI Architecture | `docs/architecture/AI_ARCHITECTURE.md` | Pipeline, grounding, safety |
| ERD | `docs/database/ERD.md` | 40+ tables, constraints, indexes |
| API Contract | `docs/api/API_CONTRACT.md` | Endpoints, errors, pagination |
| RBAC Matrix | `docs/api/RBAC_MATRIX.md` | 5 roles, permissions, 20 tests |
| Design Tokens | `docs/design/DESIGN_TOKENS.md` | Colors, typography, motion, components |
| Screen ID Registry | `docs/ux/SCREEN_ID_REGISTRY.md` | 122 unique screen IDs, 8 prefixes |
| Env Strategy | `docs/ENVIRONMENT_STRATEGY.md` | Variable scopes, loading, security |
| ADRs | `docs/architecture/adr/` | Architecture Decision Records |
| Local RC audit | `docs/LOCAL_RELEASE_CANDIDATE_AUDIT.md` | Evidence-based feature status and remaining blockers |
| Manual test checklist | `docs/LOCAL_MANUAL_TEST_CHECKLIST.md` | Traveler, admin, partner, mobile, AI, maps, weather and booking checks |
| Local acceptance harness | `docs/LOCAL_ACCEPTANCE_HARNESS.md` | Automated `npm run acceptance:local` API, RBAC, auth-flow and build checks |
| Weather Provider Manager | `docs/WEATHER_PROVIDER_MANAGER.md` | Open-Meteo default, WeatherAPI fallback, Admin controls, and local testing |

## Design Reference

- Figma: [VivuGo Design](https://www.figma.com/design/rDNC50BE8vdAhQcPNrAZz9/VivuGo-Design)
- Rendered frames: `docs/figma-assets/` (16 PNG exports)

## Security Notes

- **Never commit** `.env.local`, `dart_define*.json`, `cau hinh.txt`, or `firebase_cauhinh/`
- Secret scan runs on every CI pipeline
- Backend is the **only** component that holds runtime secrets
- Mobile uses compile-time defines — no secrets at runtime
- `VITE_*` vars are embedded in the browser bundle — never put secrets there

## Contributing

See `CONTRIBUTING.md` for commit conventions, code style, and PR process.

## License

Proprietary — all rights reserved.
