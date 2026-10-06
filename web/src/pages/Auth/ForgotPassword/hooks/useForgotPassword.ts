import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import { sendFirebasePasswordReset } from "../../../../services/firebase";
import type { Step } from "../types";

/** Send a Firebase-hosted reset link while preserving the Localgo auth motion flow. */
export const useForgotPassword = () => {
  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const navigate = useNavigate();

  const handleEmailSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      toast.error("Vui lòng nhập email!");
      return;
    }

    try {
      setIsLoading(true);
      await sendFirebasePasswordReset(cleanEmail);
      setStep("sent");
      toast.success("Liên kết đặt lại mật khẩu đã được gửi đến email của bạn.");
    } catch (error) {
      const reason = error as { code?: string; message?: string };
      const message =
        reason.code === "auth/user-not-found"
          ? "Không tìm thấy tài khoản với email này."
          : reason.code === "auth/invalid-email"
            ? "Email không hợp lệ."
            : reason.message || "Không thể gửi email đặt lại mật khẩu.";
      toast.error(message);
    } finally {
      setIsLoading(false);
    }
  };

  return {
    step,
    setStep,
    email,
    setEmail,
    isLoading,
    navigate,
    handleEmailSubmit,
  };
};
