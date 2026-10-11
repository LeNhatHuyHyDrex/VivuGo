import React from "react";
import { useNavigate } from "react-router-dom";
import { Sparkle, ArrowRight, Lightbulb } from "@phosphor-icons/react";
import styles from "./AIInsightCard.module.scss";
import type { TripPlan } from "../../types";
import { formatVnd } from "../../../ItineraryDetail/itineraryModel";

interface Props {
  /** The nearest trip: the insight is about this one. */
  trip: TripPlan | null;
}

interface Insight {
  message: React.ReactNode;
  action: string;
  to: string;
}

/** Rule-based, fully grounded in the saved trip — nothing here is guessed. */
function insightFor(trip: TripPlan | null): Insight {
  if (!trip) {
    return {
      message: <>Bạn chưa có chuyến đi nào. Hãy để VivuGo lên lịch trình đầu tiên với chỗ ở, giờ giấc và ngân sách phù hợp.</>,
      action: "Lên lịch trình ngay",
      to: "/planner",
    };
  }
  const detail = `/itinerary-detail/${trip.id}`;
  const { lodging } = trip.state;
  const name = <strong>{trip.destination || trip.title}</strong>;

  if (trip.status === "completed") {
    return {
      message: <>Chuyến đi {name} đã kết thúc. Bạn có thể xem lại lịch trình hoặc chia sẻ trải nghiệm với cộng đồng.</>,
      action: "Xem lại lịch trình",
      to: detail,
    };
  }
  if (trip.days > 1 && !lodging) {
    return {
      message: <>Chuyến đi {name} ({trip.dateRange}) chưa có chỗ ở. Hãy chọn một nơi lưu trú để AI sắp lịch đi và về mỗi ngày hợp lý.</>,
      action: "Chọn chỗ ở",
      to: detail,
    };
  }
  if (trip.budget > 0 && trip.totalCost > trip.budget) {
    return {
      message: <>Chi phí dự kiến của {name} vượt ngân sách <strong>{formatVnd(trip.totalCost - trip.budget)}</strong>. Bạn có thể đổi chỗ ở hoặc bỏ bớt mục đắt.</>,
      action: "Điều chỉnh lịch trình",
      to: detail,
    };
  }
  if (lodging?.canBook && trip.booking) {
    return {
      message: <>Bạn đã đặt phòng <strong>{lodging.name}</strong> cho chuyến {name} (mã <strong>{trip.booking.bookingCode}</strong>). Hãy kiểm tra giờ nhận phòng trước ngày đi.</>,
      action: "Xem lịch trình",
      to: detail,
    };
  }
  if (lodging?.canBook && lodging.slug) {
    const q = new URLSearchParams({
      checkIn: lodging.checkInDate,
      checkOut: lodging.checkOutDate,
      guests: String(trip.people),
      rooms: String(lodging.rooms),
    });
    return {
      message: <>Chỗ ở <strong>{lodging.name}</strong> của chuyến {name} là đối tác VivuGo — bạn có thể giữ phòng ngay cho {lodging.nights} đêm.</>,
      action: "Đặt phòng",
      to: `/catalog/${lodging.slug}?${q.toString()}`,
    };
  }
  const unknown = trip.checklist.find((c) => c.id === "prices" && !c.isCompleted);
  if (unknown) {
    return {
      message: <>Chuyến {name} còn <strong>{unknown.label.toLowerCase()}</strong> nên tổng chi phí mới là ước tính một phần. Bổ sung giá để ngân sách chính xác hơn.</>,
      action: "Bổ sung giá",
      to: detail,
    };
  }
  return {
    message: <>Lịch trình {name} đã đầy đủ chỗ ở, giá và nằm trong ngân sách. Hãy kiểm tra dự báo thời tiết trước ngày khởi hành.</>,
    action: "Xem lịch trình",
    to: detail,
  };
}

const AIInsightCard: React.FC<Props> = ({ trip }) => {
  const navigate = useNavigate();
  const insight = insightFor(trip);

  return (
    <div className={styles.insightCard}>
      <div className={styles.cardHeader}>
        <div className={styles.aiBadge}>
          <Sparkle size={16} weight="fill" />
          <span>GỢI Ý THÔNG MINH</span>
        </div>
        <Lightbulb size={24} color="#33d7d1" weight="duotone" />
      </div>

      <div className={styles.cardContent}>
        <p className={styles.message}>{insight.message}</p>
      </div>

      <button className={styles.actionBtn} onClick={() => navigate(insight.to)}>
        <span>{insight.action}</span>
        <ArrowRight size={16} weight="bold" />
      </button>

      <div className={styles.bgDecoration}></div>
    </div>
  );
};

export default AIInsightCard;
