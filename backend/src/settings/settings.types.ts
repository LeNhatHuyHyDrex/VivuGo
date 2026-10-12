/**
 * Website settings are admin-editable branding/content state persisted in
 * `system_settings` under one JSON key — same schema-supported store as
 * `ai.control.config` and `weather.provider.config`. The public web reads them
 * through `GET /v1/settings/website` (logo, contacts, footer, hero, announcement, SEO).
 */
export const WEBSITE_SETTINGS_KEY = 'website.settings';

export interface WebsiteSocialLinks {
  facebook?: string;
  instagram?: string;
  youtube?: string;
  tiktok?: string;
  zalo?: string;
}

export interface WebsiteAnnouncement {
  enabled: boolean;
  text: string;
  linkUrl: string;
  linkLabel: string;
  tone: 'info' | 'promo' | 'warning';
}

export interface WebsiteSettings {
  siteName: string;
  slogan: string;
  headerDisplayName: string;
  logoAssetId: string | null;
  logoUrl: string | null;
  mobileLogoAssetId: string | null;
  mobileLogoUrl: string | null;
  faviconAssetId: string | null;
  faviconUrl: string | null;
  accentColor: string;
  chatbotEnabled: boolean;
  pressFeedEnabled: boolean;
  chatbotGreeting: string;
  noDataFallbackMessage: string;
  contactEmail: string;
  contactPhone: string;
  address: string;
  workingHours: string;
  socialLinks: WebsiteSocialLinks;
  heroTitle: string;
  heroSubtitle: string;
  footerDescription: string;
  copyright: string;
  announcement: WebsiteAnnouncement;
  seoTitle: string;
  seoDescription: string;
  updatedAt: string;
}

export type WebsiteSettingsUpdate = Partial<Omit<WebsiteSettings, 'updatedAt' | 'announcement'>> & {
  announcement?: Partial<WebsiteAnnouncement>;
};

export function defaultWebsiteSettings(): WebsiteSettings {
  return {
    siteName: 'VivuGo',
    slogan: 'Đồng hành cùng mọi hành trình',
    headerDisplayName: 'VivuGo',
    logoAssetId: null,
    logoUrl: null,
    mobileLogoAssetId: null,
    mobileLogoUrl: null,
    faviconAssetId: null,
    faviconUrl: null,
    accentColor: '#0d9488',
    chatbotEnabled: true,
    pressFeedEnabled: true,
    chatbotGreeting: 'Xin chào! Mình có thể giúp gì cho chuyến đi của bạn?',
    noDataFallbackMessage: 'Chưa có dữ liệu cho mục này — vui lòng quay lại sau.',
    contactEmail: 'contact@vivugo.vn',
    contactPhone: '',
    address: '',
    workingHours: '',
    socialLinks: {},
    heroTitle: 'Khám phá điểm đến\nTuyệt vời & Tận hưởng',
    heroSubtitle: 'Lên kế hoạch cho chuyến đi mơ ước của bạn tại Đà Nẵng, Huế, Quảng Nam\nvới sự trợ giúp hoàn hảo từ trí tuệ nhân tạo.',
    footerDescription: 'Nền tảng du lịch thông minh, giúp bạn tạo lịch trình cá nhân hóa nhanh chóng và dễ dàng bằng sức mạnh của AI.',
    copyright: '',
    announcement: { enabled: false, text: '', linkUrl: '', linkLabel: '', tone: 'info' },
    seoTitle: '',
    seoDescription: '',
    updatedAt: new Date(0).toISOString(),
  };
}

const TEXT_LIMITS: Partial<Record<keyof WebsiteSettings, number>> = {
  siteName: 60,
  slogan: 160,
  headerDisplayName: 60,
  chatbotGreeting: 500,
  noDataFallbackMessage: 500,
  contactEmail: 120,
  contactPhone: 40,
  address: 240,
  workingHours: 120,
  heroTitle: 160,
  heroSubtitle: 400,
  footerDescription: 600,
  copyright: 200,
  seoTitle: 80,
  seoDescription: 300,
};

const isHttpUrl = (value: string) => /^https?:\/\/[^\s]+$/i.test(value);
const cleanUrl = (value: unknown): string | undefined => {
  const text = String(value ?? '').trim();
  return text && isHttpUrl(text) ? text.slice(0, 500) : undefined;
};

/** Field-by-field validation; unknown keys are ignored, bad URLs/colors are dropped. */
export function sanitizeWebsiteUpdate(patch: unknown): WebsiteSettingsUpdate {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) return {};
  const p = patch as Record<string, unknown>;
  const out: WebsiteSettingsUpdate = {};
  for (const [key, max] of Object.entries(TEXT_LIMITS) as Array<[keyof WebsiteSettings, number]>) {
    if (typeof p[key] === 'string') (out as Record<string, unknown>)[key] = (p[key] as string).trim().slice(0, max);
  }
  if (typeof p.chatbotEnabled === 'boolean') out.chatbotEnabled = p.chatbotEnabled;
  if (typeof p.pressFeedEnabled === 'boolean') out.pressFeedEnabled = p.pressFeedEnabled;
  if (typeof p.accentColor === 'string' && /^#[0-9a-f]{6}$/i.test(p.accentColor)) out.accentColor = p.accentColor;
  for (const key of ['logoUrl', 'mobileLogoUrl', 'faviconUrl'] as const) {
    if (p[key] === null || p[key] === '') out[key] = null;
    else if (typeof p[key] === 'string' && isHttpUrl(p[key] as string)) out[key] = (p[key] as string).slice(0, 500);
  }
  if (p.socialLinks && typeof p.socialLinks === 'object' && !Array.isArray(p.socialLinks)) {
    const s = p.socialLinks as Record<string, unknown>;
    out.socialLinks = Object.fromEntries(
      (['facebook', 'instagram', 'youtube', 'tiktok', 'zalo'] as const).map((k) => [k, cleanUrl(s[k])]).filter(([, v]) => v),
    ) as WebsiteSocialLinks;
  }
  if (p.announcement && typeof p.announcement === 'object' && !Array.isArray(p.announcement)) {
    const a = p.announcement as Record<string, unknown>;
    out.announcement = {
      ...(typeof a.enabled === 'boolean' ? { enabled: a.enabled } : {}),
      ...(typeof a.text === 'string' ? { text: a.text.trim().slice(0, 200) } : {}),
      ...(typeof a.linkLabel === 'string' ? { linkLabel: a.linkLabel.trim().slice(0, 40) } : {}),
      ...(a.linkUrl === '' ? { linkUrl: '' } : typeof a.linkUrl === 'string' && (isHttpUrl(a.linkUrl) || a.linkUrl.startsWith('/')) ? { linkUrl: a.linkUrl.slice(0, 300) } : {}),
      ...(a.tone === 'info' || a.tone === 'promo' || a.tone === 'warning' ? { tone: a.tone } : {}),
    };
  }
  return out;
}

export function mergeWebsiteSettings(stored: unknown): WebsiteSettings {
  const defaults = defaultWebsiteSettings();
  if (!stored || typeof stored !== 'object' || Array.isArray(stored)) return defaults;
  const record = stored as Record<string, unknown>;
  const social =
    record.socialLinks && typeof record.socialLinks === 'object' && !Array.isArray(record.socialLinks)
      ? (record.socialLinks as WebsiteSocialLinks)
      : {};
  const announcement =
    record.announcement && typeof record.announcement === 'object' && !Array.isArray(record.announcement)
      ? { ...defaults.announcement, ...(record.announcement as Partial<WebsiteAnnouncement>) }
      : defaults.announcement;
  return {
    ...defaults,
    ...record,
    socialLinks: social,
    announcement,
  } as WebsiteSettings;
}
