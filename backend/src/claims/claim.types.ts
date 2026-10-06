export type ClaimStatus =
  'DRAFT' | 'SUBMITTED' | 'IN_REVIEW' | 'APPROVED' | 'REJECTED' | 'WITHDRAWN';

/** Evidence kinds a partner may attach, shared by the DTO and the service validation. */
export const EVIDENCE_KINDS = [
  'BUSINESS_LICENSE',
  'PROPERTY_PROOF',
  'AUTHORIZATION_LETTER',
  'OTHER',
] as const;
export type EvidenceKind = (typeof EVIDENCE_KINDS)[number];

export interface ClaimEvidence {
  id: string;
  kind: EvidenceKind;
  objectKey: string;
  originalFilename: string;
  mimeType: 'application/pdf' | 'image/jpeg' | 'image/png' | 'image/webp';
  sizeBytes: number;
  sha256: string;
  uploadedAt: string;
  private: true;
}

export interface PartnerClaim {
  id: string;
  partnerUserId: string;
  placeId: string;
  placeProvider: 'GOOGLE_PLACES';
  status: ClaimStatus;
  evidence: ClaimEvidence[];
  consentAt?: string;
  submittedAt?: string;
  reviewedAt?: string;
  rejectionReason?: string;
  createdAt: string;
  updatedAt: string;
}

export type ClaimAuditAction =
  | 'CREATED'
  | 'EVIDENCE_UPLOADED'
  | 'SUBMITTED'
  | 'APPROVED'
  | 'REJECTED'
  | 'REQUESTED_INFO'
  | 'WITHDRAWN';

export interface ClaimAuditEvent {
  claimId: string;
  actorUserId: string;
  action: ClaimAuditAction;
  occurredAt: string;
}
