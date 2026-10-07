import { Prisma, UserRoleEnum } from '@prisma/client';
import { PrismaService } from '../database/prisma.service';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface AuditLogEntry {
  /** Authenticated actor. Non-uuid values (demo/service actors) are dropped, not stored. */
  actorId?: string | null;
  actorRole?: UserRoleEnum | null;
  /** Permission-style action key, e.g. `claim.approve.global`. */
  action: string;
  targetType: string;
  /** Target row id. Must be a uuid because `audit_logs.target_id` is a uuid column. */
  targetId: string;
  before?: unknown;
  after?: unknown;
  requestId?: string | null;
}

/**
 * Writes an `audit_logs` row for an RBAC-sensitive action.
 *
 * `docs/api/RBAC_MATRIX.md` §7 requires an audit record for every `*.approve`, `*.reject`,
 * `*.suspend`, `*.manage.global` and `*.reconcile.global` action. The table's `actor_id` and
 * `target_id` are uuid columns, so non-uuid identifiers are omitted instead of failing the write.
 */
export async function recordAuditLog(prisma: PrismaService, entry: AuditLogEntry): Promise<void> {
  if (!UUID_PATTERN.test(entry.targetId)) return;
  const actorId = entry.actorId && UUID_PATTERN.test(entry.actorId) ? entry.actorId : null;
  await prisma.auditLog.create({
    data: {
      actorId,
      actorRole: entry.actorRole ?? null,
      action: entry.action,
      targetType: entry.targetType,
      targetId: entry.targetId,
      before: toJson(entry.before),
      after: toJson(entry.after),
      requestId: entry.requestId ?? null,
    },
  });
}

function toJson(value: unknown): Prisma.InputJsonValue | undefined {
  if (value === undefined || value === null) return undefined;
  return value as Prisma.InputJsonValue;
}
