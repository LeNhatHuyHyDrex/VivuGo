import { useCallback, useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import { useSession } from "../context/SessionContext";
import { addFavorite, getFavorites, removeFavorite } from "../services/profileService";
import { apiErrorMessage } from "../utils/apiError";

/**
 * Yêu thích một bản ghi catalog (PLACE | RESTAURANT | ACCOMMODATION) qua `/v1/me/favorites`.
 * Khởi tạo từ danh sách thật của người dùng; bật/tắt lạc quan, lỗi thì hoàn tác và báo toast.
 * Khách chưa đăng nhập được chuyển tới /auth kèm `from` để quay lại đúng trang.
 */
export function useFavorite(entityType?: string, entityId?: string) {
  const { status } = useSession();
  const navigate = useNavigate();
  const location = useLocation();
  // entityId đang được yêu thích (null = chưa); suy ra isFavorite theo entityId hiện tại.
  const [favId, setFavId] = useState<string | null>(null);
  const isFavorite = Boolean(entityId) && favId === entityId && status === "authenticated";
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (status !== "authenticated" || !entityType || !entityId) return;
    let cancelled = false;
    getFavorites()
      .then((res) => {
        if (cancelled) return;
        const list = res.data?.data ?? [];
        setFavId(list.some((f) => f.entityType === entityType && f.entityId === entityId) ? entityId : null);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [status, entityType, entityId]);

  const toggle = useCallback(async () => {
    if (busy) return;
    if (status !== "authenticated") {
      navigate("/auth", { state: { from: `${location.pathname}${location.search}${location.hash}` } });
      return;
    }
    if (!entityType || !entityId) {
      toast.info("Địa điểm này chưa thể lưu vào yêu thích.");
      return;
    }
    const next = !isFavorite;
    setFavId(next ? (entityId ?? null) : null);
    setBusy(true);
    try {
      if (next) await addFavorite({ entityType, entityId });
      else await removeFavorite(entityType, entityId);
    } catch (error) {
      setFavId(!next ? (entityId ?? null) : null);
      toast.error(apiErrorMessage(error, "Không cập nhật được mục yêu thích. Vui lòng thử lại."));
    } finally {
      setBusy(false);
    }
  }, [busy, status, navigate, location, entityType, entityId, isFavorite]);

  return { isFavorite, toggle, busy };
}
