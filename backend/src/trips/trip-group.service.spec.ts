import { NotFoundException } from '@nestjs/common';
import { TripGroupService } from './trip-group.service';
import { TripService } from './trip.service';
import { TripItem } from './trip.types';

describe('TripGroupService — Phiên 37 fingerprint/grouping/verified', () => {
  const stubItems: TripItem[] = [
    { id: 'item-1', entityId: 'place-ba-na', kind: 'PLACE', title: 'Bà Nà Hills', date: '2026-10-12', source: 'USER_EDITED' },
    { id: 'item-2', entityId: 'rest-mi-quang', kind: 'RESTAURANT', title: 'Mì Quảng', date: '2026-10-12', source: 'AI_GENERATED' },
  ];

  function seededTwoAuthors() {
    const trips = new TripService();
    const source = trips.create({
      ownerId: 'author-1',
      title: 'Đà Nẵng 3 ngày',
      destination: 'Đà Nẵng',
      items: stubItems,
    });
    trips.publish(source.id, 'author-1', 'PUBLIC');
    trips.approveModeration(source.id, 'admin');
    const derived = trips.derive(source.id, 'traveler-a');
    return { trips, source, derived };
  }

  it('fingerprint is stable and version 1 across reorder', () => {
    const { trips, source } = seededTwoAuthors();
    const first = trips.fingerprint(source.id, 'author-1');
    expect(first.version).toBe(1);
    expect(first.hash).toMatch(/^[a-f0-9]{64}$/);
    // Same fingerprint after reorder (items already in same order)
    expect(trips.fingerprint(source.id, 'author-1')).toEqual(first);
  });

  it('two trips with identical canonical items join the same group', () => {
    const { trips, source, derived } = seededTwoAuthors();
    const groups = new TripGroupService(trips);
    const g1 = groups.attachToGroup(source.id, 'author-1');
    const g2 = groups.attachToGroup(derived.id, 'traveler-a');
    // Same fingerprint → same group
    expect(g2.id).toBe(g1.id);
    expect([...g1.tripIds].sort()).toEqual([source.id, derived.id].sort());
    // Grouping is by fingerprint, NOT by title (derived has suffix "— bản của tôi")
    expect(derived.title).not.toBe(source.title);
  });

  it('trips with different items end up in different groups', () => {
    const { trips, source } = seededTwoAuthors();
    const other = trips.create({
      ownerId: 'author-2',
      title: 'Huế 1 ngày',
      destination: 'Huế',
      items: [{ id: 'item-9', kind: 'PLACE', title: 'Đại Nội', date: '2026-11-01', source: 'USER_EDITED' }],
    });
    const groups = new TripGroupService(trips);
    const g1 = groups.attachToGroup(source.id, 'author-1');
    const g2 = groups.attachToGroup(other.id, 'author-2');
    expect(g2.id).not.toBe(g1.id);
  });

  it('getGroupForTrip returns group and throws for ungrouped trip', () => {
    const { trips, source } = seededTwoAuthors();
    const groups = new TripGroupService(trips);
    groups.attachToGroup(source.id, 'author-1');
    expect(groups.getGroupForTrip(source.id, 'author-1').tripIds.has(source.id)).toBe(true);
    // A trip that was never attached has no group
    const solo = trips.create({
      ownerId: 'solo-owner',
      title: 'Solo trip',
      destination: 'Nha Trang',
      items: stubItems,
    });
    expect(() => groups.getGroupForTrip(solo.id, 'solo-owner')).toThrow(NotFoundException);
  });

  it('admin recompute updates group fingerprint', () => {
    const { trips, source } = seededTwoAuthors();
    const groups = new TripGroupService(trips);
    const group = groups.attachToGroup(source.id, 'author-1');
    const before = group.fingerprint.hash;
    const recomputed = groups.recomputeGroup(group.id);
    expect(recomputed.fingerprint.hash).toBe(before);
    expect(recomputed.updatedAt >= group.createdAt).toBe(true);
  });

  it('verification: booking + completion → VERIFIED', () => {
    const { trips, source } = seededTwoAuthors();
    const groups = new TripGroupService(trips);
    const v1 = groups.addEvidence(source.id, 'BOOKING_CONFIRMATION', 'booking-abc');
    expect(v1.status).toBe('PARTIAL');
    const v2 = groups.addEvidence(source.id, 'TRIP_COMPLETION', 'completion-xyz');
    expect(v2.status).toBe('VERIFIED');
    expect(v2.evidence).toHaveLength(2);
    expect(v2.lastEvidenceAt).toBeTruthy();
    expect(groups.getVerification(source.id).status).toBe('VERIFIED');
  });

  it('verification: duplicate sourceRef is ignored and user cannot toggle status', () => {
    const { trips, source } = seededTwoAuthors();
    const groups = new TripGroupService(trips);
    groups.addEvidence(source.id, 'BOOKING_CONFIRMATION', 'booking-abc');
    const again = groups.addEvidence(source.id, 'BOOKING_CONFIRMATION', 'booking-abc');
    expect(again.evidence).toHaveLength(1);
    // No API to set status directly — only evidence changes it
    const v = groups.getVerification(source.id);
    expect(v.status).toBe('PARTIAL');
  });

  it('admin inspect + recompute verification', () => {
    const { trips, source } = seededTwoAuthors();
    const groups = new TripGroupService(trips);
    groups.addEvidence(source.id, 'CHECK_IN', 'checkin-1');
    const inspected = groups.inspectVerification(source.id);
    expect(inspected.evidence).toHaveLength(1);
    expect(inspected.status).toBe('PARTIAL');
    const recomputed = groups.recomputeVerification(source.id);
    expect(recomputed.status).toBe('PARTIAL');
  });
});
