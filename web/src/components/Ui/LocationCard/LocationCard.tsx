import React, { useState } from "react";
import { Link } from "react-router-dom";
import { MapPin, Star, Bed as BedIcon, ForkKnife, Heart } from "@phosphor-icons/react";
import styles from "./LocationCard.module.scss";
import AnimatedButton from "../AnimatedButton/AnimatedButton";
import AddressDisplay from "../AddressDisplay/AddressDisplay";
import type { HighlightItem } from "../../../services/highlightService";
import { toast } from "react-toastify";
import { cover } from "../../../assets/images/img";

interface LocationCardProps {
  item: HighlightItem;
  idx?: number;
}

const LocationCard: React.FC<LocationCardProps> = ({ item, idx = 0 }) => {
  const [isLiked, setIsLiked] = useState(false);
  const [imgSrc, setImgSrc] = useState<string>(item.imageUrl || cover);

  React.useEffect(() => {
    setImgSrc(item.imageUrl || cover);
  }, [item.imageUrl]);

  const renderIcon = (type: string) => {
    if (type === "bed") return <BedIcon size={16} weight="fill" />;
    if (type === "food") return <ForkKnife size={16} weight="fill" />;
    return <MapPin size={16} weight="fill" />;
  };

  const handleFavorite = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    toast.info("Tính năng yêu thích chưa khả dụng vì backend chưa cung cấp API.");
  };

  return (
    <div 
      className={styles.cardContainer}
      data-aos="fade-up"
      data-aos-delay={idx * 100}
    >
      <Link
        to={
          item.type === "bed"
            ? `/hotel/${item.id}`
            : item.type === "food"
            ? `/restaurant/${item.id}`
            : `/attraction/${item.id}`
        }
        className={styles.cardWrapperLink}
      >
        <div className={styles.locationCard}>
          <div className={styles.imageContainer}>
            <img 
              src={imgSrc} 
              alt={item.name} 
              loading="lazy" 
              onError={() => {
                if (imgSrc !== cover) {
                  setImgSrc(cover);
                }
              }}
            />
            <div className={styles.imageOverlay}></div>
            
            <div className={styles.statusBadge}>
              <span
                className={`${styles.ribbon} ${
                  styles[item.status?.toLowerCase() || "active"]
                }`}
              >
                {item.status === "ACTIVE" || item.status === "OPEN"
                  ? "Đang mở cửa"
                  : item.status === "MAINTENANCE"
                  ? "Đang bảo trì"
                  : "Đã đóng cửa"}
              </span>
            </div>
            {item.isHot && <div className={styles.hotTag}>HOT</div>}
            {item.averagePrice > 0 && (
              <div className={styles.floatingPrice}>
                {item.averagePrice.toLocaleString("vi-VN")}đ
              </div>
            )}
          </div>

          <div className={styles.cardInfo}>
            <div className={styles.infoHead}>
              <div className={styles.typeBadge}>
                {renderIcon(item.type)}{" "}
                {item.type === "bed"
                  ? "Khách sạn"
                  : item.type === "food"
                  ? "Ẩm thực"
                  : "Địa điểm"}
              </div>
              <div className={styles.ratingBadge}>
                <Star size={14} weight="fill" /> {item.rating}
              </div>
            </div>

            <h3>{item.name}</h3>
            <p>{item.description}</p>

            <div className={styles.infoFooter}>
              <div className={styles.locationName}>
                <MapPin size={14} weight="fill" /> <AddressDisplay address={item.location} />
              </div>
              <div className={styles.viewDetail}>
                <AnimatedButton text="XEM THÊM" size="mini" />
              </div>
            </div>
          </div>
        </div>
      </Link>

    
    </div>
  );
};

export default LocationCard;
