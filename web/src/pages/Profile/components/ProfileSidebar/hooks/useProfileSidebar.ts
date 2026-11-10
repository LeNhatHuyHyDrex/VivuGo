import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import {
  loadFavoriteItems,
  removeFavorite,
  type FavoriteItem,
} from "../../../../../services/profileService";
import { apiErrorMessage } from "../../../../../utils/apiError";

export const useProfileSidebar = () => {
  const [favorites, setFavorites] = useState<FavoriteItem[]>([]);
  const [isExpanded, setIsExpanded] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [deleteModal, setDeleteModal] = useState<{
    isOpen: boolean;
    item: FavoriteItem | null;
  }>({ isOpen: false, item: null });
  
  const navigate = useNavigate();

  useEffect(() => {
    let cancelled = false;
    loadFavoriteItems()
      .then((items) => {
        if (!cancelled) setFavorites(items);
      })
      .catch((error) => {
        if (!cancelled) toast.error(apiErrorMessage(error, "Không tải được danh sách yêu thích."));
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  /**
   * Xử lý khi người dùng nhấn nút xóa một địa điểm yêu thích.
   * - Mở Modal xác nhận xóa thay vì xóa ngay lập tức.
   */
  const handleRemoveFavorite = (e: React.MouseEvent, item: FavoriteItem) => {
    e.stopPropagation();
    setDeleteModal({ isOpen: true, item });
  };

  /**
   * Xác nhận xóa địa điểm yêu thích sau khi người dùng đồng ý trên Modal.
   * - Áp dụng Optimistic UI: Xóa khỏi giao diện ngay lập tức trước khi gọi API để tăng tốc độ phản hồi.
   * - Nếu API lỗi, khôi phục lại dữ liệu cũ.
   */
  const confirmDelete = async () => {
    if (!deleteModal.item) return;
    
    const item = deleteModal.item;
    const originalFavorites = [...favorites];
    
    // Đóng modal trước
    setDeleteModal({ isOpen: false, item: null });
    
    // Optimistic UI: gỡ khỏi giao diện ngay, lỗi thì khôi phục.
    setFavorites((prev) => prev.filter((f) => f.id !== item.id));
    try {
      await removeFavorite(item.entityType, item.locationId);
      toast.success("Đã xóa khỏi danh sách yêu thích.");
    } catch (error) {
      setFavorites(originalFavorites);
      toast.error(apiErrorMessage(error, "Không xóa được mục yêu thích. Vui lòng thử lại."));
    }
  };

  const displayedFavorites = isExpanded ? favorites : favorites.slice(0, 3);

  /**
   * Điều hướng người dùng đến trang chi tiết của địa điểm yêu thích.
   */
  const handleNavigate = (item: FavoriteItem) => {
    navigate(`/catalog/${encodeURIComponent(item.slug)}`);
  };

  return {
    favorites,
    isExpanded,
    setIsExpanded,
    isLoading,
    deleteModal,
    setDeleteModal,
    handleRemoveFavorite,
    confirmDelete,
    displayedFavorites,
    handleNavigate
  };
};
