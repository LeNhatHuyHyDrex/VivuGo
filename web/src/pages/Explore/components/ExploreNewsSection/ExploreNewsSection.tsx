import React, { useEffect, useState } from "react";
import { motion } from "framer-motion";
import styles from "./ExploreNewsSection.module.scss";
import { getFeaturedNewsList } from "../../../../services/newsService";
import { type NewsItem } from "../../../News/types";

const ExploreNewsSection: React.FC = () => {
  const [news, setNews] = useState<NewsItem[]>([]);

  useEffect(() => {
    const fetchNews = async () => {
      try {
        const response = await getFeaturedNewsList(0, 3);
        const data = response.data?.data;
        const content = Array.isArray(data) ? data : (data as any)?.content || [];
        setNews(content.slice(0, 3));
      } catch {
        // Không có tin dự phòng bịa sẵn — backend /v1/news cung cấp dữ liệu thật.
        setNews([]);
      }
    };
    fetchNews();
  }, []);

  if (news.length === 0) return null;

  return (
    <section className={styles.newsSection}>
      <div className={styles.container}>
        <div className={styles.header}>
          <h2 className={styles.title}>Tin tức & <span className={styles.highlight}>Cảm hứng</span></h2>
          <p className={styles.subtitle}>Cập nhật những xu hướng và mẹo du lịch mới nhất</p>
        </div>

        <div className={styles.newsGrid}>
            {news.map((item, index) => {
              // Xử lý hình ảnh: đảm bảo luôn có ảnh đẹp kể cả khi dữ liệu lỗi
              const imageUrl = item.image && item.image.startsWith('http') 
                ? item.image 
                : "https://images.unsplash.com/photo-1555448248-2571daf6344b?q=80&w=800"; // Ảnh Hội An/Việt Nam dự phòng

              return (
                <motion.div 
                  key={item.id} 
                  className={styles.newsCard}
                  initial={{ opacity: 0, y: 30 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: index * 0.2 }}
                  onClick={() => window.location.href = `/news/${item.id}`}
                >
                  <div className={styles.imageWrapper}>
                    <img 
                      src={imageUrl} 
                      alt={item.title} 
                      className={styles.cardImage}
                      onError={(e) => {
                        (e.target as HTMLImageElement).src = "https://images.unsplash.com/photo-1528127269322-539801943592?q=80&w=800";
                      }}
                    />
                  </div>
                  <div className={styles.cardBody}>
                    <h3 className={styles.newsTitle}>{item.title}</h3>
                  </div>
                </motion.div>
              );
            })}
        </div>
      </div>
    </section>
  );
};

export default ExploreNewsSection;
