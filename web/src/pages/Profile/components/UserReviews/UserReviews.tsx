import React from "react";
import { Link } from "react-router-dom";
import styles from "./UserReviews.module.scss";
import {
  Star,
  PencilSimple,
  X,
  ChatCircleText,
  CalendarBlank,
  Buildings,
  ForkKnife,
  MapPin,
  Globe,
  Path,
} from "@phosphor-icons/react";
import { motion, AnimatePresence } from "framer-motion";

import StatusState from "../../../../components/Ui/StatusState/StatusState";
import { REVIEW_STATUS_LABEL } from "../../../../services/reviewService";
import { useUserReviews, type EntryType } from "./hooks/useUserReviews";

const TARGET_LABEL: Record<EntryType, { label: string; icon: React.ReactNode }> = {
  ACCOMMODATION: { label: "Chỗ ở", icon: <Buildings /> },
  RESTAURANT: { label: "Nhà hàng", icon: <ForkKnife /> },
  PLACE: { label: "Địa điểm", icon: <MapPin /> },
  SITE: { label: "Trang web", icon: <Globe /> },
  TRIP: { label: "Chuyến đi cộng đồng", icon: <Path /> },
};

const UserReviews: React.FC = () => {
  const {
    reviews,
    loading,
    error,
    reload,
    saving,
    editingReview,
    setEditingReview,
    editRating,
    setEditRating,
    editTitle,
    setEditTitle,
    editComment,
    setEditComment,
    handleStartEdit,
    handleUpdate,
  } = useUserReviews();

  if (loading)
    return (
      <div className={styles.loadingState}>
        <motion.div
          animate={{ rotate: 360 }}
          transition={{ repeat: Infinity, duration: 1, ease: "linear" }}
          className={styles.spinner}
        />
        <p>Đang tải đánh giá của bạn...</p>
      </div>
    );

  if (error)
    return (
      <div className={styles.userReviewsContainer}>
        <StatusState type="error" title="Không tải được đánh giá" description={error} retryLabel="Thử lại" onRetry={() => void reload()} />
      </div>
    );

  return (
    <div className={styles.userReviewsContainer}>
      <AnimatePresence mode="wait">
        {editingReview && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className={styles.editSection}
          >
            <div className={styles.editHeader}>
              <div className={styles.editTitle}>
                <PencilSimple size={20} weight="bold" />
                <h3>Chỉnh sửa đánh giá</h3>
              </div>
              <button
                className={styles.btnClose}
                onClick={() => setEditingReview(null)}
                title="Đóng"
                aria-label="Đóng"
              >
                <X size={20} />
              </button>
            </div>

            <div className={styles.editBody}>
              <div className={styles.ratingField}>
                <span>Chất lượng dịch vụ:</span>
                <div className={styles.ratingStars}>
                  {[1, 2, 3, 4, 5].map((star) => (
                    <Star
                      key={star}
                      size={32}
                      weight={star <= editRating ? "fill" : "regular"}
                      color={star <= editRating ? "#f59e0b" : "currentColor"}
                      onClick={() => setEditRating(star)}
                      className={styles.starIcon}
                    />
                  ))}
                </div>
              </div>

              {editingReview.type !== "TRIP" && (
              <div className={styles.textField}>
                {editingReview.type !== "SITE" && (
                <input
                  type="text"
                  maxLength={120}
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  placeholder="Tiêu đề (không bắt buộc)"
                  aria-label="Tiêu đề đánh giá"
                  className={styles.titleField}
                />
                )}
                <textarea
                  value={editComment}
                  onChange={(e) => setEditComment(e.target.value)}
                  placeholder={editingReview.type === "SITE" ? "Cảm nhận của bạn về VivuGo (ít nhất 10 ký tự)" : "Chia sẻ thêm về trải nghiệm của bạn..."}
                />
              </div>
              )}

            </div>

            <div className={styles.editFooter}>
              <button
                className={styles.btnCancel}
                onClick={() => setEditingReview(null)}
              >
                Hủy bỏ
              </button>
              <button className={styles.btnSave} onClick={handleUpdate} disabled={saving}>
                {saving ? "Đang lưu…" : "Cập nhật ngay"}
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <motion.div layout className={styles.reviewsGrid}>
        {reviews.length === 0 ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className={styles.emptyContainer}
          >
            <ChatCircleText size={64} weight="thin" />
            <p>Bạn chưa có đánh giá nào trên hệ thống.</p>
            <Link to="/explore" className={styles.btnExplore}>Khám phá ngay</Link>
          </motion.div>
        ) : (
          reviews.map((rev, index) => {
            const targetInfo = TARGET_LABEL[rev.type];
            return (
              <motion.div
                key={`${rev.type}-${rev.id}`}
                layout
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.05 }}
                className={styles.reviewCard}
              >
                <div className={styles.serviceTag}>
                  <span className={styles.serviceName}>
                    {rev.link ? <Link to={rev.link}>{rev.name}</Link> : rev.name}
                  </span>
                  <span className={`${styles.statusBadge} ${styles[`status${rev.status}`] ?? ""}`}>
                    {REVIEW_STATUS_LABEL[rev.status] ?? rev.status}
                  </span>
                </div>
                <div className={styles.cardHeader}>
                  <div className={styles.categoryBadge}>
                    {targetInfo.icon}
                    <span>{targetInfo.label}</span>
                  </div>
                  <div className={styles.dateInfo}>
                    <CalendarBlank size={14} />
                    <span>{new Date(rev.createdAt).toLocaleDateString("vi-VN")}</span>
                  </div>
                </div>

                <div className={styles.cardBody}>
                  <div className={styles.ratingRow}>
                    {Array.from({ length: 5 }).map((_, i) => (
                      <Star
                        key={i}
                        size={16}
                        weight={i < rev.rating ? "fill" : "regular"}
                        color={i < rev.rating ? "#f59e0b" : "currentColor"}
                        style={i < rev.rating ? undefined : { opacity: 0.35 }}
                      />
                    ))}
                    <span className={styles.ratingText}>{rev.rating}/5</span>
                  </div>
                  {rev.title && <h4 className={styles.reviewTitle}>{rev.title}</h4>}
                  {rev.body && <p className={styles.commentContent}>{rev.body}</p>}
                  {rev.status === "PENDING" && (
                    <p className={styles.pendingHint}>Đánh giá đang chờ duyệt, chưa hiển thị công khai.</p>
                  )}
                </div>

                <div className={styles.cardFooter}>
                  <button className={styles.btnEdit} onClick={() => handleStartEdit(rev)}>
                    <PencilSimple size={18} weight="bold" />
                    <span>Chỉnh sửa</span>
                  </button>
                </div>
              </motion.div>
            );
          })
        )}
      </motion.div>
    </div>
  );
};

export default UserReviews;
