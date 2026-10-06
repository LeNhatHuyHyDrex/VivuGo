/**
 * Website settings are admin-editable branding/content state persisted in
 * `system_settings` under one JSON key — same schema-supported store as
 * `ai.control.config` and `weather.provider.config`.
 */
export const WEBSITE_SETTINGS_KEY = 'website.settings';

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
  chatbotGreeting: string;
  noDataFallbackMessage: string;
  contactEmail: string;
  contactPhone: string;
  socialLinks: { facebook?: string; instagram?: string; youtube?: string; tiktok?: string };
  updatedAt: string;
}

export type WebsiteSettingsUpdate = Partial<Omit<WebsiteSettings, 'updatedAt'>>;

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
    chatbotGreeting: 'Xin chào! Mình có thể giúp gì cho chuyến đi của bạn?',
    noDataFallbackMessage: 'Chưa có dữ liệu cho mục này — vui lòng quay lại sau.',
    contactEmail: 'contact@vivugo.vn',
    contactPhone: '',
    socialLinks: {},
    updatedAt: new Date(0).toISOString(),
  };
}

export function mergeWebsiteSettings(stored: unknown): WebsiteSettings {
  const defaults = defaultWebsiteSettings();
  if (!stored || typeof stored !== 'object' || Array.isArray(stored)) return defaults;
  const record = stored as Record<string, unknown>;
  const social =
    record.socialLinks && typeof record.socialLinks === 'object' && !Array.isArray(record.socialLinks)
      ? (record.socialLinks as WebsiteSettings['socialLinks'])
      : {};
  return {
    ...defaults,
    ...record,
    socialLinks: social,
  } as WebsiteSettings;
}
