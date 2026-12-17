import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "react-toastify";
import { Bed, CheckCircle, Info, MapPin, SealCheck } from "@phosphor-icons/react";
import Stars from "../component/Stars";
import ScoreSummary from "../component/ScoreSummary";
import { StarInput } from "./SiteTab";
import styles from "../Community.module.scss";
import {
  createStayReview,
  fetchRecentStayReviews,
  fetchReviewEligibility,
  updateStayReview,
  type RatingSummary,
  type ReviewEligibility,
  type StayReview,
} from "../../../services/communityService";
import { Avatar, failToast, formatDate, timeAgo, type TabProps } from "./shared";

const StaysTab: React.FC<TabProps> = ({ viewerId, needLogin, onChanged }) => {
  const [recent, setRecent] = useState<{ data: StayReview[]; summary: RatingSummary } | null>(null);
  const [eligible, setEligible] = useState<ReviewEligibility[]>([]);
  const [selected, setSelected] = useState<ReviewEligibility | null>(null);
  const [rating, setRating] = useState(0);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      setRecent(await fetchRecentStayReviews(30));
      setError("");
    } catch {
      setError("Không tải được đánh giá chỗ ở. Hãy thử lại sau.");
    }
    if (viewerId) {
      try {
        setEligible(await fetchReviewEligibility());
      } catch {
        setEligible([]);
      }
    } else {
      setEligible([]);
    }
  }, [viewerId]);

  useEffect(() => {
    void load();
  }, [load]);

  const pick = (item: ReviewEligibility) => {
    setSelected(item);
    setRating(item.existingReview?.rating ?? 0);
    setTitle(item.existingReview?.title ?? "");
    setBody(item.existingReview?.body ?? "");
  };

  const submit = async () => {
    if (!viewerId) return needLogin();
    if (!selected) return;
    if (rating < 1) return void toast.warn("Hãy chọn số sao.");
    setBusy(true);
    try {
      if (selected.existingReview) {
        await updateStayReview(selected.existingReview.id, { rating, title, body });
      } else {
        await createStayReview({ bookingId: selected.bookingId, rating, title: title || undefined, body: body || undefined });
      }
      toast.success("Đã gửi đánh giá. Đánh giá sẽ hiển thị sau khi được quản trị viên duyệt.");
      setSelected(null);
      await load();
      onChanged?.();
    } catch (e) {
      failToast(e, "Không gửi được đánh giá chỗ ở.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={styles.reviewLayout}>
      <aside className={styles.summaryCard}>
        <div>
          <span className={styles.eyebrow}><SealCheck size={15} weight="fill" /> Đã xác minh lưu trú</span>
          <h3 style={{ margin: 0, fontSize: "1.3rem", fontWeight: 900, color: "var(--text)" }}>Đánh giá chỗ ở</h3>
          <p className={styles.muted} style={{ marginTop: 6 }}>Chỉ khách đã hoàn tất kỳ lưu trú qua VivuGo mới đánh giá được.</p>
        </div>
        <ScoreSummary summary={recent?.summary ?? null} noun="đánh giá lưu trú" />

        <div className={styles.form} style={{ borderTop: "1px solid var(--border)", paddingTop: 20 }}>
          <span className={styles.fieldLabel} style={{ fontWeight: 800, color: "var(--text)" }}>Kỳ lưu trú của bạn</span>
          {!viewerId ? (
            <div className={styles.notice}>
              <Info size={18} />
              <span><button className={styles.linkBtn} onClick={needLogin}>Đăng nhập</button> để xem các kỳ lưu trú bạn có thể đánh giá.</span>
            </div>
          ) : eligible.length === 0 ? (
            <div className={styles.notice}>
              <Bed size={18} />
              <span>Sau khi trả phòng và đơn chuyển sang “Hoàn thành”, bạn sẽ đánh giá được ở đây.</span>
            </div>
          ) : (
            <div className={styles.stayList}>
              {eligible.map((item) => (
                <div key={item.bookingId} className={`${styles.stayItem} ${selected?.bookingId === item.bookingId ? styles.selected : ""}`}>
                  <div>
                    <strong>{item.accommodationName ?? "Chỗ ở"}</strong>
                    <small>Mã {item.bookingCode} · trả phòng {formatDate(item.checkOutDate)}</small>
                  </div>
                  {item.canReview || item.existingReview ? (
                    <button className={`${styles.btn} ${styles.small} ${styles.teal}`} onClick={() => pick(item)}>
                      {item.existingReview ? "Sửa" : "Viết đánh giá"}
                    </button>
                  ) : (
                    <span className={styles.status}>{item.reason === "OWN_PROPERTY" ? "Chỗ ở của bạn" : "Đã đánh giá"}</span>
                  )}
                </div>
              ))}
            </div>
          )}

          {selected && (
            <>
              {selected.existingReview && selected.existingReview.status !== "PENDING" && (
                <div className={`${styles.notice} ${styles.warn}`}><Info size={18} /> Sửa nội dung sẽ đưa đánh giá về hàng chờ duyệt lại.</div>
              )}
              <div className={styles.field}>
                <span className={styles.fieldLabel}>{selected.accommodationName}</span>
                <StarInput value={rating} onChange={setRating} />
              </div>
              <div className={styles.field}>
                <label htmlFor="stay-title">Tiêu đề (không bắt buộc)</label>
                <input id="stay-title" className={styles.input} maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} />
              </div>
              <div className={styles.field}>
                <label htmlFor="stay-body">Trải nghiệm của bạn</label>
                <textarea id="stay-body" className={styles.textarea} maxLength={4000} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Phòng ốc, vị trí, nhân viên, bữa sáng…" />
              </div>
              <div style={{ display: "flex", gap: 10 }}>
                <button className={`${styles.btn} ${styles.teal}`} onClick={submit} disabled={busy}>{busy ? "Đang gửi…" : "Gửi đánh giá"}</button>
                <button className={`${styles.btn} ${styles.ghost}`} onClick={() => setSelected(null)}>Hủy</button>
              </div>
            </>
          )}
        </div>
      </aside>

      <section>
        <div className={styles.sectionHead} style={{ marginTop: 0 }}>
          <div>
            <h2>Đánh giá gần đây</h2>
            <p>Mỗi đánh giá gắn với một đơn đặt phòng đã hoàn thành và được kiểm duyệt trước khi hiển thị.</p>
          </div>
        </div>
        {error && <div className={`${styles.notice} ${styles.warn}`}><Info size={18} /> {error}</div>}
        {recent && recent.data.length === 0 && !error ? (
          <div className={styles.empty}>
            <div className={styles.emptyIcon}><Bed size={30} weight="duotone" /></div>
            <h3>Chưa có đánh giá lưu trú nào</h3>
            <p>Khi khách hoàn tất kỳ nghỉ và đánh giá được duyệt, chúng sẽ xuất hiện tại đây.</p>
          </div>
        ) : (
          <div className={styles.reviewGrid}>
            {recent?.data.map((item) => (
              <article key={item.id} className={styles.review}>
                <div className={styles.head}>
                  <Avatar name={item.author.displayName} url={item.author.avatarUrl} />
                  <div>
                    <div className={styles.who}>
                      {item.author.displayName || "Khách VivuGo"}
                      {item.isVerifiedStay && <span className={styles.verified}><CheckCircle size={12} weight="fill" /> Đã lưu trú</span>}
                    </div>
                    <div className={styles.when}>{timeAgo(item.createdAt)}</div>
                  </div>
                  <span className={styles.stars}><Stars value={item.rating} size={14} /></span>
                </div>
                {item.accommodationName &&
                  (item.accommodationSlug ? (
                    <Link className={styles.place} to={`/catalog/${item.accommodationSlug}`}><MapPin size={14} weight="fill" /> {item.accommodationName}</Link>
                  ) : (
                    <span className={styles.place}><MapPin size={14} weight="fill" /> {item.accommodationName}</span>
                  ))}
                {item.title && <p className={styles.reviewTitle}>{item.title}</p>}
                {item.body && <p className={styles.body}>{item.body}</p>}
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

export default StaysTab;
