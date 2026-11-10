export const ENTITY_TYPES = ['PLACE', 'RESTAURANT', 'ACCOMMODATION'] as const;
export type InteractionEntityType = (typeof ENTITY_TYPES)[number];

/** Events a client may report (ml/SPEC.md 3.3 / 3.1b). Everything else is server-written only. */
export const CLIENT_EVENTS = ['impression', 'view_detail', 'dismiss', 'survey_like', 'survey_dislike'] as const;
export const SERVER_EVENTS = [
  'favorite',
  'unfavorite',
  'add_to_trip',
  'remove_from_trip',
  'book',
  'reserve',
  'review_positive',
  'review_negative',
] as const;
export const ALL_EVENTS: readonly string[] = [...CLIENT_EVENTS, ...SERVER_EVENTS];

export type InteractionEventName = (typeof CLIENT_EVENTS)[number] | (typeof SERVER_EVENTS)[number];

export interface InteractionInput {
  entityType: InteractionEntityType;
  /** UUID or catalog slug. */
  entityId: string;
  event: InteractionEventName;
  surface?: string | null;
  context?: Record<string, unknown> | null;
  modelVersion?: string | null;
  clientEventId?: string | null;
}

export interface RecordResult {
  accepted: number;
  dropped: number;
}

export const MAX_BATCH = 50;
export const RATE_LIMIT_EVENTS = 300;
export const RATE_LIMIT_WINDOW_MS = 5 * 60 * 1000;
