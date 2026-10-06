import { ApiError, isAuthRequiredError } from '@/lib/api-client';

export function describeAiControlError(caught: unknown, fallback: string): string {
  if (caught instanceof ApiError) {
    if (caught.status === 401) return 'Phiên Admin đã hết hạn. Hãy đăng nhập lại.';
    if (caught.status === 403) return 'Tài khoản Admin chưa có quyền vận hành AI Control.';
    if (isAuthRequiredError(caught)) {
      return 'Không tìm thấy endpoint AI Control. Kiểm tra backend local đang chạy.';
    }
    return caught.message || fallback;
  }
  return fallback;
}
