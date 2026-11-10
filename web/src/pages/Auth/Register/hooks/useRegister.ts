import { useState, useCallback, type ChangeEvent, type FormEvent } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { resolveAuthRedirect } from "../../../../utils/authRedirect";
import { toast } from "react-toastify";
import {
  postSignUp,
  postLoginGoogle,
  postLoginGooglePopup,
  type AuthResponseData,
} from "../../../../services/userService";
import { useDispatch } from "react-redux";
import { loginSuccess } from "../../../../redux/slices/userSlice";
import { firebaseAuthMessage } from "../../../../utils/firebaseAuthErrors";

// --- Constants ---
const VALID_EMAIL_REGEX = /^[\w-.]+@([\w-]+\.)+[\w-]{2,4}$/;
const PASSWORD_REGEX = /^(?=.*\d)(?=.*[a-z])(?=.*[A-Z]).{8,32}$/;

interface UseRegisterProps {
  onToggle: () => void;
}

export const useRegister = ({ onToggle }: UseRegisterProps) => {
  const [formData, setFormData] = useState({ name: "", email: "", pass: "", confirm: "" });
  const [showPass, setShowPass] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [terms, setTerms] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const goBack = () => {
    const { to, state } = resolveAuthRedirect(location);
    navigate(to, { replace: true, state });
  };

  /** Project the backend session into Redux; Firebase owns the actual session/token. */
  const saveAuthData = useCallback((data: AuthResponseData) => {
    dispatch(loginSuccess(data.user));
  }, [dispatch]);

  /**
   * Xử lý đăng ký/đăng nhập thông qua Google hoặc Facebook
   * @param provider 'google' | 'facebook'
   * @param token Mã xác thực từ nhà cung cấp
   */
  const handleSocialSuccess = async (provider: "google" | "facebook", token: string) => {
    try {
      setIsLoading(true);
      if (provider !== "google") throw new Error("Facebook sign-in is not configured");
      const response = await postLoginGoogle(token);

      if ((response.data?.status === 200 || response.data?.status === 201) && response.data.data) {
        saveAuthData(response.data.data);
        toast.success(`Đăng ký qua ${provider === "google" ? "Google" : "Facebook"} thành công!`);
        goBack();
      } else {
        toast.error(response.data?.message || `Đăng ký qua ${provider} thất bại!`);
      }
    } catch (error) {
      toast.error(firebaseAuthMessage(error, `Lỗi xác thực ${provider}!`, "social"));
    } finally {
      setIsLoading(false);
    }
  };

  /**
   * Xử lý thay đổi dữ liệu trong các ô Input của Form
   */
  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  /**
   * Kiểm tra tính hợp lệ của toàn bộ Form đăng ký trước khi gửi lên Server
   * @returns string | null (Thông báo lỗi hoặc null nếu hợp lệ)
   */
  const validateForm = () => {
    const name = formData.name.trim();
    const email = formData.email.trim();

    if (name.length < 4) return "Tên quá ngắn, không hợp lệ";
    if (!VALID_EMAIL_REGEX.test(email)) return "Email không đúng định dạng";
    if (!PASSWORD_REGEX.test(formData.pass))
      return "Mật khẩu phải từ 8-32 ký tự, bao gồm chữ hoa, chữ thường và số";
    if (formData.pass !== formData.confirm) return "Mật khẩu xác nhận không khớp!";
    if (!terms) return "Bạn cần đồng ý với điều khoản!";
    return null;
  };

  /**
   * Hàm chính xử lý sự kiện submit Form đăng ký bằng Email
   */
  const handleRegister = async (e: FormEvent) => {
    e.preventDefault();
    const errorMsg = validateForm();
    if (errorMsg) return toast.error(errorMsg);

    setIsLoading(true);
    try {
      const res = await postSignUp(
        formData.name.trim(),
        formData.email.trim(),
        formData.pass
      );

      if ((res.data?.status === 200 || res.data?.status === 201) && res.data.data) {
        saveAuthData(res.data.data);
        toast.success(res.data.message || "Đăng ký thành công! Chào mừng bạn đến với VivuGo.");
        goBack();
      } else {
        toast.error(res.data?.message || "Đăng ký thất bại.");
      }
    } catch (error) {
      toast.error(firebaseAuthMessage(error, "Không thể đăng ký. Vui lòng thử lại sau."));
    } finally {
      setIsLoading(false);
    }
  };

  /**
   * Đăng ký bằng Google qua popup chính chủ của Firebase — không cần
   * Client ID của bên thứ ba, không còn lỗi origin_mismatch.
   */
  const handleGoogleLogin = async () => {
    try {
      setIsLoading(true);
      const res = await postLoginGooglePopup();
      if ((res.data?.status === 200 || res.data?.status === 201) && res.data.data) {
        saveAuthData(res.data.data);
        toast.success("Đăng ký bằng Google thành công! Chào mừng bạn đến với VivuGo.");
        goBack();
      } else {
        toast.error(res.data?.message || "Đăng ký Google thất bại.");
      }
    } catch (error) {
      toast.error(firebaseAuthMessage(error, "Lỗi xác thực Google!", "social"));
    } finally {
      setIsLoading(false);
    }
  };

  return {
    formData,
    showPass,
    setShowPass,
    showConfirm,
    setShowConfirm,
    terms,
    setTerms,
    isLoading,
    handleChange,
    handleRegister,
    handleGoogleLogin,
    handleSocialSuccess,
  };
};
