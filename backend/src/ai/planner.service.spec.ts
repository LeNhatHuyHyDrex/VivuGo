import { CatalogService } from '../catalog/catalog.service';
import { WeatherService } from '../location/weather.service';
import { AiToolService } from './ai-tool.service';
import { PlannerService } from './planner.service';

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

    await persistedPlanner.generate({
      destination: 'Đà Nẵng',
      startDate: '2099-10-01',
      endDate: '2099-10-02',
      travelers: 1,
      budgetMinor: 0,
      currency: 'VND',
      preferences: [],
      transport: 'WALK',
    });

    expect(persisted).toHaveBeenCalledWith({ city: 'Đà Nẵng', limit: 20 });
  });
  it('returns typed grounded planner output', async () => {
    const result = await planner.generate({
      destination: 'Đà Nẵng',
      startDate: '2099-10-01',
      endDate: '2099-10-03',
      travelers: 2,
      budgetMinor: 5000000,
      currency: 'VND',
      preferences: ['nature'],
      transport: 'MOTORBIKE',
    });
    expect(result.version).toBe(1);
    expect(result.days).toHaveLength(2);
    expect(result.days[0].items[0].source.source).toBeDefined();
  });
  it('keeps selected Explore entities as the only grounded candidates', async () => {
    const catalog = new CatalogService();
    const weather = { weather: jest.fn() } as unknown as WeatherService;
    const selectedPlanner = new PlannerService(new AiToolService(catalog, weather));
    const all = await catalog.listPersisted({ city: 'Đà Nẵng', limit: 20 });
    const selected = all.data.find((item) => item.type === 'PLACE');
    expect(selected).toBeDefined();

    const result = await selectedPlanner.generate({
      destination: 'Đà Nẵng',
      startDate: '2099-10-01',
      endDate: '2099-10-03',
      travelers: 2,
      budgetMinor: 5000000,
      currency: 'VND',
      preferences: ['nature'],
      transport: 'MOTORBIKE',
      entityIds: [selected!.id],
    });

    expect(result.days.flatMap((day) => day.items).every((item) => item.entityId === selected!.id)).toBe(true);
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
