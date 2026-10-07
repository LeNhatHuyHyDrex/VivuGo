import React, { useEffect, useState, useRef, useCallback } from "react";
import { motion } from "framer-motion";
import { useNavigate } from "react-router-dom";
import styles from "./TrendingSection.module.scss";
import { getFeaturedAttractions } from "../../../../services/highlightService";
import LottiePlayer from "../../../../components/ui/LottiePlayer";
import Icon from "../../../../components/ui/Icon";
import { useGsapHover, useGsapScrollFadeIn, useGsapStagger } from "../../../../hooks/useGsap";
import { useHoverAnime, useScrollFadeIn, usePulseEffect } from "../../../../hooks/useAnime";
import * as anime from 'animejs';
import { gsap } from 'gsap';

// Placeholder: Bạn thay thế bằng Lottie JSON từ LotteFiles
// import loadingAnimation from "../../../../public/animations/loading-circle.json";
const loadingAnimation = null;

interface TrendingItem {
  id?: string | number;
  slug?: string;
  name: string;
  imageUrl: string;
  location: string;
  type?: 'PLACE' | 'RESTAURANT' | 'ACCOMMODATION';
  isFallback?: boolean;
}

const DEFAULT_TRENDING_DATA: TrendingItem[] = [
  {
    isFallback: true,
    name: "Cầu Vàng - Bà Nà Hills",
    imageUrl: "https://images.unsplash.com/photo-1569154941061-e231b4725ef1?auto=format&fit=crop&w=800&q=80",
    location: "Bà Nà Hills, Đà Nẵng"
  },
  {
    isFallback: true,
    name: "Phố Cổ Hội An",
    imageUrl: "https://images.unsplash.com/photo-1583417319070-4a69db38a482?auto=format&fit=crop&w=800&q=80",
    location: "Hội An, Quảng Nam"
  },
  {
    isFallback: true,
    name: "Đại Nội & Kinh Thành Huế",
    imageUrl: "https://images.unsplash.com/photo-1544077960-604201fe74bc?auto=format&fit=crop&w=800&q=80",
    location: "TP. Huế, Thừa Thiên Huế"
  },
  {
    isFallback: true,
    name: "Bán Đảo Sơn Trà & Chùa Linh Ứng",
    imageUrl: "https://images.unsplash.com/photo-1528127269322-539801943592?auto=format&fit=crop&w=800&q=80",
    location: "Sơn Trà, Đà Nẵng"
  },
  {
    isFallback: true,
    name: "Cầu Rồng Đà Nẵng",
    imageUrl: "https://images.unsplash.com/photo-1509042239860-f550ce710b93?auto=format&fit=crop&w=800&q=80",
    location: "Hải Châu, Đà Nẵng"
  },
  {
    isFallback: true,
    name: "Bãi Biển Mỹ Khê",
    imageUrl: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=800&q=80",
    location: "Sơn Trà, Đà Nẵng"
  },
  {
    isFallback: true,
    name: "Rừng Dừa Bảy Mẫu",
    imageUrl: "https://images.unsplash.com/photo-1552465011-b4e21bf6e79a?auto=format&fit=crop&w=800&q=80",
    location: "Cẩm Thanh, Hội An"
  },
  {
    isFallback: true,
    name: "Chùa Thiên Mụ & Sông Hương",
    imageUrl: "https://images.unsplash.com/photo-1559592490-67245a494447?auto=format&fit=crop&w=800&q=80",
    location: "Hương Long, TP. Huế"
  }
];

const TrendingSection: React.FC = () => {
  const navigate = useNavigate();
  const [trendingData, setTrendingData] = useState<TrendingItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [animationType, setAnimationType] = useState<'gsap' | 'anime' | 'both'>('both');

  const marqueeRef = useRef<HTMLDivElement>(null);
  const cardsContainerRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<(HTMLElement | null)[]>([]);

  // Hiệu ứng GSAP cho marquee
  const setupGsapMarquee = useCallback(() => {
    if (!marqueeRef.current) return;

    const tl = gsap.timeline({
      defaults: { ease: 'none', duration: 60 },
      repeat: -1,
    });

    tl.to(marqueeRef.current, { x: '-50%', pause: 0 });

    // Tạm dừng khi hover
    const handleHover = () => {
      if (tl.isActive()) {
        tl.pause();
      }
    };

    const handleHoverEnd = () => {
      if (tl.paused()) {
        tl.play();
      }
    };

    marqueeRef.current.addEventListener('mouseenter', handleHover);
    marqueeRef.current.addEventListener('mouseleave', handleHoverEnd);

    return () => {
      tl.kill();
      marqueeRef.current?.removeEventListener('mouseenter', handleHover);
      marqueeRef.current?.removeEventListener('mouseleave', handleHoverEnd);
    };
  }, []);

  // Hiệu ứng anime.js cho marquee
  const setupAnimeMarquee = useCallback(() => {
    if (!marqueeRef.current) return;

    const anim = anime({
      targets: marqueeRef.current,
      translateX: ['0%', '-50%'],
      duration: 60000,
      loop: true,
      easing: 'linear',
      autoplay: true,
    });

    // Tạm dừng khi hover
    const handleHover = () => {
      anim.pause();
    };

    const handleHoverEnd = () => {
      anim.play();
    };

    marqueeRef.current.addEventListener('mouseenter', handleHover);
    marqueeRef.current.addEventListener('mouseleave', handleHoverEnd);

    return () => {
      anim.pause();
      marqueeRef.current?.removeEventListener('mouseenter', handleHover);
      marqueeRef.current?.removeEventListener('mouseleave', handleHoverEnd);
    };
  }, []);

  // Hiệu ứng stagger cho cards
  useEffect(() => {
    if (!cardsContainerRef.current || cardRefs.current.length === 0) return;

    if (animationType === 'gsap' || animationType === 'both') {
      const cleanupGsap = setupGsapMarquee();
      return () => cleanupGsap?.();
    }

    if (animationType === 'anime' || animationType === 'both') {
      const cleanupAnime = setupAnimeMarquee();
      return () => cleanupAnime?.();
    }
  }, [trendingData, animationType, setupGsapMarquee, setupAnimeMarquee]);

  // Hiệu ứng fade-in cho section
  const sectionFadeIn = useGsapScrollFadeIn(0);
  const sectionAnimeFadeIn = useScrollFadeIn(0);

  useEffect(() => {
    if (animationType === 'gsap' || animationType === 'both') {
      sectionFadeIn.ref.current = document.querySelector(`.${styles.trendingSection}`) as HTMLElement;
    }
    if (animationType === 'anime' || animationType === 'both') {
      sectionAnimeFadeIn.ref.current = document.querySelector(`.${styles.trendingSection}`) as HTMLElement;
    }
  }, [animationType]);

  useEffect(() => {
    const fetchData = async () => {
      try {
        setIsLoading(true);
        const response = await getFeaturedAttractions(20);
        const data = response.data?.data || [];
        if (data.length > 0) {
          setTrendingData(data.map((item: any) => ({
            id: item.id,
            slug: item.slug,
            name: item.name,
            type: item.type,
            imageUrl:
              (item.media && item.media[0]?.url) ||
              item.imageUrl ||
              "https://images.unsplash.com/photo-1569154941061-e231b4725ef1?auto=format&fit=crop&w=800&q=80",
            location: item.location || item.city || "Việt Nam"
          })));
        } else {
          // Backend chưa có dữ liệu attraction — dùng bộ địa điểm mặc định
          setTrendingData(DEFAULT_TRENDING_DATA);
        }
      } catch {
        setTrendingData(DEFAULT_TRENDING_DATA);
      } finally {
        setIsLoading(false);
      }
    };
    fetchData();
  }, []);

  // Nhân đôi dữ liệu để tạo hiệu ứng lặp vô tận
  const marqueeData = [...trendingData, ...trendingData];

  return (
    <section className={styles.trendingSection}>
      <div className={styles.container}>
        {/* Top 3 Columns */}
        <div className={styles.topGrid}>
          {[
            { city: "Đà Nẵng", desc: "Thành phố của những ánh sáng lung linh, nơi biển xanh ôm trọn những công trình kiến trúc hiện đại và kỳ vĩ." },
            { city: "Hội An", desc: "Một nhịp thở ngưng đọng giữa dòng thời gian, nơi những chiếc đèn lồng kể về câu chuyện nghìn năm của phố cổ." },
            { city: "Cố đô Huế", desc: "Vẻ đẹp trầm mặc và uy nghiêm, nơi lưu giữ những dấu ấn vàng son của một thời hoàng tộc rực rỡ." }
          ].map((col, i) => {
            // Sử dụng GSAP scroll fade-in
            const gsapFadeIn = useGsapScrollFadeIn(i * 0.1);
            const animeFadeIn = useScrollFadeIn(i * 0.1);

            return (
              <motion.div
                key={i}
                className={styles.infoCol}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.1 }}
                ref={(el) => {
                  if (animationType === 'gsap' || animationType === 'both') {
                    gsapFadeIn.ref.current = el;
                  }
                  if (animationType === 'anime' || animationType === 'both') {
                    animeFadeIn.ref.current = el;
                  }
                }}
              >
                <p>{col.desc}</p>
                <div className={styles.divider} />
              </motion.div>
            );
          })}
        </div>

        {/* Center Title */}
        <motion.div
          className={styles.centerHeader}
          initial={{ opacity: 0, y: -20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ delay: 0.3, duration: 0.6 }}
        >
          <span className={styles.subtitle}>HÀNH TRÌNH KHÁM PHÁ</span>
          <h2 className={styles.mainTitle}>Top địa điểm <span className={styles.highlight}>Thịnh Hành</span></h2>
        </motion.div>

        {/* Loading State */}
        {isLoading && (
          <motion.div
            className={styles.loadingContainer}
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.9 }}
            transition={{ duration: 0.3 }}
          >
            {loadingAnimation ? (
              <LottiePlayer animationData={loadingAnimation} loop autoplay />
            ) : (
              <motion.div
                className={styles.fallbackLoader}
                animate={{ rotate: [0, 360] }}
                transition={{ duration: 2, repeat: Infinity, ease: 'linear' }}
              >
                <Icon name="star" size={48} color="#33d7d1" />
                <p>Đang tải địa điểm thịnh hành...</p>
              </motion.div>
            )}
          </motion.div>
        )}

        {/* Infinite Marquee Cards */}
        <div className={styles.marqueeContainer}>
          <div
            className={styles.marqueeTrack}
            ref={marqueeRef}
          >
            {marqueeData.map((item, index) => {
              // Tính toán thứ hạng thực tế (vì dữ liệu được nhân đôi cho marquee)
              const actualRank = (index % trendingData.length) + 1;
              const hasDetailRoute =
                !item.isFallback &&
                item.slug &&
                String(item.slug).trim().length > 0;

              const getDetailPath = () => {
                if (!hasDetailRoute) return undefined;
                if (item.type === 'ACCOMMODATION') return `/stays/${item.slug}`;
                return `/attraction/${item.slug}`;
              };

              // Thêm icon theo type
              const getIconName = () => {
                if (item.type === 'ACCOMMODATION') return 'hotel';
                if (item.type === 'RESTAURANT') return 'restaurant';
                return 'location';
              };

              // Hiệu ứng hover cho từng card
              const cardGsapHover = useGsapHover();
              const cardAnimeHover = useHoverAnime();
              const cardRef = useRef<HTMLDivElement>(null);

              // Đồng bộ refs
              useEffect(() => {
                if (animationType === 'gsap' || animationType === 'both') {
                  cardGsapHover.ref.current = cardRef.current;
                }
                if (animationType === 'anime' || animationType === 'both') {
                  cardAnimeHover.ref.current = cardRef.current;
                }
              }, [animationType]);

              const handleMouseEnter = () => {
                if (animationType === 'gsap' || animationType === 'both') {
                  cardGsapHover.onEnter();
                }
                if (animationType === 'anime' || animationType === 'both') {
                  cardAnimeHover.startHover();
                }
              };

              const handleMouseLeave = () => {
                if (animationType === 'gsap' || animationType === 'both') {
                  cardGsapHover.onLeave();
                }
                if (animationType === 'anime' || animationType === 'both') {
                  cardAnimeHover.endHover();
                }
              };

              return (
                <motion.div
                  key={`${item.slug ?? item.name}-${index}`}
                  className={`${styles.marqueeCard} ${!hasDetailRoute ? styles.nonInteractive : ""}`}
                  ref={cardRef}
                  whileHover={{ scale: 1.05, y: -10 }}
                  onClick={hasDetailRoute ? () => navigate(getDetailPath()!) : undefined}
                  onMouseEnter={handleMouseEnter}
                  onMouseLeave={handleMouseLeave}
                >
                  <div className={styles.rankBadge}>
                    <Icon name={getIconName()} size={14} />
                    TOP {actualRank}
                  </div>
                  <div className={styles.cardImage} style={{ backgroundImage: `url(${item.imageUrl})` }} />
                  <div className={styles.cardOverlay}>
                    <h3>{item.name}</h3>
                    <span className={styles.location}>
                      <Icon name="location" size={12} /> {item.location.split(',').pop()}
                    </span>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
};

export default TrendingSection;
