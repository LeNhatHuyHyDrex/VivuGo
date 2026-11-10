import React from "react";
import { Star } from "@phosphor-icons/react";
import styles from "./ReviewsTab.module.scss";
import type { Destination } from "../../../../services/destinationService";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { useSession } from "../../../../context/SessionContext";
import {
  fetchTargetReviews,
  reviewErrorMessage,
  submitTargetReview,
  type ReviewView,
  type TargetReviews,
} from "../../../../services/reviewService";
import { PaperPlaneTilt } from "@phosphor-icons/react";
import { toast } from "react-toastify";
import StatusState from "../../../../components/Ui/StatusState/StatusState";

interface ReviewsTabProps {
  reviews: Destination["reviewsData"];
  /** Điểm Google gốc từ object Destination (ví dụ "4.8"). Không bắt buộc. */
  rating?: Destination["rating"];
  /** Tổng lượt đánh giá Google gốc (ví dụ "1280" / "1.280"). Không bắt buộc. */
  reviewsText?: Destination["reviews"];
  /** Metadata catalog để kiểm chứng nguồn Google. Không bắt buộc. */
  catalog?: Destination["catalog"];
}

const parseGoogleRating = (value: unknown): number | null => {
  if (typeof value === "number") {
    return Number.isFinite(value) && value > 0 && value <= 5 ? value : null;
  }
  if (typeof value !== "string") return null;
  const normalized = value.trim().replace(",", ".").replace(/[^0-9.]/g, "");
  if (!normalized) return null;
  const parsed = Number.parseFloat(normalized);
  return Number.isFinite(parsed) && parsed > 0 && parsed <= 5 ? parsed : null;
};

const parseGoogleReviewCount = (value: unknown): number | null => {
  if (typeof value === "number") {
    return Number.isFinite(value) && value > 0 ? Math.round(value) : null;
  }
  if (typeof value !== "string") return null;
  const digitsOnly = value.replace(/[^0-9]/g, "");
  if (!digitsOnly) return null;
  const parsed = Number.parseInt(digitsOnly, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
};

/** true = nguồn Google, false = nguồn khác đã rõ, null = không xác định được. */
const isGoogleProvenance = (catalog?: Destination["catalog"]): boolean | null => {
  const sourceKind = catalog?.provenance?.sourceKind ?? "";
  const provider = catalog?.provenance?.provider ?? "";
  if (!`${sourceKind}${provider}`.trim()) return null;
  const haystack = `${sourceKind} ${provider}`.toLowerCase();
  return haystack.includes("google") || haystack.includes("serp");
};

const ReviewsTab: React.FC<ReviewsTabProps> = ({ reviews: initialReviews, rating, reviewsText, catalog }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { status: sessionStatus, user } = useSession();
  const { slug } = useParams<{ slug: string }>();

  // The backend resolves a uuid or a catalog slug; both are valid target ids.
  const targetType = catalog?.type;
  const targetId = catalog?.slug ?? slug;

  const [data, setData] = React.useState<TargetReviews | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [formError, setFormError] = React.useState("");
  const [submitted, setSubmitted] = React.useState<ReviewView | null>(null);

  const [newRating, setNewRating] = React.useState(5);
  const [newTitle, setNewTitle] = React.useState("");
  const [newComment, setNewComment] = React.useState("");

  const loadReviews = React.useCallback(async () => {
    if (!targetType || !targetId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(false);
    try {
      setData(await fetchTargetReviews(targetType, targetId));
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [targetType, targetId]);

  React.useEffect(() => {
    void loadReviews();
  }, [loadReviews]);

  const reviews = React.useMemo(() => data?.reviews ?? [], [data]);
  const summary = data?.summary ?? { avg: 0, count: 0 };

  // Only show a distribution when we hold every published review, otherwise it would be a guess.
  const breakdown = React.useMemo(() => {
    if (!summary.count || reviews.length !== summary.count) return null;
    return [5, 4, 3, 2, 1].map((stars) => ({
      stars,
      percentage: Math.round((reviews.filter((r) => r.rating === stars).length / reviews.length) * 100),
    }));
  }, [reviews, summary.count]);

  const handleSubmitReview = async () => {
    if (!targetType || !targetId) return;
    if (sessionStatus !== "authenticated" || !user) {
      toast.warn("Vui lòng đăng nhập để gửi đánh giá.");
      navigate("/auth", { state: { from: `${location.pathname}${location.search}` } });
      return;
    }
    if (!newComment.trim()) {
      setFormError("Vui lòng nhập nội dung đánh giá.");
      return;
    }

    setSubmitting(true);
    setFormError("");
    try {
      const created = await submitTargetReview({
        targetType,
        targetId,
        rating: newRating,
        title: newTitle,
        body: newComment,
      });
      setSubmitted(created);
      setNewComment("");
      setNewTitle("");
      setNewRating(5);
      toast.success("Đã gửi đánh giá. Đánh giá đang chờ duyệt.");
    } catch (caught) {
      // Keep what the user typed so they can retry.
      setFormError(reviewErrorMessage(caught));
    } finally {
      setSubmitting(false);
    }
  };

  const googleSummary = React.useMemo(() => {
    const avg = parseGoogleRating(rating) ?? parseGoogleRating(initialReviews?.average);
    const total = parseGoogleReviewCount(reviewsText) ?? parseGoogleReviewCount(initialReviews?.total);
    if (avg === null || total === null) return null;
    const source = isGoogleProvenance(catalog) === true ? "trên Google" : "theo nguồn tổng hợp";
    const formattedRating = avg.toLocaleString("vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    const formattedTotal = total.toLocaleString("vi-VN");
    return `${formattedRating}/5 · ${formattedTotal} đánh giá ${source}`;
  }, [rating, reviewsText, catalog, initialReviews]);

  if (!targetType || !targetId) {
    return (
      <div className={styles.reviewsContainer}>
        <StatusState type="empty" title="Chưa thể xem đánh giá" description="Địa điểm này chưa có trong danh mục VivuGo nên chưa nhận đánh giá." />
      </div>
    );
  }

  return (
    <div className={styles.reviewsContainer} data-aos="fade-up">
      <div className={styles.reviewBtn}>
        <span>Đánh giá từ cộng đồng</span>
        <div className={styles.reviewQuickInfo}>
          Hãy chia sẻ trải nghiệm của bạn về địa điểm này nhé!
        </div>
      </div>

      {summary.count > 0 && (
        <div className={styles.ratingSummary}>
          <div className={styles.scoreBig}>
            <h2>{summary.avg.toFixed(1)}</h2>
            <div className={styles.starsRow} aria-label={`${summary.avg.toFixed(1)} trên 5 sao`}>
              {[1, 2, 3, 4, 5].map((s) => (
                <Star key={s} weight={s <= Math.round(summary.avg) ? "fill" : "regular"} color="#33d7d1" size={18} />
              ))}
            </div>
            <p>{summary.count} đánh giá trên VivuGo</p>
          </div>

          {breakdown && (
            <div className={styles.ratingBars}>
              {breakdown.map((item) => (
                <div key={item.stars} className={styles.barRow}>
                  <span>{item.stars} sao</span>
                  <div className={styles.barContainer}>
                    <div className={styles.barFill} style={{ width: `${item.percentage}%` }}></div>
                  </div>
                  <span className={styles.percentText}>{item.percentage}%</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {googleSummary && (
        <div data-testid="google-rating-summary" className={styles.googleSummary}>
          <p>{googleSummary}</p>
          <small>Điểm của nguồn bên ngoài, tách riêng với đánh giá của cộng đồng VivuGo bên dưới</small>
        </div>
      )}

      <div className={styles.reviewsList}>
        {loading ? (
          <div className={styles.loadingState}>
            <p>Đang tải đánh giá...</p>
          </div>
        ) : error ? (
          <StatusState
            type="error"
            title="Không thể tải đánh giá"
            retryLabel="Thử lại"
            onRetry={() => void loadReviews()}
          />
        ) : (
          <>
            {reviews.map((rev) => {
              const name = rev.author.displayName || "Thành viên VivuGo";
              return (
                <div key={rev.id} className={styles.reviewItem}>
                  <div className={styles.reviewerHeader}>
                    <img
                      src={rev.author.avatarUrl || `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=random`}
                      className={styles.avatar}
                      alt=""
                    />
                    <div className={styles.reviewerInfo}>
                      <h4>{name}</h4>
                      <div className={styles.revMeta}>
                        <div className={styles.miniStars}>
                          {Array.from({ length: Math.max(0, Math.min(5, rev.rating)) }).map((_, i) => (
                            <Star key={i} weight="fill" />
                          ))}
                        </div>
                        <span>{new Date(rev.createdAt).toLocaleDateString("vi-VN")}</span>
                        {rev.isVerifiedStay && <span className={styles.tag}>Đã xác minh lưu trú</span>}
                      </div>
                    </div>
                  </div>
                  {rev.title && <h5 className={styles.revTitle}>{rev.title}</h5>}
                  {rev.body && <p className={styles.revContent}>{rev.body}</p>}
                </div>
              );
            })}

            {reviews.length === 0 && (
              <StatusState
                type="empty"
                title="VivuGo chưa có đánh giá nào"
                description="Hãy là người đầu tiên chia sẻ trải nghiệm về địa điểm này nhé!"
              />
            )}
          </>
        )}
      </div>

      {submitted ? (
        <div className={styles.pendingNotice} role="status">
          <strong>Đánh giá đang chờ duyệt</strong>
          Cảm ơn bạn! Đánh giá {submitted.rating}/5 sẽ hiển thị công khai sau khi được kiểm duyệt.
          <p>Bạn có thể xem trạng thái trong Hồ sơ, mục Đánh giá của tôi.</p>
        </div>
      ) : (
        <div className={styles.quickReviewForm}>
          <div className={styles.formHeader}>
            <h4>Viết đánh giá của bạn</h4>
            <div className={styles.quickStars} role="radiogroup" aria-label="Số sao">
              {[1, 2, 3, 4, 5].map((s) => (
                <Star
                  key={s}
                  size={24}
                  weight={s <= newRating ? "fill" : "regular"}
                  color={s <= newRating ? "#f59e0b" : "currentColor"}
                  onClick={() => setNewRating(s)}
                  style={{ cursor: "pointer", opacity: s <= newRating ? 1 : 0.4 }}
                  role="radio"
                  aria-checked={s === newRating}
                  aria-label={`${s} sao`}
                />
              ))}
            </div>
          </div>

          <div className={styles.formBody}>
            <p className={styles.formNote}>Đánh giá mới sẽ được kiểm duyệt trước khi hiển thị công khai.</p>
            <input
              className={styles.titleInput}
              type="text"
              maxLength={120}
              placeholder="Tiêu đề (không bắt buộc)"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              aria-label="Tiêu đề đánh giá"
            />
            <textarea
              placeholder="Bạn nghĩ sao về địa điểm này? Chia sẻ cảm nhận của bạn..."
              value={newComment}
              onChange={(e) => setNewComment(e.target.value)}
            />
            {formError && <p className={styles.formError} role="alert">{formError}</p>}

            <div className={styles.formActions}>
              <span />
              <button className={styles.btnSubmit} onClick={handleSubmitReview} disabled={submitting}>
                {submitting ? "Đang gửi..." : (
                  <>
                    <span>Gửi đánh giá</span>
                    <PaperPlaneTilt size={18} weight="fill" />
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ReviewsTab;
