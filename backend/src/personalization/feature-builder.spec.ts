import { computeFeatures, probability } from './feature-builder';
import * as fs from 'fs';
import * as path from 'path';
const fixtures = JSON.parse(fs.readFileSync(path.join(__dirname, 'models/parity-fixtures.json'), 'utf8'));
const model = JSON.parse(fs.readFileSync(path.join(__dirname, 'models/ranker-v1.json'), 'utf8'));
describe('Python ranker parity', () => {
  it.each(fixtures.cases)('$case_id', (fixture: any) => {
    const i = fixture.inputs;
    const vector = computeFeatures(i.history, i.declared_styles, i.item, i.neighbours, i.prior_c, i.prior_m);
    expect(vector).toHaveLength(fixture.feature_vector.length);
    vector.forEach((value, n) => expect(Math.abs(value - fixture.feature_vector[n])).toBeLessThan(1e-6));
    expect(Math.abs(probability(vector, model.scaler, model.coef, model.intercept) - fixture.probability)).toBeLessThan(1e-6);
  });
});

describe('declared styles for a user with little history', () => {
  const item = (group: string) => ({ key: 'x', group, city: 'Hue', rating: 4.5, reviews_count: 500 });
  const score = (styles: string[], group: string) => probability(
    computeFeatures([], styles, item(group), {}, model.item_stats_prior.C), model.scaler, model.coef, model.intercept);
  // Training never saw a declared style, so declarations must not reach the u_* features.
  it('keeps the u_* features on history only', () => {
    const base = computeFeatures([], [], item('food'), {}, 4.7);
    const declared = computeFeatures([], ['CULTURE'], item('food'), {}, 4.7);
    expect(declared.slice(0, 11)).toEqual(base.slice(0, 11));
  });
  it('raises matching places and lowers the others instead of saturating everything', () => {
    expect(score(['CULTURE'], 'culture')).toBeGreaterThan(score([], 'culture'));
    expect(score(['CULTURE'], 'food')).toBeLessThan(score([], 'food'));
    expect(score(['CULTURE'], 'food')).toBeLessThan(0.2);
  });
});
