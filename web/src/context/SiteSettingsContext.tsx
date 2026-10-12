import React, { createContext, useContext, useEffect, useState } from "react";
import instance from "../utils/AxiosCustomize";

/** Public website settings managed from Admin → Thương hiệu & nội dung. */
export interface SiteSettings {
  siteName: string;
  slogan: string;
  logoUrl: string | null;
  mobileLogoUrl: string | null;
  faviconUrl: string | null;
  chatbotEnabled: boolean;
  pressFeedEnabled: boolean;
  chatbotGreeting: string;
  noDataFallbackMessage: string;
  contactEmail: string;
  contactPhone: string;
  address: string;
  workingHours: string;
  socialLinks: { facebook?: string; instagram?: string; youtube?: string; tiktok?: string; zalo?: string };
  heroTitle: string;
  heroSubtitle: string;
  footerDescription: string;
  copyright: string;
  announcement: { enabled: boolean; text: string; linkUrl: string; linkLabel: string; tone: "info" | "promo" | "warning" };
  seoTitle: string;
  seoDescription: string;
}

/** Shown until the server answers (and if it never does) — mirrors the backend defaults. */
export const DEFAULT_SITE_SETTINGS: SiteSettings = {
  siteName: "VivuGo",
  slogan: "Đồng hành cùng mọi hành trình",
  logoUrl: null,
  mobileLogoUrl: null,
  faviconUrl: null,
  chatbotEnabled: true,
  pressFeedEnabled: true,
  chatbotGreeting: "Xin chào! Mình có thể giúp gì cho chuyến đi của bạn?",
  noDataFallbackMessage: "Chưa có dữ liệu cho mục này — vui lòng quay lại sau.",
  contactEmail: "",
  contactPhone: "",
  address: "",
  workingHours: "",
  socialLinks: {},
  heroTitle: "Khám phá điểm đến\nTuyệt vời & Tận hưởng",
  heroSubtitle: "Lên kế hoạch cho chuyến đi mơ ước của bạn tại Đà Nẵng, Huế, Quảng Nam\nvới sự trợ giúp hoàn hảo từ trí tuệ nhân tạo.",
  footerDescription: "Nền tảng du lịch thông minh, giúp bạn tạo lịch trình cá nhân hóa nhanh chóng và dễ dàng bằng sức mạnh của AI.",
  copyright: "",
  announcement: { enabled: false, text: "", linkUrl: "", linkLabel: "", tone: "info" },
  seoTitle: "",
  seoDescription: "",
};

const CACHE_KEY = "vivugo.site-settings";

const SiteSettingsContext = createContext<SiteSettings>(DEFAULT_SITE_SETTINGS);

function readCache(): SiteSettings {
  try {
    const raw = window.localStorage.getItem(CACHE_KEY);
    return raw ? { ...DEFAULT_SITE_SETTINGS, ...JSON.parse(raw) } : DEFAULT_SITE_SETTINGS;
  } catch {
    return DEFAULT_SITE_SETTINGS;
  }
}

export const SiteSettingsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Last known settings render instantly (no logo flash), then refresh from the server.
  const [settings, setSettings] = useState<SiteSettings>(readCache);

  useEffect(() => {
    let alive = true;
    instance
      .get<{ data: Partial<SiteSettings> }>("/settings/website")
      .then((res) => {
        if (!alive) return;
        const next = { ...DEFAULT_SITE_SETTINGS, ...res.data.data };
        setSettings(next);
        try {
          window.localStorage.setItem(CACHE_KEY, JSON.stringify(next));
        } catch {
          /* storage blocked: keep in memory only */
        }
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  // Tab title, description and favicon follow the admin settings.
  useEffect(() => {
    document.title = settings.seoTitle || `${settings.siteName} — ${settings.slogan}`;
    if (settings.seoDescription) {
      let meta = document.querySelector<HTMLMetaElement>('meta[name="description"]');
      if (!meta) {
        meta = document.createElement("meta");
        meta.name = "description";
        document.head.appendChild(meta);
      }
      meta.content = settings.seoDescription;
    }
    if (settings.faviconUrl) {
      let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
      if (!link) {
        link = document.createElement("link");
        link.rel = "icon";
        document.head.appendChild(link);
      }
      link.href = settings.faviconUrl;
    }
  }, [settings]);

  return <SiteSettingsContext.Provider value={settings}>{children}</SiteSettingsContext.Provider>;
};

export const useSiteSettings = () => useContext(SiteSettingsContext);
