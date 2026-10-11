import React, { useEffect, useState } from "react";
import { X, Bed, Handshake, Star, SpinnerGap } from "@phosphor-icons/react";
import { suggestReplacements, type ReplacementCandidate } from "../../../../services/planToolService";
import { apiErrorMessage } from "../../../../utils/apiError";
import { formatVnd } from "../../itineraryModel";
import type { LodgingStay } from "../../types";
import styles from "./LodgingSwapModal.module.scss";

interface Props {
  current: LodgingStay;
  budget: number;
  onClose: () => void;
  onPick: (candidate: ReplacementCandidate) => void;
}

const LodgingSwapModal: React.FC<Props> = ({ current, budget, onClose, onPick }) => {
  const [list, setList] = useState<ReplacementCandidate[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      if (!current.entityId) {
        setError("Chỗ ở này chưa có mã catalog nên chưa gợi ý được lựa chọn thay thế.");
        setLoading(false);
        return;
      }
      try {
        const result = await suggestReplacements({
          entityId: String(current.entityId),
          type: "hotel",
          city: current.city,
          limit: 8,
        });
        if (!cancelled) setList(result);
      } catch (e) {
        if (!cancelled) setError(apiErrorMessage(e, "Chưa tải được gợi ý chỗ ở."));
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [current.entityId, current.city]);

  const stayTotal = (c: ReplacementCandidate) => c.estimatedCostMinor * current.nights * current.rooms;
  // Partners first (they can be booked right away), then cheapest known price.
  const sorted = [...list].sort(
    (a, b) =>
      Number(b.canBook === true) - Number(a.canBook === true) ||
      (a.estimatedCostMinor || Number.MAX_SAFE_INTEGER) - (b.estimatedCostMinor || Number.MAX_SAFE_INTEGER),
  );

  return (
    <div className={styles.overlay} onClick={onClose}>
      <div className={styles.modal} onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Đổi chỗ ở">
        <header>
          <div>
            <h3>Đổi chỗ ở</h3>
            <p>
              Áp dụng cho cả chuyến · {current.nights} đêm · {current.rooms} phòng
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Đóng">
            <X size={20} weight="bold" />
          </button>
        </header>

        <div className={styles.list}>
          {loading && (
            <div className={styles.state}>
              <SpinnerGap size={22} className={styles.spin} /> Đang tìm chỗ ở phù hợp…
            </div>
          )}
          {!loading && error && <div className={styles.state}>{error}</div>}
          {!loading && !error && sorted.length === 0 && (
            <div className={styles.state}>Chưa có chỗ ở thay thế trong khu vực này.</div>
          )}
          {sorted.map((c) => {
            const known = c.estimatedCostMinor > 0;
            const total = stayTotal(c);
            return (
              <article key={c.entityId} className={styles.item}>
                <div className={styles.thumb}>
                  {c.imageUrl ? <img src={c.imageUrl} alt={c.title} /> : <Bed size={26} weight="duotone" />}
                </div>
                <div className={styles.text}>
                  <h4>{c.title}</h4>
                  <p>{c.address}</p>
                  <div className={styles.tags}>
                    {typeof c.rating === "number" && c.rating > 0 && (
                      <span className={styles.rating}>
                        <Star size={12} weight="fill" /> {c.rating.toFixed(1)}
                      </span>
                    )}
                    {c.canBook ? (
                      <span className={styles.partner}>
                        <Handshake size={12} weight="fill" /> Đặt phòng được trên VivuGo
                      </span>
                    ) : (
                      <span className={styles.muted}>Chỉ để tham khảo</span>
                    )}
                  </div>
                </div>
                <div className={styles.side}>
                  {known ? (
                    <>
                      <b>{formatVnd(total)}</b>
                      <span>{formatVnd(c.estimatedCostMinor)}/đêm</span>
                      {budget > 0 && total > budget * 0.4 && <em>Vượt ~40% ngân sách</em>}
                    </>
                  ) : (
                    <b className={styles.unknown}>Chưa có giá</b>
                  )}
                  <button type="button" onClick={() => onPick(c)}>
                    Chọn
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default LodgingSwapModal;
