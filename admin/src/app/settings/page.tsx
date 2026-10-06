'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiClient } from '@/lib/api-client';
import { describeAiControlError } from '../ai-control/describe-error';

type WebsiteSettings = {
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
};

const ENDPOINT = '/settings/website';

export default function SettingsPage() {
  const [settings, setSettings] = useState<WebsiteSettings | null>(null);
  const [draft, setDraft] = useState<WebsiteSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [showPreview, setShowPreview] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await apiClient.get<{ data: WebsiteSettings }>(ENDPOINT);
      setSettings(response.data);
      setDraft(response.data);
    } catch (caught) {
      setError(describeAiControlError(caught, 'Không thể tải cài đặt website.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function patch(update: Partial<WebsiteSettings>) {
    setDraft((current) => (current ? { ...current, ...update } : current));
    setNotice('');
  }

  function patchSocial(key: string, value: string) {
    if (!draft) return;
    patch({ socialLinks: { ...draft.socialLinks, [key]: value || undefined } });
  }

  async function save() {
    if (!draft) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const response = await apiClient.patch<{ data: WebsiteSettings }>(ENDPOINT, draft);
      setSettings(response.data);
      setDraft(response.data);
      setNotice('Đã lưu cài đặt website. Web client sẽ dùng cấu hình mới ở lần tải sau.');
    } catch (caught) {
      setError(describeAiControlError(caught, 'Không thể lưu cài đặt website.'));
    } finally {
      setSaving(false);
    }
  }

  const dirty = JSON.stringify(settings) !== JSON.stringify(draft);

  if (loading && !draft) {
    return <p role="status" className="text-sm text-vivugo-neutral-500">Đang tải cài đặt website…</p>;
  }
  if (!draft) {
    return (
      <div role="alert" className="rounded-xl bg-vivugo-red-50 p-4 text-sm text-vivugo-red-700">
        <p>{error || 'Không thể tải cài đặt website.'}</p>
        <button type="button" className="btn-secondary mt-3 text-sm" onClick={() => void load()}>
          Thử lại
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-semibold tracking-[0.16em] text-vivugo-teal-700">
            SET-01 · WEBSITE SETTINGS
          </p>
          <h1 className="mt-2 text-3xl font-bold text-vivugo-neutral-900">Cài đặt website</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-vivugo-neutral-500">
            Thương hiệu, logo, chatbot và thông tin liên hệ — lưu vào backend, không cần sửa code hay deploy lại.
          </p>
        </div>
        <div className="flex gap-2">
          <button type="button" className="btn-secondary text-sm" onClick={() => setShowPreview(!showPreview)}>
            {showPreview ? 'Ẩn preview' : 'Xem preview'}
          </button>
          <button type="button" className="btn-primary text-sm" disabled={saving || !dirty} onClick={() => void save()}>
            {saving ? 'Đang lưu…' : 'Lưu thay đổi'}
          </button>
        </div>
      </header>

      {error && (
        <div role="alert" className="rounded-xl bg-vivugo-red-50 p-4 text-sm text-vivugo-red-700">
          {error}
        </div>
      )}
      {notice && (
        <p role="status" className="rounded-xl bg-vivugo-mint-50 p-4 text-sm text-vivugo-mint-700">
          {notice}
        </p>
      )}

      {showPreview && (
        <section className="card p-5" aria-label="Preview header">
          <h2 className="mb-4 font-semibold text-vivugo-neutral-900">Preview header</h2>
          <div
            className="flex items-center justify-between rounded-xl border p-4"
            style={{ background: '#fff', borderColor: draft.accentColor + '33' }}
          >
            <div className="flex items-center gap-3">
              {draft.logoUrl ? (
                <img src={draft.logoUrl} alt="Logo" className="h-9 w-auto" />
              ) : (
                <span className="text-lg font-bold" style={{ color: draft.accentColor }}>
                  {draft.headerDisplayName || draft.siteName}
                </span>
              )}
              <span className="text-xs text-neutral-500">{draft.slogan}</span>
            </div>
            <span className="rounded-full px-3 py-1 text-xs font-semibold text-white" style={{ background: draft.accentColor }}>
              {draft.chatbotEnabled ? 'Chatbot: bật' : 'Chatbot: tắt'}
            </span>
          </div>
        </section>
      )}

      <div className="grid gap-6 xl:grid-cols-2">
        <section className="card p-5">
          <h2 className="font-semibold text-vivugo-neutral-900">Thương hiệu</h2>
          <div className="mt-4 space-y-4">
            <label className="block text-sm font-medium text-vivugo-neutral-700">
              Tên website
              <input className="input-field mt-2" value={draft.siteName} onChange={(e) => patch({ siteName: e.target.value })} />
            </label>
            <label className="block text-sm font-medium text-vivugo-neutral-700">
              Tên hiển thị trên header
              <input
                className="input-field mt-2"
                value={draft.headerDisplayName}
                onChange={(e) => patch({ headerDisplayName: e.target.value })}
              />
            </label>
            <label className="block text-sm font-medium text-vivugo-neutral-700">
              Slogan
              <input className="input-field mt-2" value={draft.slogan} onChange={(e) => patch({ slogan: e.target.value })} />
            </label>
            <label className="block text-sm font-medium text-vivugo-neutral-700">
              Màu accent thương hiệu
              <div className="mt-2 flex items-center gap-3">
                <input
                  type="color"
                  className="h-10 w-14 cursor-pointer rounded border border-vivugo-neutral-200"
                  value={draft.accentColor}
                  onChange={(e) => patch({ accentColor: e.target.value })}
                />
                <input className="input-field flex-1 font-mono text-xs" value={draft.accentColor} onChange={(e) => patch({ accentColor: e.target.value })} />
              </div>
            </label>
          </div>

          <h3 className="mt-6 font-semibold text-vivugo-neutral-900">Logo &amp; favicon</h3>
          <p className="mt-1 text-xs text-vivugo-neutral-500">
            Dán URL ảnh từ thư viện Media (Cloudinary). Ảnh thay đổi qua media backend, không cần sửa code.
          </p>
          <div className="mt-3 space-y-4">
            {[
              { key: 'logo', label: 'Logo chính', url: draft.logoUrl },
              { key: 'mobileLogo', label: 'Logo mobile', url: draft.mobileLogoUrl },
              { key: 'favicon', label: 'Favicon', url: draft.faviconUrl },
            ].map((item) => (
              <label key={item.key} className="block text-sm font-medium text-vivugo-neutral-700">
                {item.label}
                <div className="mt-2 flex items-center gap-3">
                  <input
                    className="input-field flex-1 font-mono text-xs"
                    placeholder="https://res.cloudinary.com/…"
                    value={item.url ?? ''}
                    onChange={(e) => patch({ [`${item.key}Url`]: e.target.value || null } as Partial<WebsiteSettings>)}
                  />
                  {item.url && (
                    <img src={item.url} alt={`${item.label} preview`} className="h-10 w-10 rounded border border-vivugo-neutral-200 object-contain" />
                  )}
                </div>
              </label>
            ))}
          </div>
        </section>

        <section className="card p-5">
          <h2 className="font-semibold text-vivugo-neutral-900">Chatbot</h2>
          <div className="mt-4 space-y-4">
            <label className="flex items-center gap-2 text-sm text-vivugo-neutral-700">
              <input
                type="checkbox"
                checked={draft.chatbotEnabled}
                onChange={(e) => patch({ chatbotEnabled: e.target.checked })}
              />
              Bật chatbot trên web client
            </label>
            <label className="block text-sm font-medium text-vivugo-neutral-700">
              Lời chào của chatbot
              <textarea
                rows={2}
                className="input-field mt-2 resize-none"
                value={draft.chatbotGreeting}
                onChange={(e) => patch({ chatbotGreeting: e.target.value })}
              />
            </label>
            <label className="block text-sm font-medium text-vivugo-neutral-700">
              Thông báo khi không có dữ liệu
              <textarea
                rows={2}
                className="input-field mt-2 resize-none"
                value={draft.noDataFallbackMessage}
                onChange={(e) => patch({ noDataFallbackMessage: e.target.value })}
              />
            </label>
          </div>

          <h3 className="mt-6 font-semibold text-vivugo-neutral-900">Liên hệ &amp; mạng xã hội</h3>
          <div className="mt-4 space-y-4">
            <label className="block text-sm font-medium text-vivugo-neutral-700">
              Email liên hệ
              <input className="input-field mt-2" type="email" value={draft.contactEmail} onChange={(e) => patch({ contactEmail: e.target.value })} />
            </label>
            <label className="block text-sm font-medium text-vivugo-neutral-700">
              Điện thoại
              <input className="input-field mt-2" value={draft.contactPhone} onChange={(e) => patch({ contactPhone: e.target.value })} />
            </label>
            {(['facebook', 'instagram', 'youtube', 'tiktok'] as const).map((key) => (
              <label key={key} className="block text-sm font-medium text-vivugo-neutral-700">
                {key.charAt(0).toUpperCase() + key.slice(1)}
                <input
                  className="input-field mt-2 font-mono text-xs"
                  placeholder={`https://${key}.com/vivugo`}
                  value={draft.socialLinks[key] ?? ''}
                  onChange={(e) => patchSocial(key, e.target.value)}
                />
              </label>
            ))}
          </div>
        </section>
      </div>

      {settings?.updatedAt && settings.updatedAt !== new Date(0).toISOString() && (
        <p className="text-xs text-vivugo-neutral-400">
          Cập nhật lần cuối: {new Date(settings.updatedAt).toLocaleString('vi-VN')}
        </p>
      )}
    </div>
  );
}
