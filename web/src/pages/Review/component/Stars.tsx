import React from "react";
import { Star } from "@phosphor-icons/react";

/** Read-only star row; `value` may be fractional (rounded to the nearest star). */
const Stars: React.FC<{ value: number; size?: number }> = ({ value, size = 16 }) => (
  <span style={{ display: "inline-flex", gap: 2, color: "#f5a623" }} aria-label={`${value} trên 5 sao`}>
    {[1, 2, 3, 4, 5].map((n) => (
      <Star key={n} size={size} weight={n <= Math.round(value) ? "fill" : "regular"} />
    ))}
  </span>
);

export default Stars;
