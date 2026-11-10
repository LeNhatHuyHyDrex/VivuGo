const PREFIX = "vivugo.draft.";
const MAX_AGE_MS = 2 * 60 * 60 * 1000;

/** Lưu nháp biểu mẫu (sessionStorage) trước khi chuyển người dùng sang trang đăng nhập. */
export function saveDraft(key: string, value: unknown): void {
  try {
    sessionStorage.setItem(PREFIX + key, JSON.stringify({ at: Date.now(), value }));
  } catch {
    /* storage không khả dụng: bỏ qua */
  }
}

export function loadDraft<T extends object>(key: string): Partial<T> | null {
  try {
    const raw = sessionStorage.getItem(PREFIX + key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { at?: number; value?: Partial<T> };
    if (!parsed.at || Date.now() - parsed.at > MAX_AGE_MS || !parsed.value) {
      sessionStorage.removeItem(PREFIX + key);
      return null;
    }
    return parsed.value;
  } catch {
    return null;
  }
}

export function clearDraft(key: string): void {
  try {
    sessionStorage.removeItem(PREFIX + key);
  } catch {
    /* ignore */
  }
}
