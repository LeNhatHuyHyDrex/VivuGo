import { BadRequestException, Controller, Get, Inject, Query, Req, UseGuards, forwardRef } from '@nestjs/common';
import { Request } from 'express';
import { CatalogService } from '../catalog/catalog.service';
import { CatalogEntityType } from '../catalog/catalog.types';
import { FirebaseAuthGuard } from '../auth/firebase-auth.guard';
import { RequirePermissions } from '../auth/decorators';
import { InteractionService } from '../interactions/interaction.service';
import { PersonalizationService } from './personalization.service';
import { RankerService } from './ranker.service';
@Controller()
export class PersonalizationController {
  constructor(@Inject(forwardRef(() => CatalogService)) private readonly catalog: CatalogService,
    private readonly personalization: PersonalizationService, private readonly ranker: RankerService,
    private readonly interactions: InteractionService) {}
  @Get('recommendations')
  async recommendations(@Req() req: Request, @Query('city') city?: string, @Query('type') type?: string,
    @Query('limit') rawLimit?: string, @Query('weather') weather?: string, @Query('exclude') exclude?: string, @Query('date') date?: string) {
    const limit = rawLimit === undefined ? 20 : Number(rawLimit);
    if (!Number.isInteger(limit) || limit < 1 || limit > 30) throw new BadRequestException('limit must be between 1 and 30');
    if (type && !['PLACE', 'RESTAURANT', 'ACCOMMODATION'].includes(type)) throw new BadRequestException('Invalid type');
    if (weather && !['rain', 'clear', 'auto'].includes(weather)) throw new BadRequestException('Invalid weather');
    const result = await this.catalog.listAllPersisted({ city, type: type as CatalogEntityType | undefined });
    const excluded = new Set((exclude || '').split(',').map(s => s.trim()).filter(Boolean));
    const items = result.data.filter(i => !excluded.has(i.id) && !excluded.has(i.slug));
    const data = (await this.personalization.scoreItems(req.user?.id ?? null, items, { city, date, weather: weather as 'rain' | 'clear' | 'auto' | undefined })).slice(0, limit);
    return { data, meta: { modelVersion: data[0]?.personalization.modelVersion ?? (await this.personalization.enabled() ? this.ranker.model.model_version : null), personalized: await this.personalization.enabled() && await this.personalization.personalized(req.user?.id ?? null), requestId: req.requestId ?? null } };
  }
  @Get('admin/personalization/model')
  @UseGuards(FirebaseAuthGuard)
  @RequirePermissions('ai.provider.manage.global')
  async modelCard() {
    const m = this.ranker.model;
    return { data: { version: m.model_version, trained_at: m.trained_at, metrics_summary: m.metrics_summary, data_summary: m.data_summary, feature_order: m.feature_order.map((feature, i) => ({ feature, coefficient: m.coef[i] })), enabled: await this.personalization.enabled(), interaction_stats: await this.interactions.stats() } };
  }
}
