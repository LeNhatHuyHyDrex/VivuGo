import React, { useEffect, useState } from "react";
import { X } from "@phosphor-icons/react";
import { toast } from "react-toastify";
import styles from "./PostEditor.module.scss";
import type { NewsAttachedTrip, NewsItem } from "../../types";
import { getShareableTrips, submitNewsPost, updateNewsPost } from "../../../../services/newsService";
import { uploadPostImage } from "../../../../services/profileService";

const CATEGORIES = ["Điểm đến", "Ẩm thực", "Mẹo du lịch", "Sự kiện", "Cảm hứng"];
const MAX_TRIPS = 5;

interface Props {
  /** When set the editor edits this post (and re-submits it for review). */
  initial?: NewsItem | null;
  onClose: () => void;
  onSaved: (item: NewsItem) => void;
}

const errorMessage = (e: unknown) => {
  const data = (e as { response?: { data?: { message?: string | string[] } } })?.response?.data;
  const m = data?.message;
  return Array.isArray(m) ? m.join(" ") : m || "Không gửi được bài viết. Vui lòng thử lại.";
};

const PostEditor: React.FC<Props> = ({ initial, onClose, onSaved }) => {
  const [title, setTitle] = useState(initial?.title ?? "");
  const [image, setImage] = useState(initial?.image ?? "");
  const [category, setCategory] = useState(initial?.category ?? CATEGORIES[0]);
  const [destination, setDestination] = useState(initial?.destination ?? "");
  const [content, setContent] = useState(initial?.content ?? "");
  const [tripIds, setTripIds] = useState<string[]>(initial?.attachedTrips?.map((t) => t.id) ?? []);
  const [trips, setTrips] = useState<NewsAttachedTrip[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [uploading, setUploading] = useState(false);

  const pickCover = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError("");
    setUploading(true);
    try {
      setImage(await uploadPostImage(file));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không tải được ảnh lên.");
    } finally {
      setUploading(false);
    }
  };

  useEffect(() => {
    let alive = true;
    getShareableTrips()
      .then((list) => alive && setTrips(list))
      .catch(() => alive && setTrips([]));
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const toggleTrip = (id: string) =>
    setTripIds((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : cur.length >= MAX_TRIPS ? cur : [...cur, id]));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (title.trim().length < 5) return setError("Tiêu đề cần tối thiểu 5 ký tự.");
    if (content.trim().length < 50) return setError("Nội dung cần tối thiểu 50 ký tự.");
    if (image.trim() && !/^https?:\/\//i.test(image.trim())) return setError("Ảnh bìa phải bắt đầu bằng http:// hoặc https://");
    setSaving(true);
    try {
      const draft = {
        title: title.trim(),
        content: content.trim(),
        image: image.trim() || undefined,
        category,
        destination: destination.trim() || undefined,
        attachedTripIds: tripIds,
      };
      const saved = initial ? await updateNewsPost(initial.id, draft) : await submitNewsPost(draft);
      toast.success("Bài viết đã được gửi và đang chờ duyệt.");
      onSaved(saved);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={styles.backdrop} role="presentation" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form className={styles.dialog} onSubmit={submit} role="dialog" aria-modal="true" aria-label="Viết bài">
        <header className={styles.head}>
          <h2>{initial ? "Chỉnh sửa bài viết" : "Viết bài"}</h2>
          <button type="button" className={styles.close} onClick={onClose} aria-label="Đóng">
            <X size={20} weight="bold" />
          </button>
        </header>

        <div className={styles.body}>
          <label className={styles.field}>
            <span>Tiêu đề</span>
            <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={150} placeholder="Ví dụ: 3 ngày 2 đêm ở Đà Lạt chỉ với 3 triệu" />
          </label>

          <div className={styles.row}>
            <label className={styles.field}>
              <span>Chuyên mục</span>
              <select value={category} onChange={(e) => setCategory(e.target.value)}>
                {CATEGORIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            <label className={styles.field}>
              <span>Điểm đến</span>
              <input value={destination} onChange={(e) => setDestination(e.target.value)} maxLength={100} placeholder="Đà Lạt, Hội An..." />
            </label>
          </div>

          <div className={styles.field}>
            <span>Ảnh bìa</span>
            <label className={styles.uploadBtn}>
              <input type="file" accept="image/*" onChange={pickCover} disabled={uploading} hidden />
              {uploading ? "Đang tải ảnh..." : image ? "Đổi ảnh khác" : "Chọn ảnh từ máy"}
            </label>
            {image && <img className={styles.coverPreview} src={image} alt="Ảnh bìa đã chọn" />}
            <input value={image} onChange={(e) => setImage(e.target.value)} placeholder="Hoặc dán đường dẫn ảnh https://..." inputMode="url" aria-label="Đường dẫn ảnh bìa" />
          </div>

          <label className={styles.field}>
            <span>Nội dung</span>
            <textarea value={content} onChange={(e) => setContent(e.target.value)} rows={10} maxLength={20000} placeholder="Chia sẻ trải nghiệm, mẹo và gợi ý của bạn..." />
            <small>{content.length}/20000 ký tự. Văn bản thuần.</small>
          </label>

          <fieldset className={styles.trips}>
            <legend>Đính kèm lịch trình của bạn (tối đa {MAX_TRIPS})</legend>
            {trips === null ? (
              <p className={styles.hint}>Đang tải lịch trình...</p>
            ) : trips.length === 0 ? (
              <p className={styles.hint}>Bạn chưa có lịch trình nào đã được chia sẻ công khai và duyệt. Chia sẻ một chuyến đi trong mục Cộng đồng để đính kèm tại đây.</p>
            ) : (
              trips.map((t) => (
                <label key={t.id} className={styles.tripOption}>
                  <input type="checkbox" checked={tripIds.includes(t.id)} onChange={() => toggleTrip(t.id)} disabled={!tripIds.includes(t.id) && tripIds.length >= MAX_TRIPS} />
                  <span>
                    <strong>{t.title}</strong>
                    {t.destinationSummary ? <em> · {t.destinationSummary}</em> : null}
                  </span>
                </label>
              ))
            )}
          </fieldset>

          {error && <p className={styles.error} role="alert">{error}</p>}
        </div>

        <footer className={styles.foot}>
          <p className={styles.hint}>Bài viết sẽ ở trạng thái "Đang chờ duyệt" cho đến khi quản trị viên phê duyệt.</p>
          <div className={styles.actions}>
            <button type="button" className={styles.ghost} onClick={onClose}>Hủy</button>
            <button type="submit" className={styles.primary} disabled={saving || uploading}>
              {saving ? "Đang gửi..." : initial ? "Gửi lại để duyệt" : "Gửi bài"}
            </button>
          </div>
        </footer>
      </form>
    </div>
  );
};

export default PostEditor;
