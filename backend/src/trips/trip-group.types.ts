import { TripItem } from './trip.types';

// ─── Fingerprint ───
export interface TripFingerprint {
  /** Algorithm version — bump when canonical schema changes. */
  version: 1;
  /** SHA-256 hex digest of canonical sorted JSON. */
  hash: string;
}

// ─── Trip Group ───
export interface TripGroup {
  id: string;
  /** The canonical fingerprint that defines this group. */
  fingerprint: TripFingerprint;
  /** IDs of trips whose fingerprint matches. */
  tripIds: Set<string>;
  /** When the group was first created (first trip with this fingerprint). */
  createdAt: string;
  /** Last time a trip was added or the fingerprint recomputed. */
  updatedAt: string;
}

// ─── Verified Trip Evidence ───
export type EvidenceKind = 'BOOKING_CONFIRMATION' | 'CHECK_IN' | 'TRIP_COMPLETION' | 'HOST_ENDORSEMENT';

export interface VerificationEvidence {
  id: string;
  tripId: string;
  kind: EvidenceKind;
  /** Opaque reference to the source record (e.g. booking ID, check-in log). */
  sourceRef: string;
  /** When the evidence was recorded. */
  recordedAt: string;
}

export type VerificationStatus = 'NONE' | 'PARTIAL' | 'VERIFIED';

export interface TripVerification {
  tripId: string;
  status: VerificationStatus;
  evidence: VerificationEvidence[];
  /** The most recent evidence timestamp; used for recompute. */
  lastEvidenceAt: string | null;
}
