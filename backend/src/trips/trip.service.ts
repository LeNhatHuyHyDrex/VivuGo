import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import { AiCustomizationProposal, CreateTripInput, CustomizeTripInput, Trip, TripItem, TripLineage, TripStatus, TripVisibility } from './trip.types';

@Injectable()
export class TripService {
  private readonly trips = new Map<string, Trip>();
  private readonly derivedBySource = new Map<string, Set<string>>();

  create(input: CreateTripInput): Trip {
    if (!input.ownerId.trim() || !input.title.trim() || !input.destination.trim())
      throw new BadRequestException('Trip owner, title and destination are required.');
    const createdAt = new Date().toISOString();
    const trip: Trip = {
      id: randomUUID(),
      ownerId: input.ownerId,
      title: input.title.trim(),
      destination: input.destination.trim(),
      status: 'DRAFT',
      visibility: 'PRIVATE',
      moderation: 'NONE',
      items: input.items ?? [],
      fingerprintVersion: 1,
      createdAt,
      updatedAt: createdAt,
    };
    this.trips.set(trip.id, trip);
    return trip;
  }

  list(ownerId: string): Trip[] {
    return [...this.trips.values()].filter((trip) => trip.ownerId === ownerId);
  }

  /** Only approved public trips appear in the community feed. */
  listPublic(): Trip[] {
    return [...this.trips.values()].filter(
      (trip) => trip.visibility === 'PUBLIC' && trip.moderation === 'APPROVED',
    );
  }

  /** Admin/moderator approves a trip that is pending moderation. */
  approveModeration(id: string, actorId: string): Trip {
    const trip = this.trips.get(id);
    if (!trip) throw new NotFoundException('Trip not found.');
    if (!actorId.trim()) throw new ForbiddenException('Moderator identity is required.');
    if (trip.visibility !== 'PUBLIC')
      throw new BadRequestException('Only public trips can be approved.');
    if (trip.moderation !== 'PENDING')
      throw new BadRequestException('Trip is not awaiting moderation.');
    trip.moderation = 'APPROVED';
    trip.updatedAt = new Date().toISOString();
    return trip;
  }

  get(id: string, actorId: string): Trip {
    const trip = this.trips.get(id);
    if (!trip) throw new NotFoundException('Trip not found.');
    if (trip.ownerId !== actorId && trip.visibility === 'PRIVATE')
      throw new ForbiddenException('Trip is private.');
    return trip;
  }

  transition(id: string, actorId: string, status: TripStatus): Trip {
    const trip = this.get(id, actorId);
    if (trip.ownerId !== actorId)
      throw new ForbiddenException('Only the owner can change trip status.');
    const allowed: Record<TripStatus, TripStatus[]> = {
      DRAFT: ['PLANNED', 'ARCHIVED'],
      PLANNED: ['UPCOMING', 'DRAFT', 'ARCHIVED'],
      UPCOMING: ['IN_PROGRESS', 'ARCHIVED'],
      IN_PROGRESS: ['COMPLETED', 'ARCHIVED'],
      COMPLETED: ['ARCHIVED'],
      ARCHIVED: [],
    };
    if (!allowed[trip.status].includes(status))
      throw new BadRequestException(`Cannot transition ${trip.status} to ${status}.`);
    trip.status = status;
    trip.updatedAt = new Date().toISOString();
    return trip;
  }

  publish(
    id: string,
    actorId: string,
    visibility: Exclude<TripVisibility, 'PRIVATE'>,
  ): Trip {
    const trip = this.get(id, actorId);
    if (trip.ownerId !== actorId)
      throw new ForbiddenException('Only the owner can publish a trip.');
    if (trip.items.length === 0)
      throw new BadRequestException('Add at least one itinerary item before publishing.');
    trip.visibility = visibility;
    trip.moderation = 'PENDING';
    trip.updatedAt = new Date().toISOString();
    return trip;
  }

  derive(id: string, actorId: string): Trip {
    const candidate = this.trips.get(id);
    if (!candidate) throw new NotFoundException('Trip not found.');
    let source: Trip;
    if (candidate.ownerId === actorId || candidate.visibility !== 'PRIVATE') {
      source = this.get(id, actorId);
    } else {
      // A derived copy may continue a public trip's derivation chain without
      // exposing or mutating the private copy itself.
      const root = candidate.sourceTripId ? this.trips.get(candidate.sourceTripId) : undefined;
      if (!root || root.visibility !== 'PUBLIC' || root.moderation !== 'APPROVED') {
        throw new ForbiddenException('Cannot derive a private trip.');
      }
      source = candidate;
    }
    const copy = this.create({
      ownerId: actorId,
      title: `${source.title} — bản của tôi`,
      destination: source.destination,
      items: source.items.map((item) => ({
        ...item,
        id: randomUUID(),
        sourceItemId: item.id,
        source: 'REFERENCE_ONLY',
      })),
    });
    copy.sourceTripId = source.id;
    copy.sourceVersion = source.fingerprintVersion;
    copy.derivedFrom = {
      sourceTitle: source.title,
      sourceOwnerId: source.ownerId,
      derivedAt: new Date().toISOString(),
    };
    copy.updatedAt = new Date().toISOString();
    if (!this.derivedBySource.has(source.id)) this.derivedBySource.set(source.id, new Set());
    this.derivedBySource.get(source.id)!.add(copy.id);
    return copy;
  }

  lineage(id: string, actorId: string): TripLineage {
    const trip = this.get(id, actorId);
    const sourceTripId = trip.sourceTripId ?? trip.id;
    if (sourceTripId !== trip.id && trip.ownerId !== actorId) {
      throw new ForbiddenException('Only the derived trip owner can view lineage.');
    }
    const source = this.get(sourceTripId, trip.ownerId);
    return {
      sourceTripId: source.id,
      sourceVersion: trip.sourceVersion ?? source.fingerprintVersion,
      derivedTripIds: [...(this.derivedBySource.get(source.id) ?? new Set())],
    };
  }

  customize(id: string, actorId: string, input: Omit<CustomizeTripInput, 'actorId'>): Trip {
    const trip = this.get(id, actorId);
    if (trip.ownerId !== actorId) throw new ForbiddenException('Only the owner can customize this trip.');
    if (input.title !== undefined) {
      if (!input.title.trim()) throw new BadRequestException('Trip title cannot be empty.');
      trip.title = input.title.trim();
    }
    // Remove items by original sourceItemId or current id
    if (input.removeItemIds !== undefined && input.removeItemIds.length > 0) {
      const removeSet = new Set(input.removeItemIds);
      trip.items = trip.items.filter(
        (item) => !removeSet.has(item.id) && !removeSet.has(item.sourceItemId ?? ''),
      );
    }
    // Reorder/filter by itemIds (subset selection)
    if (input.itemIds !== undefined) {
      const selected = new Set(input.itemIds);
      if (selected.size !== input.itemIds.length) throw new BadRequestException('Duplicate itinerary item IDs are not allowed.');
      if (input.itemIds.some((itemId) => !trip.items.some((item) => item.id === itemId))) throw new BadRequestException('Unknown itinerary item ID.');
      trip.items = input.itemIds.map((itemId) => trip.items.find((item) => item.id === itemId)!);
    }
    // Full replacement
    if (input.items !== undefined) {
      trip.items = input.items.map((item) => ({ ...item, id: item.id || randomUUID(), source: 'USER_EDITED' as const }));
    }
    // Append new items
    if (input.addItems !== undefined && input.addItems.length > 0) {
      for (const item of input.addItems) {
        trip.items.push({
          ...item,
          id: item.id || randomUUID(),
          source: item.source || 'USER_EDITED',
        });
      }
    }
    trip.updatedAt = new Date().toISOString();
    return trip;
  }

  proposeAiCustomization(id: string, actorId: string, request: { removeKinds?: TripItem['kind'][]; rationale?: string }): AiCustomizationProposal {
    const trip = this.get(id, actorId);
    const removeKinds = new Set(request.removeKinds ?? []);
    return {
      sourceTripId: trip.sourceTripId ?? trip.id,
      sourceVersion: trip.sourceVersion ?? trip.fingerprintVersion,
      rationale: request.rationale?.trim() || 'Đề xuất được tạo từ các lựa chọn của bạn; hãy xem lại trước khi áp dụng.',
      proposedItems: trip.items.filter((item) => !removeKinds.has(item.kind)).map((item) => ({ ...item })),
    };
  }

  fingerprint(id: string, actorId: string): { version: 1; hash: string } {
    const trip = this.get(id, actorId);
    const canonical = JSON.stringify(
      trip.items
        .map(({ entityId, kind, date, startTime }) => ({
          entityId,
          kind,
          date,
          startTime,
        }))
        .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))),
    );
    return { version: 1, hash: createHash('sha256').update(canonical).digest('hex') };
  }
}
