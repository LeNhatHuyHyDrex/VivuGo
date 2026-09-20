# VivuGo Deployment Runbook

This runbook describes the repeatable deployment path for the VPS demo. It does not replace provider-specific credentials or a real restore drill.

## 1. Preconditions

- Docker Engine and Docker Compose v2 installed on the VPS.
- Nginx installed and configured with `infrastructure/nginx/vivugo.conf`.
- HTTPS certificate provisioned by the operator (for example, Certbot); do not run production traffic over plain HTTP.
- Ignored runtime env files prepared on the VPS:
  - `infrastructure/docker/backend.env`
  - `infrastructure/docker/web.env`
  - `infrastructure/docker/admin.env`
  - `infrastructure/docker/partner.env`
- `DATABASE_URL` uses the Supabase transaction pooler (6543, `pgbouncer=true`).
- `DIRECT_URL` uses the Supabase session pooler (5432) and is used only for migrations/backup/restore.

## 2. Deploy

```bash
cd /opt/vivugo

git fetch --prune origin
git checkout <release-commit>

docker compose -f infrastructure/docker/docker-compose.yml build --pull
if find backend/prisma/migrations -mindepth 1 -maxdepth 1 -type d -print -quit 2>/dev/null | grep -q .; then
  docker compose -f infrastructure/docker/docker-compose.yml run --rm backend npx prisma migrate deploy
else
  echo "No reviewed Prisma migrations are committed; stop deployment and resolve Phase 11/42 first."
  exit 1
fi
docker compose -f infrastructure/docker/docker-compose.yml up -d
./scripts/health-check.sh https://api.example.com https://www.example.com
```

Never run migrations against the pooled `DATABASE_URL`; use `DIRECT_URL` in the backend runtime env.

## 3. Rollback

1. Record the current release commit and `docker compose ps` output.
2. Stop the affected service only if the health check remains failed after one restart.
3. Checkout the previous known-good release commit.
4. Rebuild and restart the affected service.
5. Run the health check and inspect logs:

```bash
docker compose -f infrastructure/docker/docker-compose.yml logs --tail=200 backend
docker compose -f infrastructure/docker/docker-compose.yml up -d --force-recreate backend
./scripts/health-check.sh https://api.example.com https://www.example.com
```

Database migrations are forward-only in the default release path. A schema rollback requires a reviewed migration plan and a backup; do not improvise destructive SQL during an incident.

## 4. Backup and restore

Create a compressed backup before a production migration. The script sets restrictive file permissions (`umask 077`) and keeps the 14 newest dumps:

```bash
DIRECT_URL='(provided securely on the host)' ./scripts/db-backup.sh /var/backups/vivugo
```

A restore is destructive and requires explicit confirmation:

```bash
CONFIRM_RESTORE=YES DIRECT_URL='(provided securely on the host)' \
  ./scripts/db-restore.sh /var/backups/vivugo/vivugo-<timestamp>.sql.gz
```

After restore, run `prisma migrate deploy`, health checks, and the smoke test before reopening traffic. A real Supabase restore drill is still required before marking Phase 42 complete.

## 5. Logs and retention

Docker JSON logs are capped at 10 MB × 5 files per service in Compose. Monitor disk usage and configure host-level rotation for Nginx logs:

```text
/etc/logrotate.d/nginx
```

Do not write secrets, access tokens, or full request bodies to logs. Backend logging uses redaction; Nginx access logs should be reviewed for query-string PII.

## 6. Outstanding external evidence

- Vercel deployment and domain configuration.
- VPS deployment from a clean commit.
- HTTPS certificate issuance and renewal.
- Real backup/restore drill against Supabase.
- Rollback rehearsal with a release artifact.
