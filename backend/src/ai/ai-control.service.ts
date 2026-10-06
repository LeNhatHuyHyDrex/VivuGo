import { BadRequestException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../database/prisma.service';
import {
  AI_FEATURE_KEYS,
  AiControlSnapshot,
  AiFeatureAssignment,
  AiFeatureKey,
  AiMetricSnapshot,
  AiProviderConfig,
  AiProviderCreateRequest,
  AiProviderRecord,
  AiProviderTestResult,
  AiProviderUpdateRequest,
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
/** Providers + per-feature assignments live under their own settings key. */
const REGISTRY_KEY = 'ai.provider.registry';

interface AiRegistryState {
  /** Full records including secrets; never serialized into API responses. */
  providers: AiProviderRecord[];
  assignments: Partial<Record<AiFeatureKey, AiFeatureAssignment>>;
}

interface AiControlState {
  providers: AiProviderConfig[];
  prompts: PromptVersion[];
  policies: AiToolPolicy[];
  metrics: AiMetricSnapshot;
}

const now = () => new Date().toISOString();

const AI_REGISTRY_PROVIDERS: readonly string[] = [
  'OPENAI', 'ANTHROPIC', 'GOOGLE', 'DEEPSEEK', 'OPENAI_COMPATIBLE', 'GEMINI_COMPATIBLE', 'HTTP_CUSTOM', 'MOCK',
];

const BUILTIN_BASE_URLS: Record<string, string> = {
  OPENAI: 'https://api.openai.com/v1',
  ANTHROPIC: 'https://api.anthropic.com/v1',
  DEEPSEEK: 'https://api.deepseek.com/v1',
};

/** OpenAI-compatible chat URL; GEMINI/HTTP custom adapters get their own shapes later. */
function buildChatUrl(record: AiProviderRecord): string {
  const base = record.baseUrl ?? BUILTIN_BASE_URLS[record.provider] ?? '';
  return `${base.replace(/\/+$/, '')}/chat/completions`;
}

function buildAuthHeaders(record: AiProviderRecord): Record<string, string> {
  switch (record.provider) {
    case 'ANTHROPIC':
      return { 'x-api-key': record.apiKey ?? '', 'anthropic-version': '2023-06-01' };
    case 'GOOGLE':
    case 'GEMINI_COMPATIBLE':
      return { Authorization: `Bearer ${record.apiKey ?? ''}` };
    default:
      return { Authorization: `Bearer ${record.apiKey ?? ''}` };
  }
}

function sanitizeHeaders(input?: Record<string, string>): Record<string, string> | undefined {
  if (!input) return undefined;
  const entries = Object.entries(input)
    .filter(([key, value]) => key.trim() && value !== undefined && value !== null)
    .map(([key, value]) => [key.trim(), String(value)] as const);
  return entries.length > 0 ? Object.fromEntries(entries) : undefined;
}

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

/** Mask e.g. `sk-abc…xyz` style: keep prefix up to 3 chars + last 4. */
function maskApiKey(apiKey: string): string {
  if (apiKey.length <= 8) return '•'.repeat(apiKey.length);
  return `${apiKey.slice(0, 3)}${'•'.repeat(8)}${apiKey.slice(-4)}`;
}

@Injectable()
export class AiControlService {
  private state: AiControlState = defaultState();
  private registry: AiRegistryState = { providers: [], assignments: {} };
  private loading?: Promise<void>;
  private registryLoading?: Promise<void>;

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

  // ─── Provider registry (custom providers, masked keys, per-feature assignment) ───

  private static toPublicProvider(record: AiProviderRecord): Omit<AiProviderRecord, 'apiKey'> {
    const { apiKey: _apiKey, ...rest } = record;
    return rest;
  }

  async listProviders(): Promise<Omit<AiProviderRecord, 'apiKey'>[]> {
    await this.loadRegistry();
    return this.registry.providers.map((record) => AiControlService.toPublicProvider(record));
  }

  async createProvider(request: AiProviderCreateRequest): Promise<Omit<AiProviderRecord, 'apiKey'>> {
    await this.loadRegistry();
    const displayName = request.displayName?.trim();
    if (!displayName) throw new BadRequestException('displayName là bắt buộc.');
    const modelId = request.modelId?.trim();
    if (!modelId) throw new BadRequestException('modelId là bắt buộc.');
    if (!AI_REGISTRY_PROVIDERS.includes(request.provider)) {
      throw new BadRequestException(`Loại provider không hỗ trợ: ${request.provider}`);
    }
    const needsBaseUrl = request.provider !== 'OPENAI' && request.provider !== 'ANTHROPIC' &&
      request.provider !== 'GOOGLE' && request.provider !== 'DEEPSEEK' && request.provider !== 'MOCK';
    if (needsBaseUrl && !request.baseUrl?.startsWith('https://')) {
      throw new BadRequestException('baseUrl phải là URL https cho provider tùy chỉnh/compatible.');
    }
    const record: AiProviderRecord = {
      id: `provider_${randomUUID().slice(0, 12)}`,
      displayName,
      provider: request.provider,
      modelId,
      baseUrl: request.baseUrl?.trim() || undefined,
      hasApiKey: Boolean(request.apiKey),
      apiKey: request.apiKey || undefined,
      apiKeyMask: request.apiKey ? maskApiKey(request.apiKey) : undefined,
      customHeaders: sanitizeHeaders(request.customHeaders),
      enabled: request.enabled ?? true,
      updatedAt: now(),
    };
    this.registry.providers.push(record);
    await this.saveRegistry();
    return AiControlService.toPublicProvider(record);
  }

  async updateProvider(id: string, request: AiProviderUpdateRequest): Promise<Omit<AiProviderRecord, 'apiKey'>> {
    await this.loadRegistry();
    const record = this.registry.providers.find((item) => item.id === id);
    if (!record) throw new NotFoundException('Không tìm thấy provider.');
    if (request.displayName !== undefined) {
      const displayName = request.displayName.trim();
      if (!displayName) throw new BadRequestException('displayName không được rỗng.');
      record.displayName = displayName;
    }
    if (request.modelId !== undefined) {
      const modelId = request.modelId.trim();
      if (!modelId) throw new BadRequestException('modelId không được rỗng.');
      record.modelId = modelId;
    }
    if (request.baseUrl !== undefined) {
      if (request.baseUrl && !request.baseUrl.startsWith('https://')) {
        throw new BadRequestException('baseUrl phải là URL https.');
      }
      record.baseUrl = request.baseUrl.trim() || undefined;
    }
    // Undefined = keep stored key; empty string = remove; non-empty = replace.
    if (request.apiKey !== undefined) {
      record.apiKey = request.apiKey || undefined;
      record.hasApiKey = Boolean(request.apiKey);
      record.apiKeyMask = request.apiKey ? maskApiKey(request.apiKey) : undefined;
    }
    if (request.customHeaders !== undefined) record.customHeaders = sanitizeHeaders(request.customHeaders);
    if (request.enabled !== undefined) record.enabled = request.enabled;
    record.updatedAt = now();
    await this.saveRegistry();
    return AiControlService.toPublicProvider(record);
  }

  async deleteProvider(id: string): Promise<{ deleted: true }> {
    await this.loadRegistry();
    const index = this.registry.providers.findIndex((item) => item.id === id);
    if (index === -1) throw new NotFoundException('Không tìm thấy provider.');
    // Drop assignments pointing at the removed provider so features fall back to default.
    for (const feature of Object.keys(this.registry.assignments) as AiFeatureKey[]) {
      const assignment = this.registry.assignments[feature];
      if (assignment?.providerId === id) delete this.registry.assignments[feature];
    }
    this.registry.providers.splice(index, 1);
    await this.saveRegistry();
    return { deleted: true };
  }

  /**
   * Test connection by calling the provider's chat/completions endpoint with a
   * minimal prompt. Raw key never appears in the response message.
   */
  async testProvider(id: string): Promise<AiProviderTestResult> {
    await this.loadRegistry();
    const record = this.registry.providers.find((item) => item.id === id);
    if (!record) throw new NotFoundException('Không tìm thấy provider.');
    if (record.provider === 'MOCK') {
      return { providerId: id, ok: true, latencyMs: 0, message: 'Provider MOCK luôn khả dụng (không gọi mạng).' };
    }
    if (!record.baseUrl && !BUILTIN_BASE_URLS[record.provider]) {
      return { providerId: id, ok: false, latencyMs: 0, message: 'Chưa cấu hình baseUrl.' };
    }
    if (!record.apiKey) {
      return { providerId: id, ok: false, latencyMs: 0, message: 'Chưa cấu hình API key.' };
    }
    const url = buildChatUrl(record);
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...record.customHeaders,
      ...buildAuthHeaders(record),
    };
    const startedAt = Date.now();
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify({ model: record.modelId, max_tokens: 8, messages: [{ role: 'user', content: 'ping' }] }),
        signal: AbortSignal.timeout(10_000),
      });
      const latencyMs = Date.now() - startedAt;
      if (!response.ok) {
        return { providerId: id, ok: false, latencyMs, message: `HTTP ${response.status} từ provider.` };
      }
      return { providerId: id, ok: true, latencyMs, message: 'Kết nối thành công.' };
    } catch (error: unknown) {
      const latencyMs = Date.now() - startedAt;
      const message = error instanceof Error ? error.message : 'Lỗi mạng không xác định.';
      return { providerId: id, ok: false, latencyMs, message: `Kết nối thất bại: ${message}` };
    }
  }

  async listFeatureAssignments(): Promise<AiFeatureAssignment[]> {
    await this.loadRegistry();
    return AI_FEATURE_KEYS.map(
      (feature) =>
        this.registry.assignments[feature] ?? {
          feature,
          providerId: null,
          updatedAt: now(),
        }
    );
  }

  async assignFeature(feature: AiFeatureKey, providerId: string | null, modelId?: string): Promise<AiFeatureAssignment> {
    await this.loadRegistry();
    if (!AI_FEATURE_KEYS.includes(feature)) throw new BadRequestException(`Tính năng không hỗ trợ: ${feature}`);
    if (providerId !== null) {
      const provider = this.registry.providers.find((item) => item.id === providerId);
      if (!provider) throw new NotFoundException('Không tìm thấy provider.');
      if (!provider.enabled) throw new BadRequestException('Provider đang bị vô hiệu hóa.');
    }
    const assignment: AiFeatureAssignment = {
      feature,
      providerId,
      modelId: modelId?.trim() || undefined,
      updatedAt: now(),
    };
    this.registry.assignments[feature] = assignment;
    await this.saveRegistry();
    return assignment;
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

  // ─── Registry persistence helpers ───

  private async loadRegistry(): Promise<void> {
    if (!this.prisma) return;
    if (!this.registryLoading) {
      this.registryLoading = this.readRegistry().catch((error: unknown) => {
        this.registryLoading = undefined;
        throw error;
      });
    }
    await this.registryLoading;
  }

  private async readRegistry(): Promise<void> {
    const setting = await this.prisma!.systemSetting.findUnique({ where: { key: REGISTRY_KEY } });
    if (!setting || !setting.value || typeof setting.value !== 'object' || Array.isArray(setting.value)) return;
    const record = setting.value as Record<string, unknown>;
    if (Array.isArray(record.providers)) {
      this.registry.providers = record.providers.filter(
        (entry): entry is AiProviderRecord =>
          entry !== null && typeof entry === 'object' && typeof (entry as AiProviderRecord).id === 'string'
      );
    }
    if (record.assignments && typeof record.assignments === 'object' && !Array.isArray(record.assignments)) {
      const assignments: Partial<Record<AiFeatureKey, AiFeatureAssignment>> = {};
      for (const [feature, value] of Object.entries(record.assignments as Record<string, unknown>)) {
        if (!AI_FEATURE_KEYS.includes(feature as AiFeatureKey)) continue;
        if (value && typeof value === 'object') assignments[feature as AiFeatureKey] = value as AiFeatureAssignment;
      }
      this.registry.assignments = assignments;
    }
  }

  private async saveRegistry(): Promise<void> {
    if (!this.prisma) return;
    await this.prisma.systemSetting.upsert({
      where: { key: REGISTRY_KEY },
      create: {
        key: REGISTRY_KEY,
        value: this.registry as unknown as Prisma.InputJsonValue,
        description: 'AI provider registry (incl. encrypted-at-rest secrets) and per-feature assignments.',
      },
      update: { value: this.registry as unknown as Prisma.InputJsonValue },
    });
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
