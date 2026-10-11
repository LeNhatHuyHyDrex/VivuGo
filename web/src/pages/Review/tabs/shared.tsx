import React from "react";
import { toast } from "react-toastify";
import { apiErrorMessage } from "../../../utils/apiError";
import styles from "../Community.module.scss";

export const formatDate = (iso: string): string => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("vi-VN");
};

/** "3 ngày trước" style relative time, falling back to the date after a month. */
export const timeAgo = (iso: string): string => {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "";
  const minutes = Math.round((Date.now() - then) / 60000);
  if (minutes < 1) return "Vừa xong";
  if (minutes < 60) return `${minutes} phút trước`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} giờ trước`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days} ngày trước`;
  return formatDate(iso);
};

export const initialOf = (name?: string | null): string => (name?.trim()?.[0] ?? "?").toUpperCase();

export const failToast = (error: unknown, fallback: string) => toast.error(apiErrorMessage(error, fallback));

export const Avatar: React.FC<{ name?: string | null; url?: string | null; large?: boolean }> = ({ name, url, large }) =>
  url ? (
    <img className={`${styles.avatar} ${large ? styles.lg : ""}`} src={url} alt="" referrerPolicy="no-referrer" />
  ) : (
    <span className={`${styles.avatar} ${large ? styles.lg : ""}`}>{initialOf(name)}</span>
  );

export interface TabProps {
  viewerId: string | null;
  /** Ask the user to sign in (shown instead of a write action). */
  needLogin: () => void;
  /** Refresh the hero counters after a write. */
  onChanged?: () => void;
}

/** Remote photo (Google/Cloudinary) that degrades to `fallback` instead of a broken image. */
export const SafeImg: React.FC<{ src?: string; alt?: string; className?: string; fallback?: React.ReactNode }> = ({ src, alt = "", className, fallback = null }) => {
  const [failed, setFailed] = React.useState(false);
  React.useEffect(() => setFailed(false), [src]);
  if (!src || failed) return <>{fallback}</>;
  return <img className={className} src={src} alt={alt} loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(true)} />;
};
