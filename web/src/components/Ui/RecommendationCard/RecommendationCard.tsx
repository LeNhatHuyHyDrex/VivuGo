import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import styles from "./RecommendationCard.module.scss";
import type { AIRecommendation } from "../../../services/aiRecommendationService";
import { anhmatdinh } from "../../../assets/images/img";

interface RecommendationCardProps {
  item: AIRecommendation;
}

const RecommendationCard: React.FC<RecommendationCardProps> = ({ item }) => {
  const navigate = useNavigate();
  const [imgSrc, setImgSrc] = useState(item.image || anhmatdinh);

  React.useEffect(() => {
    setImgSrc(item.image || anhmatdinh);
  }, [item.image]);

  return (
    <div
      className={styles.miniCard}
      role="link"
      tabIndex={0}
      onClick={() => navigate(`/catalog/${encodeURIComponent(item.slug)}`)}
      onKeyDown={(e) => e.key === "Enter" && navigate(`/catalog/${encodeURIComponent(item.slug)}`)}
    >
      <span className={styles.rankBg}>{item.rank}</span>
      <img 
        src={imgSrc} 
        alt={item.name} 
        loading="lazy" 
        onError={() => {
          if (imgSrc !== anhmatdinh) {
            setImgSrc(anhmatdinh);
          }
        }}
      />
      <div className={styles.miniInfo}>
        <h4>{item.name}</h4>
        <div className={styles.matchBadge}>
          {item.rank === 1 && <span className={styles.topIcon}>👑</span>}
          {typeof item.score === "number" ? `Phù hợp ${Math.round(item.score)}%` : `Top #${item.rank}`}
          {item.reasons && item.reasons.length > 0 && <span title={item.reasons.join(" · ")}> · {item.reasons[0]}</span>}
        </div>
      </div>
    </div>
  );
};

export default RecommendationCard;
