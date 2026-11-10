import { Inject, Injectable, forwardRef } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { CatalogService } from '../catalog/catalog.service';
import { HistoryItem } from './feature-builder';
import { cityKey, mapGroup } from './group-map';

export interface UserProfile { history: HistoryItem[]; styles: string[] }
@Injectable()
export class PersonalizationProfileService {
  private readonly cache = new Map<string, { expires: number; profile: UserProfile }>();
  constructor(private readonly prisma: PrismaService, @Inject(forwardRef(() => CatalogService)) private readonly catalog: CatalogService) {}
  async get(userId: string | null): Promise<UserProfile> {
    if (!userId) return { history: [], styles: [] };
    const cached = this.cache.get(userId);
    if (cached && cached.expires > Date.now()) return cached.profile;
    const [events, favorites, tripItems, reviews, preferences] = await Promise.all([
      this.prisma.userInteraction.findMany({ where: { userId, event: { in: ['favorite', 'add_to_trip', 'book', 'reserve', 'review_positive', 'survey_like'] } }, select: { entityType: true, entityId: true } }),
      this.prisma.favorite.findMany({ where: { userId }, select: { entityType: true, entityId: true } }),
      this.prisma.tripItem.findMany({ where: { tripDay: { trip: { ownerId: userId, deletedAt: null } } }, select: { placeId: true, restaurantId: true, accommodationId: true } }),
      this.prisma.review.findMany({ where: { userId, rating: { gte: 4 }, deletedAt: null }, select: { placeId: true, restaurantId: true, accommodationId: true } }),
      this.prisma.userPreference.findUnique({ where: { userId }, select: { travelStyles: true } }),
    ]);
    const refs = new Map<string, { type: string; id: string }>();
    const add = (type: string, id?: string | null) => { if (id) refs.set(`${type}:${id}`, { type, id }); };
    events.forEach(e => add(e.entityType, e.entityId));
    favorites.forEach(e => add(e.entityType, e.entityId));
    [...tripItems, ...reviews].forEach(e => { add('PLACE', e.placeId); add('RESTAURANT', e.restaurantId); add('ACCOMMODATION', e.accommodationId); });
    const items = await this.catalog.resolvePersisted([...refs.values()]);
    const profile = { styles: preferences?.travelStyles ?? [], history: items.map(item => ({
      itemKey: item.provenance.source.kind === 'GOOGLE_PLACES' && item.provenance.source.providerRef ? item.provenance.source.providerRef : item.slug.startsWith('gm-') ? item.slug : item.id,
      group: mapGroup(item.categories, item.name, item.type), city: cityKey(item.location.city),
    })) };
    this.cache.set(userId, { expires: Date.now() + 60_000, profile });
    if (this.cache.size > 5000) for (const [id, entry] of this.cache) if (entry.expires <= Date.now()) this.cache.delete(id);
    return profile;
  }
}
