import { useCallback, useEffect, useRef } from "react";
import {
  logInteraction,
  type InteractionEntityType,
  type InteractionSurface,
} from "../services/interactionLogger";

interface ImpressionTarget {
  entityType: InteractionEntityType;
  entityId: string;
  surface: InteractionSurface;
  city?: string;
  position?: number;
}

/**
 * Callback ref: logs one `impression` once the element is >=50% visible for >=1 s
 * (deduplicated per surface+entity for the page session).
 */
export function useImpression(target: ImpressionTarget | null) {
  const observerRef = useRef<IntersectionObserver | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const targetRef = useRef(target);
  useEffect(() => {
    targetRef.current = target;
  });

  const cleanup = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = null;
    observerRef.current?.disconnect();
    observerRef.current = null;
  }, []);

  useEffect(() => cleanup, [cleanup]);

  return useCallback(
    (node: Element | null) => {
      cleanup();
      if (!node || typeof IntersectionObserver === "undefined") return;
      const observer = new IntersectionObserver(
        (entries) => {
          const visible = entries.some((e) => e.isIntersecting && e.intersectionRatio >= 0.5);
          if (timerRef.current) {
            clearTimeout(timerRef.current);
            timerRef.current = null;
          }
          if (!visible) return;
          timerRef.current = setTimeout(() => {
            const t = targetRef.current;
            if (!t) return;
            logInteraction(
              {
                entityType: t.entityType,
                entityId: t.entityId,
                event: "impression",
                surface: t.surface,
                context: { city: t.city, position: t.position },
              },
              { dedupeKey: `imp|${t.surface}|${t.entityId}` },
            );
            cleanup();
          }, 1000);
        },
        { threshold: [0, 0.5] },
      );
      observer.observe(node);
      observerRef.current = observer;
    },
    [cleanup],
  );
}
