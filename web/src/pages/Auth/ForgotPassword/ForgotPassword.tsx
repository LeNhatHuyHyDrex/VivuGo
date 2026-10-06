import React from "react";
import {
  EnvelopeSimple,
  ArrowBendUpLeft,
  PaperPlaneTilt,
  ShieldCheck,
  Lock,
  ArrowLeft,
  CheckCircle,
} from "phosphor-react";
import { motion, AnimatePresence } from "framer-motion";
import styles from "./ForgotPassword.module.scss";
import { useForgotPassword } from "./hooks/useForgotPassword";

const ForgotPassword: React.FC = () => {
  const {
    step,
    setStep,
    email,
    setEmail,
    isLoading,
    navigate,
    handleEmailSubmit,
  } = useForgotPassword();

  const slideVariants = {
    initial: { opacity: 0, x: 20 },
    animate: { opacity: 1, x: 0 },
    exit: { opacity: 0, x: -20 },
    transition: { duration: 0.3 },
  };

  return (
    <main className={styles.authMain}>
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6 }}
        className={styles.authContainer}
      >
        <div className={styles.authLeft}>
          <div className={styles.leftContentBox}>
            <h1 className={styles.gradientText}>
              {step === "email" && "Lấy lại quyền \n truy cập của bạn."}
              {step === "sent" && "Kiểm tra \n hộp thư của bạn."}
            </h1>
            <p className={styles.description}>
              {step === "email"
                ? "Đừng lo lắng! Nhập email tài khoản của bạn và chúng tôi sẽ gửi liên kết khôi phục an toàn."
                : "Mở email từ Firebase và làm theo liên kết để thiết lập mật khẩu mới."}
            </p>
            <ul className={styles.authFeatures}>
              <li>
                <div className={styles.featureIcon}>
                  <PaperPlaneTilt weight="duotone" />
                </div>{" "}
                Nhận liên kết khôi phục qua Email
              </li>
              <li>
                <div className={styles.featureIcon}>
                  <ShieldCheck weight="duotone" />
                </div>{" "}
                Xác minh an toàn bởi Firebase
              </li>
              <li>
                <div className={styles.featureIcon}>
                  <Lock weight="duotone" />
                </div>{" "}
                Tự đặt mật khẩu mới trong vài bước
              </li>
            </ul>
          </div>
        </div>

        <div className={styles.authRight}>
          <div className={styles.formSection}>
            <AnimatePresence mode="wait">
              {step === "email" && (
                <motion.div key="email" {...slideVariants}>
                  <div className={styles.formHeader}>
                    <h2>Quên mật khẩu?</h2>
                    <p>Nhập email để nhận liên kết đặt lại mật khẩu</p>
                  </div>
                  <form onSubmit={handleEmailSubmit} className={styles.authForm}>
                    <div className={styles.formGroup}>
                      <label htmlFor="email">Email tài khoản</label>
                      <div className={styles.inputContainer}>
                        <EnvelopeSimple className={styles.inputIcon} weight="duotone" />
                        <input
                          id="email"
                          type="email"
                          placeholder="name@example.com"
                          title="Email tài khoản"
                          value={email}
                          onChange={(event) => setEmail(event.target.value)}
                          required
                          disabled={isLoading}
                        />
                      </div>
                    </div>
                    <button type="submit" className={styles.btnSubmit} disabled={isLoading}>
                      {isLoading ? "Đang gửi..." : "Gửi liên kết khôi phục"}
                    </button>
                  </form>
                  <div className={styles.authFooterText}>
                    <button type="button" onClick={() => navigate("/auth?mode=login")}>
                      <ArrowBendUpLeft size={16} weight="bold" /> Quay lại Đăng nhập
                    </button>
                  </div>
                </motion.div>
              )}

              {step === "sent" && (
                <motion.div key="sent" {...slideVariants} className={styles.successStep}>
                  <button
                    type="button"
                    className={styles.btnBack}
                    onClick={() => setStep("email")}
                    title="Gửi lại email"
                    aria-label="Gửi lại email"
                  >
                    <div className={styles.btnIcon}>
                      <ArrowLeft size={20} />
                    </div>
                  </button>
                  <div className={styles.successIconBox}>
                    <CheckCircle size={60} weight="fill" />
                  </div>
                  <div className={styles.formHeader}>
                    <h2>Email đã được gửi!</h2>
                    <p>
                      Nếu tài khoản tồn tại, liên kết khôi phục đã được gửi tới{" "}
                      <span className={styles.highlightEmail}>{email}</span>. Kiểm tra cả thư mục spam.
                    </p>
                  </div>
                  <button type="button" className={styles.btnSubmit} onClick={() => navigate("/auth?mode=login")}>
                    Quay lại đăng nhập
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </motion.div>
    </main>
  );
};

export default ForgotPassword;
