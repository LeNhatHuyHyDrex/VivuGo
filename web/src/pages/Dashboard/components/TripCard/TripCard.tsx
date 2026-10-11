import React from "react";
import { CalendarBlank, Users, PencilSimple, Trash, MapPin, Check, Eye, DotsThreeVertical, Money } from "@phosphor-icons/react";
import styles from "./TripCard.module.scss";
import type { TripPlan } from "../../types";
import { useNavigate } from "react-router-dom";
import { formatVnd } from "../../../ItineraryDetail/itineraryModel";

interface Props {
  data: TripPlan;
  /** The card whose budget is shown in the "Phân tích ngân sách" panel. */
  isSelected?: boolean;
  onSelect?: () => void;
  onDelete?: () => void;
}

const STATUS_LABEL: Record<string, string> = {
  upcoming: "Sắp tới",
  ongoing: "Đang đi",
  completed: "Đã xong",
};

const TripCard: React.FC<Props> = ({ data, isSelected = false, onSelect, onDelete }) => {
  const navigate = useNavigate();
  const checklist = data.checklist;
  const completedChecks = checklist.filter((c) => c.isCompleted).length;
  const progressPercent = checklist.length > 0 ? Math.round((completedChecks / checklist.length) * 100) : 100;
  const openDetail = () => navigate(`/itinerary-detail/${data.id}`);

  return (
    <div
      className={styles.tripCard}
      data-aos="fade-up"
      onClick={onSelect}
      style={isSelected ? { outline: "2px solid #33d7d1", outlineOffset: 2 } : undefined}
      title="Bấm để xem phân tích ngân sách của chuyến này"
    >
      <div className={styles.cardHeader}>
        <img src={data.image} alt={data.title} className={styles.cardImage} />
        <div className={styles.darkOverlay}></div>

        <div className={styles.headerOverlays}>
          <span className={`${styles.statusBadge} ${styles[data.status]}`}>{STATUS_LABEL[data.status] ?? data.status}</span>
          <button className={styles.btnMenu} type="button" onClick={(e) => e.stopPropagation()}>
            <DotsThreeVertical size={20} weight="bold" />
          </button>
        </div>
      </div>

      <div className={styles.cardBody}>
        <div className={styles.tripMainInfo}>
          <h3 className={styles.tripTitle}>{data.title}</h3>
          <div className={styles.metaRow}>
            <div className={styles.metaItem}>
              <CalendarBlank size={16} />
              <span>
                {data.dateRange} · {data.days} ngày
              </span>
            </div>
            <div className={styles.metaItem}>
              <Users size={16} />
              <span>{data.people} người</span>
            </div>
            <div className={styles.metaItem}>
              <Money size={16} />
              <span>{data.totalCost > 0 ? formatVnd(data.totalCost) : "Chưa có giá"}</span>
            </div>
          </div>
        </div>

        <div className={styles.timelineSection}>
          <div className={styles.sectionTitle}>
            <MapPin size={16} weight="bold" />
            <span>CHUẨN BỊ LỘ TRÌNH</span>
            <span className={styles.progressText}>{progressPercent}%</span>
          </div>

          <div className={styles.progressBar}>
            <div className={styles.progressFill} style={{ width: `${progressPercent}%` }}></div>
          </div>

          <div className={styles.checklistMini}>
            {checklist.map((item) => (
              <label key={item.id} className={`${styles.checkItem} ${item.isCompleted ? styles.completed : ""}`}>
                <div className={styles.checkboxContainer}>
                  <input type="checkbox" checked={item.isCompleted} readOnly disabled className={styles.realCheckbox} />
                  <span className={styles.customCheckbox}>{item.isCompleted && <Check size={12} weight="bold" />}</span>
                </div>
                <span className={styles.itemLabel}>{item.label}</span>
              </label>
            ))}
          </div>
        </div>

        <div className={styles.cardFooter}>
          <button
            className={styles.btnView}
            onClick={(e) => {
              e.stopPropagation();
              openDetail();
            }}
          >
            <Eye size={18} weight="bold" />
            <span>Xem chi tiết</span>
          </button>
          <div className={styles.actionGroup}>
            <button
              className={styles.btnCircle}
              title="Chỉnh sửa"
              onClick={(e) => {
                e.stopPropagation();
                openDetail();
              }}
            >
              <PencilSimple size={18} weight="bold" />
            </button>
            <button
              className={`${styles.btnCircle} ${styles.danger}`}
              title="Xóa"
              onClick={(e) => {
                e.stopPropagation();
                onDelete?.();
              }}
            >
              <Trash size={18} weight="bold" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default TripCard;
