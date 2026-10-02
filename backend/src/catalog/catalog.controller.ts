import { Controller, Get, NotFoundException, Param, ParseIntPipe, Query } from '@nestjs/common';
import { CatalogService } from './catalog.service';
import { CatalogEntityType, CatalogListResponse } from './catalog.types';

@Controller('catalog')
export class CatalogController {
  constructor(private readonly catalogService: CatalogService) {}

  @Get('items')
  list(
    @Query('type') type?: CatalogEntityType,
    @Query('city') city?: string,
    @Query('bookable_only') bookableOnly?: string,
    @Query('limit', new ParseIntPipe({ optional: true })) limit?: number,
  ): CatalogListResponse {
    return this.catalogService.list({
      type,
      city,
      bookableOnly: bookableOnly === 'true',
      limit,
    });
  }

  @Get('accommodations')
  accommodations(@Query('city') city?: string, @Query('bookable_only') bookableOnly?: string, @Query('limit', new ParseIntPipe({ optional: true })) limit?: number) {
    return this.catalogService.list({ type: 'ACCOMMODATION', city, bookableOnly: bookableOnly === 'true', limit });
  }

  @Get('places')
  places(@Query('city') city?: string, @Query('limit', new ParseIntPipe({ optional: true })) limit?: number) {
    return this.catalogService.list({ type: 'PLACE', city, limit });
  }

  @Get('restaurants')
  restaurants(@Query('city') city?: string, @Query('limit', new ParseIntPipe({ optional: true })) limit?: number) {
    return this.catalogService.list({ type: 'RESTAURANT', city, limit });
  }

  @Get('items/:slug')
  getBySlug(@Param('slug') slug: string) {
    const item = this.catalogService.getBySlug(slug);
    if (!item) throw new NotFoundException('Catalog item not found.');
    return { data: item };
  }

  @Get('accommodations/:slug')
  accommodationBySlug(@Param('slug') slug: string) { return this.getBySlug(slug); }

  @Get('places/:slug')
  placeBySlug(@Param('slug') slug: string) { return this.getBySlug(slug); }

  @Get('restaurants/:slug')
  restaurantBySlug(@Param('slug') slug: string) { return this.getBySlug(slug); }
}
