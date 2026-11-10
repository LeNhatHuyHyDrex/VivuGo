import { ApiError, isAuthRequiredError } from '@/lib/api-client';

export type FeatureKey = 'chatbot.web' | 'ai.planner' | 'plan.review_budget' | 'plan.suggest_replacements' | 'plan.estimate_price' | 'personalization.ranker';
export type FeatureKind = 'LLM' | 'HYBRID' | 'RULES';

export interface KnowledgeBlock {
  id: string;
  title: string;
  content: string;
  enabled: boolean;
}

export interface FeatureConfig {
  enabled: boolean;
  providerId: string | null;
  model?: string;
  systemPrompt: string;
  temperature: number;
  maxTokens: number;
  timeoutMs: number;
  historyTurns: number;
  maxInputChars: number;
  blockedPhrases: string[];
  knowledge: KnowledgeBlock[];
  updatedAt: string;
}

export interface Feature {
  key: FeatureKey;
  name: string;
  description: string;
  location: string;
  kind: FeatureKind;
  supports: { prompt: boolean; model: boolean; history: boolean; knowledge: boolean };
  config: FeatureConfig;
  effectiveProvider: { id: string; name: string; model: string; inherited: boolean } | null;
  stats7d: { calls: number; successRate: number | null; tokens: number; avgLatencyMs: number | null };
}

export const PROVIDER_TYPES = ['OPENAI', 'ANTHROPIC', 'GOOGLE', 'DEEPSEEK', 'OPENAI_COMPATIBLE', 'GEMINI_COMPATIBLE', 'HTTP_CUSTOM', 'MOCK'] as const;
export type ProviderType = (typeof PROVIDER_TYPES)[number];

export const PROVIDER_LABEL: Record<ProviderType, string> = {
  OPENAI: 'OpenAI',
  ANTHROPIC: 'Claude (Anthropic)',
  GOOGLE: 'Gemini (Google)',
  DEEPSEEK: 'DeepSeek',
  OPENAI_COMPATIBLE: 'OpenAI-compatible (9Router, OpenRouter…)',
  GEMINI_COMPATIBLE: 'Gemini-compatible',
  HTTP_CUSTOM: 'HTTP tùy chỉnh',
  MOCK: 'Mock (chỉ để thử)',
};

export const BUILTIN_PROVIDERS: readonly ProviderType[] = ['OPENAI', 'ANTHROPIC', 'GOOGLE', 'DEEPSEEK', 'MOCK'];

export interface Provider {
  id: string;
  displayName: string;
  provider: ProviderType;
  modelId: string;
  baseUrl?: string;
  apiKeyMask?: string;
  hasApiKey: boolean;
  customHeaders?: Record<string, string>;
  enabled: boolean;
  inputPricePer1M?: number;
  outputPricePer1M?: number;
  updatedAt: string;
}

export interface HubSettings {
  enabled: boolean;
  defaultProviderId: string | null;
  updatedAt: string;
}

export interface Hub {
  settings: HubSettings;
  features: Feature[];
  providers: Provider[];
}

export interface CallLog {
  id: string;
  feature: string;
  featureName: string;
  source: 'WEB' | 'PLAYGROUND';
  providerId: string | null;
  model: string | null;
  status: 'OK' | 'ERROR' | 'DISABLED' | 'BLOCKED' | 'NO_PROVIDER';
  inputPreview: string | null;
  outputPreview: string | null;
  promptTokens: number;
  completionTokens: number;
  tokensEstimated: boolean;
  latencyMs: number;
  error: string | null;
  createdAt: string;
}

export interface Usage {
  range: string;
  totals: { calls: number; ok: number; promptTokens: number; completionTokens: number; estimatedShare: number; avgLatencyMs: number; costUsd: number | null; last24hTokens: number };
  series: Array<{ day: string; promptTokens: number; completionTokens: number; calls: number }>;
  byModel: Array<{ model: string; tokens: number; calls: number }>;
  byFeature: Array<{ feature: string; name: string; tokens: number; calls: number }>;
}

export const KIND_LABEL: Record<FeatureKind, { text: string; badge: string }> = {
  LLM: { text: 'Mô hình AI', badge: 'badge-violet' },
  HYBRID: { text: 'Quy tắc + AI', badge: 'badge-sky' },
  RULES: { text: 'Quy tắc', badge: 'badge-slate' },
};

export const STATUS_LABEL: Record<CallLog['status'], { text: string; badge: string }> = {
  OK: { text: 'Thành công', badge: 'badge-green' },
  ERROR: { text: 'Lỗi', badge: 'badge-red' },
  DISABLED: { text: 'Đang tắt', badge: 'badge-slate' },
  BLOCKED: { text: 'Bị chặn', badge: 'badge-amber' },
  NO_PROVIDER: { text: 'Chưa có AI', badge: 'badge-amber' },
};

export function describeError(caught: unknown, fallback: string): string {
  if (caught instanceof ApiError) {
    if (caught.status === 401) return 'Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.';
    if (isAuthRequiredError(caught)) return 'Tài khoản chưa có quyền Chủ hệ thống để quản lý AI.';
    return caught.message || fallback;
  }
  return fallback;
}

export const fmt = (n: number) => n.toLocaleString('vi-VN');
