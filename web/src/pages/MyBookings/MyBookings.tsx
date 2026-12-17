import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { toast } from "react-toastify";
import {
  Bed,
  CalendarBlank,
  CheckCircle,
  Clock,
  CreditCard,
  Moon,
  SpinnerGap,
  Warning,
  XCircle,
} from "@phosphor-icons/react";
import PaymentPanel from "../../components/PaymentPanel/PaymentPanel";
import {
  BOOKING_STATUS_LABEL,
  bookingErrorMessage,
  cancelBooking,
  listMyBookings,
  syncPayment,
  type MyBooking,
} from "../../services/bookingService";
import styles from "./MyBookings.module.scss";

type Tone = "pending" | "paid" | "done" | "bad";
type Filter = "all" | "active" | "done" | "cancelled";

const TONE: Record<string, Tone> = {
  PENDING_PAYMENT: "pending",
  CANCEL_REQUESTED: "pending",
  PAID: "paid",
  CONFIRMED: "done",
  COMPLETED: "done",
  CANCELLED: "bad",
  EXPIRED: "bad",
  PAYMENT_FAILED: "bad",
};
const CANCELLABLE = new Set(["PENDING_PAYMENT", "PAID", "CONFIRMED"]);
const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "Tất cả" },
  { id: "active", label: "Đang xử lý" },
  { id: "done", label: "Đã xác nhận" },
  { id: "cancelled", label: "Đã hủy" },
];

const matches = (filter: Filter, status: string) => {
  if (filter === "all") return true;
  if (filter === "active") return ["PENDING_PAYMENT", "PAID", "CANCEL_REQUESTED"].includes(status);
  if (filter === "done") return ["CONFIRMED", "COMPLETED"].includes(status);
  return ["CANCELLED", "EXPIRED", "PAYMENT_FAILED"].includes(status);
};

const vnd = (minor: number) => `${new Intl.NumberFormat("vi-VN").format(minor)} VND`;
const day = (iso: string) => {
  const date = new Date(`${iso}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? iso
    : date.toLocaleDateString("vi-VN", { weekday: "short", day: "2-digit", month: "2-digit", year: "numeric" });
};

/** ms until the hold lapses; null when there is no (parseable) expiry. */
const holdRemainingMs = (booking: MyBooking, now: number): number | null => {
  if (booking.status !== "PENDING_PAYMENT" || !booking.expiresAt) return null;
  const at = Date.parse(booking.expiresAt);
  return Number.isNaN(at) ? null : at - now;
};

const countdown = (ms: number) => {
  const total = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(total / 60);
  const sec = total % 60;
  return `${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
};

const StatusIcon: React.FC<{ tone: Tone }> = ({ tone }) =>
  tone === "bad" ? <XCircle size={14} weight="fill" /> : tone === "pending" ? <Clock size={14} weight="fill" /> : <CheckCircle size={14} weight="fill" />;

/** Also shown as the "Đặt phòng của tôi" tab of the profile page (`embedded`: no page hero). */
const MyBookings: React.FC<{ embedded?: boolean }> = ({ embedded = false }) => {
  const [bookings, setBookings] = useState<MyBooking[] | null>(null);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [payingId, setPayingId] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState<MyBooking | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [params] = useSearchParams();
  const paymentParam = params.get("payment");
  const returning = paymentParam === "return";

  const refresh = useCallback(async () => {
    const rows = await listMyBookings();
    setBookings(rows);
    setError("");
    return rows;
  }, []);

  // Settle pending PayOS payments on load; keep polling ~2 min right after the checkout return.
  useEffect(() => {
    let cancelled = false;
    let timer: number | undefined;
    const startedAt = Date.now();
    const tick = async () => {
      try {
        let rows = await listMyBookings();
        const pending = rows.filter((b) => b.status === "PENDING_PAYMENT");
        if (pending.length > 0) {
          await Promise.allSettled(pending.map((b) => syncPayment(b.id)));
          rows = await listMyBookings();
        }
        if (cancelled) return;
        setBookings(rows);
        setError("");
        if (returning && rows.some((b) => b.status === "PENDING_PAYMENT") && Date.now() - startedAt < 120_000) {
          timer = window.setTimeout(() => void tick(), 4000);
        }
      } catch (caught) {
        if (!cancelled) setError(bookingErrorMessage(caught, "Không tải được danh sách đặt phòng."));
      }
    };
    void tick();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [returning, reloadKey]);

  // Tick once a second only while some hold is still running, so the countdown stays live.
  const hasActiveHold = (bookings ?? []).some((b) => {
    const left = holdRemainingMs(b, now);
    return left !== null && left > 0;
  });
  useEffect(() => {
    if (!hasActiveHold) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [hasActiveHold]);

  function retryLoad() {
    setError("");
    setBookings(null);
    setReloadKey((key) => key + 1);
  }

  const visible = useMemo(() => (bookings ?? []).filter((b) => matches(filter, b.status)), [bookings, filter]);
  const stillPending = (bookings ?? []).some((b) => b.status === "PENDING_PAYMENT");
  const anyPaid = (bookings ?? []).some((b) => b.status === "PAID" || b.status === "CONFIRMED");

  async function confirmCancel() {
    if (!cancelling || !reason.trim()) return;
    setBusy(true);
    try {
      await cancelBooking(cancelling.id, reason.trim());
      toast.success("Đã hủy đặt phòng.");
      setCancelling(null);
      setReason("");
      await refresh();
    } catch (caught) {
      toast.error(bookingErrorMessage(caught, "Không thể hủy đặt phòng này."));
    } finally {
      setBusy(false);
    }
  }

  const Wrapper = embedded ? "div" : "main";
  return (
    <Wrapper className={embedded ? styles.embedded : styles.page}>
      {!embedded && (
        <header className={styles.hero}>
          <h1>Đặt phòng của tôi</h1>
          <p>Theo dõi trạng thái, thanh toán và quản lý các kỳ nghỉ bạn đã đặt trên VivuGo.</p>
        </header>
      )}

      <div className={styles.container}>
        {returning && (stillPending ? (
          <div className={`${styles.banner} ${styles.info}`} role="status">
            <SpinnerGap size={22} weight="bold" />
            <div><strong>Đang xác nhận thanh toán…</strong>Trạng thái sẽ tự cập nhật trong giây lát, bạn không cần tải lại trang.</div>
          </div>
        ) : anyPaid ? (
          <div className={`${styles.banner} ${styles.success}`} role="status">
            <CheckCircle size={22} weight="fill" />
            <div><strong>Thanh toán thành công!</strong>Cảm ơn bạn. Đặt phòng đã được xác nhận.</div>
          </div>
        ) : null)}
        {paymentParam === "cancel" && (
          <div className={`${styles.banner} ${styles.warn}`} role="status">
            <Warning size={22} weight="fill" />
            <div><strong>Bạn đã hủy thanh toán</strong>Phòng vẫn được giữ trong thời gian ngắn. Chọn “Thanh toán” bên dưới để hoàn tất.</div>
          </div>
        )}

        {error && (
          <div className={styles.errorBox} role="alert">
            <span>{error}</span>
            <button type="button" className={styles.btnGhost} onClick={retryLoad}>Thử lại</button>
          </div>
        )}

        {bookings && bookings.length > 0 && (
          <div className={styles.tabs} role="tablist" aria-label="Lọc đặt phòng">
            {FILTERS.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={filter === item.id}
                className={`${styles.tab} ${filter === item.id ? styles.active : ""}`}
                onClick={() => setFilter(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>
        )}

        {!bookings && !error && (
          <>
            <div className={styles.skeleton} />
            <div className={styles.skeleton} />
          </>
        )}

        {bookings?.length === 0 && (
          <div className={styles.empty}>
            <Bed size={52} weight="duotone" />
            <h2>Chưa có đặt phòng nào</h2>
            <p>Khám phá chỗ ở được xác minh và giữ phòng chỉ trong vài bước.</p>
            <Link to="/stays" className={styles.btnPrimary}>Tìm chỗ ở</Link>
          </div>
        )}

        {bookings && bookings.length > 0 && visible.length === 0 && (
          <div className={styles.empty}>
            <h2>Không có đơn trong mục này</h2>
          </div>
        )}

        {visible.map((booking) => {
          const tone = TONE[booking.status] ?? "paid";
          const name = booking.accommodationName ?? "Chỗ ở";
          const remaining = holdRemainingMs(booking, now);
          const holdExpired = remaining !== null && remaining <= 0;
          const chipTone: Tone = holdExpired ? "bad" : tone;
          return (
            <section key={booking.id} className={styles.card} data-tone={chipTone} aria-label={`Đặt phòng ${booking.bookingCode}`}>
              <div className={styles.cardHead}>
                <div>
                  <h2 className={styles.title}>
                    {booking.accommodationSlug ? <Link to={`/catalog/${booking.accommodationSlug}`}>{name}</Link> : name}
                  </h2>
                  <span className={styles.code}>Mã đặt phòng · {booking.bookingCode}</span>
                </div>
                <span className={styles.chip} data-tone={chipTone}>
                  <StatusIcon tone={chipTone} /> {holdExpired ? "Hết hạn giữ phòng" : BOOKING_STATUS_LABEL[booking.status] ?? booking.status}
                </span>
                {booking.demoPayment && <span className={styles.chip} data-tone="pending">Thanh toán demo</span>}
              </div>

              <div className={styles.meta}>
                <span className={styles.metaItem}><CalendarBlank size={16} weight="bold" /> {day(booking.checkInDate)} → {day(booking.checkOutDate)}</span>
                {booking.nights ? <span className={styles.metaItem}><Moon size={16} weight="bold" /> {booking.nights} đêm</span> : null}
                <span className={styles.metaItem}><Bed size={16} weight="bold" /> {booking.roomsCount} phòng</span>
              </div>

              {remaining !== null && remaining > 0 && (
                <p className={styles.note} role="timer">Giữ phòng còn <strong>{countdown(remaining)}</strong> — hoàn tất thanh toán để không mất phòng.</p>
              )}
              {holdExpired && (
                <p className={styles.note}>Thời gian giữ phòng đã hết nên không thể thanh toán đơn này. Bạn có thể đặt lại phòng khác.</p>
              )}

              {booking.cancelReason && <p className={styles.note}>Lý do hủy: {booking.cancelReason}</p>}

              <div className={styles.cardFoot}>
                <div className={styles.total}>
                  <span>Tổng thanh toán</span>
                  <strong>{vnd(booking.totalMinor)}</strong>
                </div>
                <div className={styles.actions}>
                  {booking.status === "PENDING_PAYMENT" && !holdExpired && (
                    <button type="button" className={styles.btnPrimary} onClick={() => setPayingId(payingId === booking.id ? null : booking.id)}>
                      <CreditCard size={18} weight="bold" /> Thanh toán
                    </button>
                  )}
                  {CANCELLABLE.has(booking.status) && (
                    <button type="button" className={styles.btnDanger} onClick={() => { setCancelling(booking); setReason(""); }}>
                      Hủy đặt phòng
                    </button>
                  )}
                </div>
              </div>

              {payingId === booking.id && !holdExpired && (
                <PaymentPanel
                  bookingId={booking.id}
                  amountMinor={booking.totalMinor}
                  expiresAt={booking.expiresAt}
                  onExpired={() => {
                    setPayingId(null);
                    toast.error("Hết hạn giữ phòng. Đơn này không thể thanh toán nữa.");
                    void refresh().catch(() => undefined);
                  }}
                  onPaid={() => {
                    setPayingId(null);
                    toast.success("Thanh toán thành công.");
                    void refresh();
                  }}
                />
              )}
            </section>
          );
        })}
      </div>

      {cancelling && (
        <div className={styles.overlay} onClick={() => !busy && setCancelling(null)}>
          <div className={styles.dialog} role="dialog" aria-modal="true" aria-labelledby="cancel-title" onClick={(e) => e.stopPropagation()}>
            <h2 id="cancel-title">Hủy đặt phòng?</h2>
            <p>{cancelling.accommodationName ?? "Chỗ ở"} · {cancelling.bookingCode}. Cho VivuGo biết lý do để chúng tôi cải thiện nhé.</p>
            <textarea autoFocus value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ví dụ: thay đổi lịch trình" aria-label="Lý do hủy" />
            <div className={styles.dialogActions}>
              <button type="button" className={styles.btnGhost} onClick={() => setCancelling(null)} disabled={busy}>Giữ đặt phòng</button>
              <button type="button" className={styles.btnDanger} onClick={() => void confirmCancel()} disabled={busy || !reason.trim()}>
                {busy ? "Đang hủy…" : "Xác nhận hủy"}
              </button>
            </div>
          </div>
        </div>
      )}
    </Wrapper>
  );
};

export default MyBookings;
