import React, { useEffect, useState } from "react";
import { ArrowSquareOut, Newspaper } from "@phosphor-icons/react";
import StatusState from "../../../../components/Ui/StatusState/StatusState";
import { getPressFeed, type PressItem } from "../../../../services/pressService";
import styles from "./PressFeed.module.scss";

export const PRESS_NOTICE = "Tin tổng hợp từ báo chí — bấm để đọc tại trang gốc";

const timeAgo = (iso: string) => {
  const diff = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(diff) || diff < 0) return "Vừa xong";
  const m = Math.floor(diff / 60000);
  if (m < 1) return "Vừa xong";
  if (m < 60) return `${m} phút trước`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} giờ trước`;
  const d = Math.floor(h / 24);
  return d < 30 ? `${d} ngày trước` : new Date(iso).toLocaleDateString("vi-VN");
};

const Thumb: React.FC<{ src: string | null }> = ({ src }) => {
  const [broken, setBroken] = useState(false);
  return (
    <div className={styles.thumb}>
      {src && !broken ? (
        <img src={src} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setBroken(true)} />
      ) : (
        <Newspaper size={28} weight="duotone" />
      )}
    </div>
  );
};

const PressFeed: React.FC<{ query?: string }> = ({ query = "" }) => {
  const [items, setItems] = useState<PressItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError(false);
    getPressFeed(30, query)
      .then((r) => alive && setItems(r.data))
      .catch(() => alive && setError(true))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [query]);

  return (
    <section className={styles.press}>
      <p className={styles.notice}>
        <Newspaper size={16} weight="bold" /> {PRESS_NOTICE}
      </p>
      {loading ? (
        <p className={styles.loading}>Đang tải tin báo chí...</p>
      ) : error ? (
        <StatusState type="error" title="Không tải được tin báo chí" onRetry={() => window.location.reload()} />
      ) : items.length === 0 ? (
        <StatusState type="empty" title="Chưa có tin báo chí" description="Hãy quay lại sau nhé!" />
      ) : (
        <ul className={styles.list}>
          {items.map((it) => (
            <li key={it.link}>
              <a className={styles.card} href={it.link} target="_blank" rel="noopener noreferrer">
                <Thumb src={it.image} />
                <div className={styles.body}>
                  <div className={styles.meta}>
                    <span className={styles.badge}>{it.source}</span>
                    <time dateTime={it.publishedAt}>{timeAgo(it.publishedAt)}</time>
                  </div>
                  <h3>{it.title}</h3>
                  {it.excerpt && <p>{it.excerpt}</p>}
                </div>
                <ArrowSquareOut className={styles.ext} size={18} weight="bold" aria-label="Mở trang gốc" />
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};

export default PressFeed;
