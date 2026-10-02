import { CatalogService } from '../catalog/catalog.service';
import { LocationService } from '../location/location.service';
import { AiToolService } from './ai-tool.service';
import { PlannerService } from './planner.service';

describe('AI tool facade and planner', () => {
  let planner: PlannerService;
  beforeEach(() => { const catalog = new CatalogService(); const location = new LocationService(catalog, { enabled: false } as never); planner = new PlannerService(new AiToolService(catalog, location)); });
  it('returns typed grounded planner output', async () => { const result = await planner.generate({ destination: 'Đà Nẵng', startDate: '2099-10-01', endDate: '2099-10-03', travelers: 2, budgetMinor: 5000000, currency: 'VND', preferences: ['nature'], transport: 'MOTORBIKE' }); expect(result.version).toBe(1); expect(result.days).toHaveLength(2); expect(result.days[0].items[0].source.source).toBeDefined(); });
  it('rejects invalid dates and traveler constraints', async () => { await expect(planner.generate({ destination: 'Đà Nẵng', startDate: '2099-10-03', endDate: '2099-10-01', travelers: 2, budgetMinor: 1, currency: 'VND', preferences: [], transport: 'CAR' })).rejects.toThrow('dates'); await expect(planner.generate({ destination: 'Đà Nẵng', startDate: '2099-10-01', endDate: '2099-10-02', travelers: 0, budgetMinor: 1, currency: 'VND', preferences: [], transport: 'CAR' })).rejects.toThrow('Travelers'); });
  it('rejects impossible calendar dates', async () => { await expect(planner.generate({ destination: 'Da Nang', startDate: '2099-02-29', endDate: '2099-03-02', travelers: 2, budgetMinor: 1, currency: 'VND', preferences: [], transport: 'CAR' })).rejects.toThrow('dates'); });
  it('records redacted trace without raw budget amount', async () => { await planner.generate({ destination: 'Đà Nẵng', startDate: '2099-10-01', endDate: '2099-10-02', travelers: 2, budgetMinor: 1234567, currency: 'VND', preferences: [], transport: 'WALK' }); const trace = planner.tracesList()[0] as Record<string, unknown>; expect(JSON.stringify(trace)).not.toContain('1234567'); expect(JSON.stringify(trace)).toContain('budgetBucket'); });
});
