'use client';

/**
 * Thương hiệu & nội dung — everything the public web shows about the brand:
 * logos, contacts, social links, homepage/footer copy, announcement bar, SEO and chat widget.
 * Saved to `PATCH /v1/settings/website`; images go through `POST /v1/settings/website/assets/:kind`.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowSquareOut,
  ChatCircleDots,
  FloppyDisk,
  Globe,
  ImageSquare,
  Megaphone,
  PaintBrush,
  Phone,
  Trash,
  UploadSimple,
  TextAa,
} from '@phosphor-icons/react';
import { ApiError, apiClient, isAuthRequiredError } from '@/lib/api-client';
import { Panel, Skeleton, Toggle } from '@/components/ui/admin-ui';
import { WEB_URL } from '@/lib/nav';

type Announcement = { enabled: boolean; text: string; linkUrl: string; linkLabel: string; tone: 'info' | 'promo' | 'warning' };
type Settings = {
  siteName: string;
  slogan: string;
  headerDisplayName: string;
  logoUrl: string | null;
  mobileLogoUrl: string | null;
  faviconUrl: string | null;
  accentColor: string;
  chatbotEnabled: boolean;
  pressFeedEnabled?: boolean;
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
  announcement: Announcement;
  seoTitle: string;
  seoDescription: string;
  updatedAt: string;
};

type Section = 'brand' | 'contact' | 'content' | 'seo' | 'chat';
const SECTIONS: Array<{ id: Section; label: string; icon: typeof Globe }> = [
  { id: 'brand', label: 'Thương hiệu', icon: PaintBrush },
  { id: 'contact', label: 'Liên hệ & mạng xã hội', icon: Phone },
  { id: 'content', label: 'Nội dung trang', icon: TextAa },
  { id: 'seo', label: 'SEO', icon: Globe },
  { id: 'chat', label: 'Khung chat AI', icon: ChatCircleDots },
];

function describe(caught: unknown, fallback: string) {
  if (caught instanceof ApiError) {
    if (caught.status === 401) return 'Phiên đăng nhập đã hết hạn.';
    if (isAuthRequiredError(caught)) return 'Tài khoản chưa có quyền quản lý cài đặt website.';
    return caught.message || fallback;
  }
  return fallback;
}

function Field({ label, hint, children, full }: { label: string; hint?: string; children: React.ReactNode; full?: boolean }) {
  return (
    <label className={`block ${full ? 'md:col-span-2' : ''}`}>
      <span className="field-label">{label}</span>
      {children}
      {hint && <span className="field-hint block">{hint}</span>}
    </label>
  );
}

function ImageSlot({ title, hint, url, kind, onUploaded, onClear, square }: { title: string; hint: string; url: string | null; kind: string; onUploaded: (s: Settings) => void; onClear: () => void; square?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const upload = async (file: File) => {
    setBusy(true);
    setError('');
    try {
      const form = new FormData();
      form.set('file', file);
      const res = await apiClient.post<{ data: Settings }>(`/settings/website/assets/${kind}`, form);
      onUploaded(res.data);
    } catch (caught) {
      setError(describe(caught, 'Tải ảnh thất bại.'));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="rounded-2xl border border-vivugo-neutral-200 p-4">
      <p className="text-sm font-bold text-vivugo-neutral-800">{title}</p>
      <p className="mb-3 text-xs text-vivugo-neutral-500">{hint}</p>
      <div className={`flex items-center justify-center overflow-hidden rounded-xl border border-dashed border-vivugo-neutral-300 bg-[repeating-conic-gradient(#f1f5f9_0_25%,#fff_0_50%)] bg-[length:16px_16px] ${square ? 'h-24' : 'h-28'}`}>
        {url ? <img src={url} alt={title} className={`${square ? 'h-12 w-12' : 'max-h-20 max-w-[85%]'} object-contain`} /> : <ImageSquare size={30} className="text-vivugo-neutral-300" />}
      </div>
      <input ref={input} type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml,image/x-icon" hidden onChange={(e) => e.target.files?.[0] && void upload(e.target.files[0])} />
      <div className="mt-3 flex gap-2">
        <button type="button" className="btn-secondary flex-1 text-xs" disabled={busy} onClick={() => input.current?.click()}>
          <UploadSimple size={14} /> {busy ? 'Đang tải…' : url ? 'Thay ảnh' : 'Tải ảnh lên'}
        </button>
        {url && <button type="button" className="btn-icon danger" aria-label={`Xóa ${title}`} onClick={onClear}><Trash size={14} /></button>}
      </div>
      {error && <p className="mt-2 text-xs font-semibold text-vivugo-red-600">{error}</p>}
    </div>
  );
}

export default function WebsiteSettingsPage() {
  const [saved, setSaved] = useState<Settings | null>(null);
  const [draft, setDraft] = useState<Settings | null>(null);
  const [section, setSection] = useState<Section>('brand');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(() => {
    setError('');
    apiClient
      .get<{ data: Settings }>('/settings/website')
      .then((res) => {
        setSaved(res.data);
        setDraft(res.data);
      })
      .catch((caught) => setError(describe(caught, 'Không tải được cài đặt.')));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(''), 3000);
    return () => clearTimeout(t);
  }, [notice]);

  if (!draft || !saved) {
    return error ? (
      <div className="space-y-4">
        <div className="alert alert-error" role="alert">{error}</div>
        <button type="button" className="btn-secondary" onClick={load}>Thử lại</button>
      </div>
    ) : (
      <Skeleton className="h-96" />
    );
  }

  const set = <K extends keyof Settings>(key: K, value: Settings[K]) => setDraft((d) => (d ? { ...d, [key]: value } : d));
  const setAnn = (patch: Partial<Announcement>) => setDraft((d) => (d ? { ...d, announcement: { ...d.announcement, ...patch } } : d));
  const setSocial = (key: keyof Settings['socialLinks'], value: string) => setDraft((d) => (d ? { ...d, socialLinks: { ...d.socialLinks, [key]: value } } : d));
  const dirty = JSON.stringify({ ...draft, updatedAt: '' }) !== JSON.stringify({ ...saved, updatedAt: '' });

  const save = async () => {
    setSaving(true);
    setError('');
    try {
      const { updatedAt: _u, logoUrl: _l, mobileLogoUrl: _m, faviconUrl: _f, ...body } = draft;
      const res = await apiClient.patch<{ data: Settings }>('/settings/website', body);
      setSaved(res.data);
      setDraft(res.data);
      setNotice('Đã lưu. Web cập nhật ở lần tải trang tiếp theo của người dùng.');
    } catch (caught) {
      setError(describe(caught, 'Không lưu được.'));
    } finally {
      setSaving(false);
    }
  };

  const applyServer = (next: Settings) => {
    setSaved(next);
    setDraft((d) => (d ? { ...d, logoUrl: next.logoUrl, mobileLogoUrl: next.mobileLogoUrl, faviconUrl: next.faviconUrl, updatedAt: next.updatedAt } : next));
    setNotice('Đã cập nhật ảnh.');
  };

  const clearImage = async (key: 'logoUrl' | 'mobileLogoUrl' | 'faviconUrl') => {
    try {
      const res = await apiClient.patch<{ data: Settings }>('/settings/website', { [key]: null });
      applyServer(res.data);
    } catch (caught) {
      setError(describe(caught, 'Không xóa được ảnh.'));
    }
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="page-title">Thương hiệu & nội dung</h1>
          <p className="page-subtitle">Logo, thông tin liên hệ và nội dung hiển thị trên website — lưu là áp dụng ngay.</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <a href={WEB_URL} target="_blank" rel="noreferrer" className="btn-secondary"><ArrowSquareOut size={16} /> Xem website</a>
          <button type="button" className="btn-primary" disabled={!dirty || saving} onClick={() => void save()}>
            <FloppyDisk size={16} /> {saving ? 'Đang lưu…' : dirty ? 'Lưu thay đổi' : 'Đã lưu'}
          </button>
        </div>
      </header>

      {notice && <div className="alert alert-ok">{notice}</div>}
      {error && <div className="alert alert-error">{error}</div>}

      <div className="grid gap-6 xl:grid-cols-[200px_minmax(0,1fr)] 2xl:grid-cols-[220px_minmax(0,1fr)_320px]">
        <nav className="card h-fit p-2" aria-label="Nhóm cài đặt">
          {SECTIONS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setSection(id)}
              className={`flex w-full items-center gap-3 rounded-xl px-4 py-3 text-left text-sm font-semibold transition ${section === id ? 'bg-vivugo-purple-50 text-vivugo-purple-700' : 'text-vivugo-neutral-600 hover:bg-vivugo-neutral-50'}`}
            >
              <Icon size={18} weight={section === id ? 'fill' : 'regular'} /> {label}
            </button>
          ))}
        </nav>

        <div className="space-y-6">
          {section === 'brand' && (
            <>
              <Panel title="Nhận diện" subtitle="Tên và câu khẩu hiệu hiển thị trên web, tab trình duyệt và chân trang.">
                <div className="grid gap-4 md:grid-cols-2">
                  <Field label="Tên website"><input className="input-field" value={draft.siteName} onChange={(e) => set('siteName', e.target.value)} /></Field>
                  <Field label="Tên hiển thị trên thanh menu"><input className="input-field" value={draft.headerDisplayName} onChange={(e) => set('headerDisplayName', e.target.value)} /></Field>
                  <Field label="Khẩu hiệu" full><input className="input-field" value={draft.slogan} onChange={(e) => set('slogan', e.target.value)} /></Field>
                  <Field label="Màu nhấn" hint="Dùng cho các điểm nhấn thương hiệu.">
                    <div className="flex items-center gap-3">
                      <input type="color" className="h-11 w-14 cursor-pointer rounded-xl border border-vivugo-neutral-200" value={draft.accentColor} onChange={(e) => set('accentColor', e.target.value)} />
                      <input className="input-field font-mono" value={draft.accentColor} onChange={(e) => set('accentColor', e.target.value)} />
                    </div>
                  </Field>
                </div>
              </Panel>
              <Panel title="Logo & biểu tượng" subtitle="PNG/SVG nền trong suốt cho kết quả đẹp nhất · tối đa 2 MB.">
                <div className="grid gap-4 md:grid-cols-3">
                  <ImageSlot title="Logo chính" hint="Thanh menu và chân trang" url={draft.logoUrl} kind="logo" onUploaded={applyServer} onClear={() => void clearImage('logoUrl')} />
                  <ImageSlot title="Logo di động" hint="Màn hình nhỏ (không bắt buộc)" url={draft.mobileLogoUrl} kind="mobileLogo" onUploaded={applyServer} onClear={() => void clearImage('mobileLogoUrl')} />
                  <ImageSlot title="Favicon" hint="Biểu tượng trên tab, 64×64" url={draft.faviconUrl} kind="favicon" square onUploaded={applyServer} onClear={() => void clearImage('faviconUrl')} />
                </div>
              </Panel>
            </>
          )}

          {section === 'contact' && (
            <>
              <Panel title="Thông tin liên hệ" subtitle="Hiển thị ở chân trang. Để trống mục nào thì mục đó được ẩn.">
                <div className="grid gap-4 md:grid-cols-2">
                  <Field label="Email"><input className="input-field" type="email" value={draft.contactEmail} onChange={(e) => set('contactEmail', e.target.value)} /></Field>
                  <Field label="Hotline"><input className="input-field" value={draft.contactPhone} onChange={(e) => set('contactPhone', e.target.value)} placeholder="0236 xxx xxxx" /></Field>
                  <Field label="Địa chỉ" full><input className="input-field" value={draft.address} onChange={(e) => set('address', e.target.value)} /></Field>
                  <Field label="Giờ làm việc" full><input className="input-field" value={draft.workingHours} onChange={(e) => set('workingHours', e.target.value)} placeholder="8:00 – 18:00, Thứ 2 – Thứ 7" /></Field>
                </div>
              </Panel>
              <Panel title="Mạng xã hội" subtitle="Dán đường dẫn đầy đủ (https://…). Biểu tượng chỉ hiện khi có link.">
                <div className="grid gap-4 md:grid-cols-2">
                  {(['facebook', 'instagram', 'youtube', 'tiktok', 'zalo'] as const).map((k) => (
                    <Field key={k} label={k[0].toUpperCase() + k.slice(1)}>
                      <input className="input-field" value={draft.socialLinks[k] ?? ''} onChange={(e) => setSocial(k, e.target.value)} placeholder="https://" />
                    </Field>
                  ))}
                </div>
              </Panel>
            </>
          )}

          {section === 'content' && (
            <>
              <Panel title="Trang chủ" subtitle="Tiêu đề lớn và mô tả ở phần đầu trang chủ. Xuống dòng sẽ được giữ nguyên.">
                <div className="grid gap-4">
                  <Field label="Tiêu đề lớn"><textarea className="input-field min-h-[80px]" value={draft.heroTitle} onChange={(e) => set('heroTitle', e.target.value)} /></Field>
                  <Field label="Mô tả"><textarea className="input-field min-h-[90px]" value={draft.heroSubtitle} onChange={(e) => set('heroSubtitle', e.target.value)} /></Field>
                </div>
              </Panel>
              <Panel title="Chân trang" subtitle="Giới thiệu ngắn và dòng bản quyền.">
                <div className="grid gap-4">
                  <Field label="Giới thiệu"><textarea className="input-field min-h-[90px]" value={draft.footerDescription} onChange={(e) => set('footerDescription', e.target.value)} /></Field>
                  <Field label="Dòng bản quyền" hint="Để trống để tự tạo “© năm hiện tại + tên website”."><input className="input-field" value={draft.copyright} onChange={(e) => set('copyright', e.target.value)} /></Field>
                </div>
              </Panel>
              <Panel
                title="Thanh thông báo"
                subtitle="Hiện một thông báo nổi ở cuối mọi trang (khuyến mãi, bảo trì, sự kiện)."
                icon={<Megaphone size={20} weight="duotone" />}
                actions={<Toggle checked={draft.announcement.enabled} onChange={(v) => setAnn({ enabled: v })} label="Bật thanh thông báo" />}
              >
                <div className="grid gap-4 md:grid-cols-2">
                  <Field label="Nội dung" full><input className="input-field" maxLength={200} value={draft.announcement.text} onChange={(e) => setAnn({ text: e.target.value })} placeholder="Ưu đãi 10% cho đặt phòng đối tác tuần này!" /></Field>
                  <Field label="Đường dẫn" hint="Đường dẫn trong web (/stays) hoặc https://…"><input className="input-field" value={draft.announcement.linkUrl} onChange={(e) => setAnn({ linkUrl: e.target.value })} /></Field>
                  <Field label="Chữ trên nút"><input className="input-field" maxLength={40} value={draft.announcement.linkLabel} onChange={(e) => setAnn({ linkLabel: e.target.value })} placeholder="Xem ngay" /></Field>
                  <Field label="Kiểu">
                    <div className="seg">
                      {([['info', 'Thông tin'], ['promo', 'Khuyến mãi'], ['warning', 'Cảnh báo']] as const).map(([id, label]) => (
                        <button key={id} type="button" className="seg-item" aria-pressed={draft.announcement.tone === id} onClick={() => setAnn({ tone: id })}>{label}</button>
                      ))}
                    </div>
                  </Field>
                </div>
              </Panel>
            </>
          )}

          {section === 'seo' && (
            <Panel title="Tối ưu tìm kiếm (SEO)" subtitle="Tiêu đề tab trình duyệt và mô tả khi chia sẻ / hiển thị trên Google.">
              <div className="grid gap-4">
                <Field label={`Tiêu đề trang (${draft.seoTitle.length}/80)`} hint="Để trống để dùng “Tên website — Khẩu hiệu”."><input className="input-field" maxLength={80} value={draft.seoTitle} onChange={(e) => set('seoTitle', e.target.value)} /></Field>
                <Field label={`Mô tả (${draft.seoDescription.length}/300)`}><textarea className="input-field min-h-[100px]" maxLength={300} value={draft.seoDescription} onChange={(e) => set('seoDescription', e.target.value)} /></Field>
              </div>
              <div className="mt-5 rounded-2xl border border-vivugo-neutral-200 p-4">
                <p className="label mb-2">Xem trước trên Google</p>
                <p className="text-xs text-vivugo-mint-700">{WEB_URL.replace(/^https?:\/\//, '')}</p>
                <p className="text-lg font-semibold text-[#1a0dab] dark:text-[#8ab4f8]">{draft.seoTitle || `${draft.siteName} — ${draft.slogan}`}</p>
                <p className="text-sm text-vivugo-neutral-600">{draft.seoDescription || draft.footerDescription}</p>
              </div>
            </Panel>
          )}

          {section === 'chat' && (
            <Panel
              title="Khung chat AI trên web"
              subtitle="Ẩn/hiện nút chat. Mô hình, prompt và giới hạn của trợ lý nằm ở Trung tâm AI."
              icon={<ChatCircleDots size={20} weight="duotone" />}
              actions={<Toggle checked={draft.chatbotEnabled} onChange={(v) => set('chatbotEnabled', v)} label="Hiện nút chat AI" />}
            >
              <div className="grid gap-4">
                <div className="flex items-center justify-between gap-4 rounded-2xl border border-vivugo-neutral-200 bg-vivugo-neutral-50 px-4 py-3">
                  <div>
                    <p className="text-sm font-bold text-vivugo-neutral-800">Hiện tab “Tin báo chí”</p>
                    <p className="text-xs text-vivugo-neutral-500">Hiển thị tin tổng hợp từ báo ngoài ở trang Tin tức.</p>
                  </div>
                  <Toggle checked={draft.pressFeedEnabled !== false} onChange={(v) => set('pressFeedEnabled', v)} label="Hiện tab “Tin báo chí” (tin tổng hợp từ báo ngoài) ở trang Tin tức" />
                </div>
                <Field label="Lời chào khi mở chat"><textarea className="input-field min-h-[80px]" value={draft.chatbotGreeting} onChange={(e) => set('chatbotGreeting', e.target.value)} /></Field>
                <Field label="Câu trả lời khi thiếu dữ liệu"><textarea className="input-field min-h-[80px]" value={draft.noDataFallbackMessage} onChange={(e) => set('noDataFallbackMessage', e.target.value)} /></Field>
              </div>
            </Panel>
          )}
        </div>

        <aside className="space-y-4 2xl:sticky 2xl:top-24 2xl:h-fit">
          <p className="label">Xem trước</p>
          <div className="overflow-hidden rounded-3xl border border-vivugo-neutral-200 bg-white shadow-soft">
            <div className="flex items-center justify-between border-b border-vivugo-neutral-100 px-4 py-3">
              {draft.logoUrl ? <img src={draft.logoUrl} alt="" className="h-7 max-w-[110px] object-contain" /> : <span className="text-sm font-black text-vivugo-neutral-900">{draft.headerDisplayName || draft.siteName}</span>}
              <span className="text-[0.625rem] font-bold text-vivugo-neutral-400">Trang chủ · Khám phá · Lưu trú</span>
            </div>
            <div className="bg-gradient-to-br from-sky-50 to-teal-50 px-5 py-6 text-center dark:from-[#0f2e33] dark:to-[#0b2626]">
              <p className="whitespace-pre-line text-lg font-black leading-tight text-vivugo-neutral-900">{draft.heroTitle}</p>
              <p className="mt-2 whitespace-pre-line text-xs text-vivugo-neutral-600">{draft.heroSubtitle}</p>
            </div>
            <div className="space-y-1.5 bg-vivugo-neutral-50 px-5 py-4 text-xs text-vivugo-neutral-600">
              <p className="line-clamp-2">{draft.footerDescription}</p>
              {draft.contactPhone && <p>☎ {draft.contactPhone}</p>}
              {draft.contactEmail && <p>✉ {draft.contactEmail}</p>}
              {draft.address && <p>📍 {draft.address}</p>}
              <p className="pt-1 text-[0.625rem] text-vivugo-neutral-400">{draft.copyright || `© ${new Date().getFullYear()} ${draft.siteName}. Bảo lưu mọi quyền.`}</p>
            </div>
          </div>
          {draft.announcement.enabled && draft.announcement.text && (
            <div className={`flex items-center gap-2 rounded-full px-4 py-2.5 text-xs font-semibold text-white ${draft.announcement.tone === 'promo' ? 'bg-teal-700' : draft.announcement.tone === 'warning' ? 'bg-amber-800' : 'bg-slate-900'}`}>
              <Megaphone size={14} weight="fill" /> <span className="flex-1 truncate">{draft.announcement.text}</span>
              {draft.announcement.linkUrl && <span className="rounded-full bg-[#33d7d1] px-2.5 py-1 font-extrabold text-[#04201f]">{draft.announcement.linkLabel || 'Xem ngay'}</span>}
            </div>
          )}
          <p className="text-xs text-vivugo-neutral-400">Cập nhật lần cuối: {new Date(saved.updatedAt).getTime() > 0 ? new Date(saved.updatedAt).toLocaleString('vi-VN') : 'chưa từng lưu'}</p>
        </aside>
      </div>
    </div>
  );
}
