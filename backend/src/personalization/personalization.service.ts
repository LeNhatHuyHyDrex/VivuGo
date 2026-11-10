import { Inject, Injectable, forwardRef } from '@nestjs/common';
import { AiControlService } from '../ai/ai-control.service';
import { isOpenDuring } from '../ai/opening-hours';
import { CatalogItem } from '../catalog/catalog.types';
import { WeatherService } from '../location/weather.service';
import { STYLE_TO_GROUP } from './feature-builder';
import { contextMultiplier } from './context';
import { cityKey, mapGroup } from './group-map';
import { PersonalizationProfileService } from './profile.service';
import { RankerService } from './ranker.service';
import { reasons } from './reasons';

export interface ScoringContext { city?: string; date?: string; time?: string; weather?: 'rain' | 'clear' | 'auto'; centre?: { lat: number; lng: number } }
export interface Personalization { score: number | null; matchPercent: number | null; reasons: string[]; modelVersion: string | null }
@Injectable()
export class PersonalizationService {
  constructor(private readonly ranker: RankerService, private readonly profile: PersonalizationProfileService,
    @Inject(forwardRef(() => AiControlService)) private readonly control: AiControlService,
    private readonly weatherService: WeatherService) {}
  async enabled() { return this.control.isFeatureEnabled('personalization.ranker'); }
  async scoreItems(userId: string | null, items: CatalogItem[], ctx: ScoringContext = {}) {
    if (!(await this.enabled())) return items.map(item => ({ ...item, personalization: { score: null, matchPercent: null, reasons: [], modelVersion: null } }));
    const profile = await this.profile.get(userId);
    let weather = ctx.weather;
    if (weather === 'auto' && ctx.city && ctx.date) {
      const anchor = items.find(i => i.location.lat != null && i.location.lng != null);
      if (anchor) try {
        const forecast = await this.weatherService.weather({ lat: anchor.location.lat!, lng: anchor.location.lng! }, ctx.date);
        weather = forecast.condition === 'unknown' ? undefined : /rain|shower|storm|drizzle/i.test(forecast.condition) ? 'rain' : 'clear';
      } catch { weather = undefined; }
    }
    const scored = items.map(item => {
      const group = mapGroup(item.categories, item.name, item.type);
      const key = item.provenance.source.kind === 'GOOGLE_PLACES' && item.provenance.source.providerRef ? item.provenance.source.providerRef : item.slug.startsWith('gm-') ? item.slug : item.id;
      const features = { key, group, type: item.type, city: cityKey(item.location.city), rating: item.rating.avg, reviews_count: item.rating.count };
      const evaluated = this.ranker.score(profile.history, profile.styles, features);
      const match = ctx.time?.match(/^(\d{2}):(\d{2})$/);
      const minute = match ? Number(match[1]) * 60 + Number(match[2]) : null;
      const open = ctx.date && minute !== null ? isOpenDuring(item.openingHours, ctx.date, minute, minute + 1) : null;
      const loc = item.location;
      let distanceKm: number | undefined;
      if (ctx.centre && loc.lat != null && loc.lng != null) {
        const rad = Math.PI / 180;
        const a = Math.sin((loc.lat - ctx.centre.lat) * rad / 2) ** 2 + Math.cos(loc.lat * rad) * Math.cos(ctx.centre.lat * rad) * Math.sin((loc.lng - ctx.centre.lng) * rad / 2) ** 2;
        distanceKm = 12742 * Math.asin(Math.sqrt(Math.min(1, a)));
      }
      const multiplier = contextMultiplier({ isOpen: open, weather, group, distanceKm }, this.ranker.model.context_rules);
      const indoor = (item.categories ?? []).some(c => /museum|mall|aquarium|gallery|theat|cinema|indoor|bao tang|thủy cung/i.test(c));
      const explanation = reasons(this.ranker.model, evaluated.vector, group, profile.history, { rainIndoor: weather === 'rain' && indoor, isOpen: open, hasStyle: profile.history.some(h => h.group === group) || profile.styles.some(style => (STYLE_TO_GROUP[style.toLowerCase()] ?? []).includes(group)), reviewsKnown: (item.rating.count ?? 0) > 0 && (item.rating.avg ?? 0) >= 4 });
      const score = evaluated.score * multiplier;
      return { ...item, personalization: { score, matchPercent: Math.round(score * 100), reasons: explanation, modelVersion: this.ranker.model.model_version } };
    });
    return scored.sort((a, b) => b.personalization.score - a.personalization.score || b.ranking.score - a.ranking.score);
  }
  async personalized(userId: string | null) { const p = await this.profile.get(userId); return !!userId && (p.history.length > 0 || p.styles.length > 0); }
}
