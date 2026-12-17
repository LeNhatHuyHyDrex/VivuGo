import { CatalogItem } from '../catalog/catalog.types';
import { mixPopular } from './featured-popular';

const item = (name: string, avg: number | null, count: number | null, description = '') =>
  ({ name, rating: { avg, count }, description, media: [{ url: 'x' }] }) as unknown as CatalogItem;

describe('mixPopular', () => {
  it('alternates sights, stays and restaurants, best known first, and skips ticket sellers', () => {
    const out = mixPopular(
      {
        PLACE: [item('Ít người biết', 5, 3), item('Bà Nà Hills', 4.5, 40000), item('Vé Bà Nà', 5, 90000)],
        ACCOMMODATION: [item('Khách sạn A', null, null, 'Đẹp. 4.6/5 từ 1.200 đánh giá trên Google Maps.')],
        RESTAURANT: [item('Quán mới', null, null), item('Quán quen', 4.4, 9000)],
      },
      4
    );
    expect(out.map((i) => i.name)).toEqual(['Bà Nà Hills', 'Khách sạn A', 'Quán quen', 'Ít người biết']);
  });
});
