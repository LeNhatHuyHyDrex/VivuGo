import React from "react";
import { Link } from "react-router-dom";
import { PencilSimple } from "@phosphor-icons/react";
import styles from "./MyPosts.module.scss";
import type { NewsItem } from "../../types";

const STATUS: Record<string, { label: string; tone: string }> = {
  PENDING: { label: "Đang chờ duyệt", tone: "pending" },
  PUBLISHED: { label: "Đã đăng", tone: "published" },
  REJECTED: { label: "Bị từ chối", tone: "rejected" },
  HIDDEN: { label: "Đã ẩn", tone: "hidden" },
};

interface Props {
  posts: NewsItem[];
  onEdit: (post: NewsItem) => void;
}

/** The viewer's own submissions with moderation status and rejection reasons. */
const MyPosts: React.FC<Props> = ({ posts, onEdit }) => {
  if (posts.length === 0) return null;
  return (
    <section className={styles.panel} aria-label="Bài viết của tôi">
      <h2>Bài viết của tôi</h2>
      <ul>
        {posts.map((post) => {
          const status = STATUS[post.status ?? "PENDING"] ?? STATUS.PENDING;
          const canEdit = post.status === "REJECTED" || post.status === "PENDING" || post.status === "PUBLISHED";
          return (
            <li key={post.id}>
              <div className={styles.main}>
                {post.status === "PUBLISHED" ? (
                  <Link to={`/news/${post.id}`} className={styles.title}>{post.title}</Link>
                ) : (
                  <span className={styles.title}>{post.title}</span>
                )}
                <span className={`${styles.status} ${styles[status.tone]}`}>{status.label}</span>
              </div>
              {post.status === "REJECTED" && post.moderationNote && (
                <p className={styles.reason}>Lý do từ chối: {post.moderationNote}</p>
              )}
              {post.status === "PUBLISHED" && (
                <p className={styles.meta}>{post.viewCount ?? 0} lượt xem · {post.likeCount ?? 0} lượt thích</p>
              )}
              {canEdit && (
                <button type="button" className={styles.edit} onClick={() => onEdit(post)}>
                  <PencilSimple size={14} weight="bold" /> {post.status === "REJECTED" ? "Sửa và gửi lại" : "Chỉnh sửa"}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
};

export default MyPosts;
