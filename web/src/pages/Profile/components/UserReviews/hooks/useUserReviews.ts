import { useCallback, useEffect, useState } from "react";
import { toast } from "react-toastify";
import { reviewErrorMessage, updateReview, type ReviewTargetType } from "../../../../../services/reviewService";
import { fetchAllMyReviews, rateTrip, updateSiteFeedback } from "../../../../../services/myReviewService";

export type { MyEntry as UserReview } from "../../../../../services/myReviewService";
import type { MyEntry } from "../../../../../services/myReviewService";

export type EntryType = ReviewTargetType | "SITE" | "TRIP";

/** Loads everything the signed-in user has rated (stays, restaurants, places, the website, shared trips) and handles edits. */
export const useUserReviews = () => {
  const [reviews, setReviews] = useState<MyEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [editingReview, setEditingReview] = useState<MyEntry | null>(null);
  const [editRating, setEditRating] = useState(0);
  const [editTitle, setEditTitle] = useState("");
  const [editComment, setEditComment] = useState("");
  const [saving, setSaving] = useState(false);

  const fetchReviews = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setReviews(await fetchAllMyReviews());
    } catch (caught) {
      console.error("Lỗi khi tải đánh giá của bạn:", caught);
      setReviews([]);
      setError(reviewErrorMessage(caught, "Không tải được đánh giá của bạn. Vui lòng thử lại."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchReviews();
  }, [fetchReviews]);

  const handleStartEdit = (review: MyEntry) => {
    setEditingReview(review);
    setEditRating(review.rating);
    setEditTitle(review.title ?? "");
    setEditComment(review.body ?? "");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleUpdate = async () => {
    if (!editingReview) return;
    setSaving(true);
    try {
      if (editingReview.type === "SITE") {
        await updateSiteFeedback(editRating, editComment.trim());
      } else if (editingReview.type === "TRIP") {
        await rateTrip(editingReview.id, editRating);
      } else {
        await updateReview(editingReview.id, {
          rating: editRating,
          title: editTitle.trim() || undefined,
          body: editComment.trim() || undefined,
        });
      }
      toast.success("Đã cập nhật đánh giá.");
      setEditingReview(null);
      await fetchReviews();
    } catch (caught) {
      toast.error(reviewErrorMessage(caught, "Cập nhật thất bại, vui lòng thử lại."));
    } finally {
      setSaving(false);
    }
  };

  return {
    reviews,
    loading,
    error,
    reload: fetchReviews,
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
  };
};
