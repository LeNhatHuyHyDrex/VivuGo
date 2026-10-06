import { Controller, Get, NotFoundException, Param, ParseIntPipe, Query } from '@nestjs/common';
import { CatalogService } from './catalog.service';
import { CatalogEntityType, CatalogItem, CatalogListResponse } from './catalog.types';

@Controller('catalog')
export class CatalogController {
  constructor(private readonly catalogService: CatalogService) {}

  @Get('items')
  list(
    @Query('type') type?: CatalogEntityType,
    @Query('city') city?: string,
    @Query('q') q?: string,
    @Query('accommodation_type') accommodationType?: CatalogItem['accommodationType'],
    @Query('bookable_only') bookableOnly?: string,
    @Query('limit', new ParseIntPipe({ optional: true })) limit?: number,
  ): Promise<CatalogListResponse> {
    return this.catalogService.listPersisted({
      type,
      city,
      q,
      accommodationType,
      bookableOnly: bookableOnly === 'true',
      limit,
    });
  }

  @Get('items/:slug')
  async getBySlug(@Param('slug') slug: string) {
    const item = await this.catalogService.getPersistedBySlug(slug);
    if (!item) throw new NotFoundException('Catalog item not found.');
    return { data: item };
  }
}
