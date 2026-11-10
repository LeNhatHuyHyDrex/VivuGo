import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { CheckCircle, ForkKnife, SpinnerGap, Users } from "@phosphor-icons/react";
import styles from "./ReservationWidget.module.scss";
import { createReservation, fetchAvailability, type RestaurantAvailability, type TableReservation } from "../../../../services/reservationService";
import { apiErrorMessage } from "../../../../utils/apiError";
import { clearDraft, loadDraft, saveDraft } from "../../../../utils/formDraft";

interface ReservationDraft {
  date: string;
  time: string;
  partySize: number;
  guestName: string;
  guestPhone: string;
  note: string;
}

interface Props {
  restaurant: string;
  isAuthenticated: boolean;
  defaultName?: string;
  onRequireLogin: () => void;
}

/** Vietnam-local YYYY-MM-DD, `offset` days from today. */
const vnDate = (offset = 0) => new Date(Date.now() + 7 * 3_600_000 + offset * 86_400_000).toISOString().slice(0, 10);

const ReservationWidget: React.FC<Props> = ({ restaurant, isAuthenticated, defaultName, onRequireLogin }) => {
  const draftKey = `reservation:${restaurant}`;
  const [draft] = useState(() => loadDraft<ReservationDraft>(draftKey));
  const [date, setDate] = useState(() => (draft?.date && draft.date >= vnDate(0) ? draft.date : vnDate(0)));
  const [availability, setAvailability] = useState<RestaurantAvailability | null>(null);
  const [loadedFor, setLoadedFor] = useState("");
  const [time, setTime] = useState(draft?.time ?? "");
  const [partySize, setPartySize] = useState(draft?.partySize && draft.partySize > 0 ? draft.partySize : 2);
  const [guestName, setGuestName] = useState(draft?.guestName ?? defaultName ?? "");
  const [guestPhone, setGuestPhone] = useState(draft?.guestPhone ?? "");
  const [note, setNote] = useState(draft?.note ?? "");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<TableReservation | null>(null);

  useEffect(() => {
    let alive = true;
    fetchAvailability(restaurant, date)
      .then((a) => alive && setAvailability(a))
      .catch((e) => alive && (setAvailability(null), setError(apiErrorMessage(e, "Không tải được khung giờ."))))
      .finally(() => alive && setLoadedFor(`${restaurant}|${date}`));
    return () => {
      alive = false;
    };
  }, [restaurant, date]);

  const loading = loadedFor !== `${restaurant}|${date}`;
  const name = guestName || defaultName || "";
  const maxDate = useMemo(() => vnDate(availability?.daysAhead ?? 30), [availability?.daysAhead]);
  const slots = availability?.slots ?? [];
  const chosen = slots.find((s) => s.time === time);
  const maxParty = Math.max(1, Math.min(availability?.maxPartySize ?? 10, chosen ? chosen.remaining : 99));

  const submit = async () => {
    if (!isAuthenticated) {
      saveDraft(draftKey, { date, time, partySize, guestName: name, guestPhone, note } satisfies ReservationDraft);
      onRequireLogin();
      return;
    }
    setError("");
    if (!time) return setError("Hãy chọn khung giờ.");
    if (name.trim().length < 2) return setError("Hãy nhập tên người đặt.");
    if (!/^\+?\d{9,15}$/.test(guestPhone.replace(/[\s.-]/g, ""))) return setError("Số điện thoại chưa đúng.");
    setSubmitting(true);
    try {
      const created = await createReservation(restaurant, { date, time, partySize, guestName: name.trim(), guestPhone, note: note.trim() || undefined });
      clearDraft(draftKey);
      setDone(created);
    } catch (e) {
      setError(apiErrorMessage(e, "Không gửi được yêu cầu đặt bàn."));
    } finally {
      setSubmitting(false);
    }
  };

  if (done) {
    return (
      <div className={styles.widget}>
        <div className={styles.success}>
          <CheckCircle size={44} weight="fill" />
          <h3>Đã gửi yêu cầu đặt bàn</h3>
          <p>
            {done.partySize} khách · {done.time} ngày {new Date(`${done.date}T00:00:00`).toLocaleDateString("vi-VN")}
            <br />
            Mã đặt bàn <strong>{done.code}</strong>. Nhà hàng sẽ xác nhận sớm — bạn theo dõi trong hồ sơ cá nhân.
          </p>
          <Link to="/profile?tab=reservations" className={styles.primary}>Xem đặt bàn của tôi</Link>
          <button type="button" className={styles.ghost} onClick={() => setDone(null)}>Đặt thêm bàn khác</button>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.widget}>
      <div className={styles.head}>
        <span className={styles.icon}><ForkKnife size={20} weight="fill" /></span>
        <div>
          <h3>Đặt bàn</h3>
          <p>Miễn phí · nhà hàng xác nhận qua VivuGo</p>
        </div>
      </div>

      <label className={styles.field}>
        Ngày
        <input type="date" value={date} min={vnDate(0)} max={maxDate} onChange={(e) => { setDate(e.target.value); setTime(""); }} />
      </label>

      <div className={styles.field}>
        Khung giờ
        {loading ? (
          <span className={styles.muted}><SpinnerGap size={16} className={styles.spin} /> Đang tải…</span>
        ) : slots.length === 0 ? (
          <span className={styles.muted}>Không có khung giờ.</span>
        ) : (
          <div className={styles.slots}>
            {slots.map((s) => (
              <button key={s.time} type="button" disabled={!s.available} aria-pressed={time === s.time} onClick={() => setTime(s.time)} title={s.available ? `Còn ${s.remaining} chỗ` : "Hết chỗ / đã qua giờ"}>
                {s.time}
              </button>
            ))}
          </div>
        )}
      </div>

      <label className={styles.field}>
        <span><Users size={14} /> Số khách</span>
        <select value={partySize} onChange={(e) => setPartySize(Number(e.target.value))}>
          {Array.from({ length: maxParty }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n} người</option>)}
        </select>
      </label>

      {isAuthenticated && (
        <>
          <div className={styles.row}>
            <label className={styles.field}>
              Tên người đặt
              <input value={name} onChange={(e) => setGuestName(e.target.value)} maxLength={120} />
            </label>
            <label className={styles.field}>
              Số điện thoại
              <input inputMode="tel" value={guestPhone} onChange={(e) => setGuestPhone(e.target.value)} placeholder="0905 123 456" />
            </label>
          </div>
          <label className={styles.field}>
            Ghi chú (tuỳ chọn)
            <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} rows={2} placeholder="Sinh nhật, ghế em bé, bàn gần cửa sổ…" />
          </label>
        </>
      )}

      {error && <p className={styles.error}>{error}</p>}

      <button type="button" className={styles.primary} disabled={submitting} onClick={() => void submit()}>
        {submitting ? <SpinnerGap size={18} className={styles.spin} /> : null}
        {isAuthenticated ? "Gửi yêu cầu đặt bàn" : "Đăng nhập để đặt bàn"}
      </button>
    </div>
  );
};

export default ReservationWidget;
