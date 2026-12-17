import React from "react";
import { Heart, Plus, Star, MapPin, Play, X } from "@phosphor-icons/react";
import styles from "./TravelCard.module.scss";
import { useImpression } from "../../../../hooks/useImpression";
import type { InteractionEntityType, InteractionSurface } from "../../../../services/interactionLogger";
import AnimatedButton from "../../../../components/Ui/AnimatedButton/AnimatedButton";

interface Props {
  image: string;
  title: string;
  rating: number | null;
  location?: string;
  description: string;
  isHot?: boolean;
  previewVideo?: string;
  isLiked?: boolean;
  onToggleLike?: () => void;
  onDetail?: () => void;
  status?: string;
  price?: number | null;
  /** Original currency of `price`. Non-VND values render as reference prices. */
  priceCurrency?: string;
  priceNote?: string;
  /** Hide the standard detail action when a page provides its own action hierarchy. */
  hideDetailAction?: boolean;
  onAddToItinerary?: () => void;
  isInItinerary?: boolean;
  /** Optional extra content rendered under the description (price, actions…). */
  children?: React.ReactNode;
  /** When set, logs one `impression` once the card is >=50% visible for 1 s. */
  impression?: { entityType: InteractionEntityType; entityId: string; surface: InteractionSurface; city?: string; position?: number };
}

const TravelCard: React.FC<Props> = React.memo(
  ({
    image,
    title,
    rating,
    location,
    description,
    isHot,
    previewVideo,
    isLiked = false,
    onToggleLike,
    onDetail,
    status,
    price,
    priceCurrency,
    priceNote,
    hideDetailAction = false,
    onAddToItinerary,
    isInItinerary = false,
    children,
    impression,
  }) => {
    const impressionRef = useImpression(impression ?? null);
    const [localLiked, setLocalLiked] = React.useState(isLiked);
    const [isHovered, setIsHovered] = React.useState(false);
    const [imageFailed, setImageFailed] = React.useState(false);

    React.useEffect(() => {
      setImageFailed(false);
    }, [image]);

    React.useEffect(() => {
      setLocalLiked(isLiked);
    }, [isLiked]);

    const [isPlaying, setIsPlaying] = React.useState(false);
    const videoRef = React.useRef<HTMLVideoElement>(null);

    React.useEffect(() => {
      if (videoRef.current) {
        if (isPlaying) {
          videoRef.current.play().catch(() => {});
        } else {
          videoRef.current.pause();
          videoRef.current.currentTime = 0;
        }
      }
    }, [isPlaying]);

    // Logic xử lý trạng thái tối giản theo yêu cầu BE (ACTIVE, CLOSE)
    const statusLower = status?.toLowerCase() || "";
    const isOpen = statusLower === "active";

    return (
      <div
        ref={impressionRef}
        className={`${styles.card} ${isPlaying ? styles.isPlayingVideo : ""} ${isHovered && previewVideo ? styles.isHovered : ""}`}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => {
          setIsHovered(false);
          setIsPlaying(false);
        }}
        data-is-playing={isPlaying}
      >
        <div
          className={styles.imageContainer}
          onClick={onDetail}
          style={onDetail ? { cursor: "pointer" } : undefined}
        >
          {image && !imageFailed ? (
            <img
              src={image}
              alt={title}
              loading="lazy"
              className={isPlaying ? styles.hideImage : ""}
              onError={() => setImageFailed(true)}
            />
          ) : (
            <div className={styles.imageMissing} role="img" aria-label={`Chưa có ảnh cho ${title}`}>
              <MapPin size={32} weight="regular" aria-hidden="true" />
              <span>Chưa có ảnh</span>
            </div>
          )}

          {previewVideo && (isPlaying || isHovered) && (
            <video
              ref={videoRef}
              src={previewVideo}
              className={styles.previewVideo}
              muted
              loop
              playsInline
              autoPlay={isPlaying}
              preload="none"
            />
          )}

          <div className={styles.imageOverlay} />

          <div className={styles.statusBadge}>
            {status && !isPlaying && (
              <div
                className={`${styles.modernBadge} ${isOpen ? styles.active : styles.closed}`}
              >
                {isOpen ? "Mở cửa" : "Đóng cửa"}
              </div>
            )}
            {isHot && !isPlaying && <div className={styles.hotTag}>PHỔ BIẾN</div>}
          </div>

          <div className={styles.topActions}>
            {onToggleLike && (
              <button
                className={`${styles.actionBtn} ${localLiked ? styles.liked : ""}`}
                onClick={(e) => {
                  e.stopPropagation();
                  setLocalLiked(!localLiked);
                  onToggleLike();
                }}
                aria-label="Yêu thích"
              >
                <Heart size={24} weight={localLiked ? "fill" : "bold"} />
              </button>
            )}

            {onAddToItinerary && (
              <button
                className={`${styles.actionBtn} ${styles.itineraryBtn} ${isInItinerary ? styles.active : ""}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onAddToItinerary();
                }}
                aria-label="Thêm vào hành trình"
              >
                <Plus size={24} weight={isInItinerary ? "fill" : "bold"} />
              </button>
            )}
          </div>

          {price !== undefined && price !== null && Number.isFinite(price) && price >= 0 && (
            <div className={styles.floatingPrice} title={priceNote}>
              <span className={styles.priceLabel}>Chỉ từ</span>
              <span className={styles.priceValue}>
                {priceCurrency && priceCurrency !== "VND"
                  ? `≈ ${priceCurrency === "USD" ? "$" : priceCurrency === "EUR" ? "€" : `${priceCurrency} `}${price.toLocaleString("vi-VN")}`
                  : `${price.toLocaleString("vi-VN")}đ`}
              </span>
            </div>
          )}

          {isPlaying && (
            <button
              aria-label="Dừng video"
              className={styles.btnCloseVideo}
              onClick={(e) => {
                e.stopPropagation();
                setIsPlaying(false);
              }}
            >
              <X size={20} weight="bold" />
            </button>
          )}
        </div>

        <div className={styles.cardInfo}>
          <div className={styles.infoHead}>
            {rating !== null && Number.isFinite(rating) && (
              <div className={styles.ratingBadge}>
                <Star size={16} weight="fill" className={styles.starIcon} />{" "}
                {rating.toLocaleString("vi-VN")}
              </div>
            )}
            {location && (
              <span className={styles.locationTag}>
                <MapPin size={18} weight="bold" /> {location}
              </span>
            )}
          </div>

          <h3
            className={styles.title}
            onClick={onDetail}
            onKeyDown={(e) => onDetail && e.key === "Enter" && onDetail()}
            role={onDetail ? "link" : undefined}
            tabIndex={onDetail ? 0 : undefined}
            style={onDetail ? { cursor: "pointer" } : undefined}
          >
            {title}
          </h3>
          <p className={styles.shortDesc}>{description}</p>
          {children}

          <div className={styles.cardFooter}>
            <div className={styles.tags}>
              {previewVideo && !isPlaying && (
                <button
                  className={styles.btnVideo}
                  onClick={(e) => {
                    e.stopPropagation();
                    setIsPlaying(true);
                  }}
                >
                  <Play size={18} weight="fill" /> Video
                </button>
              )}
            </div>
            {!hideDetailAction && (
              <AnimatedButton text="CHI TIẾT" size="mini" onClick={onDetail} />
            )}
          </div>
        </div>
      </div>
    );
  },
);

export default TravelCard;
