import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import styles from "./AIRecommendations.module.scss";
import type { AIRecommendation } from "../../../../services/aiRecommendationService";
import { fetchExploreCatalog } from "../../../../services/exploreCatalogService";
import AnimatedButton from "../../../../components/Ui/AnimatedButton/AnimatedButton";
import RecommendationCard from "../../../../components/Ui/RecommendationCard/RecommendationCard";

interface Props {
  /** Truyền sẵn danh sách (ví dụ từ mô hình cá nhân hóa); bỏ trống thì lấy địa điểm nổi bật từ catalog. */
  items?: AIRecommendation[];
  title?: string;
}

const AIRecommendations: React.FC<Props> = ({ items, title = "Gợi ý nổi bật" }) => {
  const navigate = useNavigate();
  const [fetched, setFetched] = useState<AIRecommendation[]>([]);

  useEffect(() => {
    if (items) return;
    let cancelled = false;
    fetchExploreCatalog({ limit: 100 })
      .then((catalog) => {
        if (cancelled) return;
        const top = catalog
          .filter((c) => c.imageUrl && c.rating !== null && c.rating > 0 && (c.reviewCount ?? 0) > 0)
          .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || (b.reviewCount ?? 0) - (a.reviewCount ?? 0))
          .slice(0, 8)
          .map((c, idx) => ({ id: c.id, slug: c.slug, name: c.name, image: c.imageUrl, rank: idx + 1 }));
        setFetched(top);
      })
      .catch(() => !cancelled && setFetched([]));
    return () => {
      cancelled = true;
    };
  }, [items]);

  const list = items ?? fetched;
  if (list.length === 0) return null;

  return (
    <div className={styles.aiSection} data-aos="fade-right">
      <div className={styles.header}>
        <div className={styles.titleGroup}>
          <span className={styles.aiIcon}>🔥</span>
          <h3>{title}</h3>
        </div>
        <AnimatedButton text="XEM TẤT CẢ" onClick={() => navigate("/explore")} />
      </div>
      <div className={styles.marqueeContainer}>
        <div className={styles.scrollWrapper}>
          {list.map((item) => (
            <RecommendationCard key={item.id} item={item} />
          ))}
          {/* Nhân đôi để chạy marquee liên tục */}
          {list.map((item) => (
            <RecommendationCard key={`dup-${item.id}`} item={item} />
          ))}
        </div>
      </div>
    </div>
  );
};

export default AIRecommendations;
