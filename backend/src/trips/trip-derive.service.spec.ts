import { ForbiddenException, BadRequestException } from '@nestjs/common';
import { TripService } from './trip.service';
import { TripItem } from './trip.types';

describe('TripService — Phiên 36 derive/customize/lineage', () => {
  const stubItems: TripItem[] = [
    { id: 'item-1', kind: 'PLACE', title: 'Bà Nà Hills', date: '2026-10-12', source: 'USER_EDITED' },
    { id: 'item-2', kind: 'RESTAURANT', title: 'Mì Quảng', date: '2026-10-12', source: 'AI_GENERATED' },
  ];

  function seeded() {
    const service = new TripService();
    const source = service.create({
      ownerId: 'author-1',
      title: 'Đà Nẵng 3 ngày',
      destination: 'Đà Nẵng',
      items: stubItems,
    });
    service.publish(source.id, 'author-1', 'PUBLIC');
    service.approveModeration(source.id, 'admin');
    return { service, source };
  }

  it('derive creates an independent copy with full lineage metadata', () => {
    const { service, source } = seeded();
    const derived = service.derive(source.id, 'traveler-a');

    // New ownership
    expect(derived.ownerId).toBe('traveler-a');
    expect(derived.id).not.toBe(source.id);

    // Attribution preserved
    expect(derived.sourceTripId).toBe(source.id);
    expect(derived.sourceVersion).toBe(source.fingerprintVersion);
    expect(derived.derivedFrom?.sourceTitle).toBe('Đà Nẵng 3 ngày');
    expect(derived.derivedFrom?.sourceOwnerId).toBe('author-1');
    expect(derived.derivedFrom?.derivedAt).toBeTruthy();

    // Items are deep-copied with REFERENCE_ONLY source
    expect(derived.items).toHaveLength(2);
    expect(derived.items[0].id).not.toBe(stubItems[0].id);
    expect(derived.items[0].title).toBe(stubItems[0].title);
    expect(derived.items.every((i) => i.source === 'REFERENCE_ONLY')).toBe(true);

    // Derived trip starts as DRAFT + PRIVATE
    expect(derived.status).toBe('DRAFT');
    expect(derived.visibility).toBe('PRIVATE');
    expect(derived.moderation).toBe('NONE');

    // Source is never mutated
    const original = service.get(source.id, 'author-1');
    expect(original.title).toBe('Đà Nẵng 3 ngày');
    expect(original.items[0].id).toBe(stubItems[0].id);
    expect(original.items[0].source).toBe('USER_EDITED');
  });

  it('prevents deriving a private trip by non-owner', () => {
    const service = new TripService();
    const privateTrip = service.create({
      ownerId: 'owner-x',
      title: 'Secret trip',
      destination: 'Huế',
      items: stubItems,
    });
    expect(() => service.derive(privateTrip.id, 'stranger')).toThrow(ForbiddenException);
  });

  it('allows owner to derive their own private trip', () => {
    const service = new TripService();
    const myTrip = service.create({
      ownerId: 'me',
      title: 'My draft',
      destination: 'Hội An',
      items: stubItems,
    });
    const copy = service.derive(myTrip.id, 'me');
    expect(copy.sourceTripId).toBe(myTrip.id);
    expect(copy.ownerId).toBe('me');
  });

  it('customize applies overrides without touching source', () => {
    const { service, source } = seeded();
    const derived = service.derive(source.id, 'traveler-b');

    const customized = service.customize(derived.id, 'traveler-b', {
      title: 'My Đà Nẵng adventure',
      removeItemIds: ['item-1'],
      addItems: [{ kind: 'ACTIVITY', title: 'Surfing Mỹ Khê', date: '2026-10-13', source: 'USER_EDITED' }],
    });

    expect(customized.title).toBe('My Đà Nẵng adventure');
    // item-1 removed (matched by original id in derived items)
    expect(customized.items.find((i) => i.title === 'Bà Nà Hills')).toBeUndefined();
    // New item added
    expect(customized.items.find((i) => i.title === 'Surfing Mỹ Khê')).toBeDefined();
    // Mì Quảng still there
    expect(customized.items.find((i) => i.title === 'Mì Quảng')).toBeDefined();

    // Source unchanged
    const original = service.get(source.id, 'author-1');
    expect(original.title).toBe('Đà Nẵng 3 ngày');
    expect(original.items).toHaveLength(2);
  });

  it('customize rejects non-owner actor', () => {
    const { service, source } = seeded();
    const derived = service.derive(source.id, 'traveler-c');
    expect(() =>
      service.customize(derived.id, 'wrong-person', { title: 'Hack' }),
    ).toThrow(ForbiddenException);
  });

  it('tracks derivation chain across multiple generations', () => {
    const { service, source } = seeded();
    const gen1 = service.derive(source.id, 'user-a');
    const gen2 = service.derive(gen1.id, 'user-b');

    expect(gen2.sourceTripId).toBe(gen1.id);
    expect(gen2.derivedFrom?.sourceTitle).toBe(gen1.title);
    // Original source is still intact
    expect(service.get(source.id, 'author-1').title).toBe('Đà Nẵng 3 ngày');
  });
});
