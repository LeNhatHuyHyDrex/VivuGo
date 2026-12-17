import React, { useEffect, useState } from "react";
import { CheckCircle, Clock, CreditCard, LockKey, QrCode, ShieldCheck } from "@phosphor-icons/react";
import {
  bookingErrorMessage,
  createPayment,
  getPaymentMode,
  simulatePaymentSuccess,
  type PaymentMode,
  type PaymentRecord,
} from "../../services/bookingService";
import styles from "./PaymentPanel.module.scss";

interface Props {
  bookingId: string;
  amountMinor: number;
  /** ISO time when the room hold lapses (shown as a gentle reminder). */
  expiresAt?: string;
  onPaid: () => void;
  /** Called when the backend rejects payment because the room hold lapsed (HTTP 409). */
  onExpired?: () => void;
}

const holdUntil = (iso?: string) => {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
};

/**
 * Payment step for a PENDING_PAYMENT booking. Real PayOS checkout is used whenever the backend
 * returns a checkoutUrl; the mock provider (PAYMENT_ENVIRONMENT=mock) gets a labelled test flow.
 * Nothing here marks a booking paid by itself — the backend decides.
 */
const PaymentPanel: React.FC<Props> = ({ bookingId, amountMinor, expiresAt, onPaid, onExpired }) => {
  const [payment, setPayment] = useState<PaymentRecord | null>(null);
  const [busy, setBusy] = useState(false);
  const [redirecting, setRedirecting] = useState(false);
  const [error, setError] = useState("");
  const [mode, setMode] = useState<PaymentMode | null>(null);
  const until = holdUntil(expiresAt);
  const demo = mode === "DEMO";

  useEffect(() => {
    getPaymentMode().then(setMode).catch(() => setMode(null));
  }, []);

  async function start() {
    setBusy(true);
    setError("");
    try {
      // Always ask the backend: it returns the open payment, or a new one if the mode changed.
      const created = await createPayment(bookingId);
      setPayment(created);
      if (created.status === "SUCCESS") return onPaid();
      if (created.checkoutUrl) {
        setRedirecting(true);
        window.setTimeout(() => window.location.assign(created.checkoutUrl as string), 700);
        return;
      }
      if (created.provider === "MOCK") {
        await simulatePaymentSuccess(created.id);
        onPaid();
        return;
      }
      setError("Cổng thanh toán chưa sẵn sàng. Vui lòng thử lại sau.");
    } catch (caught) {
      if ((caught as { response?: { status?: number } })?.response?.status === 409) {
        setError("Hết hạn giữ phòng. Đơn này không thể thanh toán nữa.");
        onExpired?.();
        return;
      }
      setError(bookingErrorMessage(caught, "Không thể thanh toán lúc này. Vui lòng thử lại."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={styles.panel}>
      <div className={styles.amountRow}>
        <div>
          <div className={styles.amountLabel}>Cần thanh toán</div>
          <div className={styles.amount}>
            {new Intl.NumberFormat("vi-VN").format(amountMinor)}
            <small>VND</small>
          </div>
        </div>
        {until && (
          <span className={styles.hold}>
            <Clock size={14} weight="bold" /> Giữ phòng đến {until}
          </span>
        )}
      </div>

      {demo && (
        <p className={styles.mock}><strong>CHẾ ĐỘ DEMO — không trừ tiền thật.</strong> Đừng chuyển khoản thật.</p>
      )}
      {mode === "REAL" && (
        <p className={styles.real}><strong>Thanh toán THẬT</strong> — tiền sẽ được trừ khỏi tài khoản của bạn.</p>
      )}
      {error && <p role="alert" className={styles.error}>{error}</p>}

      <button type="button" className={styles.payButton} onClick={() => void start()} disabled={busy}>
        {payment?.status === "SUCCESS" ? <CheckCircle size={20} weight="fill" /> : <CreditCard size={20} weight="bold" />}
        {busy ? "Đang xử lý…" : demo ? "Thanh toán thử (demo)" : "Thanh toán an toàn"}
      </button>

      <div className={styles.trust}>
        <span><ShieldCheck size={14} weight="fill" /> {demo ? "Cổng demo VivuGo" : "Cổng thanh toán PayOS"}</span>
        <span><QrCode size={14} weight="fill" /> Quét QR ngân hàng</span>
        <span><LockKey size={14} weight="fill" /> Mã hóa & bảo mật</span>
      </div>

      {redirecting && (
        <div className={styles.redirect} role="status" aria-live="polite">
          <div className={styles.redirectCard}>
            <div className={styles.ring} aria-hidden="true" />
            <h3>Đang chuyển tới cổng thanh toán</h3>
            <p>{demo ? "Bạn sẽ được đưa tới trang quét QR thử, không trừ tiền." : "Bạn sẽ được đưa tới PayOS để hoàn tất."} Sau khi thanh toán, VivuGo tự xác nhận đặt phòng cho bạn.</p>
          </div>
        </div>
      )}
    </div>
  );
};

export default PaymentPanel;
