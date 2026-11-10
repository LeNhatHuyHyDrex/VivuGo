import React from "react";
import {
  MapPin,
  Star,
  StarHalf,
  ShareNetwork,
  Heart,
  BookmarkSimple,
} from "phosphor-react";

import styles from "./DestHero.module.scss";
import AddressDisplay from "../../../../components/Ui/AddressDisplay/AddressDisplay";
import { useFavorite } from "../../../../hooks/useFavorite";
import type { Destination } from "../../../../services/destinationService";

const DestHero: React.FC<{ data: Destination }> = ({ data }) => {
  const { isFavorite, toggle, busy } = useFavorite(
    data.catalog?.type,
    data.catalog ? String(data.id) : undefined,
  );

  return (
    <div className={styles.destHero} data-aos="zoom-out">
      <img 
        src={data.heroImage} 
        alt={data.name} 
        className={styles.heroBgImg} 
        onError={(e) => {
          e.currentTarget.style.display = "none";
        }}
      />
      <div className={styles.heroOverlay} />
      <div className={styles.heroContent}>
        <div className={styles.locationTag}>
          <MapPin size={18} weight="fill" /> <AddressDisplay address={data.location} className={styles.addressText} />
        </div>
        <h1 className={styles.heroTitle}>{data.name}</h1>
        <div className={styles.heroMeta}>
          <div className={styles.heroRating}>
            {(() => {
              // The header rating is the provider's, not VivuGo community reviews: say where it comes from.
              const provenance = `${data.catalog?.provenance?.sourceKind ?? ""} ${data.catalog?.provenance?.provider ?? ""}`.toLowerCase();
              const sourceSuffix = /google|serp/.test(provenance)
                ? " trên Google"
                : " theo nguồn tổng hợp";
              const value = Number.parseFloat(data.rating);
              const isKnown = Number.isFinite(value) && value > 0;
              if (!isKnown) {
                return <span>Chưa có đánh giá</span>;
              }
              const clamped = Math.min(5, Math.max(0, value));
              return (
                <>
                  <div className={styles.stars} role="img" aria-label={`Đánh giá ${clamped.toFixed(1)} trên 5`}>
                    {[...Array(5)].map((_, i) => {
                      if (clamped >= i + 1) {
                        return <Star key={i} size={18} weight="fill" color="#33d7d1" />;
                      }
                      if (clamped >= i + 0.5) {
                        return <StarHalf key={i} size={18} weight="fill" color="#33d7d1" />;
                      }
                      return <Star key={i} size={18} color="#33d7d1" />;
                    })}
                  </div>
                  <span>
                    {clamped.toFixed(1)} ({data.reviews} đánh giá{sourceSuffix})
                  </span>
                </>
              );
            })()}
          </div>
          <div className={styles.heroCategory}>{data.category}</div>
        </div>
      </div>

      <div className={styles.heroActions}>
        <button 
          className={styles.btnIconCircle} 
          title="Chia sẻ địa điểm"
          aria-label="Chia sẻ địa điểm này"
        >
          <div className={styles.btnIcon}>
            <ShareNetwork weight="bold" />
          </div>
        </button>
        <button
          className={`${styles.btnIconCircle} ${isFavorite ? styles.activeHeart : ""}`}
          onClick={() => void toggle()}
          disabled={busy}
          aria-pressed={isFavorite}
          title={isFavorite ? "Bỏ yêu thích" : "Yêu thích"}
          aria-label={isFavorite ? "Bỏ yêu thích địa điểm này" : "Yêu thích địa điểm này"}
        >
          <div className={styles.btnIcon}>
            <Heart
              weight={isFavorite ? "fill" : "bold"}
              color={isFavorite ? "#ef4444" : "currentColor"}
            />
          </div>
        </button>
        <button 
          className={styles.btnIconCircle}
          title="Lưu địa điểm"
          aria-label="Lưu địa điểm này vào danh sách"
        >
          <div className={styles.btnIcon}>
            <BookmarkSimple weight="bold" />
          </div>
        </button>
      </div>
    </div>
  );
};

export default DestHero;
