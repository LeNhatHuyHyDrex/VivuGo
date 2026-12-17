import React, { useCallback, useEffect, useState } from "react";
import { toast } from "react-toastify";
import { ChatsCircle, Info, Quotes, Star } from "@phosphor-icons/react";
import Stars from "../component/Stars";
import ScoreSummary from "../component/ScoreSummary";
import styles from "../Community.module.scss";
import {
  fetchMyFeedback,
  fetchSiteFeedback,
  submitSiteFeedback,
  type SiteFeedback,
  type SiteFeedbackList,
} from "../../../services/communityService";
import { Avatar, failToast, timeAgo, type TabProps } from "./shared";

const MIN = 10;
const MAX = 2000;
const TAGS = ["Giao diện đẹp", "Dễ sử dụng", "AI lên lịch hợp lý", "Tốc độ nhanh", "Thông tin hữu ích", "Tiết kiệm thời gian"];
const LABELS = ["", "Rất tệ", "Chưa tốt", "Bình thường", "Tốt", "Tuyệt vời!"];

export const StarInput: React.FC<{ value: number; onChange: (n: number) => void }> = ({ value, onChange }) => {
  const [hover, setHover] = useState(0);
  const shown = hover || value;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
      <div className={styles.starPicker} style={{ marginTop: 0 }} onMouseLeave={() => setHover(0)}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button type="button" key={n} className={n <= shown ? styles.on : ""} onMouseEnter={() => setHover(n)} onClick={() => onChange(n)} aria-label={`${n} sao`}>
            <Star size={32} weight="fill" />
          </button>
        ))}
      </div>
      {shown > 0 && <strong style={{ color: "var(--text)" }}>{LABELS[shown]}</strong>}
    </div>
  );
};

const SiteTab: React.FC<TabProps> = ({ viewerId, needLogin, onChanged }) => {
  const [list, setList] = useState<SiteFeedbackList | null>(null);
  const [mine, setMine] = useState<SiteFeedback | null>(null);
  const [rating, setRating] = useState(0);
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      setList(await fetchSiteFeedback(30));
      setError("");
    } catch {
      setError("Không tải được đánh giá website. Hãy thử lại sau.");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!viewerId) {
      setMine(null);
      return;
    }
    fetchMyFeedback()
      .then((entry) => {
        setMine(entry);
        if (entry) {
          setRating(entry.rating);
          setBody(entry.body);
        }
      })
      .catch(() => setMine(null));
  }, [viewerId]);

  const submit = async () => {
    if (!viewerId) return needLogin();
    if (rating < 1) return void toast.warn("Hãy chọn số sao.");
    if (body.trim().length < MIN) return void toast.warn(`Hãy viết ít nhất ${MIN} ký tự.`);
    setBusy(true);
    try {
      const saved = await submitSiteFeedback(rating, body);
      setMine(saved);
      toast.success(mine ? "Đã cập nhật đánh giá của bạn." : "Cảm ơn bạn đã đánh giá VivuGo!");
      await load();
      onChanged?.();
    } catch (e) {
      failToast(e, "Không gửi được đánh giá.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={styles.reviewLayout}>
      <aside className={styles.summaryCard}>
        <div>
          <span className={styles.eyebrow}><ChatsCircle size={15} weight="fill" /> Đánh giá VivuGo</span>
          <h3 style={{ margin: 0, fontSize: "1.3rem", fontWeight: 900, color: "var(--text)" }}>Bạn thấy VivuGo thế nào?</h3>
        </div>
        <ScoreSummary summary={list?.summary ?? null} noun="đánh giá" />

        <div className={styles.form} style={{ borderTop: "1px solid var(--border)", paddingTop: 20 }}>
          {mine?.status === "HIDDEN" && (
            <div className={`${styles.notice} ${styles.warn}`}><Info size={18} /> Đánh giá của bạn đang bị quản trị viên ẩn.</div>
          )}
          <div className={styles.field}>
            <span className={styles.fieldLabel}>{mine ? "Đánh giá của bạn" : "Chấm điểm"}</span>
            <StarInput value={rating} onChange={setRating} />
          </div>
          <div className={styles.field}>
            <label htmlFor="site-body">Cảm nhận</label>
            <textarea
              id="site-body"
              className={styles.textarea}
              maxLength={MAX}
              placeholder="Điều bạn thích, điều cần cải thiện…"
              value={body}
              onChange={(e) => setBody(e.target.value)}
            />
            <div className={styles.hint}>
              <span>Tối thiểu {MIN} ký tự</span>
              <span>{body.length}/{MAX}</span>
            </div>
          </div>
          <div className={styles.tags}>
            {TAGS.map((tag) => (
              <button type="button" key={tag} className={styles.tag} onClick={() => setBody((b) => (b ? `${b}, ${tag.toLowerCase()}` : tag))}>
                + {tag}
              </button>
            ))}
          </div>
          <button className={`${styles.btn} ${styles.teal}`} onClick={submit} disabled={busy}>
            {busy ? "Đang gửi…" : !viewerId ? "Đăng nhập để đánh giá" : mine ? "Cập nhật đánh giá" : "Gửi đánh giá"}
          </button>
          <p className={styles.muted} style={{ fontSize: 12 }}>Mỗi tài khoản có một đánh giá và có thể sửa bất cứ lúc nào.</p>
        </div>
      </aside>

      <section>
        <div className={styles.sectionHead} style={{ marginTop: 0 }}>
          <div>
            <h2>Mọi người nói gì</h2>
            <p>Đánh giá từ thành viên đã đăng nhập, không có đánh giá ẩn danh hay đánh giá mẫu.</p>
          </div>
        </div>
        {error && <div className={`${styles.notice} ${styles.warn}`}><Info size={18} /> {error}</div>}
        {list && list.data.length === 0 && !error ? (
          <div className={styles.empty}>
            <div className={styles.emptyIcon}><ChatsCircle size={30} weight="duotone" /></div>
            <h3>Chưa có đánh giá nào</h3>
            <p>Hãy là người đầu tiên chia sẻ cảm nhận về VivuGo.</p>
          </div>
        ) : (
          <div className={styles.reviewGrid}>
            {list?.data.map((item) => (
              <article key={item.id} className={styles.review}>
                <div className={styles.head}>
                  <Avatar name={item.author.displayName} url={item.author.avatarUrl} />
                  <div>
                    <div className={styles.who}>{item.author.displayName || "Thành viên VivuGo"}</div>
                    <div className={styles.when}>{timeAgo(item.updatedAt)}</div>
                  </div>
                  <span className={styles.stars}><Stars value={item.rating} size={14} /></span>
                </div>
                <div className={styles.quote} style={{ marginTop: 12 }}><Quotes size={26} weight="fill" /></div>
                <p className={styles.body}>{item.body}</p>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

export default SiteTab;
