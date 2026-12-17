import { isMealPlace, pickSights } from './planner-candidates';

describe('planner candidates', () => {
  it('drops sellers and play centres, ranks by review weight and keeps one Ba Na entry', () => {
    const picked = pickSights([
      { name: 'Vé Bà Nà Hills', rating: { avg: 5, count: 900 } },
      { name: 'HD Game', rating: { avg: 5, count: 900 } },
      { name: 'Quán nhỏ', rating: { avg: 5, count: 3 } },
      { name: 'Sun World Bà Nà Hills', rating: { avg: 4.5, count: 70000 } },
      { name: 'Ba Na Hills', rating: { avg: 4.4, count: 500 } },
    ]);
    expect(picked.map((p) => p.name)).toEqual(['Sun World Bà Nà Hills', 'Quán nhỏ']);
  });

  it('keeps the personalised order when the traveller has a profile', () => {
    const ranked = [
      { name: 'Bảo tàng Chăm', rating: { avg: 4.4, count: 100 } },
      { name: 'Vé Bà Nà Hills', rating: { avg: 5, count: 900 } },
      { name: 'Cầu Rồng', rating: { avg: 4.6, count: 60000 } },
    ];
    expect(pickSights(ranked, true).map((p) => p.name)).toEqual(['Bảo tàng Chăm', 'Cầu Rồng']);
    expect(pickSights(ranked).map((p) => p.name)).toEqual(['Cầu Rồng', 'Bảo tàng Chăm']);
  });

  it('does not schedule bars or coffee shops as a meal', () => {
    expect(isMealPlace('Bar Đồ Yêu - Authentic Vietnamese Cocktail')).toBe(false);
    expect(isMealPlace('Trình cà phê')).toBe(false);
    expect(isMealPlace('Mộc quán Seafood Đà Nẵng')).toBe(true);
    expect(isMealPlace('Quán Bánh Bèo Nậm Lọc Huế Xưa')).toBe(true);
  });
});
