import React, { useState } from "react";
import { Bed, CalendarCheck, ArrowsClockwise, PencilSimple, CheckCircle, Star, Money, Handshake, NavigationArrow } from "@phosphor-icons/react";
import type { LodgingStay } from "../../types";
import { formatVnd } from "../../itineraryModel";
import { BOOKING_STATUS_LABEL, type MyBooking } from "../../../../services/bookingService";
import styles from "./LodgingCard.module.scss";

export type LodgingRole = "arrive" | "stay" | "depart";

interface Props {
  lodging: LodgingStay;
  /** What this day does with the lodging: check in / base for the day / check out. */
  role: LodgingRole;
  active?: boolean;
  onFocus?: () => void;
  onSwap: () => void;
  onBook: () => void;
  onPriceChange: (pricePerNight: number) => void;
  onNavigate?: () => void;
  /** A live VivuGo booking that covers this stay. */
  booking?: MyBooking | null;
}

const ROLE_LABEL: Record<LodgingRole, string> = {
  arrive: "Nhận phòng · gửi hành lý",
  stay: "Xuất phát từ chỗ ở · về nghỉ tối",
  depart: "Trả phòng cuối chuyến",
};

const shortDate = (iso: string) => {
  const [, m, d] = iso.split("-");
  return d && m ? `${d}/${m}` : iso;
};

const LodgingCard: React.FC<Props> = ({ lodging, role, active, onFocus, onSwap, onBook, onPriceChange, onNavigate, booking }) => {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const known = lodging.total > 0;

  const commit = () => {
    const value = Math.trunc(Number(draft.replace(/\D/g, "")));
    if (Number.isFinite(value) && value > 0) onPriceChange(value);
    setEditing(false);
  };

  return (
    <section className={`${styles.card} ${active ? styles.active : ""}`} onClick={onFocus}>
      <div className={styles.roleRow}>
        <span className={styles.role}>
          <Bed size={14} weight="fill" /> {ROLE_LABEL[role]}
        </span>
        {lodging.isPartner && (
          <span className={styles.partner} title="Đối tác VivuGo — có thể đặt phòng trực tiếp">
            <Handshake size={13} weight="fill" /> Đối tác VivuGo
          </span>
        )}
      </div>

      <div className={styles.body}>
        <div className={styles.thumb}>
          {lodging.imageUrl ? <img src={lodging.imageUrl} alt={lodging.name} /> : <Bed size={30} weight="duotone" />}
        </div>
        <div className={styles.info}>
          <h4 title={lodging.name}>{lodging.name}</h4>
          {lodging.address && <p className={styles.addr}>{lodging.address}</p>}
          <div className={styles.meta}>
            <span>
              <CalendarCheck size={13} weight="bold" /> {shortDate(lodging.checkInDate)} → {shortDate(lodging.checkOutDate)}
            </span>
            <span>
              {lodging.nights} đêm · {lodging.rooms} phòng
            </span>
            {typeof lodging.rating === "number" && lodging.rating > 0 ? (
              <span className={styles.rating}>
                <Star size={12} weight="fill" /> {lodging.rating.toFixed(1)}
              </span>
            ) : null}
          </div>
        </div>
      </div>

      <div className={styles.priceBox} onClick={(e) => e.stopPropagation()}>
        <Money size={16} weight="duotone" />
        {editing ? (
          <input
            className={styles.priceInput}
            autoFocus
            inputMode="numeric"
            placeholder="Giá / đêm (đ)"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => {
              if (e.key === "Enter") commit();
              if (e.key === "Escape") setEditing(false);
            }}
          />
        ) : known ? (
          <div className={styles.priceText}>
            <b>{formatVnd(lodging.total)}</b>
            <span>
              trọn {lodging.nights} đêm · {formatVnd(lodging.pricePerNight)}/đêm/phòng
            </span>
          </div>
        ) : (
          <div className={styles.priceText}>
            <b>Chưa có giá</b>
            <span>Nhập giá tay để tính vào ngân sách</span>
          </div>
        )}
        {!editing && (
          <button type="button" className={styles.iconBtn} title="Sửa giá / đêm" onClick={() => { setDraft(lodging.pricePerNight ? String(lodging.pricePerNight) : ""); setEditing(true); }}>
            <PencilSimple size={15} weight="bold" />
          </button>
        )}
      </div>

      <div className={styles.actions} onClick={(e) => e.stopPropagation()}>
        {onNavigate && (
          <button type="button" className={styles.ghost} onClick={onNavigate}>
            <NavigationArrow size={15} weight="bold" /> Chỉ đường
          </button>
        )}
        <button type="button" className={styles.ghost} onClick={onSwap}>
          <ArrowsClockwise size={15} weight="bold" /> Đổi chỗ ở
        </button>
        {booking ? (
          <span className={styles.partner} style={{ marginLeft: "auto" }} title={`Mã đặt phòng ${booking.bookingCode}`}>
            <CheckCircle size={14} weight="fill" /> Đã đặt · {booking.bookingCode} · {BOOKING_STATUS_LABEL[booking.status] ?? booking.status}
          </span>
        ) : lodging.canBook ? (
          <button type="button" className={styles.primary} onClick={onBook}>
            <CheckCircle size={15} weight="fill" /> Đặt phòng
          </button>
        ) : lodging.slug ? (
          <button type="button" className={styles.ghost} onClick={onBook}>
            Xem chi tiết
          </button>
        ) : null}
      </div>
    </section>
  );
};

export default LodgingCard;
