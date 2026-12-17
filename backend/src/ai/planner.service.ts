import { BadRequestException, Injectable, Logger, Optional, Inject, forwardRef } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { PersonalizationService } from '../personalization/personalization.service';
import { PrismaService } from '../database/prisma.service';
import { AiControlService } from './ai-control.service';
import { AiToolService } from './ai-tool.service';
import { ItineraryPlan, PlannerItem, PlannerRequest } from './ai.types';
import { resolveCommonsImage } from './image-resolver';
import { assignDays, pickLodging, scheduleDay, toMinutes } from './planner-schedule';
import { isMealPlace, pickSights, popularity } from './planner-candidates';
import { describeDayHours, isOpenDuring } from './opening-hours';

const MAX_PLAN_DAYS = 14;
/** The LLM proposal uses strict JSON extraction with balanced-brace scanning. */

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Bounded in-memory fallback window (used when no authenticated actor is available). */
const MAX_TRACES = 50;
/**
 * `ai_runs` requires provider/model/prompt rows. The local planner runs against the
 * grounded mock pair, so traces are attributed to that pair instead of inventing a
 * provider. `ai_prompts.created_by` is a NOT NULL user FK, so a trace can only be
 * written for an authenticated actor.
 */
const TRACE_PROVIDER_KEY = 'MOCK';
const TRACE_MODEL_KEY = 'mock-grounded-v1';
const TRACE_PROMPT_KEY = 'planner.system';
const TRACE_PROMPT_VERSION = 1;

const INDOOR_CATEGORY = /museum|mall|shopping|aquarium|gallery|theater|theatre|cinema|spa|library|indoor/;
const INDOOR_NAME = /bảo tàng|bao tang|museum|thủy cung|thuy cung|trung tâm thương mại|aeon|vincom|lotte mart|gallery|nhà hát|nha hat|cinema|rạp/i;
/** Heuristic from provider categories/name only; used to prefer indoor sights on rainy days. */
const isIndoorVenue = (item: any): boolean =>
  (Array.isArray(item?.categories) ? item.categories : []).some((c: string) => INDOOR_CATEGORY.test(c)) ||
  INDOOR_NAME.test(String(item?.name ?? ''));

const catalogIsStale = (items: any[]): boolean =>
  items.some((item) => item?.provenance?.source?.freshness === 'STALE');

type PlannerTrace = {
  status: 'SUCCEEDED' | 'FAILED';
  redactedRequest: Omit<PlannerRequest, 'budgetMinor'> & { budgetBucket: string };
  createdAt: string;
};

type TraceRefs = { providerId: string; modelId: string; promptId: string };

@Injectable()
export class PlannerService {
  private readonly logger = new Logger(PlannerService.name);
  private readonly traces = new Map<string, PlannerTrace>();
  private readonly traceRefsByActor = new Map<string, TraceRefs>();

  constructor(
    private readonly tools: AiToolService,
    @Optional() private readonly prisma?: PrismaService,
    @Optional() private readonly control?: AiControlService,
    @Optional() @Inject(forwardRef(() => PersonalizationService)) private readonly personalization?: PersonalizationService
  ) {}

  async generate(request: PlannerRequest, actorId?: string): Promise<ItineraryPlan> {
    this.validateRequest(request);
    const startedAt = Date.now();
    const traceId = randomUUID();
    const dates = this.dateRange(request.startDate, request.endDate);
    const dayCount = dates.length;
    const nights = Math.max(dayCount - 1, 0);
    const travelers = request.travelers;
    const rooms = Math.max(1, Math.ceil(travelers / 2));
    // Pools scale with the trip length so a 5-day trip is not recycled from 4 sights.
    const placeLimit = Math.min(dayCount * 3 + 3, 24);
    const restaurantLimit = Math.min(dayCount * 2 + 3, 16);
    // Fetch a wide pool, then keep the best real sights and meal places (see planner-candidates).
    // Grounded candidates come from BOTH persisted admin data and live
    // provider discovery (SerpApi/Google), fanned out per entity type so map
    // providers return venues instead of the city itself.
    const limits = { PLACE: 50, RESTAURANT: 50, ACCOMMODATION: 12 } as const;
    const searches = await Promise.all(
      (['PLACE', 'RESTAURANT', 'ACCOMMODATION'] as const).map((type) =>
        this.tools
          .execute<any[]>('catalog.search', { city: request.destination, type, limit: limits[type] })
          .catch(() => ({ data: [] as any[] })),
      ),
    );
    const seenIds = new Set<string>();
    const seenNames = new Set<string>();
    const merged: any[] = [];
    const nameKey = (value: unknown) =>
      String(value ?? '')
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .replace(/đ/gi, 'd')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '');
    // VivuGo-owned records first, so a partner listing wins over the same venue found via Google Maps.
    const all = searches
      .flatMap((result) => result.data ?? [])
      .sort((a: any, b: any) => Number(b?.provenance?.ownership === 'VIVUGO_OWNED') - Number(a?.provenance?.ownership === 'VIVUGO_OWNED'));
    for (const item of all) {
      const key = String(item?.id ?? '');
      const name = nameKey(item?.name);
      if (!key || seenIds.has(key) || (name && seenNames.has(name))) continue;
      seenIds.add(key);
      if (name) seenNames.add(name);
      merged.push(item);
    }
    const requestedIds = new Set(request.entityIds ?? []);
    let grounded = requestedIds.size > 0
      ? merged.filter((item: any) => requestedIds.has(String(item.id)))
      : merged;
    // Preserve owned deduplication above; use catalog rank as the score tie-break.
    if (this.personalization) grounded = await this.personalization.scoreItems(actorId ?? null, grounded, { city: request.destination, date: request.startDate });
    // A traveller's own selection is respected as is.
    const allPlaces = grounded.filter((item: any) => item.type === 'PLACE');
    const allRestaurants = grounded.filter((item: any) => item.type === 'RESTAURANT');
    // A traveller with tastes or history keeps the model's order; scoreItems leaves score null when it is off.
    const personal =
      (grounded[0] as any)?.personalization?.score != null &&
      (await this.personalization?.personalized?.(actorId ?? null)) === true;
    const places = requestedIds.size > 0 ? allPlaces : pickSights(allPlaces as any[], personal).slice(0, placeLimit);
    const mealPlaces = allRestaurants.filter((item: any) => isMealPlace(item.name));
    const restaurants =
      requestedIds.size > 0 ? allRestaurants : (mealPlaces.length > 0 ? mealPlaces : allRestaurants).slice(0, restaurantLimit);
    const stays = grounded.filter((item: any) => item.type === 'ACCOMMODATION');
    if (requestedIds.size > 0 && grounded.length === 0)
      throw new BadRequestException('Selected catalog items were not found for this destination.');
    if (places.length + restaurants.length === 0)
      throw new BadRequestException('No grounded catalog candidates were found.');
    const warnings: string[] = [];
    const requestedSpan =
      Math.round(
        (new Date(`${request.endDate}T00:00:00Z`).getTime() -
          new Date(`${request.startDate}T00:00:00Z`).getTime()) /
          86_400_000,
      );
    if (requestedSpan > MAX_PLAN_DAYS) {
      warnings.push(
        `Lịch trình chỉ bao gồm ${MAX_PLAN_DAYS} ngày đầu trong tổng số ${requestedSpan} ngày bạn chọn.`
      );
    }

    // Per-day forecast from the first grounded point with real coordinates.
    type DayWeather = { condition: string; temperatureC: number; precipitationProbability: number; source: PlannerItem['source'] };
    const dayWeather: Array<DayWeather | null> = dates.map(() => null);
    const anchor = [...places, ...restaurants, ...stays].find(
      (item: any) => Number.isFinite(item.location?.lat) && Number.isFinite(item.location?.lng),
    );
    if (!anchor) {
      warnings.push('Điểm đến chính thiếu tọa độ nên chưa có dự báo thời tiết.');
    } else {
      const results = await Promise.allSettled(
        dates.map((date) =>
          this.tools.execute<any>('weather.get', { lat: anchor.location.lat, lng: anchor.location.lng, date }),
        ),
      );
      results.forEach((result, index) => {
        if (result.status !== 'fulfilled') return;
        const d = result.value.data;
        if (typeof d?.temperatureC !== 'number' || typeof d?.precipitationProbability !== 'number') return;
        dayWeather[index] = {
          condition: String(d.conditionText ?? d.condition ?? ''),
          temperatureC: d.temperatureC,
          precipitationProbability: d.precipitationProbability,
          source: result.value.provenance,
        };
      });
      if (dayWeather.every((w) => w === null)) {
        warnings.push('Thông tin thời tiết tạm thời chưa khả dụng; hãy kiểm tra lại trước khi đi.');
      }
    }
    const rainyDays = dayWeather.map((w) => (w?.precipitationProbability ?? 0) >= 60);

    // The LLM only proposes grouping/theme/stay; the scheduler below disposes.
    const proposal = await this.proposeWithLlm(request, { places, restaurants, stays }, dates, actorId);
    if (proposal === 'failed') {
      warnings.push('AI chưa phản hồi kịp, lịch trình dưới đây được xếp tự động từ dữ liệu địa điểm thật.');
    }
    const llm = typeof proposal === 'object' ? proposal : null;

    // ── ONE lodging for the whole trip ──
    const unitVnd = (item: any): number | null =>
      item?.pricing?.currency === 'VND' && Number.isFinite(item?.pricing?.priceFrom) && item.pricing.priceFrom > 0
        ? Math.trunc(item.pricing.priceFrom)
        : null;
    const stayPick = pickLodging(
      stays.map((entity: any) => ({
        entity,
        perNightMinor: unitVnd(entity),
        rating: Number(entity.rating?.avg ?? 0) || 0,
        isPartner: entity.trust?.isPartner === true || entity.bookability === 'VIVUGO_BOOKABLE',
      })),
      nights,
      rooms,
      request.budgetMinor,
      llm?.lodging,
    );
    const stayEntity: any = stayPick.choice?.entity ?? null;
    const lodgingPoint = stayEntity
      ? { lat: stayEntity.location?.lat, lng: stayEntity.location?.lng }
      : null;
    if (nights >= 1 && !stayEntity) {
      warnings.push('Chưa tìm thấy chỗ ở trong dữ liệu; bạn có thể tự chọn chỗ ở sau.');
    }
    if (stayPick.overBudget) {
      warnings.push('Các chỗ ở có giá đều vượt ~40% ngân sách; đã chọn chỗ rẻ nhất — hãy cân nhắc tăng ngân sách hoặc đổi chỗ ở.');
    }
    const provenanceOf = (entity: any) => ({
      source: entity.provenance?.source?.kind ?? 'VIVUGO',
      freshness: entity.provenance?.source?.freshness ?? 'UNKNOWN',
      fetchedAt: entity.provenance?.source?.fetchedAt ?? new Date().toISOString(),
      providerRef: entity.provenance?.source?.providerRef,
    });
    // Real photos only: provider/catalog thumbnail first, then a strictly matched Wikimedia
    // Commons photo for venues the provider returned without one (resolved below, once).
    const resolvedImages = new Map<string, string>();
    const imageOf = (entity: any): string | null =>
      Array.isArray(entity.media) && typeof entity.media[0]?.url === 'string'
        ? entity.media[0].url
        : (resolvedImages.get(String(entity.id)) ?? null);
    let lodging: ItineraryPlan['lodging'] = null;
    if (stayEntity && nights >= 1) {
      const perNight = unitVnd(stayEntity);
      const known = perNight !== null;
      const checkOut = new Date(`${dates[0]}T00:00:00Z`);
      checkOut.setUTCDate(checkOut.getUTCDate() + nights);
      lodging = {
        entityId: stayEntity.id,
        title: stayEntity.name,
        address: stayEntity.location?.addressLine ?? '',
        city: stayEntity.location?.city ?? request.destination,
        lat: Number.isFinite(stayEntity.location?.lat) ? stayEntity.location.lat : null,
        lng: Number.isFinite(stayEntity.location?.lng) ? stayEntity.location.lng : null,
        imageUrl: imageOf(stayEntity),
        rating: typeof stayEntity.rating?.avg === 'number' ? stayEntity.rating.avg : null,
        slug: stayEntity.slug ?? '',
        nights,
        rooms,
        checkInDate: dates[0],
        checkOutDate: checkOut.toISOString().slice(0, 10),
        pricePerNightMinor: known ? perNight : 0,
        totalMinor: known ? perNight * nights * rooms : 0,
        costSource: known ? 'VND_CATALOG' : 'UNKNOWN',
        ...(known ? {} : { costNote: 'Chưa có giá' }),
        isPartner: stayPick.choice!.isPartner,
        canBook: stayEntity.cta?.canBook === true,
        source: provenanceOf(stayEntity),
      };
    }

    // ── Days: cluster, then schedule ──
    const asSchedulable = (list: any[], kind: 'PLACE' | 'RESTAURANT') =>
      list.map((entity: any) => ({
        entity,
        kind,
        point: { lat: entity.location?.lat, lng: entity.location?.lng },
        rating: popularity(entity),
        indoor: isIndoorVenue(entity),
      }));
    const placePool = asSchedulable(places, 'PLACE');
    const restaurantPool = asSchedulable(restaurants, 'RESTAURANT');
    const assignments = assignDays({
      places: placePool,
      restaurants: restaurantPool,
      days: dayCount,
      lodging: lodgingPoint,
      proposed: llm?.days,
      rainyDays,
    });
    const needPhoto = [
      ...(stayEntity ? [stayEntity] : []),
      ...assignments.flatMap((a) => [...a.places, a.lunch, a.dinner].filter(Boolean).map((x: any) => x.entity)),
    ].filter((e: any) => e && !(Array.isArray(e.media) && e.media[0]?.url));
    await Promise.all(
      [...new Map(needPhoto.map((e: any) => [String(e.id), e])).values()].map(async (e: any) => {
        const url = await resolveCommonsImage(String(e.name ?? ''), String(e.location?.city ?? request.destination));
        if (url) resolvedImages.set(String(e.id), url);
      }),
    );
    if (lodging && !lodging.imageUrl && stayEntity) lodging.imageUrl = resolvedImages.get(String(stayEntity.id)) ?? null;
    const items = (entity: any, date: string, entry: any, rationale?: string): PlannerItem => {
      const unit = unitVnd(entity);
      const known = unit !== null;
      const open = isOpenDuring(entity.openingHours, date, toMinutes(entry.startTime), toMinutes(entry.endTime));
      const hours = describeDayHours(entity.openingHours, date);
      return {
        ...(hours ? { hours } : {}),
        openStatus: open === null ? ('UNKNOWN' as const) : open ? ('OPEN' as const) : ('CLOSED' as const),
        ...(rationale ? { rationale } : {}),
        entityId: entity.id,
        title: entity.name,
        type: entity.type,
        date,
        startTime: entry.startTime,
        endTime: entry.endTime,
        durationMinutes: entry.durationMinutes,
        // Catalog prices are per person: the plan shows the party total.
        estimatedCostMinor: known ? unit * travelers : 0,
        ...(known ? { unitCostMinor: unit, quantity: travelers } : {}),
        costSource: known ? 'VND_CATALOG' : 'UNKNOWN',
        ...(known ? {} : { costNote: 'Chưa có giá' }),
        lat: Number.isFinite(entity.location?.lat) ? entity.location.lat : null,
        lng: Number.isFinite(entity.location?.lng) ? entity.location.lng : null,
        address: entity.location?.addressLine ?? '',
        city: entity.location?.city ?? request.destination,
        rating: typeof entity.rating?.avg === 'number' ? entity.rating.avg : null,
        slug: entity.slug ?? '',
        imageUrl: imageOf(entity),
        travelMinutesFromPrevious: entry.travelMinutesFromPrevious,
        distanceMetersFromPrevious: entry.distanceMetersFromPrevious,
        source: provenanceOf(entity),
      };
    };
    const days: ItineraryPlan['days'] = dates.map((date, index) => {
      const assignment = assignments[index];
      const scheduled = scheduleDay({
        places: assignment.places,
        lunch: assignment.lunch,
        dinner: assignment.dinner,
        lodging: lodgingPoint,
        transport: request.transport,
        isFirstDay: index === 0,
      });
      if (scheduled.dropped.length > 0) {
        warnings.push(`Ngày ${index + 1}: bỏ bớt ${scheduled.dropped.length} điểm vì quá muộn trong ngày.`);
      }
      const firstPlace = scheduled.entries.find((entry) => entry.kind === 'PLACE')?.entity as any;
      const weather = dayWeather[index];
      const rainy = rainyDays[index];
      const entriesWithWhy = scheduled.entries.map((entry, i) => {
        const prev = i > 0 ? (scheduled.entries[i - 1].entity as any) : null;
        const km = entry.distanceMetersFromPrevious !== null ? (entry.distanceMetersFromPrevious / 1000).toFixed(1) : null;
        const why =
          entry.kind === 'RESTAURANT'
            ? `${i === 0 ? 'Gần chỗ ở' : `Gần ${prev?.name ?? 'điểm trước'}${km ? ` (${km} km)` : ''}`} · đúng khung giờ ăn`
            : i === 0 && km
              ? `Điểm gần chỗ ở nhất trong cụm của ngày (${km} km)`
              : km
                ? `Cách ${prev?.name ?? 'điểm trước'} ${km} km — gom cùng khu vực`
                : undefined;
        return { entry, why };
      });
      const sightCount = scheduled.entries.filter((e) => e.kind === 'PLACE').length;
      const totalKm = scheduled.entries.reduce((sum, e) => sum + (e.distanceMetersFromPrevious ?? 0), 0) / 1000;
      const autoWhy = `${sightCount} điểm tham quan + ${scheduled.entries.length - sightCount} bữa ăn, tổng di chuyển ~${totalKm.toFixed(1)} km${rainy ? ' · ngày có khả năng mưa nên ưu tiên điểm trong nhà' : ''}.`;
      const day = {
        date,
        theme:
          llm?.themes?.[index] ||
          (firstPlace ? `Khám phá khu vực ${firstPlace.name}` : 'Ngày tự do'),
        rationale: llm?.whys?.[index] || (scheduled.entries.length > 0 ? autoWhy : undefined),
        ...(weather ? { weather } : {}),
        items: entriesWithWhy.map(({ entry, why }) => items(entry.entity, date, entry, why)),
        returnToLodging: scheduled.returnToLodging,
      };
      if (rainy && weather) {
        warnings.push(`Ngày ${index + 1}: khả năng mưa ${weather.precipitationProbability}% — đã ưu tiên địa điểm trong nhà khi có thể.`);
      }
      if (weather && weather.temperatureC >= 35) {
        warnings.push(`Ngày ${index + 1}: nóng ${Math.round(weather.temperatureC)}°C — nên tránh ngoài trời lúc giữa trưa.`);
      }
      for (const item of day.items) {
        if (item.openStatus === 'CLOSED') {
          warnings.push(`Ngày ${index + 1}: "${item.title}" có thể đóng cửa lúc ${item.startTime} (giờ mở: ${item.hours ?? 'chưa rõ'}).`);
        }
      }
      return day;
    });
    const emptyDays = days.filter((day) => day.items.length === 0).length;
    if (emptyDays > 0) {
      warnings.push('Dữ liệu địa điểm chưa đủ cho mọi ngày — một số ngày để trống để bạn tự thêm.');
    }
    if (catalogIsStale(grounded))
      warnings.push('Một số dữ liệu địa điểm đã cũ; hãy kiểm tra trước khi đi.');

    const allItems = days.flatMap((day) => day.items);
    const sum = (type: PlannerItem['type']) =>
      allItems.filter((item) => item.type === type).reduce((total, item) => total + item.estimatedCostMinor, 0);
    const costBreakdown = {
      accommodationMinor: lodging?.totalMinor ?? 0,
      foodMinor: sum('RESTAURANT'),
      activitiesMinor: sum('PLACE'),
      totalMinor: 0,
    };
    costBreakdown.totalMinor =
      costBreakdown.accommodationMinor + costBreakdown.foodMinor + costBreakdown.activitiesMinor;
    if (allItems.some((item) => item.costSource === 'UNKNOWN') || lodging?.costSource === 'UNKNOWN') {
      warnings.push('Một số mục chưa có giá catalog nên tổng chi phí chỉ là ước tính một phần.');
    }
    if (request.budgetMinor > 0 && costBreakdown.totalMinor > request.budgetMinor) {
      warnings.push(
        `Tổng chi phí ước tính vượt ngân sách ${(costBreakdown.totalMinor - request.budgetMinor).toLocaleString('vi-VN')}đ.`,
      );
    }
    const plan: ItineraryPlan = {
      version: 1,
      request,
      lodging,
      days,
      totalEstimatedCostMinor: costBreakdown.totalMinor,
      costBreakdown,
      warnings,
      generatedAt: new Date().toISOString(),
    };
    const redactedRequest = {
      destination: request.destination,
      startDate: request.startDate,
      endDate: request.endDate,
      travelers: request.travelers,
      currency: request.currency,
      preferences: request.preferences,
      transport: request.transport,
      budgetBucket: request.budgetMinor > 5_000_000 ? 'HIGH' : 'STANDARD',
    };
    this.recordTrace(traceId, {
      status: 'SUCCEEDED',
      redactedRequest,
      createdAt: plan.generatedAt,
    });
    await this.persistTrace(traceId, 'SUCCEEDED', redactedRequest, plan, Date.now() - startedAt, actorId);
    return plan;
  }

  tracesList(): readonly unknown[] {
    return [...this.traces.entries()].map(([traceId, trace]) => ({ traceId, ...trace }));
  }

  /**
   * Persisted trace listing. Without an authenticated actor the planner cannot write
   * `ai_runs` (NOT NULL `user_id`), so the bounded in-memory window is returned.
   */
  async tracesListPersisted(actorId?: string): Promise<readonly unknown[]> {
    if (!this.prisma || !actorId || !UUID_PATTERN.test(actorId)) return this.tracesList();
    const rows = await this.prisma.aiRun.findMany({
      where: { userId: actorId },
      orderBy: { createdAt: 'desc' },
      take: MAX_TRACES,
    });
    return rows.map((row) => ({
      traceId: row.id,
      status: row.status === 'SUCCEEDED' ? 'SUCCEEDED' : 'FAILED',
      redactedRequest: row.input,
      createdAt: row.createdAt.toISOString(),
    }));
  }

  // ─── Trace persistence ───

  private recordTrace(traceId: string, trace: PlannerTrace): void {
    this.traces.set(traceId, trace);
    while (this.traces.size > MAX_TRACES) {
      const oldest = this.traces.keys().next().value;
      if (oldest === undefined) break;
      this.traces.delete(oldest);
    }
  }

  private async persistTrace(
    traceId: string,
    status: PlannerTrace['status'],
    redactedRequest: PlannerTrace['redactedRequest'],
    plan: ItineraryPlan,
    latencyMs: number,
    actorId?: string
  ): Promise<void> {
    if (!this.prisma || !actorId || !UUID_PATTERN.test(actorId)) return;
    try {
      const refs = await this.resolveTraceRefs(actorId);
      await this.prisma.aiRun.create({
        data: {
          id: traceId,
          userId: actorId,
          providerId: refs.providerId,
          modelId: refs.modelId,
          promptId: refs.promptId,
          status,
          input: redactedRequest as unknown as Prisma.InputJsonValue,
          outputValidated: plan as unknown as Prisma.InputJsonValue,
          latencyMs,
          finishedAt: new Date(),
        },
      });
    } catch (error) {
      // Trace persistence is observability: a failed audit write must never discard a valid plan.
      this.logger.warn(
        `planner trace ${traceId} was not persisted: ${error instanceof Error ? error.message : 'unknown error'}`
      );
    }
  }

  /** Resolves (and lazily creates) the mock provider/model/prompt rows `ai_runs` requires. */
  private async resolveTraceRefs(actorId: string): Promise<TraceRefs> {
    const cached = this.traceRefsByActor.get(actorId);
    if (cached) return cached;
    const prisma = this.prisma!;
    const provider = await prisma.aiProvider.upsert({
      where: { key: TRACE_PROVIDER_KEY },
      create: {
        key: TRACE_PROVIDER_KEY,
        displayName: 'Local mock provider',
        secretRef: 'AI_MOCK_SECRET',
        isEnabled: true,
      },
      update: {},
    });
    const model = await prisma.aiModel.upsert({
      where: { providerId_modelKey: { providerId: provider.id, modelKey: TRACE_MODEL_KEY } },
      create: {
        providerId: provider.id,
        modelKey: TRACE_MODEL_KEY,
        displayName: TRACE_MODEL_KEY,
        maxTokens: 1200,
        isEnabled: true,
      },
      update: {},
    });
    const prompt = await prisma.aiPrompt.upsert({
      where: { key_version: { key: TRACE_PROMPT_KEY, version: TRACE_PROMPT_VERSION } },
      create: {
        key: TRACE_PROMPT_KEY,
        version: TRACE_PROMPT_VERSION,
        status: 'ACTIVE',
        template: 'Ground every entity in controlled VivuGo tools.',
        createdBy: actorId,
      },
      update: {},
    });
    const refs = { providerId: provider.id, modelId: model.id, promptId: prompt.id };
    this.traceRefsByActor.set(actorId, refs);
    return refs;
  }

  /**
   * Ask the feature-assigned LLM to PROPOSE the shape of the trip: the lodging,
   * and per day a theme plus which places/restaurants belong together. It never
   * decides times, travel or prices — the scheduler does. Returns 'unavailable'
   * when no provider is configured, 'failed' on any provider/validation problem
   * (caller falls back to the deterministic plan), otherwise the validated
   * proposal. Unknown refs are dropped one by one so a single bad reference
   * never discards the rest of the proposal.
   */
  private async proposeWithLlm(
    request: PlannerRequest,
    pools: { places: any[]; restaurants: any[]; stays: any[] },
    dates: string[],
    actorId?: string,
  ): Promise<
    | {
        lodging?: any;
        days: Array<{ places: number[]; restaurants: number[] } | undefined>;
        themes: string[];
        whys: string[];
      }
    | 'unavailable'
    | 'failed'
  > {
    if (!this.control) return 'unavailable';
    try {
      const describe = (prefix: string, list: any[]) =>
        list.map((item: any, index: number) => {
          const lat = Number.isFinite(item.location?.lat) ? Number(item.location.lat).toFixed(4) : '?';
          const lng = Number.isFinite(item.location?.lng) ? Number(item.location.lng).toFixed(4) : '?';
          const price =
            item.pricing?.currency === 'VND' && item.pricing?.priceFrom > 0
              ? `${Math.trunc(item.pricing.priceFrom)}đ`
              : 'chưa có giá';
          return `- ${prefix}${index + 1} | ${item.name} | ${item.location?.addressLine ?? ''} | (${lat},${lng}) | rating:${item.rating?.avg ?? '?'} | ${price}`;
        });
      // The admin owns the planning prompt (AI hub); the output contract is fixed in code so an
      // edited prompt can never break parsing (D-026: LLM proposes, backend disposes).
      const contract =
        'ĐỊNH DẠNG BẮT BUỘC: Trả về DUY NHẤT một JSON object, không giải thích, tham chiếu bằng mã (S=chỗ ở, P=địa điểm, R=quán ăn): ' +
        '{"lodging":"S1","days":[{"date":"YYYY-MM-DD","theme":"chủ đề ngắn","why":"1 câu lý do","places":["P1","P3"],"restaurants":["R2","R4"]}]}';
      const userText = [
        `Điểm đến: ${request.destination}`,
        `Ngày: ${dates.join(', ')} (${Math.max(dates.length - 1, 0)} đêm)`,
        `Khách: ${request.travelers}, ngân sách: ${request.budgetMinor} VND, sở thích: ${(request.preferences ?? []).join(', ') || 'không có'}`,
        'Chỗ ở:',
        ...describe('S', pools.stays),
        'Địa điểm:',
        ...describe('P', pools.places),
        'Quán ăn:',
        ...describe('R', pools.restaurants),
      ].join('\n');
      const result = await this.control.callFeature('ai.planner', {
        contract,
        user: userText,
        inputPreview: `${request.destination} · ${dates.length} ngày · ${request.travelers} khách · ${request.budgetMinor}đ`,
        userId: actorId,
      });
      if (result.status === 'DISABLED' || result.status === 'NO_PROVIDER' || result.status === 'BLOCKED') return 'unavailable';
      if (!result.ok || !result.text) {
        this.logger.warn(`ai.planner LLM call failed: ${result.error}`);
        return 'failed';
      }
      const rawText: string = result.text ?? '';
      const parsed = this.extractJsonObject(rawText);
      if (!parsed || (!Array.isArray(parsed.days) && !parsed.lodging)) {
        this.logger.warn(`ai.planner LLM output rejected (no-plan, ${rawText.length} chars)`);
        return 'failed';
      }
      const refIndex = (value: unknown, prefix: string, size: number): number | null => {
        const text = String(value ?? '').trim().toUpperCase();
        const match = text.match(new RegExp(`^${prefix}?\\s*(\\d+)$`));
        if (!match) return null;
        const index = Number(match[1]) - 1;
        return index >= 0 && index < size ? index : null;
      };
      const stayIdx = refIndex(parsed.lodging, 'S', pools.stays.length);
      const days: Array<{ places: number[]; restaurants: number[] } | undefined> = dates.map(() => undefined);
      const themes: string[] = [];
      const whys: string[] = [];
      for (const day of Array.isArray(parsed.days) ? parsed.days : []) {
        const at = dates.indexOf(String(day?.date ?? ''));
        if (at < 0) continue;
        const toIdx = (list: unknown, prefix: string, size: number) =>
          (Array.isArray(list) ? list : [])
            .map((ref) => refIndex(ref, prefix, size))
            .filter((index): index is number => index !== null);
        days[at] = {
          places: toIdx(day.places, 'P', pools.places.length),
          restaurants: toIdx(day.restaurants, 'R', pools.restaurants.length),
        };
        if (typeof day.theme === 'string' && day.theme.trim()) themes[at] = day.theme.trim().slice(0, 80);
        if (typeof day.why === 'string' && day.why.trim()) whys[at] = day.why.trim().slice(0, 200);
      }
      return {
        lodging: stayIdx !== null ? pools.stays[stayIdx] : undefined,
        days,
        themes,
        whys,
      };
    } catch (error) {
      this.logger.warn(`ai.planner LLM error: ${error instanceof Error ? error.message : 'unknown'}`);
      return 'failed';
    }
  }

  private extractJsonObject(text: string): any | null {
    try {
      const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
      const raw = (fenced ? fenced[1] : text).trim();
      const start = raw.indexOf('{');
      if (start < 0) return null;
      // Balanced-brace scan so trailing prose after the JSON is ignored.
      let depth = 0;
      let inString = false;
      let escaped = false;
      for (let i = start; i < raw.length; i++) {
        const char = raw[i];
        if (inString) {
          if (escaped) escaped = false;
          else if (char === '\\') escaped = true;
          else if (char === '"') inString = false;
          continue;
        }
        if (char === '"') inString = true;
        else if (char === '{') depth++;
        else if (char === '}') {
          depth--;
          if (depth === 0) {
            const parsed: unknown = JSON.parse(raw.slice(start, i + 1));
            return typeof parsed === 'object' && parsed !== null ? parsed : null;
          }
        }
      }
      return null;
    } catch {
      return null;
    }
  }

  private validateRequest(request: PlannerRequest): void {
    if (
      !request.destination.trim() ||
      !/^\d{4}-\d{2}-\d{2}$/.test(request.startDate) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(request.endDate) ||
      request.endDate <= request.startDate
    )
      throw new BadRequestException('Planner dates and destination are invalid.');
    if (!Number.isInteger(request.travelers) || request.travelers < 1 || request.travelers > 20)
      throw new BadRequestException('Travelers must be between 1 and 20.');
    if (!Number.isInteger(request.budgetMinor) || request.budgetMinor < 0)
      throw new BadRequestException('Budget must be a non-negative integer.');
  }

  private dateRange(start: string, end: string): string[] {
    const dates: string[] = [];
    const cursor = new Date(`${start}T00:00:00Z`);
    const finish = new Date(`${end}T00:00:00Z`);
    while (cursor < finish && dates.length < 14) {
      dates.push(cursor.toISOString().slice(0, 10));
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }
    return dates;
  }
}
