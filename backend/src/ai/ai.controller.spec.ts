import { CatalogService } from '../catalog/catalog.service';
import { LocationService } from '../location/location.service';
import { AiToolService } from './ai-tool.service';
import { AiController } from './ai.controller';
import { PlannerService } from './planner.service';

describe('AiController', () => {
  it('accepts contract snake_case planner dates and budget', async () => {
    const catalog = new CatalogService();
    const location = new LocationService(catalog, { enabled: false } as never);
    const controller = new AiController(new AiToolService(catalog, location), new PlannerService(new AiToolService(catalog, location)));
    const response = await controller.generate({ destination: catalog.list({}).data[0].location.city, start_date: '2099-10-01', end_date: '2099-10-03', travelers: 2, budget_minor: 5000000, preferences: [], transport: 'CAR', currency: 'VND' });

    expect(response.data.request.startDate).toBe('2099-10-01');
    expect(response.data.request.budgetMinor).toBe(5000000);
  });
});
