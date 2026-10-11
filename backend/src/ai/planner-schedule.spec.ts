import {
  assignDays,
  distanceMeters,
  orderByProximity,
  pickLodging,
  scheduleDay,
  toMinutes,
  travelMinutes,
  type SchedulableItem,
} from './planner-schedule';

// Central Da Nang stops, ~ a few km apart.
const LODGING = { lat: 16.0544, lng: 108.2478 };
const place = (name: string, lat: number, lng: number): SchedulableItem<string> => ({
  entity: name,
  kind: 'PLACE',
  point: { lat, lng },
});
const meal = (name: string, lat: number, lng: number): SchedulableItem<string> => ({
  entity: name,
  kind: 'RESTAURANT',
  point: { lat, lng },
});

describe('planner-schedule', () => {
  it('measures real distances and refuses Null Island / missing coordinates', () => {
    expect(distanceMeters(LODGING, { lat: 16.0678, lng: 108.2208 })).toBeGreaterThan(2000);
    expect(distanceMeters(LODGING, { lat: 0, lng: 0 })).toBeNull();
    expect(distanceMeters(LODGING, { lat: null, lng: 108 })).toBeNull();
  });

  it('turns distance into plausible travel minutes', () => {
    expect(travelMinutes(500, 'WALK')).toBeLessThan(15);
    expect(travelMinutes(8000, 'MOTORBIKE')).toBeGreaterThanOrEqual(20);
    // Unknown coordinates fall back to a neutral estimate instead of 0.
    expect(travelMinutes(null, 'CAR')).toBe(20);
  });

  it('orders stops nearest-first from the lodging', () => {
    const far = place('far', 16.2, 108.3);
    const near = place('near', 16.056, 108.25);
    expect(orderByProximity([far, near], LODGING).map((i) => i.entity)).toEqual(['near', 'far']);
  });

  it('builds morning -> lunch -> afternoon -> dinner with meals in meal windows and a return leg', () => {
    const day = scheduleDay({
      places: [place('A', 16.056, 108.25), place('B', 16.07, 108.23), place('C', 16.06, 108.24)],
      lunch: meal('lunch', 16.057, 108.246),
      dinner: meal('dinner', 16.06, 108.245),
      lodging: LODGING,
      transport: 'MOTORBIKE',
      isFirstDay: false,
    });
    const kinds = day.entries.map((e) => e.kind);
    expect(kinds.indexOf('RESTAURANT')).toBeGreaterThan(0);
    expect(kinds.filter((k) => k === 'RESTAURANT')).toHaveLength(2);
    const lunch = day.entries.find((e) => e.entity === 'lunch')!;
    const dinner = day.entries.find((e) => e.entity === 'dinner')!;
    expect(toMinutes(lunch.startTime)).toBeGreaterThanOrEqual(11 * 60 + 30);
    expect(toMinutes(dinner.startTime)).toBeGreaterThanOrEqual(18 * 60);
    // Strictly sequential: nothing overlaps.
    for (let i = 1; i < day.entries.length; i++) {
      expect(toMinutes(day.entries[i].startTime)).toBeGreaterThanOrEqual(toMinutes(day.entries[i - 1].endTime));
    }
    expect(day.entries[0].travelMinutesFromPrevious).toBeGreaterThan(0);
    expect(day.returnToLodging?.minutes).toBeGreaterThan(0);
  });

  it('starts the arrival day later than the following days', () => {
    const input = { places: [place('A', 16.056, 108.25)], lodging: LODGING, transport: 'MOTORBIKE' as const };
    const first = scheduleDay({ ...input, isFirstDay: true });
    const other = scheduleDay({ ...input, isFirstDay: false });
    expect(toMinutes(first.entries[0].startTime)).toBeGreaterThan(toMinutes(other.entries[0].startTime));
  });

  it('never uses a sight twice and prefers tight day clusters', () => {
    const pool = [
      { ...place('N1', 16.07, 108.24), rating: 4.5 },
      { ...place('N2', 16.071, 108.241), rating: 4.4 },
      { ...place('S1', 15.88, 108.33), rating: 4.9 },
      { ...place('S2', 15.881, 108.331), rating: 4.3 },
    ];
    const assigned = assignDays({ places: pool, restaurants: [], days: 2, lodging: LODGING });
    const all = assigned.flatMap((d) => d.places.map((p) => p.entity));
    expect(new Set(all).size).toBe(all.length);
    // The best rated sight seeds a day and pulls its immediate neighbour with it.
    const dayWithS1 = assigned.find((d) => d.places.some((p) => p.entity === 'S1'))!;
    expect(dayWithS1.places.some((p) => p.entity === 'S2')).toBe(true);
  });

  it('honours a valid LLM proposal and fills the rest greedily', () => {
    const pool = ['A', 'B', 'C', 'D', 'E'].map((name, i) => ({
      ...place(name, 16.05 + i * 0.001, 108.24),
      rating: 4,
    }));
    const assigned = assignDays({
      places: pool,
      restaurants: [],
      days: 2,
      lodging: LODGING,
      proposed: [{ places: [4, 99, 4], restaurants: [] }, undefined],
    });
    expect(assigned[0].places[0].entity).toBe('E');
    // out-of-range and duplicate references were dropped, never thrown
    expect(assigned[0].places.filter((p) => p.entity === 'E')).toHaveLength(1);
  });

  describe('pickLodging', () => {
    const stays = [
      { entity: 'luxury', perNightMinor: 3_000_000, rating: 4.9, isPartner: false },
      { entity: 'mid', perNightMinor: 700_000, rating: 4.4, isPartner: false },
      { entity: 'cheap', perNightMinor: 300_000, rating: 4.0, isPartner: true },
    ];
    it('keeps the stay within ~40% of the budget, partners first then best rated', () => {
      const { choice, overBudget } = pickLodging(stays, 2, 1, 5_000_000);
      expect(choice?.entity).toBe('cheap');
      expect(pickLodging(stays.filter((s) => !s.isPartner), 2, 1, 5_000_000).choice?.entity).toBe('mid');
      expect(overBudget).toBe(false);
    });
    it('falls back to the cheapest stay and flags it when nothing fits', () => {
      const { choice, overBudget } = pickLodging(stays, 3, 1, 1_000_000);
      expect(choice?.entity).toBe('cheap');
      expect(overBudget).toBe(true);
    });
    it('needs no lodging for a day trip', () => {
      expect(pickLodging(stays, 0, 1, 5_000_000).choice).toBeNull();
    });
    it('keeps an unpriced stay unpriced instead of inventing a number', () => {
      const { choice } = pickLodging([{ entity: 'x', perNightMinor: null, rating: 4, isPartner: false }], 2, 1, 5_000_000);
      expect(choice?.perNightMinor).toBeNull();
    });
  });
});
