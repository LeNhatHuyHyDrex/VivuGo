import { contextMultiplier } from './context';
describe('context multiplier', () => {
  const rules = { closed: 0.5, rain_outdoor: 0.8, far_km: 25, far: 0.85 };
  it('leaves unknown conditions unpenalized', () => expect(contextMultiplier({}, rules)).toBe(1));
  it('combines independently known conditions', () => expect(contextMultiplier({ isOpen: false, weather: 'rain', group: 'beach', distanceKm: 26 }, rules)).toBeCloseTo(0.34));
  it('does not penalize rain indoors or distance at the threshold', () => expect(contextMultiplier({ weather: 'rain', group: 'cafe', distanceKm: 25 }, rules)).toBe(1));
});
