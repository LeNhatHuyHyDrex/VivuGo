import { CatalogService } from '../catalog/catalog.service';
import { CatalogController } from '../catalog/catalog.controller';
import { PersonalizationService } from './personalization.service';
import { PersonalizationController } from './personalization.controller';
import { PersonalizationProfileService } from './profile.service';
import { RankerService } from './ranker.service';
import { reasons } from './reasons';
import { mapGroup } from './group-map';
import { PlannerService } from '../ai/planner.service';
import { AiToolService } from '../ai/ai-tool.service';
import { WeatherService } from '../location/weather.service';

const items = new CatalogService().list({limit: 50}).data;
const model = new RankerService();
const profile = { get: jest.fn().mockResolvedValue({history: [], styles: []}) };
const control = { isFeatureEnabled: jest.fn().mockResolvedValue(true) };
const weather = { weather: jest.fn() };
const service = () => new PersonalizationService(model, profile as never, control as never, weather as never);
beforeEach(() => { jest.clearAllMocks(); control.isFeatureEnabled.mockResolvedValue(true); profile.get.mockResolvedValue({history: [], styles: []}); });

describe('personalization serving', () => {
  it('maps imported group tags and Google categories', () => {
    expect(mapGroup(['ATTRACTION'])).toBe('attraction');
    expect(mapGroup(['Công viên giải trí'])).toBe('attraction');
    expect(mapGroup(['coffee shop'])).toBe('cafe');
  });
  it('ranks cold guests and returns finite probabilities', async () => {
    const scored = await service().scoreItems(null, items);
    expect(scored).toHaveLength(items.length);
    expect(scored.every(x => (x.personalization.score ?? -1) >= 0 && (x.personalization.score ?? 2) <= 1 && x.personalization.modelVersion === model.model.model_version)).toBe(true);
    expect(scored[0].personalization.score).toBeGreaterThanOrEqual(scored[1].personalization.score!);
  });
  it('preserves catalog order when disabled without loading a profile', async () => {
    control.isFeatureEnabled.mockResolvedValue(false);
    const scored = await service().scoreItems('u', items);
    expect(scored.map(x => x.id)).toEqual(items.map(x => x.id));
    expect(scored.every(x => x.personalization.modelVersion === null)).toBe(true);
    expect(profile.get).not.toHaveBeenCalled();
  });
  it('deduplicates nearby names and prefers owned or bookable places, then reviews', async () => {
    const base = items[0];
    const make = (id: string, name: string, lat: number | null, city: string, owned: boolean, bookable: boolean, count: number) => ({
      ...base, id, name, location: { ...base.location, lat, lng: lat === null ? null : 108.33, city },
      provenance: { ...base.provenance, ownership: owned ? 'VIVUGO_OWNED' as const : 'EXTERNAL_DISCOVERY' as const },
      bookability: bookable ? 'VIVUGO_BOOKABLE' as const : 'DISCOVERY_ONLY' as const,
      rating: { ...base.rating, count },
    });
    const candidates = [make('google', 'Ph\u1ed1 C\u1ed5 H\u1ed9i An!', 15.88, 'H\u1ed9i An', false, false, 900),
      make('owned', 'Ph\u1ed1 c\u1ed5 H\u1ed9i An', 15.881, 'Hoi An', true, false, 1),
      make('far', 'Ph\u1ed1 c\u1ed5 H\u1ed9i An', 16, 'Hoi An', false, false, 10),
      make('missing-low', 'Cafe A', null, '\u0110\u00e0 N\u1eb5ng', false, false, 2),
      make('missing-high', 'Caf\u00e9 A', null, 'Da Nang', false, false, 9),
      make('bookable', 'CAFE A', null, 'Da Nang', false, true, 1),
      make('other-city', 'Cafe A', null, 'Hue', false, false, 20)];
    const result = await service().scoreItems(null, candidates);
    expect(result.map(x => x.id).sort()).toEqual(['bookable', 'far', 'other-city', 'owned']);
  });
  it('does not invent reasons or exceed three', () => {
    const vector = model.score([], [], {group: 'beach', key: 'x'}).vector;
    expect(reasons(model.model, vector, 'beach', [], {})).toEqual([]);
    expect(reasons(model.model, vector, 'beach', [{group:'beach'}], {hasStyle:true, reviewsKnown:true, rainIndoor:true, isOpen:true}).length).toBeLessThanOrEqual(3);
  });
  it.each([null, 'user-id'])('returns recommendations for actor %s', async userId => {
    const catalog = { listAllPersisted: jest.fn().mockResolvedValue({data: items}) };
    const svc = service();
    const controller = new PersonalizationController(catalog as never, svc, model, {} as never);
    const result = await controller.recommendations({user: userId ? {id:userId} : undefined, requestId: 'req-1'} as never, undefined, undefined, '2');
    expect(result.data).toHaveLength(2);
    expect(result.meta).toMatchObject({modelVersion: model.model.model_version, personalized: false, requestId: 'req-1'});
    expect(profile.get).toHaveBeenCalledWith(userId);
  });
  it('ranks all filtered candidates before catalog pagination', async () => {
    const listAllPersisted = jest.fn().mockResolvedValue({data: items, meta:{generatedAt:'now'}});
    const rank = jest.fn().mockResolvedValue([...items].reverse());
    const controller = new CatalogController({listAllPersisted} as never, {scoreItems: rank} as never);
    const result = await controller.list(undefined, undefined, undefined, undefined, undefined, '1', '1', 'for_you');
    expect(rank.mock.calls[0][1]).toHaveLength(items.length);
    expect(result.data[0].id).toBe([...items].reverse()[1].id);
    expect(result.meta).toMatchObject({total: items.length, offset:1, limit:1, hasMore:true});
  });
  it('passes grounded candidates and actor to the planner ranker', async () => {
    const rank = jest.fn().mockImplementation(async (_user, pool) => pool);
    const planner = new PlannerService(new AiToolService(new CatalogService(), {weather: jest.fn().mockRejectedValue(new Error('off'))} as unknown as WeatherService), undefined, undefined, {scoreItems:rank} as never);
    await planner.generate({destination:'Da Nang',startDate:'2099-10-01',endDate:'2099-10-02',travelers:1,budgetMinor:0,currency:'VND',preferences:[],transport:'WALK'}, 'actor');
    expect(rank).toHaveBeenCalledWith('actor', expect.any(Array), expect.objectContaining({city:'Da Nang'}));
  });
});

describe('profile history', () => {
  it('deduplicates positive events, favorites, trips and positive reviews and caches them', async () => {
    const prisma = {
      userInteraction:{findMany:jest.fn().mockResolvedValue([{entityType:'PLACE', entityId:items[0].id}])},
      favorite:{findMany:jest.fn().mockResolvedValue([{entityType:'PLACE', entityId:items[0].id}])},
      tripItem:{findMany:jest.fn().mockResolvedValue([{placeId:items[0].id,restaurantId:null,accommodationId:null}])},
      review:{findMany:jest.fn().mockResolvedValue([])}, userPreference:{findUnique:jest.fn().mockResolvedValue({travelStyles:['BEACH']})},
    };
    const catalog = {resolvePersisted:jest.fn().mockResolvedValue([items[0]])};
    const profiles = new PersonalizationProfileService(prisma as never, catalog as never);
    const result = await profiles.get('user');
    expect(result.history).toHaveLength(1);
    expect(result.styles).toEqual(['BEACH']);
    await profiles.get('user');
    expect(prisma.userInteraction.findMany).toHaveBeenCalledTimes(1);
    expect(prisma.userInteraction.findMany.mock.calls[0][0].where.event.in).not.toContain('view_detail');
    expect(catalog.resolvePersisted).toHaveBeenCalledWith([{type:'PLACE',id:items[0].id}]);
  });
});

describe('additional serving integrations', () => {
  it('ranks replacement candidates for the authenticated actor before applying the limit', async () => {
    const reversed = jest.fn().mockImplementation(async (_user, pool) => [...pool].reverse());
    const catalog = { listPersisted: jest.fn().mockResolvedValue({data: items.filter(x => x.type === 'PLACE')}) };
    const tools = new AiToolService(catalog as never, {} as never, {scoreItems:reversed} as never);
    await tools.execute('plan.suggest_replacements', {entityId:'excluded',type:'PLACE',limit:1}, 'signed-in');
    expect(reversed).toHaveBeenCalledWith('signed-in', expect.any(Array), expect.any(Object));
  });
  it('exposes model metadata and interaction statistics to the protected controller', async () => {
    const stats = jest.fn().mockResolvedValue({total:12});
    const controller = new PersonalizationController({} as never, service(), model, {stats} as never);
    const result = await controller.modelCard();
    expect(result.data).toMatchObject({version:model.model.model_version, enabled:true, interaction_stats:{total:12}});
    expect(result.data.feature_order).toHaveLength(model.model.coef.length);
  });
  it('does not fabricate scores when the ranker is disabled', async () => {
    control.isFeatureEnabled.mockResolvedValue(false);
    const result = await service().scoreItems(null, items);
    expect(result[0].personalization).toEqual({score:null,matchPercent:null,reasons:[],modelVersion:null});
  });
});
