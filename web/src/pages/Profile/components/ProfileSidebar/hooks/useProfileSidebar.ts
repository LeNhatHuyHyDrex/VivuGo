import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import type { FavoriteItem } from "../../../../../services/profileService";

export const useProfileSidebar = () => {
  const [favorites, setFavorites] = useState<FavoriteItem[]>([]);
  const [isExpanded, setIsExpanded] = useState(false);
  const [isLoading] = useState(false);
  const [deleteModal, setDeleteModal] = useState<{
    isOpen: boolean;
    item: FavoriteItem | null;
  }>({ isOpen: false, item: null });
  
  const navigate = useNavigate();

  // Favorites remain empty until the backend exposes the documented API.
  // No mock records are rendered as if they belonged to the current user.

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
    
    // Optimistic UI
    setFavorites(prev => prev.filter(f => f.id !== item.id));
    
    setFavorites(originalFavorites);
    toast.info("Tính năng yêu thích chưa khả dụng vì backend chưa cung cấp API.");
  };

  const displayedFavorites = isExpanded ? favorites : favorites.slice(0, 3);

  /**
   * Điều hướng người dùng đến trang chi tiết của địa điểm yêu thích.
   */
  const handleNavigate = (item: FavoriteItem) => {
    const type = item.locationType.toLowerCase();
    navigate(`/${type}/${item.locationId}`);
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
