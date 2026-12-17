import {
  BadRequestException,
  Injectable,
  Optional,
  Inject,
  forwardRef,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { PersonalizationService } from '../personalization/personalization.service';
import { CatalogService } from '../catalog/catalog.service';
import { WeatherService } from '../location/weather.service';
import { AiToolName, PlannerRequest, ToolResult } from './ai.types';
import { CatalogListQuery } from '../catalog/catalog.types';

@Injectable()
export class AiToolService {
  constructor(
    private readonly catalog: CatalogService,
    private readonly weather: WeatherService,
    @Optional() @Inject(forwardRef(() => PersonalizationService)) private readonly personalization?: PersonalizationService
  ) {}

  async execute<T>(
    tool: AiToolName,
    input: Record<string, unknown>,
    actor = 'ai-planner'
  ): Promise<ToolResult<T>> {
    if (!actor.trim()) throw new BadRequestException('AI tool actor is required.');
    const traceId = randomUUID();
    switch (tool) {
      case 'catalog.search':
        return (await this.catalogSearch(input, traceId)) as ToolResult<T>;
      case 'catalog.get':
        return (await this.catalogGet(input, traceId)) as ToolResult<T>;
      case 'weather.get':
        return this.weatherGet(input, traceId) as Promise<ToolResult<T>>;
      case 'ranking.score':
        return (await this.ranking(input, traceId)) as ToolResult<T>;
      case 'plan.suggest_replacements':
        return (await this.suggestReplacements(input, traceId, actor)) as ToolResult<T>;
      case 'plan.estimate_price':
        return (await this.estimatePrice(input, traceId)) as ToolResult<T>;
      case 'plan.review_budget':
        return (await this.reviewBudget(input, traceId)) as ToolResult<T>;
      case 'availability.get':
        throw new ServiceUnavailableException('Availability tool requires booking adapter wiring.');
      default:
        throw new BadRequestException('Unknown AI tool.');
    }
  }

  private async catalogSearch(input: Record<string, unknown>, traceId: string): Promise<ToolResult<unknown>> {
    const city = String(input.city ?? '');
    const query = String(input.query ?? input.q ?? '').trim();
    const rawType = String(input.type ?? '').toUpperCase();
    const type =
      rawType === 'PLACE' || rawType === 'RESTAURANT' || rawType === 'ACCOMMODATION' ? rawType : undefined;
    // listPersisted applies q/type itself (including provider discovery);
    // the old local substring filter is dropped so discovery results survive.
    const request: CatalogListQuery = {
      limit: Math.min(Number(input.limit ?? 20), 50),
    };
    if (city) request.city = city;
    if (query) request.q = query;
    if (type) request.type = type;
    // `all` returns every match, so a caller can filter by city itself without paid discovery.
    const list = input.all === true ? this.catalog.listAllPersisted(request) : this.catalog.listPersisted(request);
    const data = (await list).data;
    return {
      tool: 'catalog.search',
      data,
      provenance: {
        source: 'VIVUGO_CATALOG',
        freshness: data.some((item) => item.provenance?.source?.freshness === 'STALE')
          ? 'STALE'
          : 'FRESH',
        fetchedAt: new Date().toISOString(),
      },
      traceId,
    };
  }
  private async catalogGet(input: Record<string, unknown>, traceId: string): Promise<ToolResult<unknown>> {
    const slug = String(input.slug ?? '').trim();
    if (!slug) throw new BadRequestException('Catalog slug is required.');
    const data = await this.catalog.getPersistedBySlug(slug);
    if (!data) throw new NotFoundException('Catalog entity not found.');
    return {
      tool: 'catalog.get',
      data,
      provenance: {
        source: data.provenance.source.kind,
        freshness: data.provenance.source.freshness,
        fetchedAt: data.provenance.source.fetchedAt,
        providerRef: data.provenance.source.providerRef,
      },
      traceId,
    };
  }
  private async weatherGet(
    input: Record<string, unknown>,
    traceId: string
  ): Promise<ToolResult<unknown>> {
    const lat = Number(input.lat);
    const lng = Number(input.lng);
    const date = String(input.date ?? '');
    const data = await this.weather.weather({ lat, lng }, date);
    return {
      tool: 'weather.get',
      data,
      provenance: {
        source: data.providerUsed ?? 'WEATHER_PROVIDER',
        freshness: data.freshness === 'UNAVAILABLE' ? 'UNKNOWN' : data.freshness,
        fetchedAt: data.fetchedAt,
      },
      traceId,
    };
  }
  private async ranking(input: Record<string, unknown>, traceId: string): Promise<ToolResult<unknown>> {
    const ids = Array.isArray(input.entityIds) ? input.entityIds.map(String) : [];
    const all = (await this.catalog.listPersisted({ limit: 50 })).data;
    const data = ids
      .map((id) => all.find((item) => item.id === id))
      .filter(Boolean)
      .sort((a, b) => (b?.ranking.score ?? 0) - (a?.ranking.score ?? 0))
      .map((item) => ({
        entityId: item?.id,
        score: item?.ranking.score,
        reasons: item?.ranking.reasons,
      }));
    return {
      tool: 'ranking.score',
      data,
      provenance: {
        source: 'VIVUGO_RANKING_V1',
        freshness: 'FRESH',
        fetchedAt: new Date().toISOString(),
      },
      traceId,
    };
  }

  /**
   * Grounded replacements: same catalog type + same city, never invented.
   * Caller passes the current entityId so it is excluded from results.
   */
  private async suggestReplacements(
    input: Record<string, unknown>,
    traceId: string,
    actor: string,
  ): Promise<ToolResult<unknown>> {
    const entityId = String(input.entityId ?? '').trim();
    if (!entityId) throw new BadRequestException('entityId is required.');
    const rawType = String(input.type ?? '').toUpperCase();
    const type =
      rawType === 'PLACE' || rawType === 'RESTAURANT' || rawType === 'ACCOMMODATION'
        ? rawType
        : undefined;
    const city = String(input.city ?? '').trim() || undefined;
    const limit = Math.min(Math.max(Number(input.limit ?? 5), 1), 10);
    const exclude = new Set(
      (Array.isArray(input.excludeIds) ? input.excludeIds : [entityId]).map(String),
    );
    // Ưu tiên cùng thành phố + cùng loại; nếu kho demo mỏng (ví dụ chỉ 1 PLACE
    // ở Đà Nẵng) thì nới ra cùng loại khác thành phố, vẫn là dữ liệu thật có
    // city rõ ràng — không bao giờ bịa địa điểm.
    const scoped = (await this.catalog.listPersisted({ city, type, limit: 30 })).data;
    let pool = scoped
      .filter((item) => !exclude.has(String(item.id)))
      .filter((item) => (type ? item.type === type : true));
    if (pool.length < limit) {
      const broad = (await this.catalog.listPersisted({ type, limit: 30 })).data.filter(
        (item) => !exclude.has(String(item.id)),
      );
      const seen = new Set(pool.map((item) => String(item.id)));
      for (const item of broad) {
        if (!seen.has(String(item.id))) {
          seen.add(String(item.id));
          pool.push(item);
        }
      }
    }
    if (this.personalization) pool = await this.personalization.scoreItems(actor === 'ai-planner' ? null : actor, pool, { city });
    const data = pool.slice(0, limit).map((item) => ({
        entityId: item.id,
        title: item.name,
        type: item.type,
        address: item.location.addressLine,
        city: item.location.city,
        lat: item.location.lat,
        lng: item.location.lng,
        imageUrl: Array.isArray(item.media) && typeof item.media[0]?.url === 'string'
          ? item.media[0].url
          : null,
        slug: item.slug,
        isPartner: item.trust?.isPartner === true || item.bookability === 'VIVUGO_BOOKABLE',
        canBook: item.cta?.canBook === true,
        rating: item.rating.avg,
        reviewCount: item.rating.count,
        estimatedCostMinor:
          item.pricing?.currency === 'VND' && Number.isFinite(item.pricing?.priceFrom)
            ? Math.trunc(item.pricing.priceFrom)
            : 0,
        costSource: item.pricing?.currency === 'VND' ? 'VND_CATALOG' : 'UNKNOWN',
        ...(item.pricing?.currency === 'VND' ? {} : { costNote: 'Chưa có giá' }),
      }));
    return {
      tool: 'plan.suggest_replacements',
      data,
      provenance: {
        source: 'VIVUGO_CATALOG',
        freshness: 'FRESH',
        fetchedAt: new Date().toISOString(),
      },
      traceId,
    };
  }

  /**
   * Honest price lookup: VND catalog price when present, otherwise UNKNOWN.
   * Never converts foreign reference prices and never invents a number.
   */
  private async estimatePrice(
    input: Record<string, unknown>,
    traceId: string,
  ): Promise<ToolResult<unknown>> {
    const entityId = String(input.entityId ?? '').trim();
    if (!entityId) throw new BadRequestException('entityId is required.');
    const city = String(input.city ?? '').trim() || undefined;
    const rawType = String(input.type ?? '').toUpperCase();
    const type =
      rawType === 'PLACE' || rawType === 'RESTAURANT' || rawType === 'ACCOMMODATION'
        ? (rawType as 'PLACE' | 'RESTAURANT' | 'ACCOMMODATION')
        : undefined;
    const pools = await Promise.all([
      this.catalog.listPersisted({ city, type, limit: 50 }).catch(() => ({ data: [] as any[] })),
      city || type
        ? this.catalog.listPersisted({ limit: 50 }).catch(() => ({ data: [] as any[] }))
        : Promise.resolve({ data: [] as any[] }),
    ]);
    const found = [...pools[0].data, ...pools[1].data].find(
      (item: any) => String(item?.id) === entityId,
    );
    if (!found) throw new NotFoundException('Catalog entity not found.');
    const hasVnd =
      found.pricing?.currency === 'VND' && Number.isFinite(found.pricing?.priceFrom);
    const referenceLabel = Array.isArray(found.policies)
      ? found.policies.find((p: any) => p?.key === 'price_reference')?.value
      : undefined;
    return {
      tool: 'plan.estimate_price',
      data: {
        entityId: found.id,
        title: found.name,
        type: found.type,
        estimatedCostMinor: hasVnd ? Math.trunc(found.pricing.priceFrom) : 0,
        costSource: hasVnd ? 'VND_CATALOG' : 'UNKNOWN',
        ...(hasVnd ? {} : { costNote: 'Chưa có giá' }),
        ...(typeof referenceLabel === 'string' && referenceLabel
          ? { referenceLabel }
          : {}),
      },
      provenance: {
        source: 'VIVUGO_CATALOG',
        freshness: found.provenance?.source?.freshness ?? 'UNKNOWN',
        fetchedAt: new Date().toISOString(),
      },
      traceId,
    };
  }

  /**
   * Deterministic budget review: % split by food/stay/activities, accuracy %
   * = share of items with a VND catalog price, plus a contingency buffer
   * when prices are missing. No LLM guessing — all numbers derive from input.
   */
  private async reviewBudget(
    input: Record<string, unknown>,
    traceId: string,
  ): Promise<ToolResult<unknown>> {
    const items = Array.isArray(input.items) ? input.items : [];
    const budgetMinor = Number(input.budgetMinor ?? 0);
    if (!Number.isFinite(budgetMinor) || budgetMinor < 0)
      throw new BadRequestException('budgetMinor must be a non-negative number.');
    const sumBy = (type: string) =>
      items
        .filter((item: any) => String(item?.type ?? '').toUpperCase() === type)
        .reduce((sum: number, item: any) => sum + (Number(item?.estimatedCostMinor) || 0), 0);
    const accommodationMinor = sumBy('ACCOMMODATION') + sumBy('HOTEL');
    const foodMinor = sumBy('RESTAURANT');
    const activitiesMinor = items
      .filter((item: any) => {
        const t = String(item?.type ?? '').toUpperCase();
        return t !== 'ACCOMMODATION' && t !== 'HOTEL' && t !== 'RESTAURANT';
      })
      .reduce((sum: number, item: any) => sum + (Number(item?.estimatedCostMinor) || 0), 0);
    const totalMinor = accommodationMinor + foodMinor + activitiesMinor;
    const knownCount = items.filter(
      (item: any) => item?.costSource === 'VND_CATALOG' || item?.costSource === 'MANUAL',
    ).length;
    const accuracyPct = items.length > 0 ? Math.round((knownCount / items.length) * 100) : 0;
    const unknownCount = items.length - knownCount;
    // Larger buffer when many prices are unknown; honest, not a forecast.
    const contingencyPct = unknownCount > 0 ? 15 : 10;
    const contingencyMinor = Math.round((totalMinor * contingencyPct) / 100);
    const withBufferMinor = totalMinor + contingencyMinor;
    // % làm tròn theo phần dư lớn nhất để tổng luôn đúng 100.
    const pctOf = (values: number[]): number[] => {
      if (totalMinor <= 0) return values.map(() => 0);
      const raw = values.map((value) => (value / totalMinor) * 100);
      const floored = raw.map(Math.floor);
      let remainder = 100 - floored.reduce((sum, value) => sum + value, 0);
      const order = raw
        .map((value, index) => ({ index, frac: value - floored[index] }))
        .sort((a, b) => b.frac - a.frac);
      for (const entry of order) {
        if (remainder <= 0) break;
        floored[entry.index] += 1;
        remainder -= 1;
      }
      return floored;
    };
    const [accommodationPct, foodPct, activitiesPct] = pctOf([
      accommodationMinor,
      foodMinor,
      activitiesMinor,
    ]);
    const overBudget = budgetMinor > 0 && withBufferMinor > budgetMinor;
    const advice: string[] = [];
    if (items.length === 0) advice.push('Chưa có địa điểm nào nên chưa thể đánh giá ngân sách.');
    if (unknownCount > 0)
      advice.push(
        `${unknownCount} địa điểm chưa có giá catalog — tổng trên chỉ là ước tính một phần, nên nhập giá tay hoặc nhờ đối tác xác nhận.`,
      );
    if (overBudget)
      advice.push(
        `Tổng kèm dự phòng vượt ngân sách ${Math.round(((withBufferMinor - budgetMinor) / budgetMinor) * 100)}% — hãy thay món ăn/chỗ ở đắt bằng gợi ý thay thế hoặc giảm hoạt động.`,
      );
    else if (budgetMinor > 0)
      advice.push('Ngân sách hiện đủ cho tổng ước tính kèm dự phòng.');
    if (accuracyPct < 50 && items.length > 0)
      advice.push('Độ chính xác giá còn thấp — ưu tiên nhập giá tay cho các mục “Chưa có giá”.');
    return {
      tool: 'plan.review_budget',
      data: {
        totalMinor,
        contingencyPct,
        contingencyMinor,
        withBufferMinor,
        budgetMinor,
        overBudget,
        accuracyPct,
        knownCount,
        unknownCount,
        breakdown: {
          accommodationMinor,
          foodMinor,
          activitiesMinor,
          accommodationPct,
          foodPct,
          activitiesPct,
        },
        advice,
      },
      provenance: {
        source: 'VIVUGO_BUDGET_V1',
        freshness: 'FRESH',
        fetchedAt: new Date().toISOString(),
      },
      traceId,
    };
  }
}
