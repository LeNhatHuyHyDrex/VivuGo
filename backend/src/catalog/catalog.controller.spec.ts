import { CatalogController } from './catalog.controller';
import { CatalogService } from './catalog.service';

describe('CatalogController', () => {
  it('exposes contract discovery aliases with catalog list shape', () => {
    const controller = new CatalogController(new CatalogService());
    const response = controller.accommodations(undefined, 'true', 20);

    expect(response.data[0]).toEqual(expect.objectContaining({ type: 'ACCOMMODATION', bookability: 'VIVUGO_BOOKABLE' }));
    expect(response.meta.limit).toBe(20);
  });
});
