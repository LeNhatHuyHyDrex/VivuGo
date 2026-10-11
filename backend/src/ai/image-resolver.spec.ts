import { distinctiveTokens } from './image-resolver';

describe('image-resolver', () => {
  it('keeps only distinctive words so a generic title never matches a random photo', () => {
    expect(distinctiveTokens('Nhà hàng Biển Xanh')).toEqual(['bien', 'xanh']);
    expect(distinctiveTokens('The Restaurant Da Nang')).toEqual([]);
    expect(distinctiveTokens('Gypsy Rooftop Restaurant & Bar')).toEqual(['gypsy', 'rooftop']);
  });
});
