import { BadRequestException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../database/prisma.service';
import {
  AiControlSnapshot,
  AiMetricSnapshot,
  AiProviderConfig,
  AiToolPolicy,
  PlaygroundRequest,
  PlaygroundResponse,
  PromptVersion,
} from './control.types';

/**
 * AI control configuration is admin-editable state that must survive a restart.
 * The `ai_providers` / `ai_prompts` / `ai_tool_policies` tables cannot hold the full
 * snapshot (see docs/database/ERD.md §10): `ai_prompts.created_by` is a NOT NULL user
 * FK the control endpoints have no actor for, `ai_models` has no temperature column,
 * and `ai_tool_policies` has no allowed-actors/retries/schema-version columns.
 * `system_settings` is the schema-supported store for admin configuration, so the
 * snapshot is persisted as JSON under one key — the same approach as
 * `weather.provider.config` (docs/WEATHER_PROVIDER_MANAGER.md).
 */
const SETTING_KEY = 'ai.control.config';

interface AiControlState {
  providers: AiProviderConfig[];
  prompts: PromptVersion[];
  policies: AiToolPolicy[];
  metrics: AiMetricSnapshot;
}

const now = () => new Date().toISOString();

/** Fresh defaults per instance so `activatePrompt` never mutates shared state. */
function defaultState(): AiControlState {
  return {
    providers: [
      {
        id: 'provider_mock_v1',
        provider: 'MOCK',
        modelRef: 'mock-grounded-v1',
        secretRef: 'AI_MOCK_SECRET',
        enabled: true,
        maxTokens: 1200,
        temperature: 0.2,
        updatedAt: now(),
      },
    ],
    prompts: [
      {
        id: 'prompt_planner_v3',
        key: 'planner.system',
        version: 3,
        status: 'ACTIVE',
        template:
          'Ground every entity in controlled VivuGo tools. Never invent availability, price, route or weather.',
        safetyNotes: [
          'No direct database access',
          'Reject unknown entity_ref',
          'Redact budget before telemetry',
        ],
        createdAt: now(),
        activatedAt: now(),
      },
    ],
    policies: [
      { tool: 'catalog.search', enabled: true, allowedActors: ['ai-planner', 'admin'], timeoutMs: 1500, maxRetries: 1, schemaVersion: 'catalog-search.v1' },
      { tool: 'catalog.get', enabled: true, allowedActors: ['ai-planner', 'admin'], timeoutMs: 1200, maxRetries: 1, schemaVersion: 'catalog-get.v1' },
      { tool: 'weather.get', enabled: true, allowedActors: ['ai-planner', 'admin'], timeoutMs: 2500, maxRetries: 1, schemaVersion: 'weather.v1' },
      { tool: 'availability.get', enabled: false, allowedActors: ['admin'], timeoutMs: 1500, maxRetries: 0, schemaVersion: 'availability.v1' },
      { tool: 'ranking.score', enabled: true, allowedActors: ['ai-planner', 'admin'], timeoutMs: 900, maxRetries: 0, schemaVersion: 'ranking.v1' },
    ],
    metrics: {
      window: '24H',
      requests: 42,
      succeeded: 39,
      validationFailures: 3,
      averageLatencyMs: 486,
      estimatedCostMinor: 18400,
      currency: 'VND',
    },
  };
}

@Injectable()
export class AiControlService {
  private state: AiControlState = defaultState();
  private loading?: Promise<void>;

  constructor(@Optional() private readonly prisma?: PrismaService) {}

  snapshot(): AiControlSnapshot {
    return {
      providers: this.state.providers,
      prompts: this.state.prompts,
      toolPolicies: this.state.policies,
      metrics: this.state.metrics,
    };
  }

  activatePrompt(key: string, version: number): PromptVersion {
    const target = this.state.prompts.find((prompt) => prompt.key === key && prompt.version === version);
    if (!target) throw new NotFoundException('Prompt version not found.');
    this.state.prompts
      .filter((prompt) => prompt.key === key)
      .forEach((prompt) => {
        prompt.status = prompt === target ? 'ACTIVE' : 'ARCHIVED';
        if (prompt === target) prompt.activatedAt = now();
      });
    return target;
  }

  runPlayground(request: PlaygroundRequest): PlaygroundResponse {
    const policy = this.state.policies.find((item) => item.tool === request.tool);
    const prompt = this.state.prompts.find(
      (item) => item.key === request.promptKey && item.status === 'ACTIVE'
    );
    if (!policy || !prompt) throw new BadRequestException('Unknown tool or prompt.');
    const traceId = randomUUID();
    const redactedInput = Object.fromEntries(
      Object.entries(request.input).map(([key, value]) => [
        key,
        key.toLowerCase().includes('budget') || key.toLowerCase().includes('token')
          ? '[REDACTED]'
          : value,
      ])
    );
    if (!policy.enabled)
      return {
        traceId,
        promptVersion: prompt.version,
        tool: request.tool,
        status: 'BLOCKED',
        redactedInput,
        message: 'Tool đang bị vô hiệu hóa bởi safety policy.',
        latencyMs: 0,
      };
    return {
      traceId,
      promptVersion: prompt.version,
      tool: request.tool,
      status: 'SUCCEEDED',
      redactedInput,
      message: 'Playground request accepted; execution remains controlled by backend tools.',
      latencyMs: 120,
    };
  }

  // ─── Persisted variants (used by AiControlController) ───

  async snapshotPersisted(): Promise<AiControlSnapshot> {
    await this.load();
    return this.snapshot();
  }

  async activatePromptPersisted(key: string, version: number): Promise<PromptVersion> {
    await this.load();
    const target = this.activatePrompt(key, version);
    await this.save();
    return target;
  }

  async runPlaygroundPersisted(request: PlaygroundRequest): Promise<PlaygroundResponse> {
    await this.load();
    return this.runPlayground(request);
  }

  // ─── Persistence helpers ───

  private async load(): Promise<void> {
    if (!this.prisma) return;
    if (!this.loading) {
      this.loading = this.readState().catch((error: unknown) => {
        // Keep the failure retryable so a transient outage does not permanently
        // pin the service to defaults (which a later save would then overwrite).
        this.loading = undefined;
        throw error;
      });
    }
    await this.loading;
  }

  private async readState(): Promise<void> {
    const setting = await this.prisma!.systemSetting.findUnique({ where: { key: SETTING_KEY } });
    if (setting) this.state = this.parseState(setting.value);
  }

  private async save(): Promise<void> {
    if (!this.prisma) return;
    const value = this.serialize();
    await this.prisma.systemSetting.upsert({
      where: { key: SETTING_KEY },
      create: {
        key: SETTING_KEY,
        value,
        description: 'AI provider, prompt, tool-policy and metric control snapshot.',
      },
      update: { value },
    });
  }

  private serialize(): Prisma.InputJsonValue {
    return {
      providers: this.state.providers,
      prompts: this.state.prompts,
      toolPolicies: this.state.policies,
      metrics: this.state.metrics,
    } as unknown as Prisma.InputJsonValue;
  }

  private parseState(value: Prisma.JsonValue): AiControlState {
    const defaults = defaultState();
    if (!value || typeof value !== 'object' || Array.isArray(value)) return defaults;
    const record = value as Record<string, unknown>;
    return {
      providers: this.parseList<AiProviderConfig>(record.providers, defaults.providers),
      prompts: this.parseList<PromptVersion>(record.prompts, defaults.prompts),
      policies: this.parseList<AiToolPolicy>(record.toolPolicies, defaults.policies),
      metrics: this.parseMetrics(record.metrics, defaults.metrics),
    };
  }

  private parseList<T>(value: unknown, fallback: T[]): T[] {
    if (!Array.isArray(value)) return fallback;
    const entries = value.filter(
      (entry) => entry !== null && typeof entry === 'object' && !Array.isArray(entry)
    ) as T[];
    return entries.length > 0 ? entries : fallback;
  }

  private parseMetrics(value: unknown, fallback: AiMetricSnapshot): AiMetricSnapshot {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return fallback;
    return { ...fallback, ...(value as Partial<AiMetricSnapshot>) };
  }
}
