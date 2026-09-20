import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { CommunityService } from './community.service';
import { TripService } from './trip.service';
import { TripItem } from './trip.types';

describe('CommunityService', () => {
  /** Shared itinerary item so publish() does not reject. */
  const stubItem: TripItem = {
    id: 'item-1',
    kind: 'PLACE',
    title: 'Bà Nà Hills',
    date: '2026-10-12',
    source: 'USER_EDITED',
  };

  function seeded() {
    const trips = new TripService();
    const community = new CommunityService(trips);
    const publicTrip = trips.create({
      ownerId: 'owner-1',
      title: 'Da Nang slow trip',
      destination: 'Da Nang',
      items: [stubItem],
    });
    trips.transition(publicTrip.id, 'owner-1', 'PLANNED');
    trips.publish(publicTrip.id, 'owner-1', 'PUBLIC');
    const privateTrip = trips.create({
      ownerId: 'owner-2',
      title: 'Private trip',
      destination: 'Hue',
    });
    return { trips, community, publicTrip, privateTrip };
  }

  it('excludes unapproved and private trips from the feed', () => {
    const { community } = seeded();
    // publicTrip is PENDING moderation, not APPROVED → excluded
    expect(community.feed('viewer')).toHaveLength(0);
  });

  it('rejects a private deep link even when the ID is known', () => {
    const { community, privateTrip } = seeded();
    expect(() => community.detail(privateTrip.id, 'intruder')).toThrow(ForbiddenException);
  });

  it('toggles reactions deterministically and computes one rating per user', () => {
    const { trips, community, publicTrip } = seeded();
    trips.approveModeration(publicTrip.id, 'admin');
    const liked = community.like(publicTrip.id, 'viewer');
    expect(liked).toMatchObject({ likeCount: 1, viewerLiked: true });
    expect(community.like(publicTrip.id, 'viewer')).toMatchObject({ likeCount: 0, viewerLiked: false });
    community.rate(publicTrip.id, 'viewer', 4);
    community.rate(publicTrip.id, 'viewer', 5);
    community.rate(publicTrip.id, 'other', 3);
    // viewer's last rating is 5, other's is 3 → avg = (5+3)/2 = 4
    expect(community.detail(publicTrip.id, 'viewer').averageRating).toBe(4);
  });

  it('validates comment length and requires an actionable report reason', () => {
    const { trips, community, publicTrip } = seeded();
    trips.approveModeration(publicTrip.id, 'admin');
    expect(() => community.addComment(publicTrip.id, 'viewer', '   ')).toThrow(BadRequestException);
    expect(community.addComment(publicTrip.id, 'viewer', 'Trip was easy to follow.')).toMatchObject({ hidden: false });
    expect(() => community.report('viewer', 'TRIP', publicTrip.id, 'bad')).toThrow(BadRequestException);
    expect(community.report('viewer', 'TRIP', publicTrip.id, 'Contains personal booking details.')).toMatchObject({ status: 'OPEN' });
  });
});
