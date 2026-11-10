import type { Location } from "react-router-dom";

export interface AuthRedirectTarget {
  to: string;
  state?: unknown;
}

const isSafePath = (p: unknown): p is string =>
  typeof p === "string" &&
  p.startsWith("/") &&
  !p.startsWith("//") &&
  !p.startsWith("/\\") &&
  !/^\/auth(?:[/?#]|$)/.test(p);

/** Vị trí hiện tại dạng chuỗi (pathname + search + hash), dùng làm `from` khi chuyển sang trang đăng nhập. */
export const currentPath = (loc: { pathname: string; search?: string; hash?: string }, hash?: string): string =>
  `${loc.pathname}${loc.search ?? ""}${hash ?? loc.hash ?? ""}`;

/**
 * Tính nơi quay lại sau khi đăng nhập/đăng ký.
 * Hỗ trợ `location.state.from` (chuỗi hoặc đối tượng Location) và `?next=`.
 * Chỉ cho phép đường dẫn nội bộ; mặc định về "/".
 */
export const resolveAuthRedirect = (location: Pick<Location, "state" | "search">): AuthRedirectTarget => {
  const from = (location.state as { from?: unknown } | null)?.from;
  if (typeof from === "string" && isSafePath(from)) return { to: from };
  if (from && typeof from === "object") {
    const f = from as Partial<Location>;
    if (typeof f.pathname === "string") {
      const to = `${f.pathname}${f.search ?? ""}${f.hash ?? ""}`;
      if (isSafePath(to)) return { to, state: f.state };
    }
  }
  const next = new URLSearchParams(location.search).get("next");
  if (next && isSafePath(next)) return { to: next };
  return { to: "/" };
};
