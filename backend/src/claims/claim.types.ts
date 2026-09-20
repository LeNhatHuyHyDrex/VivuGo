export type ClaimStatus = 'DRAFT' | 'SUBMITTED' | 'IN_REVIEW' | 'APPROVED' | 'REJECTED' | 'WITHDRAWN';
export type EvidenceKind = 'BUSINESS_LICENSE' | 'PROPERTY_PROOF' | 'AUTHORIZATION_LETTER' | 'OTHER';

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

export interface ClaimAuditEvent {
  claimId: string;
  actorUserId: string;
  action: 'CREATED' | 'EVIDENCE_UPLOADED' | 'SUBMITTED' | 'APPROVED' | 'REJECTED' | 'WITHDRAWN';
  occurredAt: string;
}
