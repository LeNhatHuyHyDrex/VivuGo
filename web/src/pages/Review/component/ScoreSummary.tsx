import React from "react";
import Stars from "./Stars";
import styles from "../Community.module.scss";
import type { RatingSummary } from "../../../services/communityService";

/** Big average + per-star bars, computed by the backend from published entries only. */
const ScoreSummary: React.FC<{ summary: RatingSummary | null; noun: string }> = ({ summary, noun }) => {
  const count = summary?.count ?? 0;
  return (
    <>
      <div className={styles.bigScore}>
        <span className={styles.score}>{count > 0 ? summary!.avg.toFixed(1) : "—"}</span>
        <div className={styles.scoreMeta}>
          <Stars value={count > 0 ? summary!.avg : 0} size={20} />
          <span>{count > 0 ? `${count} ${noun}` : `Chưa có ${noun}`}</span>
        </div>
      </div>
      <div className={styles.bars}>
        {([5, 4, 3, 2, 1] as const).map((star) => {
          const n = summary?.distribution?.[star] ?? 0;
          return (
            <div key={star} className={styles.bar}>
              <span>{star} ★</span>
              <span className={styles.track}>
                <span className={styles.fill} style={{ width: count > 0 ? `${(n / count) * 100}%` : 0, display: "block" }} />
              </span>
              <span>{n}</span>
            </div>
          );
        })}
      </div>
    </>
  );
};

export default ScoreSummary;
