export type AiProvider = 'OPENAI' | 'ANTHROPIC' | 'GOOGLE' | 'MOCK';
export type PromptStatus = 'DRAFT' | 'ACTIVE' | 'ARCHIVED';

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
