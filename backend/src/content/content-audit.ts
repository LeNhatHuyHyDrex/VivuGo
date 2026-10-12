import { UserRoleEnum } from '@prisma/client';
import { AuthenticatedUser } from '../auth/auth.types';
import { recordAuditLog } from '../common/audit-log';
import { PrismaService } from '../database/prisma.service';

/** Best-effort audit entry for a curation action; never undoes the completed change. */
export async function auditCuration(
  prisma: PrismaService,
  actor: AuthenticatedUser,
  action: string,
  targetType: string,
  targetId: string,
  before?: unknown,
  after?: unknown,
): Promise<void> {
  try {
    await recordAuditLog(prisma, {
      actorId: actor.id,
      actorRole: actor.roles?.includes('OWNER' as UserRoleEnum) ? 'OWNER' : 'ADMIN',
      action,
      targetType,
      targetId,
      before,
      after,
    });
  } catch {
    // Audit failure must not undo a completed curation change.
  }
}
