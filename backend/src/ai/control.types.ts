export type AiProvider = 'OPENAI' | 'ANTHROPIC' | 'GOOGLE' | 'DEEPSEEK' | 'OPENAI_COMPATIBLE' | 'GEMINI_COMPATIBLE' | 'HTTP_CUSTOM' | 'MOCK';
export type PromptStatus = 'DRAFT' | 'ACTIVE' | 'ARCHIVED';

export { AI_FEATURE_KEYS } from './ai-features';
export type { AiFeatureKey } from './ai-features';
import type { AiFeatureKey } from './ai-features';

/** Write-only on the wire: the raw key is accepted from the admin form but never returned. */
export interface AiProviderCreateRequest {
  inputPricePer1M?: number;
  outputPricePer1M?: number;
  displayName: string;
  provider: AiProvider;
  modelId: string;
  baseUrl?: string;
  apiKey?: string;
  customHeaders?: Record<string, string>;
  enabled?: boolean;
}

export interface AiProviderUpdateRequest {
  inputPricePer1M?: number | null;
  outputPricePer1M?: number | null;
  displayName?: string;
  modelId?: string;
  baseUrl?: string;
  /** When omitted the stored key is preserved; empty string removes it. */
  apiKey?: string;
  customHeaders?: Record<string, string>;
  enabled?: boolean;
}

export interface AiProviderRecord {
  id: string;
  displayName: string;
  provider: AiProvider;
  modelId: string;
  baseUrl?: string;
  /** Masked form only, e.g. `sk-••••••••1234`; raw key never leaves the server. */
  apiKeyMask?: string;
  hasApiKey: boolean;
  customHeaders?: Record<string, string>;
  enabled: boolean;
  /** Optional USD price per 1M tokens, used only to estimate cost in usage stats. */
  inputPricePer1M?: number;
  outputPricePer1M?: number;
  /** Server-side only: kept out of every response, used by the runner. */
  apiKey?: string;
  updatedAt: string;
}

export interface AiProviderTestResult {
  providerId: string;
  ok: boolean;
  latencyMs: number;
  message: string;
}

export interface AiFeatureAssignment {
  feature: AiFeatureKey;
  providerId: string | null;
  modelId?: string;
  updatedAt: string;
}

export interface AiProviderConfig {
  id: string;
  provider: AiProvider;
  modelRef: string;
  secretRef: string;
  enabled: boolean;
  maxTokens: number;
  temperature: number;
  updatedAt: string;
}

export interface PromptVersion {
  id: string;
  key: string;
  version: number;
  status: PromptStatus;
  template: string;
  safetyNotes: string[];
  createdAt: string;
  activatedAt?: string;
}

export interface AiToolPolicy {
  tool: string;
  enabled: boolean;
  allowedActors: string[];
  timeoutMs: number;
  maxRetries: number;
  schemaVersion: string;
}

export interface AiMetricSnapshot {
  window: '24H';
  requests: number;
  succeeded: number;
  validationFailures: number;
  averageLatencyMs: number;
  estimatedCostMinor: number;
  currency: 'VND';
}

export interface AiControlSnapshot {
  providers: readonly AiProviderConfig[];
  prompts: readonly PromptVersion[];
  toolPolicies: readonly AiToolPolicy[];
  metrics: AiMetricSnapshot;
}

export interface PlaygroundRequest {
  promptKey: string;
  input: Record<string, unknown>;
  tool: string;
}

export interface PlaygroundResponse {
  traceId: string;
  promptVersion: number;
  tool: string;
  status: 'SUCCEEDED' | 'BLOCKED';
  redactedInput: Record<string, unknown>;
  message: string;
  latencyMs: number;
}
