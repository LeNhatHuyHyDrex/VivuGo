import React, { useEffect, useState } from "react";
import styles from "./OverviewTab.module.scss";
import type { Destination } from "../../../../services/destinationService";
import { CaretLeft, CaretRight } from "@phosphor-icons/react";

const OverviewTab: React.FC<{ data: Destination }> = ({ data }) => {
  // Only real public media. Never substitute heroImage or a placeholder when
  // the catalog has no public gallery — that state stays explicit.
  const galleryList = (data.gallery ?? []).filter((url) => Boolean(url?.trim()));
  const hasGallery = galleryList.length > 0;
  const [mainImage, setMainImage] = useState(galleryList[0] ?? "");
  const [startIndex, setStartIndex] = useState(0);
  const visibleCount = 4;

  // Navigating between detail records must not retain stale media.
  useEffect(() => {
    setMainImage(galleryList[0] ?? "");
    setStartIndex(0);
  }, [data.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleNext = () => {
    if (startIndex + visibleCount < galleryList.length) {
      setStartIndex(prev => prev + 1);
    }
  };

  const handlePrev = () => {
    if (startIndex > 0) {
      setStartIndex(prev => prev - 1);
    }
  };

  const [isExpanded, setIsExpanded] = useState(false);

  return (
    <div data-aos="fade-up">
      <section className={styles.destSection}>
        {data.category && (
          <div className={styles.categoryBadge}>
            {data.category.toUpperCase()}
          </div>
        )}
        <h2 className={styles.destSectionTitle}>Giới thiệu</h2>
        <div className={`${styles.destDescription} ${!isExpanded ? styles.collapsed : ''}`}>
          {(data.description || "Đang cập nhật thông tin chi tiết.").split("\n").map((text, index) => (
            <p key={index} className={styles.paragraph}>
              {text}
            </p>
          ))}
          {!isExpanded && <div className={styles.descriptionFade}></div>}
        </div>
        <button
          type="button"
          className={styles.readMoreBtn}
          onClick={() => setIsExpanded(!isExpanded)}
          aria-expanded={isExpanded}
        >
          {isExpanded ? "Thu gọn" : "Xem thêm"}
        </button>
      </section>

      <section className={styles.destSection}>
        <h2 className={styles.destSectionTitle}>Hình ảnh</h2>
        {!hasGallery ? (
          <p className={styles.noMedia}>Chưa có ảnh công khai</p>
        ) : (
          <div className={styles.photoGallery}>
            <div className={styles.galleryMain}>
              <img
                src={mainImage}
                alt={data.name}
                onError={(e) => {
                  e.currentTarget.style.display = "none";
                }}
              />
            </div>

            <div className={styles.galleryNavWrapper}>
              <button
                type="button"
                className={styles.navBtn}
                onClick={handlePrev}
                disabled={startIndex === 0}
                aria-label="Ảnh trước"
              >
                <CaretLeft size={24} weight="bold" />
              </button>

              <div className={styles.galleryThumbs}>
                {galleryList.slice(startIndex, startIndex + visibleCount).map((img: string, idx: number) => (
                  <button
                    type="button"
                    key={startIndex + idx}
                    className={mainImage === img ? styles.activeThumb : ""}
                    aria-selected={mainImage === img}
                    aria-label={`Xem ảnh ${startIndex + idx + 1}`}
                    onClick={() => setMainImage(img)}
                  >
                    <img
                      src={img}
                      alt={`Ảnh ${startIndex + idx + 1} của ${data.name}`}
                      onError={(e) => {
                        e.currentTarget.style.display = "none";
                      }}
                    />
                  </button>
                ))}
              </div>

              <button
                type="button"
                className={styles.navBtn}
                onClick={handleNext}
                disabled={startIndex + visibleCount >= galleryList.length}
                aria-label="Ảnh tiếp theo"
              >
                <CaretRight size={24} weight="bold" />
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};

export default OverviewTab;
