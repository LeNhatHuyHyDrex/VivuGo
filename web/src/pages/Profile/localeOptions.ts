export const LANGUAGES = [
  { value: "vi-VN", label: "Tiếng Việt" },
  { value: "en-US", label: "English (US)" },
  { value: "en-GB", label: "English (UK)" },
  { value: "fr-FR", label: "Français" },
  { value: "de-DE", label: "Deutsch" },
  { value: "ja-JP", label: "日本語" },
  { value: "ko-KR", label: "한국어" },
  { value: "zh-CN", label: "中文 (简体)" },
  { value: "th-TH", label: "ไทย" },
];

export const TIMEZONES = [
  { value: "Asia/Ho_Chi_Minh", label: "Việt Nam (GMT+7)" },
  { value: "Asia/Bangkok", label: "Thái Lan (GMT+7)" },
  { value: "Asia/Singapore", label: "Singapore (GMT+8)" },
  { value: "Asia/Shanghai", label: "Trung Quốc (GMT+8)" },
  { value: "Asia/Tokyo", label: "Nhật Bản (GMT+9)" },
  { value: "Asia/Seoul", label: "Hàn Quốc (GMT+9)" },
  { value: "Asia/Kolkata", label: "Ấn Độ (GMT+5:30)" },
  { value: "Asia/Dubai", label: "Dubai (GMT+4)" },
  { value: "Australia/Sydney", label: "Úc - Sydney (GMT+10/+11)" },
  { value: "Europe/London", label: "Anh - London (GMT+0/+1)" },
  { value: "Europe/Paris", label: "Pháp - Paris (GMT+1/+2)" },
  { value: "Europe/Berlin", label: "Đức - Berlin (GMT+1/+2)" },
  { value: "America/New_York", label: "Mỹ - New York (GMT-5/-4)" },
  { value: "America/Los_Angeles", label: "Mỹ - Los Angeles (GMT-8/-7)" },
];

/** Keeps a previously saved value selectable even when it is not in the short list. */
export const withCurrent = (options: { value: string; label: string }[], current: string) =>
  options.some((o) => o.value === current) ? options : [{ value: current, label: current }, ...options];

export const languageLabel = (locale?: string) => LANGUAGES.find((o) => o.value === locale)?.label ?? locale;
