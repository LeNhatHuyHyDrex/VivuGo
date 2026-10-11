import React, { useState } from "react";
import { Link } from "react-router-dom";
import { Megaphone, X } from "@phosphor-icons/react";
import styles from "./Announcement.module.scss";
import { useSiteSettings } from "../../../context/SiteSettingsContext";

const DISMISS_KEY = "vivugo.announcement.dismissed";

/** Site-wide notice managed from the admin; dismissing hides this exact text for the session. */
const Announcement: React.FC = () => {
  const { announcement } = useSiteSettings();
  const [dismissed, setDismissed] = useState(() => {
    try {
      return window.sessionStorage.getItem(DISMISS_KEY) ?? "";
    } catch {
      return "";
    }
  });
  if (!announcement.enabled || !announcement.text || dismissed === announcement.text) return null;
  const close = () => {
    setDismissed(announcement.text);
    try {
      window.sessionStorage.setItem(DISMISS_KEY, announcement.text);
    } catch {
      /* ignore */
    }
  };
  const internal = announcement.linkUrl.startsWith("/");
  return (
    <div className={`${styles.bar} ${styles[announcement.tone] ?? ""}`} role="status">
      <span className={styles.icon}><Megaphone size={16} weight="fill" /></span>
      <span className={styles.text}>{announcement.text}</span>
      {announcement.linkUrl && (internal ? (
        <Link to={announcement.linkUrl} className={styles.link}>{announcement.linkLabel || "Xem ngay"}</Link>
      ) : (
        <a href={announcement.linkUrl} target="_blank" rel="noreferrer" className={styles.link}>{announcement.linkLabel || "Xem ngay"}</a>
      ))}
      <button type="button" className={styles.close} onClick={close} aria-label="Ẩn thông báo"><X size={14} weight="bold" /></button>
    </div>
  );
};

export default Announcement;
