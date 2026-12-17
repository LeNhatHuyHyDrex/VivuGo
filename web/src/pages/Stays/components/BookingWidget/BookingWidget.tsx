import React, { useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { CalendarBlank, CheckCircle, Users, XCircle, SpinnerGap } from "@phosphor-icons/react";
import { Link } from "react-router-dom";
import PaymentPanel from "../../../../components/PaymentPanel/PaymentPanel";
import styles from "./BookingWidget.module.scss";
import {
  bookingErrorMessage,
  checkAvailability,
  type AvailabilityResult,
  createBooking,
  fetchRoomTypes,
  type BookingRecord,
  type RoomType,
} from "../../../../services/bookingService";
import { clearDraft, loadDraft, saveDraft } from "../../../../utils/formDraft";

interface BookingDraft {
  roomTypeId: string;
  checkIn: string;
  checkOut: string;
  rooms: number;
  guests: number;
  guestName: string;
  guestEmail: string;
}

interface Props {
  accommodationId: string;
  /** Signed-in users only; the widget explains itself otherwise. */
  isAuthenticated: boolean;
  onRequireLogin: () => void;
  /** Prefill liên hệ từ tài khoản đang đăng nhập khi ô còn trống. */
  defaultName?: string;
  defaultEmail?: string;
  /** Pre-filled from the itinerary (check-in/out dates, party size, rooms). */
  initial?: { checkIn?: string; checkOut?: string; guests?: number; rooms?: number };
}

const isIsoDate = (value?: string): value is string => !!value && /^\d{4}-\d{2}-\d{2}$/.test(value);

function todayPlus(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 10);
}

const BookingWidget: React.FC<Props> = ({ accommodationId, isAuthenticated, onRequireLogin, defaultName, defaultEmail, initial }) => {
  const draftKey = `booking:${accommodationId}`;
  const [draft] = useState(() => loadDraft<BookingDraft>(draftKey));
  const [roomTypes, setRoomTypes] = useState<RoomType[]>([]);
  const [roomTypeId, setRoomTypeId] = useState("");
  const [checkIn, setCheckIn] = useState(isIsoDate(draft?.checkIn) ? draft.checkIn : isIsoDate(initial?.checkIn) ? initial.checkIn : todayPlus(1));
  const [checkOut, setCheckOut] = useState(isIsoDate(draft?.checkOut) ? draft.checkOut : isIsoDate(initial?.checkOut) ? initial.checkOut : todayPlus(3));
  const [rooms, setRooms] = useState(draft?.rooms && draft.rooms > 0 ? draft.rooms : initial?.rooms && initial.rooms > 0 ? initial.rooms : 1);
  const [guests, setGuests] = useState(draft?.guests && draft.guests > 0 ? draft.guests : initial?.guests && initial.guests > 0 ? initial.guests : 2);
  const [guestName, setGuestName] = useState(draft?.guestName ?? "");
  const [guestEmail, setGuestEmail] = useState(draft?.guestEmail ?? "");
  const [loadingRooms, setLoadingRooms] = useState(true);
  const [checking, setChecking] = useState(false);
  const [booking, setBooking] = useState(false);
  const [availability, setAvailability] = useState<AvailabilityResult | null>(null);
  const [error, setError] = useState("");
  const [confirmed, setConfirmed] = useState<BookingRecord | null>(null);
  const [paid, setPaid] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoadingRooms(true);
    fetchRoomTypes(accommodationId)
      .then((types) => {
        if (cancelled) return;
        setRoomTypes(types);
        setRoomTypeId(types.find((t) => t.id === draft?.roomTypeId)?.id ?? types[0]?.id ?? "");
      })
      .catch(() => !cancelled && setRoomTypes([]))
      .finally(() => !cancelled && setLoadingRooms(false));
    return () => {
      cancelled = true;
    };
  }, [accommodationId, draft]);

  const selectedRoom = useMemo(
    () => roomTypes.find((room) => room.id === roomTypeId) ?? null,
    [roomTypes, roomTypeId]
  );

  // Quote as soon as the room, dates or room count change, so the price on screen is the one charged.
  useEffect(() => {
    if (!roomTypeId || !checkIn || !checkOut || checkOut <= checkIn) return;
    let cancelled = false;
    setAvailability(null);
    setError("");
    setChecking(true);
    checkAvailability(roomTypeId, checkIn, checkOut, rooms)
      .then((result) => !cancelled && setAvailability(result))
      .catch(() => !cancelled && setError("Không kiểm tra được tình trạng phòng. Thử lại sau."))
      .finally(() => !cancelled && setChecking(false));
    return () => {
      cancelled = true;
    };
  }, [roomTypeId, checkIn, checkOut, rooms]);

  async function handleBook() {
    if (!isAuthenticated) {
      saveDraft(draftKey, { roomTypeId, checkIn, checkOut, rooms, guests, guestName: guestName || defaultName || "", guestEmail: guestEmail || defaultEmail || "" } satisfies BookingDraft);
      onRequireLogin();
      return;
    }
    if (!selectedRoom || !(guestName || defaultName || "").trim() || !(guestEmail || defaultEmail || "").trim()) {
      setError("Vui lòng nhập tên và email liên hệ.");
      return;
    }
    if (checkOut <= checkIn) {
      setError("Ngày trả phòng phải sau ngày nhận phòng.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test((guestEmail || defaultEmail || "").trim())) {
      setError("Email liên hệ chưa đúng định dạng.");
      return;
    }
    if (selectedRoom && guests > selectedRoom.maxOccupancy * rooms) {
      setError(`Loại phòng này tối đa ${selectedRoom.maxOccupancy} khách mỗi phòng.`);
      return;
    }
    setBooking(true);
    setError("");
    try {
      const record = await createBooking({
        accommodationId,
        roomTypeId,
        checkIn,
        checkOut,
        adults: Math.min(guests, selectedRoom.maxAdults * rooms),
        children: 0,
        roomsCount: rooms,
        guestName: (guestName || defaultName || "").trim(),
        guestEmail: (guestEmail || defaultEmail || "").trim(),
      });
      clearDraft(draftKey);
      setConfirmed(record);
    } catch (caught: unknown) {
      const message = bookingErrorMessage(caught, "");
      setError(message || "Tạo đặt phòng thất bại. Phòng có thể vừa hết — hãy kiểm tra lại tình trạng phòng.");
    } finally {
      setBooking(false);
    }
  }

  const formatPrice = (minor?: number, currency = "VND") =>
    minor === undefined
      ? ""
      : new Intl.NumberFormat("vi-VN").format(minor) + ` ${currency}`;

  if (loadingRooms) {
    return (
      <div className={styles.widget}>
        <p className={styles.loading}>
          <SpinnerGap size={18} className={styles.spin} /> Đang tải loại phòng…
        </p>
      </div>
    );
  }

  if (roomTypes.length === 0) {
    return (
      <div className={styles.widget}>
        <p className={styles.unavailable}>
          <XCircle size={18} weight="fill" /> Chỗ ở này chưa mở bán phòng trên VivuGo.
        </p>
      </div>
    );
  }

  return (
    <div className={styles.widget}>
      <AnimatePresence mode="wait">
        {confirmed ? (
          <motion.div
            key="confirmed"
            className={styles.confirmed}
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
          >
            <ol className={styles.steps} aria-label="Tiến trình đặt phòng">
              <li className={styles.done}><span>1</span>Giữ phòng</li>
              <li className={paid ? styles.done : styles.current}><span>2</span>Thanh toán</li>
              <li className={paid ? styles.current : ""}><span>3</span>Xác nhận</li>
            </ol>
            <CheckCircle size={44} weight="fill" className={styles.bigIcon} />
            <h3>{paid ? "Thanh toán thành công!" : "Đã giữ phòng cho bạn"}</h3>
            <p>Mã đặt phòng <code>{confirmed.bookingCode}</code></p>
            {paid && <p className={styles.small}>Đối tác sẽ sớm xác nhận đặt phòng của bạn.</p>}
            {!paid && confirmed.status === "PENDING_PAYMENT" && (
              <PaymentPanel
                bookingId={confirmed.id}
                amountMinor={confirmed.totalMinor}
                expiresAt={confirmed.expiresAt}
                onPaid={() => setPaid(true)}
              />
            )}
            <Link to="/bookings" className={styles.trackLink}>Xem trong Đặt phòng của tôi →</Link>
          </motion.div>
        ) : (
          <motion.div key="form" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            <h3 className={styles.title}>Đặt phòng</h3>
            <div className={styles.grid}>
              <label>
                <span className={styles.labelText}>Loại phòng</span>
                <select value={roomTypeId} onChange={(e) => setRoomTypeId(e.target.value)}>
                  {roomTypes.map((room) => (
                    <option key={room.id} value={room.id}>
                      {room.name}
                    </option>
                  ))}
                </select>
              </label>
              <div className={styles.datesRow}>
                <label>
                  <span className={styles.labelText}><CalendarBlank size={16} /> Nhận phòng</span>
                  <input type="date" value={checkIn} min={todayPlus(0)}
                    onChange={(e) => setCheckIn(e.target.value)} />
                </label>
                <label>
                  <span className={styles.labelText}><CalendarBlank size={16} /> Trả phòng</span>
                  <input type="date" value={checkOut} min={checkIn}
                    onChange={(e) => setCheckOut(e.target.value)} />
                </label>
              </div>
              <div className={styles.datesRow}>
                <label>
                  <span className={styles.labelText}><Users size={16} /> Khách</span>
                  <input type="number" min={1} max={selectedRoom?.maxOccupancy ?? 8} value={guests}
                    onChange={(e) => setGuests(Number(e.target.value) || 1)} />
                </label>
                <label>
                  Số phòng
                  <input type="number" min={1} max={5} value={rooms}
                    onChange={(e) => setRooms(Math.max(1, Number(e.target.value) || 1))} />
                </label>
              </div>
              <label>
                <span className={styles.labelText}>Tên khách liên hệ</span>
                <input type="text" value={guestName || defaultName || ""} onChange={(e) => setGuestName(e.target.value)}
                  placeholder="Nguyễn Văn A" />
              </label>
              <label>
                <span className={styles.labelText}>Email liên hệ</span>
                <input type="email" value={guestEmail || defaultEmail || ""} onChange={(e) => setGuestEmail(e.target.value)}
                  placeholder="ban@email.com" />
              </label>
            </div>

            {selectedRoom && (
              <p className={styles.roomMeta}>
                {[
                  selectedRoom.bedConfig,
                  `Tối đa ${selectedRoom.maxOccupancy} khách`,
                  selectedRoom.sizeSqm ? `${selectedRoom.sizeSqm} m²` : "",
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            )}

            {checking && <p className={styles.small}>Đang kiểm tra giá và phòng trống…</p>}

            {availability?.nightly && availability.nightly.length > 0 && (
              <ul className={styles.nightly}>
                {availability.nightly.map((night) => (
                  <li key={night.date}>
                    <span>Đêm {new Date(`${night.date}T00:00:00`).toLocaleDateString("vi-VN", { weekday: "short", day: "2-digit", month: "2-digit" })}</span>
                    <strong>{formatPrice(night.priceMinor, availability.currency)}</strong>
                  </li>
                ))}
              </ul>
            )}

            {availability && (
              <div className={`${styles.availability} ${availability.available ? styles.ok : styles.no}`}>
                {availability.available ? (
                  <>
                    <CheckCircle size={18} weight="fill" />
                    <span>
                      Còn phòng! {availability.totalPriceMinor !== undefined && (
                        <strong>
                          Tổng: {formatPrice(availability.totalPriceMinor, availability.currency)}
                        </strong>
                      )}
                    </span>
                  </>
                ) : (
                  <>
                    <XCircle size={18} weight="fill" />
                    <span>{availability.message ?? "Hết phòng cho ngày đã chọn."}</span>
                  </>
                )}
              </div>
            )}

            {error && <p className={styles.error}>{error}</p>}

            <button type="button" className={styles.bookButton} onClick={() => void handleBook()} disabled={booking}>
              {booking ? "Đang đặt phòng…" : isAuthenticated ? "Giữ phòng & đặt" : "Đăng nhập để đặt phòng"}
            </button>
            {!isAuthenticated && (
              <p className={styles.small}>Bạn cần đăng nhập để giữ phòng và thanh toán qua VivuGo.</p>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default BookingWidget;
