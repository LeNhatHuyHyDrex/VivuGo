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
