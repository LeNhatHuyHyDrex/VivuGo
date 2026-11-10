import React from "react";
import { useImpression } from "../../../hooks/useImpression";
import type { InteractionEntityType, InteractionSurface } from "../../../services/interactionLogger";

interface Props {
  entityType: InteractionEntityType;
  entityId: string;
  surface: InteractionSurface;
  city?: string;
  position?: number;
}

/** Invisible overlay for a `position: relative` card; logs one impression when 50% visible for 1 s. */
const ImpressionSentinel: React.FC<Props> = ({ entityType, entityId, surface, city, position }) => {
  const ref = useImpression({ entityType, entityId, surface, city, position });
  return <div ref={ref} aria-hidden="true" style={{ position: "absolute", inset: 0, pointerEvents: "none" }} />;
};

export default ImpressionSentinel;
