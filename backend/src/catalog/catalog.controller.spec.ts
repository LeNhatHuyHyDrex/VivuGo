import { BadRequestException } from '@nestjs/common';
import { CatalogController } from './catalog.controller';
import { CatalogService } from './catalog.service';

describe('CatalogController pagination', () => {
  const listPersisted = jest.fn().mockResolvedValue({ data: [], meta: {} });
  const controller = new CatalogController({ listPersisted } as unknown as CatalogService);

  beforeEach(() => listPersisted.mockClear());

  it('passes a valid offset through to the service', async () => {
    await controller.list(undefined, undefined, undefined, undefined, undefined, '10', '20');
    expect(listPersisted).toHaveBeenCalledWith(expect.objectContaining({ limit: 10, offset: 20 }));
  });

  it.each(['-1', '1.5', 'abc', ''])('rejects offset %p with INVALID_FILTER', (bad) => {
    try {
      controller.list(undefined, undefined, undefined, undefined, undefined, undefined, bad);
      throw new Error('expected throw');
    } catch (error) {
      expect(error).toBeInstanceOf(BadRequestException);
      expect((error as BadRequestException).getResponse()).toEqual(
        expect.objectContaining({ code: 'INVALID_FILTER' })
      );
    }
  });
});
