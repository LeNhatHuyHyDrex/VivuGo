import { BadRequestException, Controller, Get, NotFoundException, Param, Query, Req, Optional, Inject, forwardRef } from '@nestjs/common';
import { Request } from 'express';
import { PersonalizationService } from '../personalization/personalization.service';
import { CatalogService } from './catalog.service';
import { CatalogEntityType, CatalogItem, CatalogListResponse } from './catalog.types';

const ALLOWED_TYPES: CatalogEntityType[] = ['PLACE', 'RESTAURANT', 'ACCOMMODATION'];

function invalidFilter(details: Array<{ field: string; issue: string; message: string }>): BadRequestException {
  return new BadRequestException({
    code: 'INVALID_FILTER',
    message: 'Catalog filter is invalid.',
    details,
  });
}

@Controller('catalog')
export class CatalogController {
  constructor(private readonly catalogService: CatalogService, @Optional() @Inject(forwardRef(() => PersonalizationService)) private readonly personalization?: PersonalizationService) {}

  @Get('items')
  list(
    @Query('type') type?: string,
    @Query('city') city?: string,
    @Query('q') q?: string,
    @Query('accommodation_type') accommodationType?: CatalogItem['accommodationType'],
    @Query('bookable_only') bookableOnly?: string,
    @Query('limit') limitRaw?: string,
    @Query('offset') offsetRaw?: string,
    @Query('sort') sort?: string,
    @Req() req?: Request,
  ): Promise<CatalogListResponse> {
    if (type !== undefined && !(ALLOWED_TYPES as string[]).includes(type)) {
      throw invalidFilter([
        { field: 'type', issue: String(type), message: 'type must be one of PLACE, RESTAURANT, ACCOMMODATION.' },
      ]);
    }
    let limit: number | undefined;
    if (limitRaw !== undefined) {
      limit = Number(limitRaw);
      // API contract §1.2 allows limit up to 100 (existing callers send 40–100);
      // the service still clamps the page to its internal maximum.
      if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
        throw invalidFilter([
          { field: 'limit', issue: String(limitRaw), message: 'limit must be an integer between 1 and 100.' },
        ]);
      }
    }
    let offset: number | undefined;
    if (offsetRaw !== undefined) {
      offset = Number(offsetRaw);
      if (offsetRaw.trim() === '' || !Number.isInteger(offset) || offset < 0) {
        throw invalidFilter([
          { field: 'offset', issue: String(offsetRaw), message: 'offset must be an integer >= 0.' },
        ]);
      }
    }
    if (bookableOnly !== undefined && bookableOnly !== 'true' && bookableOnly !== 'false') {
      throw invalidFilter([
        { field: 'bookable_only', issue: String(bookableOnly), message: 'bookable_only must be true or false.' },
      ]);
    }
    const query = {
      type: type as CatalogEntityType | undefined,
      city,
      q,
      accommodationType,
      bookableOnly: bookableOnly === 'true',
      limit,
      offset,
    };
    if (sort !== undefined && sort !== 'for_you') throw invalidFilter([{ field: 'sort', issue: sort, message: 'sort must be for_you.' }]);
    if (sort === 'for_you' && this.personalization) return this.listForYou(query, req);
    return this.catalogService.listPersisted(query);
  }

  private async listForYou(query: import('./catalog.types').CatalogListQuery, req?: Request): Promise<CatalogListResponse> {
    const full = await this.catalogService.listAllPersisted(query);
    const ranked = await this.personalization!.scoreItems(req?.user?.id ?? null, full.data, { city: query.city });
    const pageLimit = Math.min(query.limit ?? 20, 50);
    const pageOffset = query.offset ?? 0;
    const data = ranked.slice(pageOffset, pageOffset + pageLimit);
    return { data, meta: { ...full.meta, count: data.length, limit: pageLimit, offset: pageOffset, total: ranked.length, hasMore: pageOffset + data.length < ranked.length } };
  }

  @Get('items/:slug')
  async getBySlug(@Param('slug') slug: string) {
    const item = await this.catalogService.getPersistedBySlug(slug);
    if (!item) throw new NotFoundException('Catalog item not found.');
    return { data: item };
  }
}
