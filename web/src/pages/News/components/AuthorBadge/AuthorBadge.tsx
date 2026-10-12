import React from "react";
import { Buildings, Sparkle, User } from "@phosphor-icons/react";
import styles from "./AuthorBadge.module.scss";
import type { NewsItem } from "../../types";

interface Props {
  item: Pick<NewsItem, "author" | "authorType" | "authorName">;
}

const TYPE_LABEL = {
  EDITORIAL: "VivuGo biên soạn",
  USER: "Cộng đồng",
  PARTNER: "Đối tác",
} as const;

/** Who posted this: user avatar + name, partner name, or VivuGo editorial. */
const AuthorBadge: React.FC<Props> = ({ item }) => {
  const type = item.author?.type ?? item.authorType ?? "EDITORIAL";
  const name = item.author?.name ?? item.authorName ?? "VivuGo";
  const avatar = item.author?.avatarUrl;
  return (
    <span className={`${styles.badge} ${styles[type.toLowerCase()]}`}>
      <span className={styles.avatar}>
        {type === "USER" && avatar ? (
          <img src={avatar} alt="" />
        ) : type === "PARTNER" ? (
          <Buildings size={14} weight="fill" />
        ) : type === "EDITORIAL" ? (
          <Sparkle size={14} weight="fill" />
        ) : (
          <User size={14} weight="fill" />
        )}
      </span>
      <span className={styles.name}>{name}</span>
      <span className={styles.kind}>{TYPE_LABEL[type]}</span>
    </span>
  );
};

export default AuthorBadge;
