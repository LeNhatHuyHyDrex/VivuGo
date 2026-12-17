import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CalendarBlank, Clock, ForkKnife, MapPin, Phone, Users } from "@phosphor-icons/react";
import styles from "./MyReservations.module.scss";
import { RESERVATION_LABEL, cancelReservation, fetchMyReservations, type TableReservation } from "../../../../services/reservationService";
import { apiErrorMessage } from "../../../../utils/apiError";

const TONE: Record<string, string> = {
  PENDING: styles.amber,
  CONFIRMED: styles.green,
  DECLINED: styles.red,
  CANCELLED: styles.slate,
  COMPLETED: styles.sky,
  NO_SHOW: styles.slate,
};

const MyReservations: React.FC = () => {
  const [rows, setRows] = useState<TableReservation[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");

  useEffect(() => {
    fetchMyReservations()
      .then(setRows)
      .catch((e) => {
        setRows([]);
        setError(apiErrorMessage(e, "Không tải được danh sách đặt bàn."));
      });
  }, []);

  const cancel = async (r: TableReservation) => {
    if (!window.confirm(`Huỷ đặt bàn ${r.code} tại ${r.restaurantName}?`)) return;
    setBusy(r.id);
    try {
      const updated = await cancelReservation(r.id);
      setRows((cur) => (cur ?? []).map((x) => (x.id === r.id ? { ...x, ...updated } : x)));
    } catch (e) {
      setError(apiErrorMessage(e, "Không huỷ được."));
    } finally {
      setBusy("");
    }
  };

  return (
    <section className={styles.card}>
      <h2 className={styles.title}><ForkKnife size={22} weight="fill" /> Đặt bàn của tôi</h2>
      {error && <p className={styles.error}>{error}</p>}
      {rows === null ? (
        <p className={styles.muted}>Đang tải…</p>
      ) : rows.length === 0 ? (
        <div className={styles.empty}>
          <ForkKnife size={36} />
          <p>Bạn chưa đặt bàn nào. Tìm nhà hàng có nhãn “Đặt bàn qua VivuGo” ở trang Khám phá.</p>
          <Link to="/explore?category=food" className={styles.link}>Khám phá nhà hàng</Link>
        </div>
      ) : (
        <ul className={styles.list}>
          {rows.map((r) => (
            <li key={r.id} className={styles.item}>
              <div className={styles.when}>
                <strong>{r.time}</strong>
                <span>{new Date(`${r.date}T00:00:00`).toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit" })}</span>
              </div>
              <div className={styles.body}>
                <div className={styles.row}>
                  {r.restaurantSlug ? <Link to={`/catalog/${r.restaurantSlug}`} className={styles.name}>{r.restaurantName}</Link> : <span className={styles.name}>{r.restaurantName}</span>}
                  <span className={`${styles.badge} ${TONE[r.status] ?? styles.slate}`}>{RESERVATION_LABEL[r.status] ?? r.status}</span>
                </div>
                <p className={styles.meta}>
                  <span><CalendarBlank size={14} /> {new Date(`${r.date}T00:00:00`).toLocaleDateString("vi-VN", { weekday: "long" })}</span>
                  <span><Clock size={14} /> {r.time}</span>
                  <span><Users size={14} /> {r.partySize} khách</span>
                  <span className={styles.code}>{r.code}</span>
                </p>
                {r.restaurantAddress && <p className={styles.meta}><span><MapPin size={14} /> {r.restaurantAddress}</span>{r.restaurantPhone && <a href={`tel:${r.restaurantPhone}`}><Phone size={14} /> {r.restaurantPhone}</a>}</p>}
                {r.partnerNote && <p className={styles.note}>Nhà hàng: {r.partnerNote}</p>}
              </div>
              {(r.status === "PENDING" || r.status === "CONFIRMED") && (
                <button type="button" className={styles.cancel} disabled={busy === r.id} onClick={() => void cancel(r)}>Huỷ</button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};

export default MyReservations;
