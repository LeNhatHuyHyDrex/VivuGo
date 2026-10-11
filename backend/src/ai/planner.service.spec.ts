import { CatalogService } from '../catalog/catalog.service';
import { WeatherService } from '../location/weather.service';
import { AiToolService } from './ai-tool.service';
import { PlannerService } from './planner.service';
import type { PlannerRequest } from './ai.types';

// Specs must never hit the network for photo lookups.
jest.mock('./image-resolver', () => ({ resolveCommonsImage: jest.fn().mockResolvedValue(null) }));

const baseRequest = (overrides: Partial<PlannerRequest> = {}): PlannerRequest => ({
  destination: 'Đà Nẵng',
  startDate: '2099-10-01',
  endDate: '2099-10-04',
  travelers: 2,
  budgetMinor: 5_000_000,
  currency: 'VND',
  preferences: ['nature'],
  transport: 'MOTORBIKE',
  ...overrides,
});

const clock = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));

describe('AI tool facade and planner', () => {
  let planner: PlannerService;
  beforeEach(() => {
    const catalog = new CatalogService();
    const weather = { weather: jest.fn() } as unknown as WeatherService;
    planner = new PlannerService(new AiToolService(catalog, weather));
  });
  it('uses the persisted catalog path through the planner tool', async () => {
    const catalog = new CatalogService();
    const persisted = jest.spyOn(catalog, 'listPersisted');
    const weather = { weather: jest.fn() } as unknown as WeatherService;
    const persistedPlanner = new PlannerService(new AiToolService(catalog, weather));

    await persistedPlanner.generate(
      baseRequest({ endDate: '2099-10-02', travelers: 1, budgetMinor: 0, transport: 'WALK' }),
    );

    // One persisted search per entity type so provider discovery returns venues.
    expect(persisted).toHaveBeenCalledTimes(3);
    expect(persisted).toHaveBeenCalledWith(expect.objectContaining({ city: 'Đà Nẵng', type: 'PLACE' }));
    expect(persisted).toHaveBeenCalledWith(expect.objectContaining({ city: 'Đà Nẵng', type: 'RESTAURANT' }));
    expect(persisted).toHaveBeenCalledWith(expect.objectContaining({ city: 'Đà Nẵng', type: 'ACCOMMODATION' }));
  });
  it('returns typed grounded planner output', async () => {
    const result = await planner.generate(baseRequest({ endDate: '2099-10-03' }));
    expect(result.version).toBe(1);
    expect(result.days).toHaveLength(2);
    const first = result.days.flatMap((day) => day.items)[0];
    expect(first.source.source).toBeDefined();
  });

  it('plans ONE lodging for the whole trip, priced once and never repeated per day', async () => {
    const result = await planner.generate(baseRequest());
    expect(result.days).toHaveLength(3);
    // The stay is a trip-level entity, not a daily item.
    expect(result.days.flatMap((day) => day.items).some((item) => item.type === 'ACCOMMODATION')).toBe(false);
    if (result.lodging) {
      expect(result.lodging.nights).toBe(2);
      expect(result.lodging.checkInDate).toBe('2099-10-01');
      expect(result.lodging.checkOutDate).toBe('2099-10-03');
      expect(result.lodging.totalMinor).toBe(
        result.lodging.pricePerNightMinor * result.lodging.nights * result.lodging.rooms,
      );
      expect(result.costBreakdown.accommodationMinor).toBe(result.lodging.totalMinor);
    }
    const parts =
      result.costBreakdown.accommodationMinor +
      result.costBreakdown.foodMinor +
      result.costBreakdown.activitiesMinor;
    expect(result.costBreakdown.totalMinor).toBe(parts);
    expect(result.totalEstimatedCostMinor).toBe(parts);
  });

  it('builds a realistic day: ordered, non-overlapping, meals in meal windows, no repeated sights', async () => {
    const result = await planner.generate(baseRequest());
    const seenPlaces = new Set<string>();
    for (const day of result.days) {
      let previousEnd = -1;
      for (const item of day.items) {
        expect(clock(item.endTime)).toBeGreaterThan(clock(item.startTime));
        expect(clock(item.startTime)).toBeGreaterThanOrEqual(previousEnd);
        previousEnd = clock(item.endTime);
        if (item.type === 'PLACE') {
          expect(seenPlaces.has(item.entityId)).toBe(false);
          seenPlaces.add(item.entityId);
        }
      }
      const lunch = day.items.find((item) => item.type === 'RESTAURANT');
      if (lunch) expect(clock(lunch.startTime)).toBeGreaterThanOrEqual(11 * 60 + 30);
    }
  });

  it('multiplies per-person catalog prices by travelers and keeps unknown prices at zero', async () => {
    const result = await planner.generate(baseRequest({ travelers: 3 }));
    for (const item of result.days.flatMap((day) => day.items)) {
      if (item.costSource === 'VND_CATALOG') {
        expect(item.estimatedCostMinor).toBe((item.unitCostMinor ?? 0) * 3);
      } else {
        expect(item.estimatedCostMinor).toBe(0);
      }
    }
  });

  it('keeps selected Explore entities as the only grounded candidates', async () => {
    const catalog = new CatalogService();
    const weather = { weather: jest.fn() } as unknown as WeatherService;
    const selectedPlanner = new PlannerService(new AiToolService(catalog, weather));
    const all = await catalog.listPersisted({ city: 'Đà Nẵng', limit: 20 });
    const selected = all.data.find((item) => item.type === 'PLACE');
    expect(selected).toBeDefined();

    const result = await selectedPlanner.generate(
      baseRequest({ endDate: '2099-10-03', entityIds: [selected!.id] }),
    );

    expect(result.days.flatMap((day) => day.items).every((item) => item.entityId === selected!.id)).toBe(true);
    expect(result.lodging ?? null).toBeNull();
  });

  it('honours a valid LLM proposal for grouping and theme, then schedules it itself', async () => {
    const catalog = new CatalogService();
    const weather = { weather: jest.fn() } as unknown as WeatherService;
    const all = await catalog.listPersisted({ city: 'Đà Nẵng', limit: 50 });
    const places = all.data.filter((item) => item.type === 'PLACE');
    expect(places.length).toBeGreaterThan(0);
    const control = {
      callFeature: jest.fn(async (): Promise<Record<string, unknown>> => { const r: { ok: boolean } = await (control as { completeChat: () => Promise<{ ok: boolean }> }).completeChat(); return { ...r, status: r.ok ? 'OK' : 'ERROR', providerId: 'p1' }; }),
      completeChat: jest.fn().mockResolvedValue({
        ok: true,
        latencyMs: 5,
        text: JSON.stringify({
          days: [
            { date: '2099-10-01', theme: 'Ngày biển', why: 'Gần chỗ ở', places: ['P1'], restaurants: [] },
          ],
        }),
      }),
    };
    const llmPlanner = new PlannerService(new AiToolService(catalog, weather), undefined, control as never);

    const result = await llmPlanner.generate(baseRequest({ endDate: '2099-10-02', travelers: 1, budgetMinor: 0 }));

    expect(result.days[0].theme).toBe('Ngày biển');
    expect(result.days[0].rationale).toBe('Gần chỗ ở');
    // Times come from the scheduler, never from the model.
    const timed = result.days[0].items[0];
    expect(timed.startTime).toMatch(/^\d{2}:\d{2}$/);
    expect(result.warnings.join(' ')).not.toContain('AI chưa phản hồi');
  });

  it('drops invented references one by one and still returns a full deterministic plan', async () => {
    const catalog = new CatalogService();
    const weather = { weather: jest.fn() } as unknown as WeatherService;
    const control = {
      callFeature: jest.fn(async (): Promise<Record<string, unknown>> => { const r: { ok: boolean } = await (control as { completeChat: () => Promise<{ ok: boolean }> }).completeChat(); return { ...r, status: r.ok ? 'OK' : 'ERROR', providerId: 'p1' }; }),
      completeChat: jest.fn().mockResolvedValue({
        ok: true,
        latencyMs: 5,
        text: JSON.stringify({
          lodging: 'S999',
          days: [{ date: '2099-10-01', places: ['P999', 'hallucinated-id'], restaurants: ['R999'] }],
        }),
      }),
    };
    const llmPlanner = new PlannerService(new AiToolService(catalog, weather), undefined, control as never);

    const result = await llmPlanner.generate(baseRequest({ endDate: '2099-10-02', travelers: 1, budgetMinor: 0 }));

    const ids = result.days.flatMap((day) => day.items).map((item) => item.entityId);
    expect(ids.length).toBeGreaterThan(0);
    expect(ids).not.toContain('hallucinated-id');
  });

  it('falls back to the deterministic plan and says so when the LLM call fails', async () => {
    const catalog = new CatalogService();
    const weather = { weather: jest.fn() } as unknown as WeatherService;
    const control = {
      callFeature: jest.fn(async (): Promise<Record<string, unknown>> => { const r: { ok: boolean } = await (control as { completeChat: () => Promise<{ ok: boolean }> }).completeChat(); return { ...r, status: r.ok ? 'OK' : 'ERROR', providerId: 'p1' }; }),
      completeChat: jest.fn().mockResolvedValue({ ok: false, latencyMs: 5, error: 'timeout' }),
    };
    const llmPlanner = new PlannerService(new AiToolService(catalog, weather), undefined, control as never);

    const result = await llmPlanner.generate(baseRequest({ endDate: '2099-10-02', travelers: 1, budgetMinor: 0 }));

    expect(result.days[0].items.length).toBeGreaterThan(0);
    expect(result.warnings.join(' ')).toContain('AI chưa phản hồi');
  });

  it('rejects invalid dates and traveler constraints', async () => {
    await expect(
      planner.generate({
        destination: 'Đà Nẵng',
        startDate: '2099-10-03',
        endDate: '2099-10-01',
        travelers: 2,
        budgetMinor: 1,
        currency: 'VND',
        preferences: [],
        transport: 'CAR',
      })
    ).rejects.toThrow('dates');
    await expect(
      planner.generate({
        destination: 'Đà Nẵng',
        startDate: '2099-10-01',
        endDate: '2099-10-02',
        travelers: 0,
        budgetMinor: 1,
        currency: 'VND',
        preferences: [],
        transport: 'CAR',
      })
    ).rejects.toThrow('Travelers');
  });
  it('records redacted trace without raw budget amount', async () => {
    await planner.generate({
      destination: 'Đà Nẵng',
      startDate: '2099-10-01',
      endDate: '2099-10-02',
      travelers: 2,
      budgetMinor: 1234567,
      currency: 'VND',
      preferences: [],
      transport: 'WALK',
    });
    const trace = planner.tracesList()[0] as Record<string, unknown>;
    expect(JSON.stringify(trace)).not.toContain('1234567');
    expect(JSON.stringify(trace)).toContain('budgetBucket');
  });

  it('uses normalized WeatherService data for weather-aware warnings', async () => {
    const catalog = new CatalogService();
    const weather = {
      weather: jest.fn().mockResolvedValue({
        precipitationProbability: 80,
        temperatureC: 29,
        providerUsed: 'OPEN_METEO',
        freshness: 'FRESH',
        fetchedAt: new Date().toISOString(),
      }),
    };
    const weatherPlanner = new PlannerService(new AiToolService(catalog, weather as never));
    const result = await weatherPlanner.generate({
      destination: 'Đà Nẵng',
      startDate: '2099-10-01',
      endDate: '2099-10-02',
      travelers: 2,
      budgetMinor: 1000000,
      currency: 'VND',
      preferences: ['nature'],
      transport: 'WALK',
    });

    expect(weather.weather).toHaveBeenCalled();
    expect(result.warnings.join(' ')).toContain('mưa');
  });
});

describe('PlannerService — ai_runs trace persistence', () => {
  const ACTOR_ID = '44444444-4444-4444-8444-444444444444';
  const request = {
    destination: 'Đà Nẵng',
    startDate: '2099-10-01',
    endDate: '2099-10-02',
    travelers: 2,
    budgetMinor: 1234567,
    currency: 'VND' as const,
    preferences: ['nature'],
    transport: 'WALK' as const,
  };

  const prisma = {
    aiProvider: { upsert: jest.fn() },
    aiModel: { upsert: jest.fn() },
    aiPrompt: { upsert: jest.fn() },
    aiRun: { create: jest.fn(), findMany: jest.fn() },
  };

  function planner() {
    const catalog = new CatalogService();
    const weather = { weather: jest.fn() } as unknown as WeatherService;
    return new PlannerService(new AiToolService(catalog, weather), prisma as never);
  }

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.aiProvider.upsert.mockResolvedValue({ id: 'provider-1' });
    prisma.aiModel.upsert.mockResolvedValue({ id: 'model-1' });
    prisma.aiPrompt.upsert.mockResolvedValue({ id: 'prompt-1' });
    prisma.aiRun.create.mockResolvedValue({ id: 'trace-row-1' });
  });

  it('writes a redacted ai_runs row for an authenticated actor', async () => {
    await planner().generate(request, ACTOR_ID);

    expect(prisma.aiRun.create).toHaveBeenCalledTimes(1);
    const data = prisma.aiRun.create.mock.calls[0][0].data;
    expect(data.userId).toBe(ACTOR_ID);
    expect(data.providerId).toBe('provider-1');
    expect(data.modelId).toBe('model-1');
    expect(data.promptId).toBe('prompt-1');
    expect(data.status).toBe('SUCCEEDED');
    expect(data.input.budgetBucket).toBe('STANDARD');
    expect(JSON.stringify(data.input)).not.toContain('1234567');
    expect(prisma.aiPrompt.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ where: { key_version: { key: 'planner.system', version: 1 } } })
    );
  });

  it('keeps traces in memory when no actor is available (ai_runs.user_id is required)', async () => {
    const service = planner();
    await service.generate(request);

    expect(prisma.aiRun.create).not.toHaveBeenCalled();
    expect(service.tracesList()).toHaveLength(1);
    await expect(service.tracesListPersisted()).resolves.toHaveLength(1);
  });

  it('lists persisted traces for the actor', async () => {
    prisma.aiRun.findMany.mockResolvedValue([
      {
        id: 'trace-1',
        status: 'SUCCEEDED',
        input: { destination: 'Đà Nẵng', budgetBucket: 'HIGH' },
        createdAt: new Date('2026-09-20T00:00:00.000Z'),
      },
    ]);

    const traces = await planner().tracesListPersisted(ACTOR_ID);

    expect(prisma.aiRun.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: ACTOR_ID } })
    );
    expect(traces).toEqual([
      {
        traceId: 'trace-1',
        status: 'SUCCEEDED',
        redactedRequest: { destination: 'Đà Nẵng', budgetBucket: 'HIGH' },
        createdAt: '2026-09-20T00:00:00.000Z',
      },
    ]);
  });

  it('never discards a valid plan when the trace write fails', async () => {
    prisma.aiRun.create.mockRejectedValue(new Error('database unavailable'));
    const result = await planner().generate(request, ACTOR_ID);
    expect(result.version).toBe(1);
    expect(result.days).toHaveLength(1);
  });
});

describe('PlannerService — weather, hours and reasons', () => {
  const rainy = {
    weather: jest.fn().mockResolvedValue({
      precipitationProbability: 85,
      temperatureC: 38,
      condition: 'rain',
      providerUsed: 'OPEN_METEO',
      freshness: 'FRESH',
      fetchedAt: new Date().toISOString(),
    }),
  };
  const make = () => new PlannerService(new AiToolService(new CatalogService(), rainy as never));

  it('attaches a per-day forecast and says what it did about rain and heat', async () => {
    const result = await make().generate(baseRequest());
    expect(result.days.every((day) => day.weather?.precipitationProbability === 85)).toBe(true);
    const text = result.warnings.join(' ');
    expect(text).toContain('khả năng mưa 85%');
    expect(text).toContain('nóng 38°C');
  });

  it('explains every non-empty day and each meal in plain words', async () => {
    const result = await make().generate(baseRequest());
    for (const day of result.days.filter((d) => d.items.length > 0)) {
      expect(day.rationale).toBeTruthy();
      for (const meal of day.items.filter((i) => i.type === 'RESTAURANT')) {
        expect(meal.rationale).toContain('đúng khung giờ ăn');
      }
    }
  });

  it('never claims open/closed without provider hours', async () => {
    const result = await make().generate(baseRequest());
    for (const item of result.days.flatMap((d) => d.items)) {
      expect(item.openStatus === 'UNKNOWN' || item.hours !== undefined).toBe(true);
    }
  });
});
