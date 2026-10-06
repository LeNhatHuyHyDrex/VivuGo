import { BadRequestException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../database/prisma.service';
import {
  EvidenceKind,
  TripFingerprint,
  TripGroup,
  TripVerification,
  VerificationEvidence,
  VerificationStatus,
} from './trip-group.types';
import { TripService } from './trip.service';

/** Relations always loaded so a TripGroup row can be mapped to the domain `TripGroup`. */
const GROUP_INCLUDE = {
  trips: {
    where: { deletedAt: null },
    select: { id: true },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
  },
} satisfies Prisma.TripGroupInclude;

type GroupRow = Prisma.TripGroupGetPayload<{ include: typeof GROUP_INCLUDE }>;

@Injectable()
export class TripGroupService {
  /**
   * Local fallback used only when `PrismaService` is unavailable (unit tests and
   * bootstrap paths). Production grouping reads and writes `trip_groups` plus
   * `trips.trip_group_id` / `trips.fingerprint` / `trips.fingerprint_version`.
   */
  private readonly groups = new Map<string, TripGroup>();
  /** Reverse index: tripId → groupId */
  private readonly tripToGroup = new Map<string, string>();
  /**
   * Verification state per trip. The schema has no trip-verification-evidence
   * table (`trips.is_verified` / `trips.verified_reason` only hold a status
   * mirror), so the evidence ledger stays in memory for now.
   */
  private readonly verifications = new Map<string, TripVerification>();

  constructor(
    private readonly trips: TripService,
    @Optional() private readonly prisma?: PrismaService
  ) {}

  // ─── Fingerprint (delegates to TripService for canonical normalization) ───

  async fingerprint(tripId: string, actorId: string): Promise<TripFingerprint> {
    return this.trips.fingerprint(tripId, actorId);
  }

  // ─── Grouping ───

  /** Find or create a group for the given trip's fingerprint. */
  async attachToGroup(tripId: string, actorId: string): Promise<TripGroup> {
    // Verify trip exists and actor can see it
    await this.trips.get(tripId, actorId);
    const fp = await this.trips.fingerprint(tripId, actorId);
    if (!this.prisma) return this.attachInMemory(tripId, fp);

    // One group per (fingerprint, fingerprintVersion) — the unique key mirrors the schema.
    const group = await this.prisma.tripGroup.upsert({
      where: {
        fingerprint_fingerprintVersion: {
          fingerprint: fp.hash,
          fingerprintVersion: fp.version,
        },
      },
      create: {
        id: randomUUID(),
        fingerprint: fp.hash,
        fingerprintVersion: fp.version,
        memberCount: 0,
        originalTripId: tripId,
      },
      update: {},
      include: GROUP_INCLUDE,
    });
    await this.prisma.trip.update({
      where: { id: tripId },
      data: {
        tripGroupId: group.id,
        fingerprint: fp.hash,
        fingerprintVersion: fp.version,
      },
    });
    const members = await this.prisma.trip.findMany({
      where: { tripGroupId: group.id, deletedAt: null },
      select: { id: true },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    if (members.length !== group.memberCount) {
      await this.prisma.tripGroup.update({
        where: { id: group.id },
        data: { memberCount: members.length },
      });
    }
    return this.toDomain(group, members.map((member) => member.id));
  }

  /** Get group for a trip, or throw if not grouped. */
  async getGroupForTrip(tripId: string, actorId: string): Promise<TripGroup> {
    await this.trips.get(tripId, actorId);
    if (!this.prisma) return this.getGroupForTripInMemory(tripId);
    const trip = await this.prisma.trip.findFirst({
      where: { id: tripId, deletedAt: null },
      select: { tripGroupId: true },
    });
    if (!trip?.tripGroupId) throw new NotFoundException('Trip is not part of any group.');
    const group = await this.prisma.tripGroup.findUnique({
      where: { id: trip.tripGroupId },
      include: GROUP_INCLUDE,
    });
    if (!group) throw new NotFoundException('Group not found.');
    return this.toDomain(
      group,
      group.trips.map((member) => member.id)
    );
  }

  /** List all groups. */
  async listGroups(): Promise<TripGroup[]> {
    if (!this.prisma) return [...this.groups.values()];
    const rows = await this.prisma.tripGroup.findMany({
      include: GROUP_INCLUDE,
      orderBy: { createdAt: 'asc' },
    });
    return rows.map((row) =>
      this.toDomain(
        row,
        row.trips.map((member) => member.id)
      )
    );
  }

  /** Admin: recompute a group's fingerprint from its member trips (uses first member as canonical). */
  async recomputeGroup(groupId: string): Promise<TripGroup> {
    if (!this.prisma) return this.recomputeGroupInMemory(groupId);
    const group = await this.prisma.tripGroup.findUnique({
      where: { id: groupId },
      include: GROUP_INCLUDE,
    });
    if (!group) throw new NotFoundException('Group not found.');
    const firstTripId = group.trips[0]?.id;
    if (!firstTripId) throw new BadRequestException('Group has no trips to recompute from.');
    // Admin recompute — use the trip owner as actor
    const trip = await this.trips.get(firstTripId, '');
    const fp = await this.trips.fingerprint(firstTripId, trip.ownerId);
    const updated = await this.prisma.tripGroup.update({
      where: { id: groupId },
      data: { fingerprint: fp.hash, fingerprintVersion: fp.version },
      include: GROUP_INCLUDE,
    });
    return this.toDomain(
      updated,
      updated.trips.map((member) => member.id)
    );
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

  // ─── Mapping helpers ───

  private toDomain(
    row: { id: string; fingerprint: string; createdAt: Date; updatedAt: Date },
    tripIds: string[]
  ): TripGroup {
    return {
      id: row.id,
      fingerprint: { version: 1, hash: row.fingerprint },
      tripIds: new Set(tripIds),
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  // ─── In-memory fallback (no PrismaService) ───

  private attachInMemory(tripId: string, fp: TripFingerprint): TripGroup {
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

  private getGroupForTripInMemory(tripId: string): TripGroup {
    const groupId = this.tripToGroup.get(tripId);
    if (!groupId) throw new NotFoundException('Trip is not part of any group.');
    const group = this.groups.get(groupId);
    if (!group) throw new NotFoundException('Group not found.');
    return group;
  }

  private async recomputeGroupInMemory(groupId: string): Promise<TripGroup> {
    const group = this.groups.get(groupId);
    if (!group) throw new NotFoundException('Group not found.');
    if (group.tripIds.size === 0)
      throw new BadRequestException('Group has no trips to recompute from.');
    // Use the first trip in the set as the canonical source
    const firstTripId = [...group.tripIds][0];
    // Admin recompute — use the trip owner as actor
    const trip = await this.trips.get(firstTripId, '');
    const fp = await this.trips.fingerprint(firstTripId, trip.ownerId);
    group.fingerprint = fp;
    group.updatedAt = new Date().toISOString();
    return group;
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
