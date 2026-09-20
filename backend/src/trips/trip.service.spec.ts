import { ForbiddenException } from '@nestjs/common';
import { TripService } from './trip.service';

describe('TripService', () => {
  it('keeps new trips private and supports lifecycle', () => {
    const service = new TripService();
    const trip = service.create({ ownerId: 'user-1', title: 'Đà Nẵng cuối tuần', destination: 'Đà Nẵng', items: [{ id: 'item-1', entityId: 'place-1', kind: 'PLACE', title: 'Sơn Trà', date: '2026-10-01', source: 'USER_EDITED' }] });
    expect(trip.visibility).toBe('PRIVATE');
    expect(service.transition(trip.id, 'user-1', 'PLANNED').status).toBe('PLANNED');
    expect(service.publish(trip.id, 'user-1', 'PUBLIC').moderation).toBe('PENDING');
  });

  it('does not expose private trips to another actor', () => {
    const service = new TripService();
    const trip = service.create({ ownerId: 'owner', title: 'Private', destination: 'Huế' });
    expect(() => service.get(trip.id, 'other')).toThrow(ForbiddenException);
  });

  it('derives a copy without mutating source', () => {
    const service = new TripService();
    const source = service.create({ ownerId: 'owner', title: 'Public source', destination: 'Hội An', items: [{ id: 'one', kind: 'PLACE', title: 'Phố cổ', date: '2026-10-01', source: 'USER_EDITED' }] });
    service.publish(source.id, 'owner', 'PUBLIC');
    const derived = service.derive(source.id, 'traveler');
    expect(derived.sourceTripId).toBe(source.id);
    expect(derived.ownerId).toBe('traveler');
    expect(derived.items[0].id).not.toBe(source.items[0].id);
    expect(service.get(source.id, 'owner').title).toBe('Public source');
  });

  it('fingerprint is stable for reordered items', () => {
    const service = new TripService();
    const trip = service.create({ ownerId: 'owner', title: 'Trip', destination: 'Đà Nẵng', items: [{ id: 'a', kind: 'PLACE', title: 'A', date: '2026-10-01', source: 'USER_EDITED' }, { id: 'b', kind: 'RESTAURANT', title: 'B', date: '2026-10-02', source: 'USER_EDITED' }] });
    const first = service.fingerprint(trip.id, 'owner');
    trip.items.reverse();
    expect(service.fingerprint(trip.id, 'owner')).toEqual(first);
  });
});
