import React from "react";
import { ChartPieSlice, Wallet } from "@phosphor-icons/react";
import styles from "./BudgetAnalysis.module.scss";
import type { TripPlan } from "../../types";
import { costBuckets, formatVnd } from "../../../ItineraryDetail/itineraryModel";

interface Props {
  /** The trip whose budget is analysed (the one the user clicked, else the nearest). */
  trip: TripPlan | null;
  isSelected?: boolean;
}

const COLORS = { lodging: "#2dd4bf", food: "#0d9488", activities: "#33d7d1" };

const BudgetAnalysis: React.FC<Props> = ({ trip, isSelected = false }) => {
  if (!trip) {
    return (
      <div className={styles.budgetCard}>
        <div className={styles.cardHeader}>
          <div className={styles.headerTitle}>
            <div className={styles.iconBox}>
              <ChartPieSlice size={20} weight="bold" />
            </div>
            <div className={styles.headerText}>
              <h3>Phân tích ngân sách</h3>
              <p>Chưa có chuyến đi nào để phân tích</p>
            </div>
          </div>
        </div>
        <p style={{ margin: "12px 4px", fontSize: 14, color: "var(--text-muted, #64748b)" }}>
          Lưu một lịch trình để xem chi phí chia theo lưu trú, ăn uống và tham quan.
        </p>
      </div>
    );
  }

  const buckets = costBuckets(trip.state);
  const total = trip.totalCost;
  const rows = [
    { label: "Lưu trú", amount: buckets.lodging, color: COLORS.lodging },
    { label: "Ăn uống", amount: buckets.food, color: COLORS.food },
    { label: "Tham quan & hoạt động", amount: buckets.activities, color: COLORS.activities },
  ].map((row) => ({ ...row, pct: total > 0 ? Math.round((row.amount / total) * 100) : 0 }));

  // Donut: share of the budget used when a budget exists, otherwise the cost mix.
  const used = trip.budget > 0 ? Math.min((total / trip.budget) * 100, 100) : null;
  let cursor = 0;
  const segments = rows.map((row) => {
    const share = total > 0 ? (row.amount / total) * 100 : 0;
    const segment = { ...row, share, offset: -cursor };
    cursor += share;
    return segment;
  });
  const over = trip.budget > 0 && total > trip.budget;

  return (
    <div className={styles.budgetCard}>
      <div className={styles.cardHeader}>
        <div className={styles.headerTitle}>
          <div className={styles.iconBox}>
            <ChartPieSlice size={20} weight="bold" />
          </div>
          <div className={styles.headerText}>
            <h3>Phân tích ngân sách</h3>
            <p title={trip.title}>
              {isSelected ? "Chuyến đã chọn: " : "Chuyến gần nhất: "}
              {trip.title}
            </p>
          </div>
        </div>
        <div className={styles.totalBudget} title={trip.budget > 0 ? `Ngân sách: ${formatVnd(trip.budget)}` : "Chưa đặt ngân sách"}>
          <Wallet size={16} />
          <span>{total > 0 ? formatVnd(total) : "Chưa có giá"}</span>
        </div>
      </div>

      <div className={styles.chartContainer}>
        <div className={styles.svgWrapper}>
          <svg viewBox="0 0 36 36" className={styles.donutChart}>
            <path
              className={styles.donutRing}
              d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
              fill="none"
              stroke="#f1f5f9"
              strokeWidth="3"
            />
            {segments
              .filter((segment) => segment.share > 0)
              .map((segment) => (
                <path
                  key={segment.label}
                  className={styles.donutSegment}
                  d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                  fill="none"
                  stroke={segment.color}
                  strokeWidth="3"
                  strokeDasharray={`${segment.share} ${100 - segment.share}`}
                  strokeDashoffset={segment.offset}
                />
              ))}
          </svg>
          <div className={styles.chartLabel}>
            <span className={styles.labelNum} style={over ? { color: "#ef4444" } : undefined}>
              {used !== null ? `${Math.round((total / trip.budget) * 100)}%` : total > 0 ? "100%" : "—"}
            </span>
            <span className={styles.labelText}>{used !== null ? (over ? "Vượt ngân sách" : "Ngân sách đã dùng") : "Cơ cấu chi phí"}</span>
          </div>
        </div>

        <div className={styles.legend}>
          {rows.map((item) => (
            <div key={item.label} className={styles.legendItem}>
              <span className={styles.dot} style={{ backgroundColor: item.color }}></span>
              <span className={styles.name}>{item.label}</span>
              <span className={styles.value}>{item.amount > 0 ? `${item.pct}%` : "—"}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default BudgetAnalysis;
