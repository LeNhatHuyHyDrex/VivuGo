import instance from "../utils/AxiosCustomize";

/**
 * Best-effort interaction logging (`POST /v1/interactions`).
 * Never throws, never blocks the UI, drops silently for guests.
 * Only client-owned events are sent; favorite/add_to_trip/book/reserve/review are logged by the server.
 */
export type InteractionEntityType = "PLACE" | "RESTAURANT" | "ACCOMMODATION";
export type ClientInteractionEvent = "impression" | "view_detail" | "dismiss" | "survey_like" | "survey_dislike";
export type InteractionSurface = "home" | "explore" | "stays" | "for_you" | "planner" | "survey" | "detail";

export interface InteractionInput {
  entityType: InteractionEntityType;
  entityId: string;
  event: ClientInteractionEvent;
  surface?: InteractionSurface;
  context?: { city?: string; position?: number; [key: string]: unknown };
  modelVersion?: string;
}

interface QueuedEvent extends InteractionInput {
  clientEventId: string;
}

const FLUSH_INTERVAL_MS = 5_000;
const FLUSH_AT = 20;
const MAX_BATCH = 50;
const MAX_QUEUE = 200;
const BACKOFF_MS = 30_000;

let queue: QueuedEvent[] = [];
let signedIn = false;
let timer: ReturnType<typeof setTimeout> | null = null;
let blockedUntil = 0;
let inFlight = false;
let listenersAttached = false;
const seen = new Set<string>();

export function newClientEventId(): string {
  try {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  } catch {
    /* fall through */
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}

function attachListeners() {
  if (listenersAttached || typeof window === "undefined") return;
  listenersAttached = true;
  const onHide = () => {
    if (document.visibilityState === "hidden") void flushInteractions();
  };
  document.addEventListener("visibilitychange", onHide);
  window.addEventListener("pagehide", () => void flushInteractions());
}

export function setInteractionSignedIn(value: boolean) {
  signedIn = value;
  if (!value) {
    queue = [];
    seen.clear();
  }
}

function schedule() {
  if (timer) return;
  timer = setTimeout(() => {
    timer = null;
    void flushInteractions();
  }, FLUSH_INTERVAL_MS);
}

export function logInteraction(input: InteractionInput, options: { dedupeKey?: string } = {}): void {
  try {
    if (!signedIn || !input.entityId) return;
    if (options.dedupeKey) {
      if (seen.has(options.dedupeKey)) return;
      seen.add(options.dedupeKey);
    }
    attachListeners();
    if (queue.length >= MAX_QUEUE) queue.shift();
    queue.push({ ...input, clientEventId: newClientEventId() });
    if (queue.length >= FLUSH_AT) void flushInteractions();
    else schedule();
  } catch {
    /* logging must never break the UI */
  }
}

export async function flushInteractions(): Promise<void> {
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
  try {
    if (!signedIn || inFlight || queue.length === 0) return;
    if (Date.now() < blockedUntil) {
      schedule();
      return;
    }
    inFlight = true;
    const batch = queue.splice(0, MAX_BATCH);
    try {
      await instance.post("/interactions", { events: batch });
    } catch (error) {
      const status = (error as { response?: { status?: number } })?.response?.status;
      if (status === 429) {
        blockedUntil = Date.now() + BACKOFF_MS;
        queue = [...batch, ...queue].slice(0, MAX_QUEUE);
      } else if (!status || status >= 500) {
        // Transient: requeue once-ish, bounded by MAX_QUEUE.
        queue = [...batch, ...queue].slice(0, MAX_QUEUE);
        blockedUntil = Date.now() + BACKOFF_MS;
      }
      // other 4xx: drop the batch
    } finally {
      inFlight = false;
    }
    if (queue.length > 0) schedule();
  } catch {
    inFlight = false;
  }
}

/** Test helper. */
export function __resetInteractionLogger() {
  queue = [];
  seen.clear();
  blockedUntil = 0;
  inFlight = false;
  signedIn = false;
  if (timer) clearTimeout(timer);
  timer = null;
}
export function __queueLength() {
  return queue.length;
}
