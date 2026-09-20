import { ConflictException } from '@nestjs/common';
import { ListingService } from './listing.service';

describe('ListingService', () => {
  let service: ListingService;
  beforeEach(() => { service = new ListingService(); });

  function readyListing() {
    const listing = service.createListing({ partnerUserId: 'partner-a', name: 'Son Tra Retreat', description: 'Eco lodge', city: 'Da Nang', address: 'Son Tra', mediaCount: 3, verificationStatus: 'VERIFIED' });
    const room = service.createRoomType({ listingId: listing.id, name: 'Garden room', description: 'Two guests', maxOccupancy: 2, maxAdults: 2, maxChildren: 1, totalUnits: 4 }, 'partner-a');
    service.upsertRate({ roomTypeId: room.id, stayDate: '2099-10-01', priceMinor: 1250000, currency: 'VND', minStayNights: 1, closedToArrival: false, closedToDeparture: false }, 'partner-a');
    service.upsertInventory({ roomTypeId: room.id, stayDate: '2099-10-01', totalUnits: 4, status: 'OPEN' }, 'partner-a');
    service.upsertPolicy({ listingId: listing.id, type: 'CANCELLATION', title: 'Flexible', description: 'Free cancellation 48 hours before check-in', isRefundable: true, freeCancelUntilHours: 48 }, 'partner-a');
    return listing;
  }

  it('keeps partner scope isolated', () => {
    const listing = service.createListing({ partnerUserId: 'partner-a', name: 'A', description: 'B', city: 'Da Nang', address: 'C' });
    expect(() => service.getListing(listing.id, 'partner-b')).toThrow('Listing not found');
  });

  it('reports missing readiness rules', () => {
    const listing = service.createListing({ partnerUserId: 'partner-a', name: 'A', description: 'B', city: 'Da Nang', address: 'C' });
    const result = service.readiness(listing.id, 'partner-a');
    expect(result.passed).toBe(false);
    expect(result.failedRules.map((rule) => rule.key)).toEqual(expect.arrayContaining(['MEDIA', 'ROOM', 'FUTURE_INVENTORY', 'PRICE', 'POLICY', 'VERIFIED_PARTNER']));
  });

  it('activates only after all readiness conditions pass', () => {
    const listing = readyListing();
    expect(service.readiness(listing.id, 'partner-a').passed).toBe(true);
    expect(service.activate(listing.id, 'partner-a').status).toBe('ACTIVE');
  });

  it('rejects activation when readiness is incomplete', () => {
    const listing = service.createListing({ partnerUserId: 'partner-a', name: 'A', description: 'B', city: 'Da Nang', address: 'C', verificationStatus: 'VERIFIED' });
    expect(() => service.activate(listing.id, 'partner-a')).toThrow(ConflictException);
  });

  it('uses optimistic version checks for inventory edits', () => {
    const listing = readyListing();
    const room = service.listRoomTypes(listing.id, 'partner-a')[0];
    const first = service.upsertInventory({ roomTypeId: room.id, stayDate: '2099-10-02', totalUnits: 2, status: 'OPEN' }, 'partner-a');
    expect(() => service.upsertInventory({ roomTypeId: room.id, stayDate: '2099-10-02', totalUnits: 1, status: 'OPEN', version: first.version - 1 }, 'partner-a')).toThrow('changed by another request');
  });
});
