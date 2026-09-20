import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import {
  EvidenceKind,
  TripFingerprint,
  TripGroup,
  TripVerification,
  VerificationEvidence,
  VerificationStatus,
} from './trip-group.types';
import { TripService } from './trip.service';

@Injectable()
export class TripGroupService {
  private readonly groups = new Map<string, TripGroup>();
  /** Reverse index: tripId → groupId */
  private readonly tripToGroup = new Map<string, string>();
  /** Verification state per trip */
  private readonly verifications = new Map<string, TripVerification>();

  constructor(private readonly trips: TripService) {}

  // ─── Fingerprint (delegates to TripService for canonical normalization) ───

  fingerprint(tripId: string, actorId: string): TripFingerprint {
    return this.trips.fingerprint(tripId, actorId);
  }

  // ─── Grouping ───

  /** Find or create a group for the given trip's fingerprint. */
  attachToGroup(tripId: string, actorId: string): TripGroup {
    // Verify trip exists and actor can see it
    this.trips.get(tripId, actorId);
    const fp = this.trips.fingerprint(tripId, actorId);

    // Find existing group with matching fingerprint
    for (const group of this.groups.values()) {
      if (group.fingerprint.hash === fp.hash) {
        if (!group.tripIds.has(tripId)) {
          group.tripIds.add(tripId);
          group.updatedAt = new Date().toISOString();
        }
        this.tripToGroup.set(tripId, group.id);
        return group;
      }
    }

    // Create new group
    const now = new Date().toISOString();
    const group: TripGroup = {
      id: randomUUID(),
      fingerprint: fp,
      tripIds: new Set([tripId]),
      createdAt: now,
      updatedAt: now,
    };
    this.groups.set(group.id, group);
    this.tripToGroup.set(tripId, group.id);
    return group;
  }

  /** Get group for a trip, or throw if not grouped. */
  getGroupForTrip(tripId: string, actorId: string): TripGroup {
    this.trips.get(tripId, actorId);
    const groupId = this.tripToGroup.get(tripId);
    if (!groupId) throw new NotFoundException('Trip is not part of any group.');
    const group = this.groups.get(groupId);
    if (!group) throw new NotFoundException('Group not found.');
    return group;
  }

  /** List all groups. */
  listGroups(): TripGroup[] {
    return [...this.groups.values()];
  }

  /** Admin: recompute a group's fingerprint from its member trips (uses first member as canonical). */
  recomputeGroup(groupId: string): TripGroup {
    const group = this.groups.get(groupId);
    if (!group) throw new NotFoundException('Group not found.');
    if (group.tripIds.size === 0) throw new BadRequestException('Group has no trips to recompute from.');
    // Use the first trip in the set as the canonical source
    const firstTripId = [...group.tripIds][0];
    // Admin recompute — use the trip owner as actor
    const trip = this.trips.get(firstTripId, '');
    const fp = this.trips.fingerprint(firstTripId, trip.ownerId);
    group.fingerprint = fp;
    group.updatedAt = new Date().toISOString();
    return group;
  }

  // ─── Verification ───

  /** Get verification state for a trip. */
  getVerification(tripId: string): TripVerification {
    let v = this.verifications.get(tripId);
    if (!v) {
      v = { tripId, status: 'NONE', evidence: [], lastEvidenceAt: null };
      this.verifications.set(tripId, v);
    }
    return v;
  }

  /** Record evidence for a trip (called by booking/check-in/completion flows). */
  addEvidence(tripId: string, kind: EvidenceKind, sourceRef: string): TripVerification {
    const v = this.getVerification(tripId);
    // Deduplicate by sourceRef
    if (v.evidence.some((e) => e.sourceRef === sourceRef)) return v;
    const now = new Date().toISOString();
    v.evidence.push({
      id: randomUUID(),
      tripId,
      kind,
      sourceRef,
      recordedAt: now,
    });
    v.lastEvidenceAt = now;
    v.status = this.computeStatus(v.evidence);
    return v;
  }

  /** Admin: inspect verification detail. */
  inspectVerification(tripId: string): TripVerification {
    return this.getVerification(tripId);
  }

  /** Admin: recompute verification status from current evidence (e.g. after data fix). */
  recomputeVerification(tripId: string): TripVerification {
    const v = this.getVerification(tripId);
    v.status = this.computeStatus(v.evidence);
    return v;
  }

  // ─── Private helpers ───

  /**
   * Status rules:
   * - VERIFIED: has at least one BOOKING_CONFIRMATION + one CHECK_IN or TRIP_COMPLETION
   * - PARTIAL: has some evidence but not enough for VERIFIED
   * - NONE: no evidence
   */
  private computeStatus(evidence: VerificationEvidence[]): VerificationStatus {
    if (evidence.length === 0) return 'NONE';
    const kinds = new Set(evidence.map((e) => e.kind));
    const hasBooking = kinds.has('BOOKING_CONFIRMATION');
    const hasCompletion = kinds.has('TRIP_COMPLETION') || kinds.has('CHECK_IN');
    if (hasBooking && hasCompletion) return 'VERIFIED';
    return 'PARTIAL';
  }
}
