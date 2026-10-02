import { BadRequestException, Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { AiToolService } from './ai-tool.service';
import { ItineraryPlan, PlannerRequest, ToolResult } from './ai.types';

@Injectable()
export class PlannerService {
  private readonly traces = new Map<string, { status: 'SUCCEEDED' | 'FAILED'; redactedRequest: Omit<PlannerRequest, 'budgetMinor'> & { budgetBucket: string }; createdAt: string }>();
  constructor(private readonly tools: AiToolService) {}

  async generate(request: PlannerRequest): Promise<ItineraryPlan> {
    this.validateRequest(request);
    const traceId = randomUUID();
    const catalog = await this.tools.execute<any[]>('catalog.search', { city: request.destination, limit: 20 });
    const candidates = catalog.data.filter((item: any) => item.type !== 'ACCOMMODATION').slice(0, 4);
    if (candidates.length === 0) throw new BadRequestException('No grounded catalog candidates were found.');
    const dates = this.dateRange(request.startDate, request.endDate);
    const days = dates.map((date, index) => ({ date, items: candidates.slice(index % candidates.length, index % candidates.length + 1).map((item: any) => ({ entityId: item.id, title: item.name, type: item.type, date, startTime: '09:00', endTime: '11:00', estimatedCostMinor: 0, source: { source: item.provenance.source.kind, freshness: item.provenance.source.freshness, fetchedAt: item.provenance.source.fetchedAt, providerRef: item.provenance.source.providerRef } })) }));
    const plan: ItineraryPlan = { version: 1, request, days, totalEstimatedCostMinor: 0, warnings: catalog.provenance.freshness === 'STALE' ? ['Một số dữ liệu địa điểm đã cũ; hãy kiểm tra trước khi đi.'] : [], generatedAt: new Date().toISOString() };
    this.traces.set(traceId, { status: 'SUCCEEDED', redactedRequest: { destination: request.destination, startDate: request.startDate, endDate: request.endDate, travelers: request.travelers, currency: request.currency, preferences: request.preferences, transport: request.transport, budgetBucket: request.budgetMinor > 5_000_000 ? 'HIGH' : 'STANDARD' }, createdAt: plan.generatedAt });
    return plan;
  }

  tracesList(): readonly unknown[] { return [...this.traces.entries()].map(([traceId, trace]) => ({ traceId, ...trace })); }
  private validateRequest(request: PlannerRequest): void { const validDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value; if (!request.destination?.trim() || !validDate(request.startDate) || !validDate(request.endDate) || request.endDate <= request.startDate) throw new BadRequestException('Planner dates and destination are invalid.'); if (!Number.isInteger(request.travelers) || request.travelers < 1 || request.travelers > 20) throw new BadRequestException('Travelers must be between 1 and 20.'); if (!Number.isInteger(request.budgetMinor) || request.budgetMinor < 0) throw new BadRequestException('Budget must be a non-negative integer.'); }
  private dateRange(start: string, end: string): string[] { const dates: string[] = []; const cursor = new Date(`${start}T00:00:00Z`); const finish = new Date(`${end}T00:00:00Z`); while (cursor < finish && dates.length < 14) { dates.push(cursor.toISOString().slice(0, 10)); cursor.setUTCDate(cursor.getUTCDate() + 1); } return dates; }
}
