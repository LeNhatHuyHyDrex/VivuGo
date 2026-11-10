import { Injectable } from '@nestjs/common';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { computeFeatures, FeatureItem, HistoryItem, Neighbours, probability, Scaler } from './feature-builder';

export interface RankerModel {
  model_version: string; trained_at: string; feature_order: string[]; coef: number[]; intercept: number;
  scaler: Scaler; item_stats_prior: { C: number; m: number };
  context_rules: { closed: number; rain_outdoor: number; far_km: number; far: number };
  metrics_summary: unknown; data_summary: unknown;
}
@Injectable()
export class RankerService {
  readonly model: RankerModel;
  readonly neighbours: Neighbours;
  constructor() {
    const read = (name: string) => JSON.parse(readFileSync(join(__dirname, 'models', name), 'utf8'));
    this.model = read('ranker-v1.json');
    this.neighbours = read('item-neighbors-v1.json');
  }
  score(history: HistoryItem[], styles: string[], item: FeatureItem) {
    const { C, m } = this.model.item_stats_prior;
    const vector = computeFeatures(history, styles, item, this.neighbours, C, m);
    return { vector, score: probability(vector, this.model.scaler, this.model.coef, this.model.intercept) };
  }
}
