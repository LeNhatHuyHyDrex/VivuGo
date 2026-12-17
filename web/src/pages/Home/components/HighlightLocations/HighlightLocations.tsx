import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Link } from "react-router-dom";
import { CaretLeft, CaretRight, MapPin, Star } from "@phosphor-icons/react";
import { motion, useReducedMotion } from "framer-motion";
import SkeletonCard from "../../../../components/Ui/SkeletonCard/SkeletonCard";
import StatusState from "../../../../components/Ui/StatusState/StatusState";
import { getFeaturedLocations, type FeaturedLocation } from "./catalogService";
import styles from "./HighlightLocations.module.scss";

interface HighlightLocationsProps {
  titlePrimary: string;
  titleHighlight: string;
  description?: string;
  locationFilter?: string;
  currentId?: string | number;
}

const TYPE_LABEL: Record<FeaturedLocation["type"], string> = {
  PLACE: "Địa điểm",
  RESTAURANT: "Ẩm thực",
  ACCOMMODATION: "Lưu trú",
};

function detailPath(item: FeaturedLocation) {
  return `/catalog/${encodeURIComponent(item.slug)}`;
}

function FeaturedCard({ item, interactive }: { item: FeaturedLocation; interactive: boolean }) {
  const [imageFailed, setImageFailed] = useState(false);
  const image = item.imageUrl && !imageFailed ? (
    <img src={item.imageUrl} alt={item.name} loading="lazy" onError={() => setImageFailed(true)} />
  ) : (
    <div className={styles.imageMissing} aria-label="Chưa có ảnh cho địa điểm này">
      <MapPin size={32} aria-hidden="true" />
      <span>Chưa có ảnh</span>
    </div>
  );
  const location = [item.addressLine, item.city].filter(Boolean).join(", ");
  const card = (
    <article className={styles.locationCard}>
      <div className={styles.imageContainer}>{image}</div>
      <div className={styles.cardInfo}>
        <div className={styles.infoHead}>
          <span className={styles.typeBadge}>{TYPE_LABEL[item.type]}</span>
          {item.rating !== undefined && item.reviewCount !== undefined && (
            <span className={styles.ratingBadge}>
              <Star size={14} weight="fill" aria-hidden="true" /> {item.rating.toLocaleString("vi-VN")}
              <span className={styles.reviewCount}>({item.reviewCount.toLocaleString("vi-VN")})</span>
            </span>
          )}
        </div>
        <h3>{item.name}</h3>
        {item.description && <p>{item.description}</p>}
        {location && <div className={styles.locationName}><MapPin size={16} aria-hidden="true" /> {location}</div>}
        <div className={styles.cardFooter}>
          <span>{item.bookability === "VIVUGO_BOOKABLE" ? "Có thể đặt trên VivuGo" : item.bookability === "DISCOVERY_ONLY" ? "Chỉ khám phá" : "Chưa thể đặt"}</span>
          {item.freshness === "STALE" && <span>Dữ liệu cần cập nhật</span>}
          {interactive && <span className={styles.viewDetail}>Xem chi tiết →</span>}
        </div>
      </div>
    </article>
  );
  return interactive ? <Link className={styles.cardLink} to={detailPath(item)} aria-label={`Xem chi tiết ${item.name}`}>{card}</Link> : card;
}

export default function HighlightLocations({
  titlePrimary, titleHighlight, description, locationFilter, currentId,
}: HighlightLocationsProps) {
  const [items, setItems] = useState<FeaturedLocation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [isExpanded, setIsExpanded] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [hasInView, setHasInView] = useState(false);
  const [windowWidth, setWindowWidth] = useState(() => typeof window === "undefined" ? 1200 : window.innerWidth);
  const sectionRef = useRef<HTMLElement>(null);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    const onResize = () => setWindowWidth(window.innerWidth);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  useEffect(() => {
    if (!sectionRef.current) return;
    if (!("IntersectionObserver" in window)) {
      setHasInView(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setHasInView(true);
        observer.disconnect();
      }
    }, { threshold: 0.1 });
    observer.observe(sectionRef.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!hasInView) return;
    const controller = new AbortController();
    setLoading(true);
    setError(false);
    getFeaturedLocations({ city: locationFilter, limit: 10, signal: controller.signal })
      .then((fetched) => {
        if (controller.signal.aborted) return;
        setItems(fetched.filter((item) => item.id !== String(currentId ?? "") && item.slug !== String(currentId ?? "")));
        setActiveIndex(0);
        setIsExpanded(false);
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [hasInView, locationFilter, currentId, retry]);

  const selectOffset = (offset: number) => setActiveIndex((index) => (index + offset + items.length) % items.length);
  const prevSlide = () => selectOffset(-1);
  const nextSlide = () => selectOffset(1);
  const handleCarouselKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (items.length < 2) return;
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      selectOffset(-1);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      selectOffset(1);
    } else if (event.key === "Home") {
      event.preventDefault();
      setActiveIndex(0);
    } else if (event.key === "End") {
      event.preventDefault();
      setActiveIndex(items.length - 1);
    }
  };

  return (
    <section className={styles.locations} ref={sectionRef} aria-label={`${titlePrimary} ${titleHighlight}`}>
      <div className={styles.locationsContainer}>
        <div className={styles.headerWrapper}>
          <div className={styles.header}>
            <h2 className={styles.sectionTitle}><span>{titlePrimary}</span> <span className={styles.highlightUnderline}>{titleHighlight}</span></h2>
            {description && <p className={styles.sectionDescription}>{description}</p>}
          </div>
        </div>

        {loading ? (
          <div className={styles.loadingCards} aria-busy="true" aria-label="Đang tải gợi ý">
            {Array.from({ length: 3 }, (_, i) => <SkeletonCard key={i} />)}
          </div>
        ) : error ? (
          <StatusState type="error" title="Không thể tải gợi ý" onRetry={() => setRetry((value) => value + 1)} />
        ) : items.length === 0 ? (
          <StatusState type="empty" title="Chưa có dữ liệu nổi bật" description="Hiện chưa có địa điểm phù hợp để gợi ý. Hãy quay lại sau." />
        ) : (
          <>
            <div className={`${styles.sliderWrap} ${isExpanded ? styles.expandedMode : styles.circularMode}`}>
              {!isExpanded && items.length > 1 && (
                <div className={styles.sliderNav}>
                  <button type="button" className={styles.sliderBtn} aria-label="Gợi ý trước" onClick={() => selectOffset(-1)}><CaretLeft size={24} weight="bold" /></button>
                  <button type="button" className={styles.sliderBtn} aria-label="Gợi ý tiếp theo" onClick={() => selectOffset(1)}><CaretRight size={24} weight="bold" /></button>
                </div>
              )}
              {isExpanded ? (
                <div className={`${styles.sliderContent} ${styles.gridContent}`}>
                  {items.map((item) => <div className={styles.gridItem} key={item.id}><FeaturedCard item={item} interactive /></div>)}
                </div>
              ) : (
                <div className={styles.perspectiveWrapper} role="region" tabIndex={0} onKeyDown={handleCarouselKeyDown} aria-roledescription="carousel" aria-label="Địa điểm được gợi ý">
                  {items.map((item, index) => {
                    const count = items.length;
                    let diff = index - activeIndex;
                    if (diff > count / 2) diff -= count;
                    if (diff < -count / 2) diff += count;
                    if (Math.abs(diff) > 3) return null;
                    const active = diff === 0;
                    const radius = windowWidth < 600 ? 140 : windowWidth < 1024 ? 220 : 300;
                    const angle = diff * Math.PI / 4;
                    return (
                      <motion.div
                        key={item.id}
                        className={`${styles.card3D} ${active ? styles.activeCard : ""}`}
                        aria-hidden={!active}
                        initial={false}
                        animate={{ x: Math.sin(angle) * radius, z: (Math.cos(angle) - 1) * 200, rotateY: diff * -35, scale: 1 - Math.abs(diff) * 0.1, opacity: 1 - Math.abs(diff) * 0.3 }}
                        transition={reducedMotion ? { duration: 0 } : { type: "spring", stiffness: 250, damping: 25, mass: 1 }}
                        style={{ zIndex: 10 - Math.abs(diff) }}
                        onClick={() => setActiveIndex(index)}
                        drag={reducedMotion ? false : "x"}
                        dragConstraints={{ left: 0, right: 0 }}
                        onDragEnd={(_, info) => {
                          if (info.offset.x > 100) prevSlide();
                          else if (info.offset.x < -100) nextSlide();
                        }}
                      >
                        <FeaturedCard item={item} interactive={active} />
                      </motion.div>
                    );
                  })}
                </div>
              )}
            </div>
            {!isExpanded && items.length > 1 && (
              <div className={styles.paginationDots} role="group" aria-label="Chọn gợi ý">
                {items.map((item, index) => (
                  <button key={item.id} type="button" className={`${styles.dot} ${index === activeIndex ? styles.activeDot : ""}`}
                    aria-label={`Gợi ý ${index + 1}: ${item.name}`} aria-current={index === activeIndex ? "true" : undefined}
                    onClick={() => setActiveIndex(index)} />
                ))}
              </div>
            )}
            {items.length > 1 && (
              <div className={styles.locationsAction}>
                <button type="button" className={styles.expandButton} aria-expanded={isExpanded} onClick={() => setIsExpanded((value) => !value)}>
                  {isExpanded ? "Thu gọn" : "Xem tất cả gợi ý"}
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}
