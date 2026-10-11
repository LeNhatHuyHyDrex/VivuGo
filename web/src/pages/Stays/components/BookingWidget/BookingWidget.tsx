import React, { useCallback, useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { CalendarBlank, CheckCircle, Users, XCircle, SpinnerGap } from "@phosphor-icons/react";
import styles from "./BookingWidget.module.scss";
import {
  checkAvailability,
  createBooking,
  fetchRoomTypes,
  type RoomType,
} from "../../../../services/bookingService";

interface Props {
  accommodationId: string;
  /** Signed-in users only; the widget explains itself otherwise. */
  isAuthenticated: boolean;
  onRequireLogin: () => void;
  /** Pre-filled from the itinerary (check-in/out dates, party size, rooms). */
  initial?: { checkIn?: string; checkOut?: string; guests?: number; rooms?: number };
}

const isIsoDate = (value?: string): value is string => !!value && /^\d{4}-\d{2}-\d{2}$/.test(value);

function todayPlus(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 10);
}

const BookingWidget: React.FC<Props> = ({ accommodationId, isAuthenticated, onRequireLogin, initial }) => {
  const [roomTypes, setRoomTypes] = useState<RoomType[]>([]);
  const [roomTypeId, setRoomTypeId] = useState("");
  const [checkIn, setCheckIn] = useState(isIsoDate(initial?.checkIn) ? initial.checkIn : todayPlus(1));
  const [checkOut, setCheckOut] = useState(isIsoDate(initial?.checkOut) ? initial.checkOut : todayPlus(3));
  const [rooms, setRooms] = useState(initial?.rooms && initial.rooms > 0 ? initial.rooms : 1);
  const [guests, setGuests] = useState(initial?.guests && initial.guests > 0 ? initial.guests : 2);
  const [guestName, setGuestName] = useState("");
  const [guestEmail, setGuestEmail] = useState("");
  const [loadingRooms, setLoadingRooms] = useState(true);
  const [checking, setChecking] = useState(false);
  const [booking, setBooking] = useState(false);
  const [availability, setAvailability] = useState<{ available: boolean; message?: string; totalPriceMinor?: number; currency?: string } | null>(null);
  const [error, setError] = useState("");
  const [confirmed, setConfirmed] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoadingRooms(true);
    fetchRoomTypes(accommodationId)
      .then((types) => {
        if (cancelled) return;
        setRoomTypes(types);
        setRoomTypeId(types[0]?.id ?? "");
      })
      .catch(() => !cancelled && setRoomTypes([]))
      .finally(() => !cancelled && setLoadingRooms(false));
    return () => {
      cancelled = true;
    };
  }, [accommodationId]);

  const selectedRoom = useMemo(
    () => roomTypes.find((room) => room.id === roomTypeId) ?? null,
    [roomTypes, roomTypeId]
  );

  const runAvailability = useCallback(async () => {
    if (!roomTypeId || !checkIn || !checkOut) return;
    setChecking(true);
    setAvailability(null);
    setError("");
    try {
      const result = await checkAvailability(roomTypeId, checkIn, checkOut, rooms);
      setAvailability(result);
    } catch {
      setError("Không kiểm tra được tình trạng phòng. Thử lại sau.");
    } finally {
      setChecking(false);
    }
  }, [roomTypeId, checkIn, checkOut, rooms]);

  async function handleBook() {
    if (!isAuthenticated) {
      onRequireLogin();
      return;
    }
    if (!selectedRoom || !guestName.trim() || !guestEmail.trim()) {
      setError("Vui lòng nhập tên và email liên hệ.");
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
        adults: Math.min(guests, selectedRoom.maxAdults),
        children: 0,
        roomsCount: rooms,
        guestName: guestName.trim(),
        guestEmail: guestEmail.trim(),
      });
      setConfirmed(record.id);
    } catch (caught: unknown) {
      const message =
        typeof caught === "object" && caught && "response" in caught
          ? ((caught as { response?: { data?: { message?: string; error?: { message?: string } } } }).response?.data?.error?.message ??
            (caught as { response?: { data?: { message?: string } } }).response?.data?.message ??
            "")
          : "";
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
            <CheckCircle size={40} weight="fill" />
            <h3>Đặt phòng thành công!</h3>
            <p>Mã đặt phòng: <code>{confirmed.slice(0, 8).toUpperCase()}</code></p>
            <p className={styles.small}>
              Xem chi tiết và trạng thái thanh toán trong Dashboard → Đặt phòng của tôi.
            </p>
          </motion.div>
        ) : (
          <motion.div key="form" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            <h3 className={styles.title}>Đặt phòng</h3>
            <div className={styles.grid}>
              <label>
                Loại phòng
                <select value={roomTypeId} onChange={(e) => { setRoomTypeId(e.target.value); setAvailability(null); }}>
                  {roomTypes.map((room) => (
                    <option key={room.id} value={room.id}>
                      {room.name} · {formatPrice(room.basePriceMinor, room.currency)}/đêm
                    </option>
                  ))}
                </select>
              </label>
              <div className={styles.datesRow}>
                <label>
                  <CalendarBlank size={16} /> Nhận phòng
                  <input type="date" value={checkIn} min={todayPlus(0)}
                    onChange={(e) => { setCheckIn(e.target.value); setAvailability(null); }} />
                </label>
                <label>
                  <CalendarBlank size={16} /> Trả phòng
                  <input type="date" value={checkOut} min={checkIn}
                    onChange={(e) => { setCheckOut(e.target.value); setAvailability(null); }} />
                </label>
              </div>
              <div className={styles.datesRow}>
                <label>
                  <Users size={16} /> Khách
                  <input type="number" min={1} max={selectedRoom?.maxOccupancy ?? 8} value={guests}
                    onChange={(e) => setGuests(Number(e.target.value) || 1)} />
                </label>
                <label>
                  Số phòng
                  <input type="number" min={1} max={5} value={rooms}
                    onChange={(e) => { setRooms(Math.max(1, Number(e.target.value) || 1)); setAvailability(null); }} />
                </label>
              </div>
              <label>
                Tên khách liên hệ
                <input type="text" value={guestName} onChange={(e) => setGuestName(e.target.value)}
                  placeholder="Nguyễn Văn A" />
              </label>
              <label>
                Email liên hệ
                <input type="email" value={guestEmail} onChange={(e) => setGuestEmail(e.target.value)}
                  placeholder="ban@email.com" />
              </label>
            </div>

            {selectedRoom && (
              <p className={styles.roomMeta}>
                {selectedRoom.bedConfig} · tối đa {selectedRoom.maxOccupancy} khách
                {selectedRoom.sizeSqm ? ` · ${selectedRoom.sizeSqm} m²` : ""}
              </p>
            )}

            <button type="button" className={styles.checkButton} onClick={() => void runAvailability()} disabled={checking}>
              {checking ? "Đang kiểm tra…" : "Kiểm tra tình trạng phòng"}
            </button>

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
