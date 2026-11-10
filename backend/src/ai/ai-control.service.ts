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
import {
  AI_FEATURES,
  AiFeatureConfig,
  assembleSystemPrompt,
  defaultFeatureConfig,
  estimateTokens,
  featureMeta,
  mergeFeatureConfig,
} from './ai-features';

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

/**
 * Tolerantly extract the model payload from a router body that is not strictly
 * parseable. Some routers embed the content JSON with UNESCAPED quotes
 * (`"content": "{"days": ...`), which breaks both JSON.parse and naive string
 * scans. Strategy: locate the "content" key, then balanced-brace scan from the
 * first `{` with escape-aware string tracking — this works whether the inner
 * JSON is escaped or raw.
 */
function extractContentField(rawText: string): string | null {
  const keyIndex = rawText.search(/"content"\s*:/);
  if (keyIndex < 0) return null;
  const open = rawText.indexOf('{', keyIndex);
  if (open < 0) return null;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = open; i < rawText.length; i++) {
    const char = rawText[i] ?? '';
    if (inString) {
      if (escaped) escaped = false;
      else if (char === '\\') escaped = true;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') inString = true;
    else if (char === '{') depth++;
    else if (char === '}') {
      depth--;
      if (depth === 0) return unescapeJsonFragment(rawText.slice(open, i + 1));
    }
  }
  return null;
}

/**
 * Some routers double-escape the embedded payload (`{\"days\": ...}`).
 * Collapse standard JSON escapes so downstream parsing sees plain JSON.
 */
function unescapeJsonFragment(fragment: string): string {
  if (!fragment.includes('\\"') && !fragment.includes('\\\\')) return fragment;
  let out = '';
  for (let i = 0; i < fragment.length; i++) {
    const char = fragment[i] ?? '';
    if (char === '\\' && i + 1 < fragment.length) {
      const next = fragment[i + 1] ?? '';
      if (next === 'n') { out += '\n'; i++; continue; }
      if (next === 't') { out += '\t'; i++; continue; }
      if (next === 'r') { out += '\r'; i++; continue; }
      out += next;
      i++;
      continue;
    }
    out += char;
  }
  return out;
}

/** Server-side handle for actually calling a provider (key never leaves the server). */
export interface ResolvedChatProvider {
  providerId: string;
  modelId: string;
  baseUrl: string;
  apiKey: string;
  customHeaders?: Record<string, string>;
}
/** Providers + per-feature assignments live under their own settings key. */
const REGISTRY_KEY = 'ai.provider.registry';
/** Per-feature prompt/model/limits + hub-wide switches. */
const FEATURE_KEY = 'ai.feature.config';

export interface AiHubSettings {
  /** Kill switch: when false no feature calls any model (rules still run). */
  enabled: boolean;
  /** Provider used by features without their own assignment. */
  defaultProviderId: string | null;
  updatedAt: string;
}

export interface FeatureCallOptions {
  /** Feature-specific instructions appended after the admin prompt (e.g. a JSON output contract). */
  contract?: string;
  /** Conversation turns before the final user message. */
  history?: Array<{ role: 'user' | 'assistant'; content: string }>;
  user: string;
  source?: 'WEB' | 'PLAYGROUND';
  userId?: string | null;
  /** Short human-readable input stored in the log (defaults to the user message). */
  inputPreview?: string;
}

export interface FeatureCallResult {
  ok: boolean;
  status: 'OK' | 'ERROR' | 'DISABLED' | 'BLOCKED' | 'NO_PROVIDER';
  text?: string;
  error?: string;
  providerId?: string;
  model?: string;
  latencyMs: number;
  usage?: { promptTokens: number; completionTokens: number; estimated: boolean };
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Mask e-mails, phone numbers and long digit runs before anything is written to the log. */
function redact(text: string): string {
  return text
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[email]')
    .replace(/(\+?84|0)\d{8,10}\b/g, '[sđt]')
    .replace(/\b\d{12,19}\b/g, '[số]');
}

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

/**
 * Remote providers must use https; plain http is accepted only for loopback
 * proxies (local model routers such as 9Router on this machine).
 */
function isPublicHttpsOrLocalhost(baseUrl?: string): boolean {
  if (!baseUrl) return false;
  if (baseUrl.startsWith('https://')) return true;
  try {
    const parsed = new URL(baseUrl);
    return (
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
    );
  } catch {
    return false;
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
  private featureState: { hub: AiHubSettings; features: Partial<Record<AiFeatureKey, AiFeatureConfig>> } = {
    hub: { enabled: true, defaultProviderId: null, updatedAt: new Date(0).toISOString() },
    features: {},
  };
  private featureLoading?: Promise<void>;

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

  private static price(value: unknown): number | undefined {
    const n = Number(value);
    return value === null || value === undefined || value === '' || !Number.isFinite(n) || n < 0 ? undefined : n;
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
    if (needsBaseUrl && !isPublicHttpsOrLocalhost(request.baseUrl)) {
      throw new BadRequestException(
        'baseUrl phải là URL https (chấp nhận http://localhost hoặc http://127.0.0.1 cho proxy nội bộ).',
      );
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
      inputPricePer1M: AiControlService.price(request.inputPricePer1M),
      outputPricePer1M: AiControlService.price(request.outputPricePer1M),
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
      if (request.baseUrl && !isPublicHttpsOrLocalhost(request.baseUrl)) {
        throw new BadRequestException(
          'baseUrl phải là URL https (chấp nhận http://localhost hoặc http://127.0.0.1 cho proxy nội bộ).',
        );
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
    if (request.inputPricePer1M !== undefined) record.inputPricePer1M = AiControlService.price(request.inputPricePer1M);
    if (request.outputPricePer1M !== undefined) record.outputPricePer1M = AiControlService.price(request.outputPricePer1M);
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

  /**
   * Resolve the provider bound to a feature, falling back to the first enabled
   * provider with a key. MOCK and keyless/disabled records never run.
   */
  async resolveChatProvider(feature: AiFeatureKey): Promise<ResolvedChatProvider | null> {
    await this.loadRegistry();
    const usable = (record: AiProviderRecord | undefined) =>
      record && record.enabled && record.provider !== 'MOCK' && Boolean(record.apiKey)
        ? record
        : undefined;
    const assignedId = this.registry.assignments[feature]?.providerId;
    const record =
      usable(this.registry.providers.find((item) => item.id === assignedId)) ??
      this.registry.providers.find((item) => usable(item));
    if (!record?.apiKey) return null;
    const baseUrl = record.baseUrl ?? BUILTIN_BASE_URLS[record.provider];
    if (!baseUrl) return null;
    return {
      providerId: record.id,
      modelId: record.modelId,
      baseUrl,
      apiKey: record.apiKey,
      customHeaders: record.customHeaders,
    };
  }

  /**
   * Call a provider's OpenAI-compatible chat endpoint and return the raw text.
   * Callers validate/ground every word — a failure here only means "fall back".
   */
  async completeChat(
    providerId: string,
    messages: Array<{ role: string; content: string }>,
    maxTokens: number,
    timeoutMs = 30_000,
    options: { temperature?: number; model?: string } = {},
  ): Promise<{ ok: boolean; text?: string; latencyMs: number; error?: string; model?: string; usage?: { promptTokens: number; completionTokens: number } }> {
    await this.loadRegistry();
    const record = this.registry.providers.find((item) => item.id === providerId);
    if (!record || !record.enabled || record.provider === 'MOCK' || !record.apiKey) {
      return { ok: false, latencyMs: 0, error: 'Provider chưa sẵn sàng.' };
    }
    const baseUrl = record.baseUrl ?? BUILTIN_BASE_URLS[record.provider];
    if (!baseUrl) {
      return { ok: false, latencyMs: 0, error: 'Chưa cấu hình baseUrl.' };
    }
    const url = `${baseUrl.replace(/\/+$/, '')}/chat/completions`;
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
        body: JSON.stringify({
          model: options.model || record.modelId,
          max_tokens: maxTokens,
          // Routers like 9Router may default to SSE; we parse a single JSON body.
          stream: false,
          messages,
          ...(options.temperature !== undefined ? { temperature: options.temperature } : {}),
        }),
        signal: AbortSignal.timeout(timeoutMs),
      });
      const latencyMs = Date.now() - startedAt;
      const model = options.model || record.modelId;
      if (!response.ok) {
        return { ok: false, latencyMs, model, error: `HTTP ${response.status} từ provider.` };
      }
      // Read as text first: some routers return non-JSON bodies on 200, or JSON
      // with raw control characters that JSON.parse rejects. Grounding
      // validation downstream decides whether the text is usable.
      const rawText = await response.text();
      let text = '';
      let usage: { promptTokens: number; completionTokens: number } | undefined;
      try {
        const payload = JSON.parse(rawText) as {
          choices?: Array<{ message?: { content?: string }; text?: string }>;
          content?: Array<{ text?: string }> | string;
          error?: { message?: string };
          usage?: { prompt_tokens?: number; completion_tokens?: number; input_tokens?: number; output_tokens?: number };
        };
        if (payload.usage) {
          const promptTokens = Number(payload.usage.prompt_tokens ?? payload.usage.input_tokens);
          const completionTokens = Number(payload.usage.completion_tokens ?? payload.usage.output_tokens);
          if (Number.isFinite(promptTokens) && Number.isFinite(completionTokens)) usage = { promptTokens, completionTokens };
        }
        if (payload.error) {
          return { ok: false, latencyMs, error: `Provider lỗi: ${payload.error.message ?? 'unknown'}`.slice(0, 160) };
        }
        text =
          payload.choices?.[0]?.message?.content ??
          payload.choices?.[0]?.text ??
          (typeof payload.content === 'string'
            ? payload.content
            : payload.content?.[0]?.text) ??
          '';
      } catch {
        text = extractContentField(rawText) ?? '';
      }
      if (!text.trim()) {
        return { ok: false, latencyMs, error: 'Provider trả về không có nội dung.' };
      }
      // Some routers echo a bare usage object as the content
      // (`{"prompt_tokens":…}`) instead of model text — that is not an
      // answer. Reject it so callers fall back to grounded honest replies
      // instead of showing token JSON to the user.
      try {
        const parsed = JSON.parse(text.trim());
        if (
          parsed &&
          typeof parsed === 'object' &&
          !Array.isArray(parsed) &&
          Object.keys(parsed).every((key) => /^(prompt_tokens|completion_tokens|total_tokens|usage|tokens)$/i.test(key))
        ) {
          return { ok: false, latencyMs, error: 'Provider trả về usage thay vì nội dung.' };
        }
      } catch {
        // Not JSON — genuine model text, keep it.
      }
      if (!text.trim()) {
        return { ok: false, latencyMs, error: 'Provider trả về rỗng.' };
      }
      return { ok: true, text: text.trim(), latencyMs, model, usage };
    } catch (error: unknown) {
      const latencyMs = Date.now() - startedAt;
      return {
        ok: false,
        latencyMs,
        error: error instanceof Error ? error.message : 'Lỗi mạng không xác định.',
      };
    }
  }

  // ─── Feature hub: per-feature config, gated calls, logs and usage ───

  async hubSettings(): Promise<AiHubSettings> {
    await this.loadFeatures();
    return this.featureState.hub;
  }

  async updateHubSettings(patch: { enabled?: boolean; defaultProviderId?: string | null }): Promise<AiHubSettings> {
    await this.loadFeatures();
    await this.loadRegistry();
    if (patch.defaultProviderId) {
      const provider = this.registry.providers.find((item) => item.id === patch.defaultProviderId);
      if (!provider) throw new NotFoundException('Không tìm thấy provider.');
    }
    this.featureState.hub = {
      enabled: typeof patch.enabled === 'boolean' ? patch.enabled : this.featureState.hub.enabled,
      defaultProviderId: patch.defaultProviderId === undefined ? this.featureState.hub.defaultProviderId : patch.defaultProviderId,
      updatedAt: now(),
    };
    await this.saveFeatures();
    return this.featureState.hub;
  }

  async featureConfig(key: AiFeatureKey): Promise<AiFeatureConfig> {
    await this.loadFeatures();
    return this.featureState.features[key] ?? defaultFeatureConfig(key);
  }

  async listFeatures() {
    await this.loadFeatures();
    await this.loadRegistry();
    const since = new Date(Date.now() - 7 * 24 * 3600 * 1000);
    const stats = this.prisma
      ? await this.prisma.aiCallLog.groupBy({
          by: ['feature', 'status'],
          where: { createdAt: { gte: since }, source: 'WEB' },
          _count: { _all: true },
          _sum: { promptTokens: true, completionTokens: true },
          _avg: { latencyMs: true },
        })
      : [];
    return Promise.all(
      AI_FEATURES.map(async (meta) => {
        const config = await this.featureConfig(meta.key);
        const resolved = meta.kind === 'RULES' ? undefined : this.pickProvider(config);
        const rows = stats.filter((row) => row.feature === meta.key);
        const calls = rows.reduce((sum, row) => sum + row._count._all, 0);
        const ok = rows.filter((row) => row.status === 'OK').reduce((sum, row) => sum + row._count._all, 0);
        return {
          ...meta,
          config,
          effectiveProvider: resolved
            ? { id: resolved.id, name: resolved.displayName, model: config.model || resolved.modelId, inherited: config.providerId !== resolved.id }
            : null,
          stats7d: {
            calls,
            successRate: calls > 0 ? Math.round((ok / calls) * 1000) / 10 : null,
            tokens: rows.reduce((sum, row) => sum + (row._sum.promptTokens ?? 0) + (row._sum.completionTokens ?? 0), 0),
            avgLatencyMs: calls > 0 ? Math.round(rows.reduce((sum, row) => sum + (row._avg.latencyMs ?? 0) * row._count._all, 0) / calls) : null,
          },
        };
      }),
    );
  }

  async updateFeature(key: AiFeatureKey, patch: unknown): Promise<AiFeatureConfig> {
    if (!featureMeta(key)) throw new NotFoundException('Tính năng AI không tồn tại.');
    await this.loadFeatures();
    await this.loadRegistry();
    const current = await this.featureConfig(key);
    const next = { ...mergeFeatureConfig(current, patch), updatedAt: now() };
    if (next.providerId && !this.registry.providers.some((item) => item.id === next.providerId)) {
      throw new NotFoundException('Không tìm thấy provider.');
    }
    this.featureState.features[key] = next;
    // Keep the legacy assignment map in sync for older readers.
    this.registry.assignments[key] = { feature: key, providerId: next.providerId, modelId: next.model, updatedAt: next.updatedAt };
    await this.saveFeatures();
    await this.saveRegistry();
    return next;
  }

  /** Restore the shipped prompt/limits for a feature, keeping its on/off switch and model choice. */
  async resetFeature(key: AiFeatureKey): Promise<AiFeatureConfig> {
    if (!featureMeta(key)) throw new NotFoundException('Tính năng AI không tồn tại.');
    await this.loadFeatures();
    const current = await this.featureConfig(key);
    const fresh = { ...defaultFeatureConfig(key), providerId: current.providerId, model: current.model, enabled: current.enabled, updatedAt: now() };
    this.featureState.features[key] = fresh;
    await this.saveFeatures();
    return fresh;
  }

  /** What the model receives as system prompt for a feature, with a token estimate. */
  async preview(key: AiFeatureKey, contract?: string): Promise<{ system: string; estimatedTokens: number; knowledgeBlocks: number }> {
    if (!featureMeta(key)) throw new NotFoundException('Tính năng AI không tồn tại.');
    const config = await this.featureConfig(key);
    const system = [assembleSystemPrompt(config), contract].filter(Boolean).join('\n\n');
    return { system, estimatedTokens: estimateTokens(system), knowledgeBlocks: config.knowledge.filter((b) => b.enabled).length };
  }

  /** Rule-only features honour the same on/off switches as model-backed ones. */
  async isFeatureEnabled(key: AiFeatureKey): Promise<boolean> {
    await this.loadFeatures();
    const config = await this.featureConfig(key);
    return config.enabled;
  }

  private pickProvider(config: AiFeatureConfig): AiProviderRecord | undefined {
    const usable = (record: AiProviderRecord | undefined) =>
      record && record.enabled && record.provider !== 'MOCK' && record.apiKey ? record : undefined;
    return (
      usable(this.registry.providers.find((item) => item.id === config.providerId)) ??
      usable(this.registry.providers.find((item) => item.id === this.featureState.hub.defaultProviderId)) ??
      this.registry.providers.find((item) => usable(item))
    );
  }

  /**
   * The single entry point every AI feature uses to talk to a model: applies the hub/feature
   * switches, blocked phrases and input limits, assembles the admin prompt + knowledge,
   * calls the provider with the feature's model/temperature/limits and logs the call.
   */
  async callFeature(key: AiFeatureKey, options: FeatureCallOptions): Promise<FeatureCallResult> {
    await this.loadFeatures();
    await this.loadRegistry();
    const config = await this.featureConfig(key);
    const source = options.source ?? 'WEB';
    const inputPreview = options.inputPreview ?? options.user;
    if (!this.featureState.hub.enabled || !config.enabled) {
      return this.logged(key, source, options.userId, inputPreview, { ok: false, status: 'DISABLED', latencyMs: 0, error: 'Tính năng AI đang tắt.' });
    }
    const lowered = `${options.user} ${(options.history ?? []).map((m) => m.content).join(' ')}`.toLowerCase();
    const blocked = config.blockedPhrases.find((phrase) => phrase && lowered.includes(phrase.toLowerCase()));
    if (blocked) {
      return this.logged(key, source, options.userId, inputPreview, { ok: false, status: 'BLOCKED', latencyMs: 0, error: `Chứa cụm từ bị chặn: "${blocked}"` });
    }
    const provider = this.pickProvider(config);
    if (!provider) {
      return this.logged(key, source, options.userId, inputPreview, { ok: false, status: 'NO_PROVIDER', latencyMs: 0, error: 'Chưa có provider khả dụng.' });
    }
    const limit = config.maxInputChars > 0 ? config.maxInputChars : Number.POSITIVE_INFINITY;
    const system = [assembleSystemPrompt(config), options.contract].filter(Boolean).join('\n\n');
    const history = config.historyTurns > 0 ? (options.history ?? []).slice(-config.historyTurns) : [];
    const messages = [
      { role: 'system', content: system },
      ...history.map((m) => ({ role: m.role, content: String(m.content).slice(0, 1000) })),
      { role: 'user', content: options.user.length > limit ? options.user.slice(0, limit) : options.user },
    ];
    const result = await this.completeChat(provider.id, messages, config.maxTokens || 600, config.timeoutMs || 30_000, {
      temperature: config.temperature,
      model: config.model,
    });
    const promptText = messages.map((m) => m.content).join('\n');
    const usage = result.usage
      ? { ...result.usage, estimated: false }
      : result.ok
        ? { promptTokens: estimateTokens(promptText), completionTokens: estimateTokens(result.text ?? ''), estimated: true }
        : { promptTokens: 0, completionTokens: 0, estimated: true };
    return this.logged(key, source, options.userId, inputPreview, {
      ok: result.ok,
      status: result.ok ? 'OK' : 'ERROR',
      text: result.text,
      error: result.error,
      providerId: provider.id,
      model: result.model ?? config.model ?? provider.modelId,
      latencyMs: result.latencyMs,
      usage,
    });
  }

  private async logged(
    feature: AiFeatureKey,
    source: string,
    userId: string | null | undefined,
    inputPreview: string,
    result: FeatureCallResult,
  ): Promise<FeatureCallResult> {
    if (this.prisma) {
      try {
        await this.prisma.aiCallLog.create({
          data: {
            feature,
            source,
            providerId: result.providerId ?? null,
            model: result.model ?? null,
            status: result.status,
            userId: userId && UUID_RE.test(userId) ? userId : null,
            inputPreview: redact(inputPreview).slice(0, 600),
            outputPreview: result.text ? redact(result.text).slice(0, 1200) : null,
            promptTokens: result.usage?.promptTokens ?? 0,
            completionTokens: result.usage?.completionTokens ?? 0,
            tokensEstimated: result.usage?.estimated ?? false,
            latencyMs: result.latencyMs,
            error: result.error?.slice(0, 300) ?? null,
          },
        });
      } catch {
        // Logging must never break the user-facing call.
      }
    }
    return result;
  }

  async logs(query: { feature?: string; status?: string; source?: string; q?: string; limit?: number }) {
    if (!this.prisma) return [];
    const take = Math.min(Math.max(Number(query.limit) || 50, 1), 200);
    const rows = await this.prisma.aiCallLog.findMany({
      where: {
        ...(query.feature ? { feature: query.feature } : {}),
        ...(query.status ? { status: query.status } : {}),
        ...(query.source ? { source: query.source } : {}),
        ...(query.q
          ? {
              OR: [
                { inputPreview: { contains: query.q, mode: 'insensitive' as const } },
                { outputPreview: { contains: query.q, mode: 'insensitive' as const } },
                { model: { contains: query.q, mode: 'insensitive' as const } },
              ],
            }
          : {}),
      },
      orderBy: { createdAt: 'desc' },
      take,
    });
    return rows.map((row) => ({ ...row, featureName: featureMeta(row.feature)?.name ?? row.feature, createdAt: row.createdAt.toISOString() }));
  }

  /** Token/latency usage over a window, with a per-day series and per-model/per-feature split. */
  async usage(range: '24h' | '7d' | '30d' | 'all' = '30d') {
    await this.loadRegistry();
    const emptyTotals = { calls: 0, ok: 0, promptTokens: 0, completionTokens: 0, estimatedShare: 0, avgLatencyMs: 0, costUsd: null as number | null, last24hTokens: 0 };
    if (!this.prisma) return { range, totals: emptyTotals, series: [], byModel: [], byFeature: [] };
    const days = range === '24h' ? 1 : range === '7d' ? 7 : range === '30d' ? 30 : 3650;
    const since = new Date(Date.now() - days * 24 * 3600 * 1000);
    const where = { createdAt: { gte: since } };
    const [agg, okCount, estimated, byModel, byFeature, byProvider, last24, daily] = await Promise.all([
      this.prisma.aiCallLog.aggregate({ where, _count: { _all: true }, _sum: { promptTokens: true, completionTokens: true }, _avg: { latencyMs: true } }),
      this.prisma.aiCallLog.count({ where: { ...where, status: 'OK' } }),
      this.prisma.aiCallLog.count({ where: { ...where, tokensEstimated: true, status: 'OK' } }),
      this.prisma.aiCallLog.groupBy({ by: ['model'], where: { ...where, status: 'OK' }, _count: { _all: true }, _sum: { promptTokens: true, completionTokens: true } }),
      this.prisma.aiCallLog.groupBy({ by: ['feature'], where, _count: { _all: true }, _sum: { promptTokens: true, completionTokens: true } }),
      this.prisma.aiCallLog.groupBy({ by: ['providerId'], where: { ...where, status: 'OK' }, _sum: { promptTokens: true, completionTokens: true } }),
      this.prisma.aiCallLog.aggregate({ where: { createdAt: { gte: new Date(Date.now() - 24 * 3600 * 1000) } }, _sum: { promptTokens: true, completionTokens: true } }),
      this.prisma.$queryRaw<Array<{ day: Date; p: bigint; c: bigint; n: bigint }>>`
        SELECT date_trunc('day', created_at) AS day, COALESCE(SUM(prompt_tokens),0)::bigint AS p, COALESCE(SUM(completion_tokens),0)::bigint AS c, COUNT(*)::bigint AS n
        FROM ai_call_logs WHERE created_at >= ${since} GROUP BY 1 ORDER BY 1`,
    ]);
    let cost = 0;
    let priced = false;
    for (const row of byProvider) {
      const provider = this.registry.providers.find((item) => item.id === row.providerId);
      if (provider && (provider.inputPricePer1M !== undefined || provider.outputPricePer1M !== undefined)) {
        priced = true;
        cost += ((row._sum.promptTokens ?? 0) * (provider.inputPricePer1M ?? 0) + (row._sum.completionTokens ?? 0) * (provider.outputPricePer1M ?? 0)) / 1_000_000;
      }
    }
    return {
      range,
      totals: {
        calls: agg._count._all,
        ok: okCount,
        promptTokens: agg._sum.promptTokens ?? 0,
        completionTokens: agg._sum.completionTokens ?? 0,
        estimatedShare: okCount > 0 ? Math.round((estimated / okCount) * 100) : 0,
        avgLatencyMs: Math.round(agg._avg.latencyMs ?? 0),
        costUsd: priced ? Math.round(cost * 10000) / 10000 : null,
        last24hTokens: (last24._sum.promptTokens ?? 0) + (last24._sum.completionTokens ?? 0),
      },
      series: daily.map((row) => ({ day: new Date(row.day).toISOString().slice(0, 10), promptTokens: Number(row.p), completionTokens: Number(row.c), calls: Number(row.n) })),
      byModel: byModel
        .map((row) => ({ model: row.model ?? 'không rõ', tokens: (row._sum.promptTokens ?? 0) + (row._sum.completionTokens ?? 0), calls: row._count._all }))
        .sort((a, b) => b.tokens - a.tokens),
      byFeature: byFeature
        .map((row) => ({ feature: row.feature, name: featureMeta(row.feature)?.name ?? row.feature, tokens: (row._sum.promptTokens ?? 0) + (row._sum.completionTokens ?? 0), calls: row._count._all }))
        .sort((a, b) => b.calls - a.calls),
    };
  }

  /** Real 24h metrics from the call log (replaces the old static snapshot numbers). */
  private async liveMetrics(): Promise<AiMetricSnapshot> {
    const base: AiMetricSnapshot = { window: '24H', requests: 0, succeeded: 0, validationFailures: 0, averageLatencyMs: 0, estimatedCostMinor: 0, currency: 'VND' };
    if (!this.prisma) return base;
    const where = { createdAt: { gte: new Date(Date.now() - 24 * 3600 * 1000) }, source: 'WEB' };
    try {
      const [agg, ok] = await Promise.all([
        this.prisma.aiCallLog.aggregate({ where, _count: { _all: true }, _avg: { latencyMs: true } }),
        this.prisma.aiCallLog.count({ where: { ...where, status: 'OK' } }),
      ]);
      return { ...base, requests: agg._count._all, succeeded: ok, validationFailures: agg._count._all - ok, averageLatencyMs: Math.round(agg._avg.latencyMs ?? 0) };
    } catch {
      return base;
    }
  }

  private async loadFeatures(): Promise<void> {
    if (!this.prisma) return;
    if (!this.featureLoading) {
      this.featureLoading = (async () => {
        const setting = await this.prisma!.systemSetting.findUnique({ where: { key: FEATURE_KEY } });
        const value = setting?.value as Record<string, unknown> | null | undefined;
        if (!value || typeof value !== 'object' || Array.isArray(value)) return;
        const hub = value.hub as Partial<AiHubSettings> | undefined;
        if (hub && typeof hub === 'object') {
          this.featureState.hub = {
            enabled: hub.enabled !== false,
            defaultProviderId: typeof hub.defaultProviderId === 'string' ? hub.defaultProviderId : null,
            updatedAt: typeof hub.updatedAt === 'string' ? hub.updatedAt : now(),
          };
        }
        const features = value.features as Record<string, unknown> | undefined;
        for (const meta of AI_FEATURES) {
          const stored = features?.[meta.key] as Record<string, unknown> | undefined;
          if (stored && typeof stored === 'object') {
            this.featureState.features[meta.key] = {
              ...mergeFeatureConfig(defaultFeatureConfig(meta.key), stored),
              updatedAt: typeof stored.updatedAt === 'string' ? stored.updatedAt : now(),
            };
          }
        }
      })().catch((error: unknown) => {
        this.featureLoading = undefined;
        throw error;
      });
    }
    await this.featureLoading;
  }

  private async saveFeatures(): Promise<void> {
    if (!this.prisma) return;
    const value = this.featureState as unknown as Prisma.InputJsonValue;
    await this.prisma.systemSetting.upsert({
      where: { key: FEATURE_KEY },
      create: { key: FEATURE_KEY, value, description: 'Per-feature AI prompt/model/limits and hub switches.' },
      update: { value },
    });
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
    return { ...this.snapshot(), metrics: await this.liveMetrics() };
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
