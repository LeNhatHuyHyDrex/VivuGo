import { useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { resolveAuthRedirect } from "../../../../utils/authRedirect";
import { toast } from "react-toastify";
import { useDispatch } from "react-redux";
import { loginSuccess } from "../../../../redux/slices/userSlice";
import {
  postLogin,
  postLoginGoogle,
  postLoginGooglePopup,
  type AuthResponseData,
} from "../../../../services/userService";
import { firebaseAuthMessage } from "../../../../utils/firebaseAuthErrors";

/**
 * Custom hook quản lý toàn bộ state và logic của tính năng Đăng nhập.
 * Bao gồm đăng nhập truyền thống (email/password) và đăng nhập mạng xã hội (Google/Facebook).
 * 
 * @returns Các state (email, password...) và các hàm xử lý sự kiện (handleLogin, handleSocialSuccess...).
 */
export const useLogin = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const goBack = () => {
    const { to, state } = resolveAuthRedirect(location);
    navigate(to, { replace: true, state });
  };
  const dispatch = useDispatch();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  /**
   * Project the backend session into the existing Localgo UI store.
   * Firebase remains the token/session authority; no token or user authority is persisted locally.
   */
  const saveAuthData = (data: AuthResponseData) => {
    dispatch(loginSuccess(data.user));
  };

  /**
   * Hàm xử lý logic đăng nhập thông qua mạng xã hội (Social Login).
   * Gửi token nhận được từ SDK của Google/Facebook xuống Backend để xác thực.
   * 
   * @param provider - Nền tảng đăng nhập ('google' hoặc 'facebook').
   * @param token - Credential/Access token nhận được từ nền tảng.
   */
  const handleSocialSuccess = async (provider: 'google' | 'facebook', token: string) => {
    try {
      setIsLoading(true);
      if (provider !== "google") throw new Error("Facebook sign-in is not configured");
      const res = await postLoginGoogle(token);
      if (res.data && (res.data.status === 200 || res.data.status === 201) && res.data.data) {
        saveAuthData(res.data.data);
        toast.success(`Đăng nhập ${provider === 'google' ? 'Google' : 'Facebook'} thành công!`);
        goBack();
      } else {
        toast.error(res.data?.message || `Đăng nhập ${provider} thất bại!`);
      }
    } catch (error) {
      toast.error(firebaseAuthMessage(error, `Lỗi đăng nhập ${provider}!`, "social"));
    } finally {
      setIsLoading(false);
    }
  };

  /**
   * Hàm xử lý logic đăng nhập bằng tài khoản (Email & Mật khẩu).
   * Gọi API đăng nhập, xử lý loading, lỗi và thông báo (toast).
   * 
   * @param e - Sự kiện submit form.
   */
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim();
    if (!cleanEmail || !password) return toast.error("Vui lòng nhập đầy đủ thông tin!");

    const emailRegex = /^[\w-.]+@([\w-]+\.)+[\w-]{2,4}$/;
    if (!emailRegex.test(cleanEmail)) return toast.error("Email không đúng định dạng!");

    setIsLoading(true);
    try {
      const response = await postLogin(cleanEmail, password);
      if (response.data && (response.data.status === 200 || response.data.status === 201) && response.data.data) {
        saveAuthData(response.data.data);
        toast.success(`Chào mừng ${response.data.data.user.fullName || cleanEmail} trở lại!`);
        goBack();
      } else {
        toast.error(response.data?.message || "Đăng nhập thất bại.");
      }
    } catch (error) {
      toast.error(firebaseAuthMessage(error, "Không thể đăng nhập. Vui lòng kiểm tra tài khoản và kết nối."));
    } finally {
      setIsLoading(false);
    }
  };

  /**
   * Đăng nhập Google bằng popup chính chủ của Firebase — không cần
   * Client ID của bên thứ ba, không còn lỗi origin_mismatch.
   */
  const handleGoogleLogin = async () => {
    try {
      setIsLoading(true);
      const res = await postLoginGooglePopup();
      if (res.data && (res.data.status === 200 || res.data.status === 201) && res.data.data) {
        saveAuthData(res.data.data);
        toast.success(`Chào mừng ${res.data.data.user.fullName || "bạn"} trở lại!`);
        goBack();
      } else {
        toast.error(res.data?.message || "Đăng nhập Google thất bại.");
      }
    } catch (error) {
      toast.error(firebaseAuthMessage(error, "Lỗi đăng nhập Google!", "social"));
    } finally {
      setIsLoading(false);
    }
  };

  return {
    email,
    setEmail,
    password,
    setPassword,
    showPassword,
    setShowPassword,
    isLoading,
    handleLogin,
    handleGoogleLogin,
    handleSocialSuccess,
  };
};
