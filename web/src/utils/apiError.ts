/**
 * Human-readable message for a failed API call.
 * The backend answers `{ error: { code, message, request_id } }`; 5xx messages are
 * deliberately generic, so we add the request id to make the failure traceable.
 */
export function apiErrorMessage(error: unknown, fallback = "Có lỗi xảy ra, vui lòng thử lại."): string {
  const e = error as any;
  if (e?.response) {
    const body = e.response.data;
    const message: string | undefined = body?.error?.message ?? (typeof body?.message === "string" ? body.message : undefined);
    const requestId: string | undefined = body?.error?.request_id;
    const status: number = e.response.status;
    if (status >= 500) {
      return `Máy chủ đang gặp lỗi (HTTP ${status})${requestId ? ` — mã ${String(requestId).slice(0, 8)}` : ""}. Vui lòng thử lại sau.`;
    }
    if (status === 401) return "Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.";
    if (status === 403) return message || "Bạn không có quyền thực hiện thao tác này.";
    return message || fallback;
  }
  if (e?.code === "ERR_NETWORK" || e?.message === "Network Error") {
    return "Không kết nối được máy chủ. Hãy kiểm tra backend đang chạy rồi thử lại.";
  }
  return (typeof e?.message === "string" && e.message) || fallback;
}
