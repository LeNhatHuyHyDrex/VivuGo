import React, { useEffect, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { CheckCircle, Flask, SpinnerGap, WarningCircle } from "@phosphor-icons/react";
import { QRCodeSVG } from "qrcode.react";
import {
  bookingErrorMessage,
  confirmDemoPayment,
  getDemoPayment,
  type DemoPayment,
} from "../../services/bookingService";
import styles from "./DemoPay.module.scss";

const vnd = (minor: number) => `${new Intl.NumberFormat("vi-VN").format(minor)} VND`;

/**
 * Practice checkout used while payment is in DEMO mode. No bank, no money: the computer shows the
 * QR, the phone camera opens this same page with `scan=1` and presses confirm.
 */
const DemoPay: React.FC = () => {
  const { id = "" } = useParams();
  const [params] = useSearchParams();
  const token = params.get("t") ?? "";
  const scanned = params.get("scan") === "1";
  /** Opened by the mobile app: the browser is not signed in, so send the person back to the app. */
  const fromApp = params.get("app") === "1";
  const navigate = useNavigate();
  const [payment, setPayment] = useState<DemoPayment | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const paid = payment?.paid ?? false;

  // Load once, then watch for the phone's confirmation.
  useEffect(() => {
    let stopped = false;
    let timer: number | undefined;
    const tick = async () => {
      try {
        const next = await getDemoPayment(id, token);
        if (stopped) return;
        setPayment(next);
        setError("");
        if (next.paid || !next.payable) return;
      } catch (caught) {
        if (stopped) return;
        setError(bookingErrorMessage(caught, "Không mở được giao dịch thử này."));
        // A wrong or removed link will not fix itself; only a network or server hiccup is retried.
        if ((caught as { response?: { status?: number } })?.response?.status === 404) return;
      }
      timer = window.setTimeout(() => void tick(), 2500);
    };
    void tick();
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
  }, [id, token]);

  // The screen that showed the QR goes back to the booking list by itself.
  useEffect(() => {
    if (!paid || scanned || fromApp) return;
    const timer = window.setTimeout(() => navigate("/bookings?payment=return"), 2500);
    return () => window.clearTimeout(timer);
  }, [paid, scanned, fromApp, navigate]);

  async function confirm() {
    setBusy(true);
    setError("");
    try {
      setPayment(await confirmDemoPayment(id, token));
    } catch (caught) {
      setError(bookingErrorMessage(caught, "Không xác nhận được thanh toán thử."));
    } finally {
      setBusy(false);
    }
  }

  const scanUrl = `${window.location.origin}/demo-pay/${id}?t=${token}&scan=1`;

  return (
    <main className={styles.page}>
      <section className={styles.card}>
        <div className={styles.ribbon}>
          <Flask size={18} weight="fill" /> CHẾ ĐỘ DEMO — KHÔNG TRỪ TIỀN THẬT
        </div>
        <h1>VivuGo Pay thử nghiệm</h1>

        {!payment && !error && <SpinnerGap size={36} className={styles.spin} aria-label="Đang tải" />}

        {payment && (
          <>
            <p className={styles.code}>Đơn {payment.bookingCode}</p>
            <p className={styles.amount}>{vnd(payment.amountMinor)}</p>

            {payment.paid ? (
              <div className={styles.done} role="status">
                <CheckCircle size={56} weight="fill" />
                <strong>Thanh toán thử thành công</strong>
                <span>Đặt phòng đã được xác nhận. Không có tiền nào bị trừ.</span>
                {fromApp ? (
                  <span>Hãy quay lại app VivuGo để xem đơn.</span>
                ) : scanned ? (
                  <span>Bạn có thể đóng trang này và xem màn hình bên kia.</span>
                ) : (
                  <Link to="/bookings?payment=return">Về đơn đặt phòng</Link>
                )}
              </div>
            ) : !payment.payable ? (
              <div className={styles.closed} role="alert">
                <WarningCircle size={40} weight="fill" />
                <span>Giao dịch này đã đóng (hết hạn giữ phòng hoặc đã chuyển sang thanh toán thật).</span>
                <Link to="/bookings">Về đơn đặt phòng</Link>
              </div>
            ) : (
              <>
                {!scanned && (
                  <>
                    <div className={styles.qr}>
                      <QRCodeSVG value={scanUrl} size={208} level="M" marginSize={2} title="Mã QR thanh toán thử" />
                    </div>
                    <p className={styles.hint}>
                      Quét bằng <strong>camera điện thoại</strong> (không phải app ngân hàng), rồi bấm xác nhận trên điện thoại.
                    </p>
                  </>
                )}
                <button type="button" className={scanned ? styles.primary : styles.secondary} onClick={() => void confirm()} disabled={busy}>
                  {busy ? "Đang xác nhận…" : scanned ? "Xác nhận thanh toán thử" : "Đang dùng điện thoại? Xác nhận ngay"}
                </button>
              </>
            )}
          </>
        )}

        {error && <p className={styles.error} role="alert">{error}</p>}
      </section>
    </main>
  );
};

export default DemoPay;
