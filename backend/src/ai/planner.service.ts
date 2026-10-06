import { BadRequestException, Injectable, Logger, Optional } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../database/prisma.service';
import { AiToolService } from './ai-tool.service';
import { ItineraryPlan, PlannerRequest, ToolResult } from './ai.types';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Bounded in-memory fallback window (used when no authenticated actor is available). */
const MAX_TRACES = 50;
/**
 * `ai_runs` requires provider/model/prompt rows. The local planner runs against the
 * grounded mock pair, so traces are attributed to that pair instead of inventing a
 * provider. `ai_prompts.created_by` is a NOT NULL user FK, so a trace can only be
 * written for an authenticated actor.
 */
const TRACE_PROVIDER_KEY = 'MOCK';
const TRACE_MODEL_KEY = 'mock-grounded-v1';
const TRACE_PROMPT_KEY = 'planner.system';
const TRACE_PROMPT_VERSION = 1;

type PlannerTrace = {
  status: 'SUCCEEDED' | 'FAILED';
  redactedRequest: Omit<PlannerRequest, 'budgetMinor'> & { budgetBucket: string };
  createdAt: string;
};

type TraceRefs = { providerId: string; modelId: string; promptId: string };

@Injectable()
export class PlannerService {
  private readonly logger = new Logger(PlannerService.name);
  private readonly traces = new Map<string, PlannerTrace>();
  private traceRefs?: TraceRefs;

  constructor(
    private readonly tools: AiToolService,
    @Optional() private readonly prisma?: PrismaService
  ) {}

  async generate(request: PlannerRequest, actorId?: string): Promise<ItineraryPlan> {
    this.validateRequest(request);
    const startedAt = Date.now();
    const traceId = randomUUID();
    const catalog = await this.tools.execute<any[]>('catalog.search', {
      city: request.destination,
      limit: 20,
    });
    const requestedIds = new Set(request.entityIds ?? []);
    const grounded = requestedIds.size > 0
      ? catalog.data.filter((item: any) => requestedIds.has(String(item.id)))
      : catalog.data;
    const candidates = grounded
      .filter((item: any) => item.type !== 'ACCOMMODATION')
      .slice(0, 4);
    if (requestedIds.size > 0 && candidates.length === 0)
      throw new BadRequestException('Selected catalog items were not found for this destination.');
    if (candidates.length === 0)
      throw new BadRequestException('No grounded catalog candidates were found.');
    const dates = this.dateRange(request.startDate, request.endDate);
    const warnings: string[] = [];
    try {
      const first = candidates[0];
      const weather = await this.tools.execute<any>('weather.get', {
        lat: first.location.lat,
        lng: first.location.lng,
        date: request.startDate,
      });
      if (weather.data.precipitationProbability >= 60) {
        warnings.push('Dự báo có khả năng mưa cao; hãy ưu tiên hoạt động có phương án trong nhà.');
      }
      if (weather.data.temperatureC >= 35) {
        warnings.push('Nhiệt độ dự báo cao; nên tránh hoạt động ngoài trời vào giữa trưa.');
      }
    } catch {
      warnings.push('Thông tin thời tiết tạm thời chưa khả dụng; hãy kiểm tra lại trước khi đi.');
    }
    if (catalog.provenance.freshness === 'STALE')
      warnings.push('Một số dữ liệu địa điểm đã cũ; hãy kiểm tra trước khi đi.');
    const days = dates.map((date, index) => ({
      date,
      items: candidates
        .slice(index % candidates.length, (index % candidates.length) + 1)
        .map((item: any) => ({
          entityId: item.id,
          title: item.name,
          type: item.type,
          date,
          startTime: '09:00',
          endTime: '11:00',
          estimatedCostMinor: 0,
          source: {
            source: item.provenance.source.kind,
            freshness: item.provenance.source.freshness,
            fetchedAt: item.provenance.source.fetchedAt,
            providerRef: item.provenance.source.providerRef,
          },
        })),
    }));
    const plan: ItineraryPlan = {
      version: 1,
      request,
      days,
      totalEstimatedCostMinor: 0,
      warnings,
      generatedAt: new Date().toISOString(),
    };
    const redactedRequest = {
      destination: request.destination,
      startDate: request.startDate,
      endDate: request.endDate,
      travelers: request.travelers,
      currency: request.currency,
      preferences: request.preferences,
      transport: request.transport,
      budgetBucket: request.budgetMinor > 5_000_000 ? 'HIGH' : 'STANDARD',
    };
    this.recordTrace(traceId, {
      status: 'SUCCEEDED',
      redactedRequest,
      createdAt: plan.generatedAt,
    });
    await this.persistTrace(traceId, 'SUCCEEDED', redactedRequest, plan, Date.now() - startedAt, actorId);
    return plan;
  }

  tracesList(): readonly unknown[] {
    return [...this.traces.entries()].map(([traceId, trace]) => ({ traceId, ...trace }));
  }

  /**
   * Persisted trace listing. Without an authenticated actor the planner cannot write
   * `ai_runs` (NOT NULL `user_id`), so the bounded in-memory window is returned.
   */
  async tracesListPersisted(actorId?: string): Promise<readonly unknown[]> {
    if (!this.prisma || !actorId || !UUID_PATTERN.test(actorId)) return this.tracesList();
    const rows = await this.prisma.aiRun.findMany({
      where: { userId: actorId },
      orderBy: { createdAt: 'desc' },
      take: MAX_TRACES,
    });
    return rows.map((row) => ({
      traceId: row.id,
      status: row.status === 'SUCCEEDED' ? 'SUCCEEDED' : 'FAILED',
      redactedRequest: row.input,
      createdAt: row.createdAt.toISOString(),
    }));
  }

  // ─── Trace persistence ───

  private recordTrace(traceId: string, trace: PlannerTrace): void {
    this.traces.set(traceId, trace);
    while (this.traces.size > MAX_TRACES) {
      const oldest = this.traces.keys().next().value;
      if (oldest === undefined) break;
      this.traces.delete(oldest);
    }
  }

  private async persistTrace(
    traceId: string,
    status: PlannerTrace['status'],
    redactedRequest: PlannerTrace['redactedRequest'],
    plan: ItineraryPlan,
    latencyMs: number,
    actorId?: string
  ): Promise<void> {
    if (!this.prisma || !actorId || !UUID_PATTERN.test(actorId)) return;
    try {
      const refs = await this.resolveTraceRefs(actorId);
      await this.prisma.aiRun.create({
        data: {
          id: traceId,
          userId: actorId,
          providerId: refs.providerId,
          modelId: refs.modelId,
          promptId: refs.promptId,
          status,
          input: redactedRequest as unknown as Prisma.InputJsonValue,
          outputValidated: plan as unknown as Prisma.InputJsonValue,
          latencyMs,
          finishedAt: new Date(),
        },
      });
    } catch (error) {
      // Trace persistence is observability: a failed audit write must never discard a valid plan.
      this.logger.warn(
        `planner trace ${traceId} was not persisted: ${error instanceof Error ? error.message : 'unknown error'}`
      );
    }
  }

  /** Resolves (and lazily creates) the mock provider/model/prompt rows `ai_runs` requires. */
  private async resolveTraceRefs(actorId: string): Promise<TraceRefs> {
    if (this.traceRefs) return this.traceRefs;
    const prisma = this.prisma!;
    const provider = await prisma.aiProvider.upsert({
      where: { key: TRACE_PROVIDER_KEY },
      create: {
        key: TRACE_PROVIDER_KEY,
        displayName: 'Local mock provider',
        secretRef: 'AI_MOCK_SECRET',
        isEnabled: true,
      },
      update: {},
    });
    const model = await prisma.aiModel.upsert({
      where: { providerId_modelKey: { providerId: provider.id, modelKey: TRACE_MODEL_KEY } },
      create: {
        providerId: provider.id,
        modelKey: TRACE_MODEL_KEY,
        displayName: TRACE_MODEL_KEY,
        maxTokens: 1200,
        isEnabled: true,
      },
      update: {},
    });
    const prompt = await prisma.aiPrompt.upsert({
      where: { key_version: { key: TRACE_PROMPT_KEY, version: TRACE_PROMPT_VERSION } },
      create: {
        key: TRACE_PROMPT_KEY,
        version: TRACE_PROMPT_VERSION,
        status: 'ACTIVE',
        template: 'Ground every entity in controlled VivuGo tools.',
        createdBy: actorId,
      },
      update: {},
    });
    this.traceRefs = { providerId: provider.id, modelId: model.id, promptId: prompt.id };
    return this.traceRefs;
  }

  private validateRequest(request: PlannerRequest): void {
    if (
      !request.destination.trim() ||
      !/^\d{4}-\d{2}-\d{2}$/.test(request.startDate) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(request.endDate) ||
      request.endDate <= request.startDate
    )
      throw new BadRequestException('Planner dates and destination are invalid.');
    if (!Number.isInteger(request.travelers) || request.travelers < 1 || request.travelers > 20)
      throw new BadRequestException('Travelers must be between 1 and 20.');
    if (!Number.isInteger(request.budgetMinor) || request.budgetMinor < 0)
      throw new BadRequestException('Budget must be a non-negative integer.');
  }

  private dateRange(start: string, end: string): string[] {
    const dates: string[] = [];
    const cursor = new Date(`${start}T00:00:00Z`);
    const finish = new Date(`${end}T00:00:00Z`);
    while (cursor < finish && dates.length < 14) {
      dates.push(cursor.toISOString().slice(0, 10));
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }
    return dates;
  }
}
