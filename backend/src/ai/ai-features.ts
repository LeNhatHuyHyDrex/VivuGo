/**
 * Catalogue of every AI touch-point that actually exists on the VivuGo web, and the
 * admin-editable configuration each one carries. The admin "Trung tâm AI" renders exactly
 * this list, so a new AI spot on the web must be added here to become controllable.
 */

export type AiFeatureKind =
  /** Calls an LLM; admin picks the provider/model and owns the prompt. */
  | 'LLM'
  /** Deterministic rules with an optional LLM layer (e.g. written advice on top of computed numbers). */
  | 'HYBRID'
  /** Pure rules/ranking — no model; admin can only switch it on/off. */
  | 'RULES';

export const AI_FEATURE_KEYS = [
  'personalization.ranker',
  'chatbot.web',
  'ai.planner',
  'plan.review_budget',
  'plan.suggest_replacements',
  'plan.estimate_price',
] as const;
export type AiFeatureKey = (typeof AI_FEATURE_KEYS)[number];

export interface AiKnowledgeBlock {
  id: string;
  title: string;
  content: string;
  enabled: boolean;
}

export interface AiFeatureConfig {
  enabled: boolean;
  /** null = use the default provider. */
  providerId: string | null;
  /** Optional model override sent instead of the provider's default model id. */
  model?: string;
  systemPrompt: string;
  temperature: number;
  maxTokens: number;
  timeoutMs: number;
  /** Chat only: how many previous turns are sent with each question. */
  historyTurns: number;
  /** Longest user input accepted; longer input is truncated before it reaches the model. */
  maxInputChars: number;
  /** Phrases that make the request be refused before any model call (case-insensitive). */
  blockedPhrases: string[];
  /** Admin-written facts appended to the system prompt, in order (RAG-lite). */
  knowledge: AiKnowledgeBlock[];
  updatedAt: string;
}

export interface AiFeatureMeta {
  key: AiFeatureKey;
  name: string;
  description: string;
  /** Where a visitor meets this feature on the web. */
  location: string;
  kind: AiFeatureKind;
  /** Which config fields make sense in the admin form. */
  supports: { prompt: boolean; model: boolean; history: boolean; knowledge: boolean };
}

export const AI_FEATURES: AiFeatureMeta[] = [
  { key: 'personalization.ranker', name: 'Xếp hạng cá nhân hóa', description: 'Xếp hạng địa điểm theo sở thích và lịch sử.', location: 'Gợi ý và lịch trình', kind: 'RULES', supports: { prompt: false, model: false, history: false, knowledge: false } },
  {
    key: 'chatbot.web',
    name: 'Trợ lý chat AI',
    description: 'Trả lời câu hỏi du lịch dựa trên dữ liệu địa điểm thật của VivuGo.',
    location: 'Nút AI nổi ở góc phải mọi trang',
    kind: 'LLM',
    supports: { prompt: true, model: true, history: true, knowledge: true },
  },
  {
    key: 'ai.planner',
    name: 'Lên lịch trình AI',
    description: 'AI đề xuất chỗ ở, nhóm địa điểm theo ngày, chủ đề và lý do; backend xếp giờ và kiểm tra lại.',
    location: 'Trang Lên kế hoạch → Tạo lịch trình',
    kind: 'HYBRID',
    supports: { prompt: true, model: true, history: false, knowledge: true },
  },
  {
    key: 'plan.review_budget',
    name: 'Phân tích ngân sách',
    description: 'Tính chi phí theo hạng mục; nếu gắn mô hình, AI viết thêm lời khuyên dựa trên đúng các con số đó.',
    location: 'Chi tiết lịch trình → Phân tích ngân sách',
    kind: 'HYBRID',
    supports: { prompt: true, model: true, history: false, knowledge: false },
  },
  {
    key: 'plan.suggest_replacements',
    name: 'Gợi ý thay thế địa điểm',
    description: 'Xếp hạng địa điểm gần, cùng loại để thay thế (quy tắc, không dùng mô hình).',
    location: 'Chi tiết lịch trình → Đổi địa điểm',
    kind: 'RULES',
    supports: { prompt: false, model: false, history: false, knowledge: false },
  },
  {
    key: 'plan.estimate_price',
    name: 'Ước tính giá',
    description: 'Lấy giá từ catalog cho từng mục; không có giá thì giữ "Chưa có giá" (quy tắc).',
    location: 'Chi tiết lịch trình → Chi phí',
    kind: 'RULES',
    supports: { prompt: false, model: false, history: false, knowledge: false },
  },
];

const PROMPTS: Record<AiFeatureKey, string> = {
  'personalization.ranker': '',
  'chatbot.web':
    'Bạn là trợ lý du lịch VivuGo, trả lời NGẮN GỌN bằng tiếng Việt, thân thiện, xưng "mình", gọi người dùng là "bạn".\n' +
    '## Quy tắc\n' +
    '- CHỈ dùng thông tin trong DANH SÁCH địa điểm và phần KIẾN THỨC được cung cấp.\n' +
    '- Không bịa địa điểm, giá, giờ mở cửa hay tình trạng phòng. Không có thông tin thì nói thẳng là chưa có dữ liệu.\n' +
    '- Không hỏi hay nhận mật khẩu, mã OTP, số thẻ.\n' +
    '- Khi phù hợp, kết thúc bằng một gợi ý bước tiếp theo ngắn (ví dụ: dùng tính năng Lên kế hoạch).',
  'ai.planner':
    'Bạn là chuyên gia lập lịch trình du lịch Việt Nam. Du khách thuê MỘT chỗ ở cho cả chuyến, mỗi ngày xuất phát từ chỗ ở rồi về lại. ' +
    'CHỈ dùng các mục trong danh sách, tham chiếu bằng mã (S=chỗ ở, P=địa điểm, R=quán ăn). ' +
    'Gom các địa điểm GẦN NHAU (theo tọa độ) vào cùng một ngày, mỗi địa điểm chỉ dùng MỘT lần, mỗi ngày 2-3 địa điểm và 2 quán ăn (trưa, tối) gần khu vực đó. ' +
    'Chọn chỗ ở hợp ngân sách (không quá ~40% tổng ngân sách) và hợp sở thích.',
  'plan.review_budget':
    'Bạn là cố vấn tài chính du lịch. Dựa DUY NHẤT vào các con số được cung cấp, viết tối đa 3 lời khuyên ngắn (mỗi lời khuyên 1 câu, tiếng Việt). ' +
    'Không bịa giá, không nêu con số không có trong dữ liệu. Trả về mỗi lời khuyên trên một dòng, không đánh số.',
  'plan.suggest_replacements': '',
  'plan.estimate_price': '',
};

const DEFAULTS: Record<AiFeatureKey, Omit<AiFeatureConfig, 'systemPrompt' | 'updatedAt'>> = {
  'personalization.ranker': { enabled: true, providerId: null, temperature: 0, maxTokens: 0, timeoutMs: 0, historyTurns: 0, maxInputChars: 0, blockedPhrases: [], knowledge: [] },
  'chatbot.web': { enabled: true, providerId: null, temperature: 0.4, maxTokens: 600, timeoutMs: 30_000, historyTurns: 6, maxInputChars: 1000, blockedPhrases: [], knowledge: [] },
  'ai.planner': { enabled: true, providerId: null, temperature: 0.3, maxTokens: 1800, timeoutMs: 75_000, historyTurns: 0, maxInputChars: 4000, blockedPhrases: [], knowledge: [] },
  'plan.review_budget': { enabled: true, providerId: null, temperature: 0.3, maxTokens: 300, timeoutMs: 15_000, historyTurns: 0, maxInputChars: 4000, blockedPhrases: [], knowledge: [] },
  'plan.suggest_replacements': { enabled: true, providerId: null, temperature: 0, maxTokens: 0, timeoutMs: 0, historyTurns: 0, maxInputChars: 0, blockedPhrases: [], knowledge: [] },
  'plan.estimate_price': { enabled: true, providerId: null, temperature: 0, maxTokens: 0, timeoutMs: 0, historyTurns: 0, maxInputChars: 0, blockedPhrases: [], knowledge: [] },
};

export function defaultFeatureConfig(key: AiFeatureKey): AiFeatureConfig {
  return { ...DEFAULTS[key], blockedPhrases: [], knowledge: [], systemPrompt: PROMPTS[key], updatedAt: new Date(0).toISOString() };
}

export const featureMeta = (key: string): AiFeatureMeta | undefined => AI_FEATURES.find((f) => f.key === key);

const clamp = (value: unknown, min: number, max: number, fallback: number) => {
  const n = Number(value);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};

/** Merge a stored/patch value over the current config, validating every field. */
export function mergeFeatureConfig(current: AiFeatureConfig, patch: unknown): AiFeatureConfig {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) return current;
  const p = patch as Record<string, unknown>;
  const knowledge = Array.isArray(p.knowledge)
    ? p.knowledge
        .filter((b): b is Record<string, unknown> => !!b && typeof b === 'object')
        .slice(0, 30)
        .map((b, i) => ({
          id: typeof b.id === 'string' && b.id ? b.id.slice(0, 40) : `kb_${Date.now().toString(36)}_${i}`,
          title: String(b.title ?? '').trim().slice(0, 120) || `Khối ${i + 1}`,
          content: String(b.content ?? '').slice(0, 4000),
          enabled: b.enabled !== false,
        }))
    : current.knowledge;
  return {
    enabled: typeof p.enabled === 'boolean' ? p.enabled : current.enabled,
    providerId: p.providerId === null ? null : typeof p.providerId === 'string' && p.providerId ? p.providerId : current.providerId,
    model: p.model === null || p.model === '' ? undefined : typeof p.model === 'string' ? p.model.trim().slice(0, 120) : current.model,
    systemPrompt: typeof p.systemPrompt === 'string' ? p.systemPrompt.slice(0, 12_000) : current.systemPrompt,
    temperature: p.temperature === undefined ? current.temperature : clamp(p.temperature, 0, 2, current.temperature),
    maxTokens: p.maxTokens === undefined ? current.maxTokens : Math.round(clamp(p.maxTokens, 0, 8192, current.maxTokens)),
    timeoutMs: p.timeoutMs === undefined ? current.timeoutMs : Math.round(clamp(p.timeoutMs, 0, 120_000, current.timeoutMs)),
    historyTurns: p.historyTurns === undefined ? current.historyTurns : Math.round(clamp(p.historyTurns, 0, 20, current.historyTurns)),
    maxInputChars: p.maxInputChars === undefined ? current.maxInputChars : Math.round(clamp(p.maxInputChars, 0, 20_000, current.maxInputChars)),
    blockedPhrases: Array.isArray(p.blockedPhrases)
      ? p.blockedPhrases.map((x) => String(x).trim()).filter(Boolean).slice(0, 50)
      : current.blockedPhrases,
    knowledge,
    updatedAt: current.updatedAt,
  };
}

/** System prompt as the model actually receives it: base prompt + enabled knowledge blocks. */
export function assembleSystemPrompt(config: AiFeatureConfig): string {
  const blocks = config.knowledge.filter((b) => b.enabled && b.content.trim());
  if (blocks.length === 0) return config.systemPrompt;
  return `${config.systemPrompt}\n\n<kien_thuc>\n${blocks.map((b, i) => `--- Khối ${i + 1}: ${b.title} ---\n${b.content.trim()}`).join('\n\n')}\n</kien_thuc>`;
}

/** Rough token estimate (≈ 4 chars/token for mixed Vietnamese/ASCII) when a provider reports no usage. */
export const estimateTokens = (text: string): number => Math.ceil(text.length / 4);
