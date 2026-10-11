import instance from "../utils/AxiosCustomize";
import type { BackendResponse } from "../types/backend";

export type PlanCostSource = "VND_CATALOG" | "UNKNOWN" | "MANUAL";

export interface ReplacementCandidate {
  entityId: string;
  title: string;
  type: "PLACE" | "RESTAURANT" | "ACCOMMODATION";
  address: string;
  city: string;
  lat: number | null;
  lng: number | null;
  imageUrl: string | null;
  rating: number | null;
  reviewCount: number | null;
  estimatedCostMinor: number;
  costSource: "VND_CATALOG" | "UNKNOWN";
  costNote?: string;
  slug?: string;
  /** VivuGo partner with live inventory (accommodations only). */
  isPartner?: boolean;
  canBook?: boolean;
}

export interface PriceEstimate {
  entityId: string;
  title: string;
  type: string;
  estimatedCostMinor: number;
  costSource: "VND_CATALOG" | "UNKNOWN";
  costNote?: string;
  referenceLabel?: string;
}

export interface BudgetReview {
  totalMinor: number;
  contingencyPct: number;
  contingencyMinor: number;
  withBufferMinor: number;
  budgetMinor: number;
  overBudget: boolean;
  accuracyPct: number;
  knownCount: number;
  unknownCount: number;
  breakdown: {
    accommodationMinor: number;
    foodMinor: number;
    activitiesMinor: number;
    accommodationPct: number;
    foodPct: number;
    activitiesPct: number;
  };
  advice: string[];
  /** Optional model-written tips based only on the numbers above (admin can switch it off). */
  aiAdvice?: string[];
  /** True when the server was unreachable and the numbers were computed locally. */
  computedLocally?: boolean;
}

function unwrap<T>(res: { data: BackendResponse<T> | { data: T } | T }): T {
  const body = res.data as any;
  if (body && typeof body === "object" && "data" in body) return body.data as T;
  return body as T;
}

function toBackendType(type: string): "PLACE" | "RESTAURANT" | "ACCOMMODATION" {
  const t = type.toLowerCase();
  if (t === "hotel") return "ACCOMMODATION";
  if (t === "restaurant") return "RESTAURANT";
  return "PLACE";
}

/** Grounded replacements: same type + same city, never invented. */
export async function suggestReplacements(input: {
  entityId: string;
  type: string;
  city?: string;
  excludeIds?: string[];
  limit?: number;
}): Promise<ReplacementCandidate[]> {
  const rawId = String(input.entityId ?? "").trim();
  if (!rawId) throw new Error("Thiếu mã địa điểm để gợi ý thay thế.");
  const res = await instance.post("/ai/tools/plan.suggest_replacements", {
    entityId: rawId,
    type: toBackendType(input.type),
    ...(input.city ? { city: input.city } : {}),
    ...(input.excludeIds?.length ? { excludeIds: input.excludeIds } : {}),
    limit: input.limit ?? 5,
  });
  const tool = unwrap<{ data: ReplacementCandidate[] }>(res);
  return (tool as any)?.data ?? (tool as unknown as ReplacementCandidate[]);
}

/**
 * Honest price lookup: VND catalog price when present, otherwise UNKNOWN
 * with costNote "Chưa có giá". Never invents a number.
 */
export async function estimatePrice(input: {
  entityId: string;
  type: string;
  city?: string;
}): Promise<PriceEstimate> {
  const rawId = String(input.entityId ?? "").trim();
  if (!rawId) throw new Error("Thiếu mã địa điểm để tra giá.");
  const res = await instance.post("/ai/tools/plan.estimate_price", {
    entityId: rawId,
    type: toBackendType(input.type),
    ...(input.city ? { city: input.city } : {}),
  });
  const tool = unwrap<{ data: PriceEstimate }>(res);
  return (tool as any)?.data ?? (tool as unknown as PriceEstimate);
}

type BudgetItem = { type: string; estimatedCostMinor: number; costSource?: string };

/**
 * Same deterministic arithmetic as the backend `plan.review_budget` tool. Used
 * when the server cannot be reached so the review still works (no AI guessing
 * is involved: every number derives from the plan itself).
 */
export function reviewBudgetLocally(input: { budgetMinor: number; items: BudgetItem[] }): BudgetReview {
  const { items, budgetMinor } = input;
  const sumWhere = (match: (type: string) => boolean) =>
    items
      .filter((item) => match(String(item.type).toUpperCase()))
      .reduce((sum, item) => sum + (Number(item.estimatedCostMinor) || 0), 0);
  const accommodationMinor = sumWhere((t) => t === "ACCOMMODATION" || t === "HOTEL");
  const foodMinor = sumWhere((t) => t === "RESTAURANT");
  const activitiesMinor = sumWhere((t) => !["ACCOMMODATION", "HOTEL", "RESTAURANT"].includes(t));
  const totalMinor = accommodationMinor + foodMinor + activitiesMinor;
  const knownCount = items.filter((item) => item.costSource === "VND_CATALOG" || item.costSource === "MANUAL").length;
  const unknownCount = items.length - knownCount;
  const accuracyPct = items.length > 0 ? Math.round((knownCount / items.length) * 100) : 0;
  const contingencyPct = unknownCount > 0 ? 15 : 10;
  const contingencyMinor = Math.round((totalMinor * contingencyPct) / 100);
  const withBufferMinor = totalMinor + contingencyMinor;
  const raw = [accommodationMinor, foodMinor, activitiesMinor].map((v) => (totalMinor > 0 ? (v / totalMinor) * 100 : 0));
  const floored = raw.map(Math.floor);
  let remainder = totalMinor > 0 ? 100 - floored.reduce((a, b) => a + b, 0) : 0;
  raw
    .map((v, index) => ({ index, frac: v - floored[index] }))
    .sort((a, b) => b.frac - a.frac)
    .forEach((entry) => {
      if (remainder > 0) {
        floored[entry.index] += 1;
        remainder -= 1;
      }
    });
  const overBudget = budgetMinor > 0 && withBufferMinor > budgetMinor;
  const advice: string[] = [];
  if (items.length === 0) advice.push("Chưa có địa điểm nào nên chưa thể đánh giá ngân sách.");
  if (unknownCount > 0)
    advice.push(`${unknownCount} mục chưa có giá — tổng trên chỉ là ước tính một phần, nên nhập giá tay.`);
  if (overBudget)
    advice.push(
      `Tổng kèm dự phòng vượt ngân sách ${Math.round(((withBufferMinor - budgetMinor) / budgetMinor) * 100)}% — hãy đổi chỗ ở/món đắt bằng gợi ý thay thế hoặc giảm hoạt động.`,
    );
  else if (budgetMinor > 0) advice.push("Ngân sách hiện đủ cho tổng ước tính kèm dự phòng.");
  return {
    totalMinor,
    contingencyPct,
    contingencyMinor,
    withBufferMinor,
    budgetMinor,
    overBudget,
    accuracyPct,
    knownCount,
    unknownCount,
    breakdown: {
      accommodationMinor,
      foodMinor,
      activitiesMinor,
      accommodationPct: floored[0],
      foodPct: floored[1],
      activitiesPct: floored[2],
    },
    advice,
    computedLocally: true,
  };
}

export async function reviewBudget(input: { budgetMinor: number; items: BudgetItem[] }): Promise<BudgetReview> {
  try {
    const res = await instance.post("/ai/tools/plan.review_budget", input);
    const tool = unwrap<{ data: BudgetReview }>(res);
    return (tool as any)?.data ?? (tool as unknown as BudgetReview);
  } catch (error: any) {
    // A real HTTP answer (400/401/…) is surfaced; only "no response" falls back.
    if (error?.response) throw error;
    return reviewBudgetLocally(input);
  }
}
