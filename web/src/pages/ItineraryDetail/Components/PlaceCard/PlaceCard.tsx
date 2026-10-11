import React from "react";
import { type RoutePoint } from "../../types";
import styles from "./PlaceCard.module.scss";
import {
  NavigationArrow,
  Notepad,
  Clock,
  Bed,
  ForkKnife,
  Camera,
  ShoppingBag,
  MapPin,
  Star,
  Heart,
  PencilSimple,
  Trash,
  NavigationArrow as MapArrow,
  List,
  WarningCircle,
  Money,
  House,
  ArrowsClockwise,
  Sparkle
} from "@phosphor-icons/react";
import { addFavorite, getFavorites, removeFavorite } from "../../../../services/profileService";
import { estimatePrice, suggestReplacements, type ReplacementCandidate } from "../../../../services/planToolService";
import { toast } from "react-toastify";
import { apiErrorMessage } from "../../../../utils/apiError";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";

interface Props {
  point: RoutePoint;
  index: number;
  isActive: boolean;
  onClick: () => void;
  onOpenNavigation: (lat: number, lng: number, name: string) => void;
  onDelete?: (id: string) => void;
  onEdit?: (point: RoutePoint) => void;
  onReplace?: (current: RoutePoint, next: ReplacementCandidate) => void;
  onPriceChange?: (updated: RoutePoint) => void;
  conflictMsg?: string | null;
}

const getTypeProps = (type: string) => {
  switch (type) {
    case "hotel":
      return {
        Icon: House,
        badgeClass: styles.badge_hotel,
        label: "🏠 Khách sạn",
      };
    case "restaurant":
      return {
        Icon: ForkKnife,
        badgeClass: styles.badge_restaurant,
        label: "🍽️ Nhà hàng",
      };
    case "attraction":
      return {
        Icon: Camera,
        badgeClass: styles.badge_attraction,
        label: "📷 Địa điểm tham quan",
      };
    case "shopping":
      return {
        Icon: ShoppingBag,
        badgeClass: styles.badge_shopping,
        label: "🛍️ Mua sắm",
      };
    default:
      return {
        Icon: MapPin,
        badgeClass: styles.badge_other,
        label: "📍 Địa điểm khác",
      };
  }
};

const PlaceCard: React.FC<Props> = ({
  point,
  index,
  isActive,
  onClick,
  onOpenNavigation,
  onDelete,
  onEdit,
  onReplace,
  onPriceChange,
  conflictMsg
}) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging
  } = useSortable({ id: point.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 100 : undefined,
    opacity: isDragging ? 0.5 : 1,
  };

  const [isFavorite, setIsFavorite] = React.useState(false);
  const [isFavoriteLoading, setIsFavoriteLoading] = React.useState(false);
  const [showReplace, setShowReplace] = React.useState(false);
  const [replacements, setReplacements] = React.useState<ReplacementCandidate[]>([]);
  const [isReplacing, setIsReplacing] = React.useState(false);
  const [isAskingPrice, setIsAskingPrice] = React.useState(false);
  const typeProps = getTypeProps(point.type);

  const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  const favoriteRef = () => {
    // Backend chỉ lưu catalog record thật (UUID) — không bao giờ lưu id hiển thị.
    const pAny = point as any;
    const rawId = pAny.entityId ?? pAny.locationId ?? pAny.destinationId ??
      pAny.restaurantId ?? pAny.hotelId ?? pAny.attractionId;
    if (typeof rawId !== "string" || !UUID_RE.test(rawId)) return null;
    const entityType = point.type === "hotel" ? "ACCOMMODATION" : point.type === "restaurant" ? "RESTAURANT" : "PLACE";
    return { entityType, entityId: rawId };
  };

  React.useEffect(() => {
    let cancelled = false;
    getFavorites()
      .then((res) => {
        if (cancelled) return;
        const ref = favoriteRef();
        const list = res.data?.data ?? [];
        setIsFavorite(
          list.some((item) => item.entityType === ref?.entityType && item.entityId === ref?.entityId),
        );
      })
      .catch(() => {
        // Chưa đăng nhập hoặc backend bận — giữ trạng thái chưa thích.
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [point.id]);

  const handleToggleFavorite = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isFavoriteLoading) return;

    const ref = favoriteRef();
    if (!ref) {
      toast.warning(`Địa điểm "${point.name}" chưa có mã catalog để lưu vào yêu thích.`, {
        position: "bottom-right",
      });
      return;
    }

    setIsFavoriteLoading(true);
    try {
      if (!isFavorite) {
        await addFavorite(ref);
        toast.success(`Đã thêm ${point.name} vào mục yêu thích!`, {
          position: "bottom-right",
          autoClose: 2000,
        });
      } else {
        await removeFavorite(ref.entityType, ref.entityId);
        toast.info(`Đã xóa ${point.name} khỏi mục yêu thích.`, {
          position: "bottom-right",
          autoClose: 2000,
        });
      }
      setIsFavorite(!isFavorite);
    } catch (err: any) {
      const msg = apiErrorMessage(err, "Không thể thực hiện thao tác này. Vui lòng thử lại sau!");
      toast.error(msg, {
        position: "bottom-right",
      });
    } finally {
      setIsFavoriteLoading(false);
    }
  };

  const priceLabel = () => {
    const cost = Number(point.estimatedCost) || 0;
    if (cost > 0) return `${cost.toLocaleString("vi-VN")}đ`;
    // Honest unknown — never show 0đ as a real price.
    return "Chưa có giá";
  };

  const handleAskPrice = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const rawId = String((point as any).entityId ?? "").trim();
    if (!rawId) {
      toast.info("Địa điểm này chưa có mã catalog nên AI chưa tra được giá.", { position: "bottom-right" });
      return;
    }
    setIsAskingPrice(true);
    try {
      const res = await estimatePrice({ entityId: rawId, type: point.type, city: point.city });
      if (res.costSource === 'VND_CATALOG' && res.estimatedCostMinor > 0) {
        // Catalog prices are per person: scale by the party size the plan was made for.
        const qty = Math.max(1, point.quantity ?? 1);
        onPriceChange?.({ ...point, unitCost: res.estimatedCostMinor, quantity: qty, estimatedCost: res.estimatedCostMinor * qty, costSource: 'VND_CATALOG', costNote: undefined });
        toast.success(`Đã cập nhật giá catalog: ${(res.estimatedCostMinor * qty).toLocaleString("vi-VN")}đ`, { position: "bottom-right" });
      } else {
        onPriceChange?.({ ...point, costSource: 'UNKNOWN', costNote: res.costNote || 'Chưa có giá' });
        toast.info(`${res.costNote || 'Chưa có giá'}${res.referenceLabel ? ` (${res.referenceLabel})` : ''}`, { position: "bottom-right" });
      }
    } catch (err: any) {
      toast.error(apiErrorMessage(err, "Chưa tra được giá, thử lại sau."), { position: "bottom-right" });
    } finally {
      setIsAskingPrice(false);
    }
  };

  const handleOpenReplace = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (showReplace) {
      setShowReplace(false);
      return;
    }
    const rawId = String((point as any).entityId ?? "").trim();
    if (!rawId) {
      toast.info("Địa điểm này chưa có mã catalog nên chưa gợi ý thay thế được.", { position: "bottom-right" });
      return;
    }
    setShowReplace(true);
    setIsReplacing(true);
    try {
      const list = await suggestReplacements({ entityId: rawId, type: point.type, city: point.city, limit: 4 });
      setReplacements(list);
      if (list.length === 0) toast.info("Chưa có gợi ý thay thế cùng loại.", { position: "bottom-right" });
    } catch (err: any) {
      toast.error(apiErrorMessage(err, "Chưa tải được gợi ý thay thế."), { position: "bottom-right" });
      setShowReplace(false);
    } finally {
      setIsReplacing(false);
    }
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`${styles.itiItem} ${isActive ? styles.itemActiveHighlight : ""} ${isDragging ? styles.dragging : ""} ${conflictMsg ? styles.hasConflict : ""}`}
      onClick={onClick}
    >
      <div className={styles.dragHandle} {...attributes} {...listeners}>
        <List size={18} weight="bold" />
      </div>

      <div className={styles.itemImg}>
        <div className={styles.floatingPin}>{index}</div>
        <div className={`${styles.typeTag} ${typeProps.badgeClass}`}>
          {typeProps.label}
        </div>
        {point.imageUrl ? (
          <img src={point.imageUrl} alt={point.name} />
        ) : (
          <div className={styles.placeholderImg}>
            <typeProps.Icon size={32} weight="fill" />
          </div>
        )}
      </div>
      <div className={styles.itemInfo}>
        <div className={styles.titleRow}>
          <h4>{point.name}</h4>
          {typeof point.rating === "number" && point.rating > 0 ? (
            <div className={styles.miniRating}>
              <Star size={12} weight="fill" />
              <span>{point.rating.toFixed(1)}</span>
            </div>
          ) : null}
        </div>
        
        <div className={styles.metaRow}>
          <div className={`${styles.itemTime} ${conflictMsg ? styles.timeWarning : ""}`}>
            <Clock size={14} weight="bold" /> 
            <span>{point.time}{point.endTime ? ` - ${point.endTime}` : ""}</span>
            <div className={styles.statusDivider}></div>
            <div className={styles.priceTag} title={point.costNote || (point.unitCost ? `${point.unitCost.toLocaleString("vi-VN")}đ × ${point.quantity ?? 1} người` : "Giá dự kiến")}>
              <Money size={14} weight="bold" />
              <span>{priceLabel()}</span>
              {point.unitCost && point.quantity && point.quantity > 1 && Number(point.estimatedCost) > 0 ? (
                <span className={styles.pricePerNight}>({point.unitCost.toLocaleString("vi-VN")}đ × {point.quantity})</span>
              ) : null}
            </div>
          </div>
        </div>

        {(point.hours || point.openStatus === "CLOSED" || point.provider) && (
          <div style={{ display: "flex", flexWrap: "wrap", gap: "2px 10px", margin: "4px 0 0", fontSize: 11, fontWeight: 700 }}>
            {point.hours && (
              <span style={{ color: point.openStatus === "CLOSED" ? "#ef4444" : "#64748b" }}>
                🕒 Giờ mở cửa: {point.hours}
              </span>
            )}
            {point.openStatus === "CLOSED" && <span style={{ color: "#ef4444" }}>⚠ Có thể đóng cửa lúc {point.time}</span>}
            {point.provider && <span style={{ color: "#94a3b8" }}>Nguồn: {point.provider}</span>}
          </div>
        )}

        {conflictMsg && (
          <div className={styles.conflictAlert}>
            <WarningCircle size={14} weight="fill" />
            <span>
              {conflictMsg.split("'Tối ưu'").map((part, i, arr) => (
                <React.Fragment key={i}>
                  {part}
                  {i < arr.length - 1 && <strong className={styles.highlightText}>'Tối ưu'</strong>}
                </React.Fragment>
              ))}
            </span>
          </div>
        )}

        {point.note && !conflictMsg && (
          <div className={styles.itemNote}>
            {point.note}
          </div>
        )}

        {showReplace && (
          <div className={styles.alternativesBox}>
            <div className={styles.altHeader}>
              <ArrowsClockwise size={14} weight="bold" />
              <span>{isReplacing ? "Đang tìm gợi ý thay thế..." : "Gợi ý thay thế cùng khung giờ:"}</span>
            </div>
            {!isReplacing && replacements.length > 0 && (
              <div className={styles.altList} style={{ flexDirection: "column", alignItems: "stretch" }}>
                {replacements.map((alt) => (
                  <div key={alt.entityId} className={styles.altItem} title={alt.address} style={{ justifyContent: "space-between" }}>
                    <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
                      <MapPin size={12} weight="fill" />
                      <span className={styles.altName}>{alt.title}</span>
                    </span>
                    <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <span className={styles.altName}>{alt.estimatedCostMinor > 0 ? `${alt.estimatedCostMinor.toLocaleString("vi-VN")}đ/người` : "Chưa có giá"}</span>
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); onReplace?.(point, alt); setShowReplace(false); }}
                        style={{ border: "1px solid #0ea5e9", background: "#0ea5e9", color: "#fff", borderRadius: 8, padding: "2px 10px", fontSize: 12, fontWeight: 700, cursor: "pointer" }}
                      >
                        Đổi
                      </button>
                    </span>
                  </div>
                ))}
              </div>
            )}
            {!isReplacing && replacements.length === 0 && (
              <div className={styles.altList}>
                <div className={styles.altItem}><span className={styles.altName}>Chưa có gợi ý cùng loại.</span></div>
              </div>
            )}
          </div>
        )}

        {point.alternatives && point.alternatives.length > 0 && (
          <div className={styles.alternativesBox}>
            <div className={styles.altHeader}>
              <WarningCircle size={14} weight="bold" />
              <span>Dự phòng:</span>
            </div>
            <div className={styles.altList}>
              {point.alternatives.map((alt, i) => (
                <div key={i} className={styles.altItem} title={alt.address}>
                  <MapPin size={12} weight="fill" />
                  <span className={styles.altName}>{alt.name}</span>
                </div>
              ))}
            </div>
          </div>
        )}
        
        <div className={styles.cardActions}>
          {onEdit && (
            <button
              className={styles.actionBtn}
              onClick={(e) => { e.stopPropagation(); onEdit(point); }}
              title="Chỉnh sửa thông tin"
            >
              <PencilSimple size={18} weight="bold" />
            </button>
          )}

          {onDelete && (
            <button
              className={`${styles.actionBtn} ${styles.btnDelete}`}
              onClick={(e) => { e.stopPropagation(); onDelete(point.id); }}
              title="Xóa địa điểm"
            >
              <Trash size={18} weight="bold" />
            </button>
          )}

          {point.type !== 'other' && (
            <>
              <div className={styles.actionDivider}></div>
              <button
                className={styles.actionBtn}
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenNavigation(point.lat, point.lng, point.name);
                }}
                title="Mở Google Maps"
              >
                <MapArrow size={18} weight="bold" />
              </button>
              <button
                className={styles.actionBtn}
                onClick={handleOpenReplace}
                title="Gợi ý thay thế cùng khung giờ"
              >
                <ArrowsClockwise size={18} weight="bold" />
              </button>
              <button
                className={styles.actionBtn}
                onClick={handleAskPrice}
                disabled={isAskingPrice}
                title="Nhờ AI tra giá catalog"
              >
                <Sparkle size={18} weight={isAskingPrice ? "fill" : "bold"} />
              </button>
              <button
                className={`${styles.actionBtn} ${isFavorite ? styles.isFavorite : ""} ${isFavoriteLoading ? styles.btnLoading : ""}`}
                onClick={handleToggleFavorite}
                disabled={isFavoriteLoading}
                title={isFavorite ? "Xóa khỏi yêu thích" : "Lưu vào yêu thích"}
              >
                <Heart size={18} weight={isFavorite ? "fill" : "bold"} />
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default PlaceCard;
