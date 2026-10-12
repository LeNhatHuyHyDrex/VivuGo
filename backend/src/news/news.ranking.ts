export const NEWS_HALF_LIFE_DAYS = 3;
export const FEATURED_BONUS = 5;
export const PREFERENCE_BOOST = 0.3;

export interface RankInput {
  likeCount: number;
  viewCount: number;
  isFeatured: boolean;
  publishedAt: Date | null;
  createdAt: Date;
}

/**
 * Recommended score = (likes*3 + ln(views+1)*2 + featured bonus + 1) * 0.5^(ageDays/halfLife)
 * with an optional mild multiplicative boost when the post matches viewer preferences.
 * The +1 keeps brand-new zero-engagement posts ordered by recency.
 */
export function recommendedScore(row: RankInput, now: Date, preferenceMatch = false): number {
  const base =
    row.likeCount * 3 + Math.log(row.viewCount + 1) * 2 + (row.isFeatured ? FEATURED_BONUS : 0) + 1;
  const ageDays = Math.max(0, (now.getTime() - (row.publishedAt ?? row.createdAt).getTime()) / 86_400_000);
  const decay = Math.pow(0.5, ageDays / NEWS_HALF_LIFE_DAYS);
  return base * decay * (preferenceMatch ? 1 + PREFERENCE_BOOST : 1);
}
