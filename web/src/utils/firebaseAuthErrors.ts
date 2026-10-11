/** Map Firebase Auth error codes to user-facing Vietnamese messages. */

const MESSAGES: Record<string, string> = {
  "auth/email-already-in-use": "Email này đã được đăng ký. Hãy đăng nhập hoặc dùng email khác.",
  "auth/invalid-email": "Email không đúng định dạng.",
  "auth/operation-not-allowed": "Phương thức đăng nhập này chưa được bật. Vui lòng thử lại sau.",
  "auth/weak-password": "Mật khẩu quá yếu. Hãy chọn mật khẩu mạnh hơn.",
  "auth/user-disabled": "Tài khoản này đã bị vô hiệu hóa.",
  "auth/user-not-found": "Không tìm thấy tài khoản với email này.",
  "auth/wrong-password": "Mật khẩu chưa đúng. Vui lòng thử lại.",
  "auth/invalid-credential": "Email hoặc mật khẩu chưa đúng. Vui lòng thử lại.",
  "auth/too-many-requests": "Bạn thử quá nhiều lần. Vui lòng đợi ít phút rồi thử lại.",
  "auth/network-request-failed": "Lỗi mạng. Vui lòng kiểm tra kết nối rồi thử lại.",
  "auth/popup-closed-by-user": "Bạn đã đóng cửa sổ đăng nhập Google trước khi hoàn tất.",
  "auth/cancelled-popup-request": "Yêu cầu đăng nhập bị hủy. Vui lòng thử lại.",
  "auth/missing-config": "Ứng dụng chưa cấu hình đăng nhập (thiếu Firebase config).",
};

export function firebaseAuthMessage(
  error: unknown,
  fallback: string,
  flow: "password" | "social" = "password",
): string {
  if (error && typeof error === "object" && "code" in error && typeof error.code === "string") {
    // "invalid credential" in a social flow has nothing to do with a typed
    // password — it means the provider account was not accepted.
    if (flow === "social" && error.code === "auth/invalid-credential") {
      return "Tài khoản Google chưa được chấp nhận. Hãy thử lại hoặc đăng nhập bằng email.";
    }
    if (flow === "social" && error.code === "auth/popup-closed-by-user") {
      return "Bạn đã đóng cửa sổ đăng nhập Google trước khi hoàn tất.";
    }
    const mapped = MESSAGES[error.code];
    if (mapped) return mapped;
  }
  return fallback;
}
