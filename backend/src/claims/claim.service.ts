import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import { ClaimAuditEvent, ClaimEvidence, ClaimStatus, EvidenceKind, PartnerClaim } from './claim.types';

type CreateClaimInput = { partnerUserId: string; placeId: string; placeProvider: 'GOOGLE_PLACES' };
type EvidenceInput = { kind: EvidenceKind; originalFilename: string; mimeType: ClaimEvidence['mimeType']; sizeBytes: number; content: Buffer };

const MAX_EVIDENCE_BYTES = 10 * 1024 * 1024;
const MIME_EXTENSIONS: Record<ClaimEvidence['mimeType'], string[]> = {
  'application/pdf': ['.pdf'], 'image/jpeg': ['.jpg', '.jpeg'], 'image/png': ['.png'], 'image/webp': ['.webp'],
};

@Injectable()
export class ClaimService {
  private readonly claims = new Map<string, PartnerClaim>();
  private readonly audit: ClaimAuditEvent[] = [];

  create(input: CreateClaimInput): PartnerClaim {
    const placeId = input.placeId.trim();
    if (!placeId) throw new ConflictException('A provider Place ID is required.');
    const duplicate = [...this.claims.values()].find((claim) => claim.placeId === placeId && ['DRAFT', 'SUBMITTED', 'IN_REVIEW', 'APPROVED'].includes(claim.status));
    if (duplicate) throw new ConflictException('This Place ID already has an active claim.');
    const now = new Date().toISOString();
    const claim: PartnerClaim = { id: randomUUID(), partnerUserId: input.partnerUserId, placeId, placeProvider: input.placeProvider, status: 'DRAFT', evidence: [], createdAt: now, updatedAt: now };
    this.claims.set(claim.id, claim);
    this.record(claim.id, input.partnerUserId, 'CREATED');
    return claim;
  }

  get(id: string, actorUserId: string, canReadGlobal = false): PartnerClaim {
    const claim = this.claims.get(id);
    if (!claim) throw new NotFoundException('Claim not found.');
    if (!canReadGlobal && claim.partnerUserId !== actorUserId) throw new NotFoundException('Claim not found.');
    return claim;
  }

  addEvidence(id: string, actorUserId: string, input: EvidenceInput): PartnerClaim {
    const claim = this.get(id, actorUserId);
    if (claim.status !== 'DRAFT' && claim.status !== 'REJECTED') throw new ConflictException('Evidence can only be added to a draft or rejected claim.');
    this.validateEvidence(input);
    const evidence: ClaimEvidence = { id: randomUUID(), kind: input.kind, objectKey: `private/claims/${claim.id}/${randomUUID()}`, originalFilename: input.originalFilename, mimeType: input.mimeType, sizeBytes: input.sizeBytes, sha256: createHash('sha256').update(input.content).digest('hex'), uploadedAt: new Date().toISOString(), private: true };
    claim.evidence.push(evidence);
    claim.status = 'DRAFT';
    claim.updatedAt = new Date().toISOString();
    this.record(claim.id, actorUserId, 'EVIDENCE_UPLOADED');
    return claim;
  }

  submit(id: string, actorUserId: string, consentAt: string): PartnerClaim {
    const claim = this.get(id, actorUserId);
    if (claim.status !== 'DRAFT' && claim.status !== 'REJECTED') throw new ConflictException('Only draft or rejected claims can be submitted.');
    if (claim.evidence.length === 0) throw new ConflictException('At least one evidence file is required.');
    if (!consentAt) throw new ConflictException('Partner consent is required.');
    const now = new Date().toISOString();
    claim.status = 'SUBMITTED'; claim.consentAt = consentAt; claim.submittedAt = now; claim.updatedAt = now;
    this.record(claim.id, actorUserId, 'SUBMITTED');
    return claim;
  }

  review(id: string, adminUserId: string, decision: 'APPROVED' | 'REJECTED', reason?: string): PartnerClaim {
    const claim = this.get(id, adminUserId, true);
    if (!['SUBMITTED', 'IN_REVIEW'].includes(claim.status)) throw new ConflictException('Only submitted claims can be reviewed.');
    if (decision === 'REJECTED' && !reason?.trim()) throw new ConflictException('A rejection reason is required.');
    const now = new Date().toISOString(); claim.status = decision; claim.reviewedAt = now; claim.updatedAt = now; claim.rejectionReason = decision === 'REJECTED' ? reason?.trim() : undefined;
    this.record(claim.id, adminUserId, decision === 'APPROVED' ? 'APPROVED' : 'REJECTED');
    return claim;
  }

  auditEvents(): readonly ClaimAuditEvent[] { return this.audit; }

  private validateEvidence(input: EvidenceInput): void {
    if (!input.originalFilename || input.originalFilename.length > 180) throw new ConflictException('Invalid evidence filename.');
    if (input.sizeBytes <= 0 || input.sizeBytes > MAX_EVIDENCE_BYTES) throw new ConflictException('Evidence file exceeds the 10 MB limit.');
    const extension = input.originalFilename.toLowerCase().slice(input.originalFilename.lastIndexOf('.'));
    if (!MIME_EXTENSIONS[input.mimeType]?.includes(extension)) throw new ConflictException('Evidence extension does not match MIME type.');
    if (input.content.length !== input.sizeBytes) throw new ConflictException('Evidence size metadata does not match content.');
  }

  private record(claimId: string, actorUserId: string, action: ClaimAuditEvent['action']): void { this.audit.push({ claimId, actorUserId, action, occurredAt: new Date().toISOString() }); }
}
