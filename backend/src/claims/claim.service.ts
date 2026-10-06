import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import { createHash, randomUUID } from 'node:crypto';
import { recordAuditLog } from '../common/audit-log';
import { PrismaService } from '../database/prisma.service';
import {
  detectEvidenceMime,
  DEFAULT_MAX_EVIDENCE_BYTES,
  evidenceExtension,
  isAllowedExtension,
  MAX_EVIDENCE_FILES,
} from './evidence-file';
import {
  ClaimAuditAction,
  ClaimAuditEvent,
  ClaimEvidence,
  ClaimStatus,
  EvidenceKind,
  PartnerClaim,
} from './claim.types';

type CreateClaimInput = { partnerUserId: string; placeId: string; placeProvider: 'GOOGLE_PLACES' };
type EvidenceInput = {
  kind: EvidenceKind;
  originalFilename: string;
  mimeType: ClaimEvidence['mimeType'];
  sizeBytes: number;
  content: Buffer;
};

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Relations always loaded so a claim row can be mapped back to the domain `PartnerClaim`. */
const CLAIM_INCLUDE = {
  partner: { select: { userId: true } },
  place: { select: { id: true, externalId: true } },
  evidence: { include: { mediaAsset: true }, orderBy: { createdAt: 'asc' } },
  reviewEvents: { orderBy: { createdAt: 'asc' } },
} satisfies Prisma.AccommodationClaimInclude;

type ClaimRow = Prisma.AccommodationClaimGetPayload<{ include: typeof CLAIM_INCLUDE }>;
type DbClaimStatus = ClaimRow['status'];

/** The persisted enum differs from the domain only for the review state. */
const DB_TO_DOMAIN_STATUS: Record<DbClaimStatus, ClaimStatus> = {
  DRAFT: 'DRAFT',
  SUBMITTED: 'SUBMITTED',
  UNDER_REVIEW: 'IN_REVIEW',
  // The service never writes these states; map them to the closest review state on read.
  NEED_MORE_INFO: 'IN_REVIEW',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
  WITHDRAWN: 'WITHDRAWN',
  CONFLICT: 'IN_REVIEW',
};

/** Claim statuses that still reserve a Place ID. */
const ACTIVE_CLAIM_STATUSES: DbClaimStatus[] = ['DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'APPROVED'];

/** Claim statuses an admin may still act on. */
const REVIEWABLE_STATUSES: DbClaimStatus[] = ['SUBMITTED', 'UNDER_REVIEW', 'NEED_MORE_INFO'];

/** Evidence metadata without a dedicated column is stored as JSON in `ClaimEvidence.note`. */
type EvidenceNote = {
  originalFilename: string;
  mimeType: ClaimEvidence['mimeType'];
  sha256: string;
};

@Injectable()
export class ClaimService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config?: ConfigService
  ) {}

  async create(input: CreateClaimInput): Promise<PartnerClaim> {
    const placeId = input.placeId.trim();
    if (!placeId) throw new ConflictException('A provider Place ID is required.');
    const partner = await this.resolvePartner(input.partnerUserId);
    const place = await this.resolvePlace(placeId);
    const duplicate = await this.prisma.accommodationClaim.findFirst({
      where: { googlePlaceId: placeId, status: { in: ACTIVE_CLAIM_STATUSES } },
      select: { id: true },
    });
    if (duplicate) throw new ConflictException('This Place ID already has an active claim.');
    const created = await this.prisma.accommodationClaim.create({
      data: {
        id: randomUUID(),
        partnerId: partner.id,
        placeId: place.id,
        googlePlaceId: placeId,
        status: 'DRAFT',
      },
      include: CLAIM_INCLUDE,
    });
    await this.record(created.id, input.partnerUserId, 'CREATED', { toStatus: 'DRAFT' });
    return this.toDomain(created);
  }

  async get(id: string, actorUserId: string, canReadGlobal = false): Promise<PartnerClaim> {
    return this.toDomain(await this.load(id, actorUserId, canReadGlobal));
  }

  /** Admin queue: every claim across partners, newest first. */
  async listAll(): Promise<PartnerClaim[]> {
    const rows = await this.prisma.accommodationClaim.findMany({
      include: CLAIM_INCLUDE,
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((row) => this.toDomain(row));
  }

  async addEvidence(id: string, actorUserId: string, input: EvidenceInput): Promise<PartnerClaim> {
    const claim = await this.load(id, actorUserId, false);
    if (!['DRAFT', 'REJECTED', 'NEED_MORE_INFO'].includes(claim.status))
      throw new ConflictException(
        'Evidence can only be added to a draft, rejected, or information-requested claim.'
      );
    if (claim.evidence.length >= MAX_EVIDENCE_FILES)
      throw new ConflictException(`A claim can hold at most ${MAX_EVIDENCE_FILES} evidence files.`);
    this.validateEvidence(input);
    const evidenceId = randomUUID();
    // Evidence is private: the object key is server-generated and scoped to the claim, never a
    // client-supplied Cloudinary path (API_CONTRACT §3B — no direct-upload public id is trusted).
    const objectKey = `private/claims/${claim.id}/${randomUUID()}`;
    const sha256 = createHash('sha256').update(input.content).digest('hex');
    const note: EvidenceNote = {
      originalFilename: input.originalFilename,
      mimeType: input.mimeType,
      sha256,
    };
    await this.prisma.$transaction(async (tx) => {
      const media = await tx.mediaAsset.create({
        data: {
          ownerType: 'CLAIM',
          ownerId: claim.id,
          cloudinaryPublicId: objectKey,
          secureUrl: objectKey,
          resourceType: input.mimeType,
          format: evidenceExtension(input.originalFilename).slice(1),
          bytes: BigInt(input.sizeBytes),
          moderationState: 'NONE',
          uploadedBy: UUID_PATTERN.test(actorUserId) ? actorUserId : null,
        },
        select: { id: true },
      });
      await tx.claimEvidence.create({
        data: {
          id: evidenceId,
          claimId: claim.id,
          mediaAssetId: media.id,
          evidenceType: input.kind,
          note: JSON.stringify(note),
        },
      });
      await tx.accommodationClaim.update({ where: { id: claim.id }, data: { status: 'DRAFT' } });
      await this.record(
        claim.id,
        actorUserId,
        'EVIDENCE_UPLOADED',
        { fromStatus: claim.status, toStatus: 'DRAFT' },
        tx
      );
    });
    return this.toDomain(await this.load(claim.id, actorUserId, false));
  }

  async submit(id: string, actorUserId: string, consentAt: string): Promise<PartnerClaim> {
    const claim = await this.load(id, actorUserId, false);
    if (!['DRAFT', 'REJECTED', 'NEED_MORE_INFO'].includes(claim.status))
      throw new ConflictException(
        'Only draft, rejected, or information-requested claims can be submitted.'
      );
    const evidenceCount = await this.prisma.claimEvidence.count({ where: { claimId: claim.id } });
    if (evidenceCount === 0) throw new ConflictException('At least one evidence file is required.');
    if (!consentAt) throw new ConflictException('Partner consent is required.');
    const now = new Date();
    await this.prisma.accommodationClaim.update({
      where: { id: claim.id },
      data: { status: 'SUBMITTED', submittedAt: now },
    });
    // `accommodation_claims` has no consent column, so the consent timestamp is kept on the audit event.
    await this.record(claim.id, actorUserId, 'SUBMITTED', {
      fromStatus: claim.status,
      toStatus: 'SUBMITTED',
      note: consentAt,
    });
    return this.toDomain(await this.load(claim.id, actorUserId, false));
  }

  async review(
    id: string,
    adminUserId: string,
    decision: 'APPROVED' | 'REJECTED',
    reason?: string
  ): Promise<PartnerClaim> {
    const claim = await this.load(id, adminUserId, true);
    if (!REVIEWABLE_STATUSES.includes(claim.status))
      throw new ConflictException('Only submitted claims can be reviewed.');
    const trimmed = reason?.trim();
    if (decision === 'REJECTED' && !trimmed)
      throw new ConflictException('A rejection reason is required.');
    const now = new Date();
    await this.prisma.accommodationClaim.update({
      where: { id: claim.id },
      data: {
        status: decision,
        decidedAt: now,
        decidedBy: UUID_PATTERN.test(adminUserId) ? adminUserId : null,
        decisionReason: decision === 'REJECTED' ? trimmed : null,
      },
    });
    await this.record(claim.id, adminUserId, decision === 'APPROVED' ? 'APPROVED' : 'REJECTED', {
      fromStatus: claim.status,
      toStatus: decision,
    });
    await recordAuditLog(this.prisma, {
      actorId: adminUserId,
      action: decision === 'APPROVED' ? 'claim.approve.global' : 'claim.reject.global',
      targetType: 'AccommodationClaim',
      targetId: claim.id,
      before: { status: claim.status },
      after: { status: decision, reason: trimmed ?? null },
    });
    return this.toDomain(await this.load(claim.id, adminUserId, true));
  }

  /**
   * Admin asks the partner for more information. The claim becomes editable and resubmittable
   * again (`addEvidence` / `submit` accept `NEED_MORE_INFO`).
   */
  async requestInfo(id: string, adminUserId: string, reason: string): Promise<PartnerClaim> {
    const claim = await this.load(id, adminUserId, true);
    if (!REVIEWABLE_STATUSES.includes(claim.status))
      throw new ConflictException('Only submitted claims can be reviewed.');
    const trimmed = reason?.trim();
    if (!trimmed) throw new ConflictException('A request-info reason is required.');
    await this.prisma.accommodationClaim.update({
      where: { id: claim.id },
      data: {
        status: 'NEED_MORE_INFO',
        decidedBy: UUID_PATTERN.test(adminUserId) ? adminUserId : null,
        decisionReason: trimmed,
      },
    });
    await this.record(claim.id, adminUserId, 'REQUESTED_INFO', {
      fromStatus: claim.status,
      toStatus: 'NEED_MORE_INFO',
      note: trimmed,
    });
    await recordAuditLog(this.prisma, {
      actorId: adminUserId,
      action: 'claim.request_info.global',
      targetType: 'AccommodationClaim',
      targetId: claim.id,
      before: { status: claim.status },
      after: { status: 'NEED_MORE_INFO', reason: trimmed },
    });
    return this.toDomain(await this.load(id, adminUserId, true));
  }

  async auditEvents(): Promise<readonly ClaimAuditEvent[]> {
    const events = await this.prisma.claimReviewEvent.findMany({ orderBy: { createdAt: 'asc' } });
    return events.map((event) => ({
      claimId: event.claimId,
      actorUserId: event.actorId,
      action: event.action as ClaimAuditEvent['action'],
      occurredAt: event.createdAt.toISOString(),
    }));
  }

  // ─── Persistence helpers ───

  private async load(id: string, actorUserId: string, canReadGlobal: boolean): Promise<ClaimRow> {
    const claim = await this.prisma.accommodationClaim.findUnique({
      where: { id },
      include: CLAIM_INCLUDE,
    });
    if (!claim || (!canReadGlobal && claim.partner.userId !== actorUserId))
      throw new NotFoundException('Claim not found.');
    return claim;
  }

  /** Resolves the partner profile for the acting user, provisioning a pending one when absent. */
  private async resolvePartner(userId: string): Promise<{ id: string }> {
    if (!UUID_PATTERN.test(userId))
      throw new ConflictException('A persisted user is required to create a claim.');
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { id: true } });
    if (!user) throw new ConflictException('A persisted user is required to create a claim.');
    const existing = await this.prisma.partnerProfile.findUnique({
      where: { userId },
      select: { id: true },
    });
    if (existing) return existing;
    return this.prisma.partnerProfile.create({
      data: { userId, businessName: `Partner ${userId}`, status: 'PENDING' },
      select: { id: true },
    });
  }

  /** Business rule: a claim may only target an already-catalogued Place. */
  private async resolvePlace(placeId: string): Promise<{ id: string }> {
    const or: Prisma.PlaceWhereInput[] = [{ externalId: placeId }];
    if (UUID_PATTERN.test(placeId)) or.push({ id: placeId });
    const place = await this.prisma.place.findFirst({
      where: { OR: or, deletedAt: null },
      select: { id: true },
    });
    if (!place) throw new ConflictException('The provider Place ID is not catalogued yet.');
    return place;
  }

  /** Audit rows require a persisted actor (`claim_review_events.actor_id` is a user FK). */
  private async record(
    claimId: string,
    actorUserId: string,
    action: ClaimAuditAction,
    detail: { fromStatus?: DbClaimStatus; toStatus: DbClaimStatus; note?: string },
    db: Prisma.TransactionClient | PrismaService = this.prisma
  ): Promise<void> {
    if (!UUID_PATTERN.test(actorUserId)) return;
    await db.claimReviewEvent.create({
      data: {
        claimId,
        actorId: actorUserId,
        action,
        fromStatus: detail.fromStatus ?? null,
        toStatus: detail.toStatus,
        note: detail.note ?? null,
      },
    });
  }

  private validateEvidence(input: EvidenceInput): void {
    if (!input.originalFilename || input.originalFilename.length > 180)
      throw new ConflictException('Invalid evidence filename.');
    const maxBytes = this.maxEvidenceBytes();
    if (input.sizeBytes <= 0 || input.sizeBytes > maxBytes)
      throw new ConflictException(
        `Evidence file exceeds the ${Math.round(maxBytes / (1024 * 1024))} MB limit.`
      );
    if (input.content.length !== input.sizeBytes)
      throw new ConflictException('Evidence size metadata does not match content.');
    const extension = evidenceExtension(input.originalFilename);
    if (!isAllowedExtension(input.mimeType, extension))
      throw new ConflictException('Evidence extension does not match MIME type.');
    // Magic bytes are the source of truth: a renamed executable or spoofed Content-Type is rejected.
    const detected = detectEvidenceMime(input.content);
    if (detected !== input.mimeType)
      throw new ConflictException('Evidence content does not match its declared MIME type.');
  }

  /** `UPLOAD_MAX_SIZE_MB` is shared with the generic media upload limit (API_CONTRACT §3B). */
  private maxEvidenceBytes(): number {
    const raw = Number(this.config?.get<string>('UPLOAD_MAX_SIZE_MB'));
    const mb = Number.isFinite(raw) && raw > 0 ? raw : DEFAULT_MAX_EVIDENCE_BYTES / (1024 * 1024);
    return Math.round(mb * 1024 * 1024);
  }

  // ─── Mapping helpers ───

  private toDomain(row: ClaimRow): PartnerClaim {
    const submitted = row.reviewEvents.find(
      (event) => event.toStatus === 'SUBMITTED' && event.note
    );
    return {
      id: row.id,
      partnerUserId: row.partner.userId,
      placeId: row.googlePlaceId ?? row.place.externalId ?? row.placeId,
      placeProvider: 'GOOGLE_PLACES',
      status: DB_TO_DOMAIN_STATUS[row.status],
      evidence: row.evidence.map((evidence) => this.toEvidence(evidence)),
      consentAt: submitted?.note ?? undefined,
      submittedAt: row.submittedAt?.toISOString(),
      reviewedAt: row.decidedAt?.toISOString(),
      rejectionReason: row.decisionReason ?? undefined,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  private toEvidence(row: ClaimRow['evidence'][number]): ClaimEvidence {
    const note = this.parseNote(row.note);
    return {
      id: row.id,
      kind: row.evidenceType as EvidenceKind,
      objectKey: row.mediaAsset.secureUrl,
      originalFilename: note.originalFilename,
      mimeType: note.mimeType,
      sizeBytes: Number(row.mediaAsset.bytes ?? 0n),
      sha256: note.sha256,
      uploadedAt: row.createdAt.toISOString(),
      private: true,
    };
  }

  private parseNote(note: string | null): EvidenceNote {
    try {
      const parsed = JSON.parse(note ?? '') as Partial<EvidenceNote>;
      if (parsed.originalFilename && parsed.mimeType && parsed.sha256)
        return parsed as EvidenceNote;
    } catch {
      // Fall through to a defensive default when the note is absent or malformed.
    }
    return { originalFilename: '', mimeType: 'application/pdf', sha256: '' };
  }
}
