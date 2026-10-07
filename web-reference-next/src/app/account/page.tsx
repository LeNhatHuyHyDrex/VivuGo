'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { ApiError, apiClient, isAuthRequiredError } from '@/lib/api-client';

type Profile = {
  id: string;
  email: string | null;
  phone: string | null;
  displayName: string | null;
  avatarUrl: string | null;
  locale: string;
  timezone: string;
  primaryRole: string;
  status: string;
  createdAt: string;
  updatedAt: string;
};

type Preferences = {
  travelStyles: string[];
  budgetLevel: string | null;
  dietary: string[];
  preferredTransport: string[];
  notifyEmail: boolean;
  notifyPush: boolean;
  updatedAt: string | null;
};

const BUDGET_LEVELS = [
  { value: '', label: 'Chưa chọn' },
  { value: 'LOW', label: 'Tiết kiệm' },
  { value: 'MEDIUM', label: 'Cân bằng' },
  { value: 'HIGH', label: 'Thoải mái' },
  { value: 'LUXURY', label: 'Cao cấp' },
];

const LOCALES = [
  { value: 'vi-VN', label: 'Tiếng Việt (vi-VN)' },
  { value: 'en-US', label: 'English (en-US)' },
];

function toList(text: string): string[] {
  return text
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

/**
 * Account & settings (API_CONTRACT §2.1).
 *
 * Reads and writes only ever target the signed-in account — the backend derives the user from the
 * bearer token, so no id is sent from here.
 */
export default function AccountPage() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [authRequired, setAuthRequired] = useState(false);

  const [displayName, setDisplayName] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [locale, setLocale] = useState('vi-VN');
  const [timezone, setTimezone] = useState('Asia/Ho_Chi_Minh');
  const [profileNotice, setProfileNotice] = useState('');
  const [profileError, setProfileError] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  const [travelStyles, setTravelStyles] = useState('');
  const [budgetLevel, setBudgetLevel] = useState('');
  const [dietary, setDietary] = useState('');
  const [preferredTransport, setPreferredTransport] = useState('');
  const [notifyEmail, setNotifyEmail] = useState(true);
  const [notifyPush, setNotifyPush] = useState(true);
  const [prefsNotice, setPrefsNotice] = useState('');
  const [prefsError, setPrefsError] = useState('');
  const [savingPrefs, setSavingPrefs] = useState(false);

  const applyPreferences = useCallback((preferences: Preferences) => {
    setTravelStyles(preferences.travelStyles.join(', '));
    setBudgetLevel(preferences.budgetLevel ?? '');
    setDietary(preferences.dietary.join(', '));
    setPreferredTransport(preferences.preferredTransport.join(', '));
    setNotifyEmail(preferences.notifyEmail);
    setNotifyPush(preferences.notifyPush);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [profileResponse, preferencesResponse] = await Promise.all([
        apiClient.get<{ data: Profile }>('/me'),
        apiClient.get<{ data: Preferences }>('/me/preferences'),
      ]);
      const loaded = profileResponse.data;
      setProfile(loaded);
      setDisplayName(loaded.displayName ?? '');
      setAvatarUrl(loaded.avatarUrl ?? '');
      setLocale(loaded.locale);
      setTimezone(loaded.timezone);
      applyPreferences(preferencesResponse.data);
      setAuthRequired(false);
    } catch (caught) {
      setAuthRequired(isAuthRequiredError(caught));
      setError(
        isAuthRequiredError(caught)
          ? 'Hãy đăng nhập để xem hồ sơ của bạn.'
          : 'Không thể tải hồ sơ từ backend local.'
      );
    } finally {
      setLoading(false);
    }
  }, [applyPreferences]);

  useEffect(() => {
    void load();
  }, [load]);

  async function saveProfile() {
    setSavingProfile(true);
    setProfileNotice('');
    setProfileError('');
    try {
      const response = await apiClient.patch<{ data: Profile }>('/me', {
        display_name: displayName.trim(),
        avatar_url: avatarUrl.trim(),
        locale,
        timezone: timezone.trim(),
      });
      setProfile(response.data);
      setDisplayName(response.data.displayName ?? '');
      setAvatarUrl(response.data.avatarUrl ?? '');
      setProfileNotice('Đã lưu hồ sơ.');
    } catch (caught) {
      if (isAuthRequiredError(caught)) {
        setAuthRequired(true);
        setProfileError('Hãy đăng nhập để cập nhật hồ sơ.');
      } else {
        setProfileError(caught instanceof ApiError ? caught.message : 'Không thể lưu hồ sơ.');
      }
    } finally {
      setSavingProfile(false);
    }
  }

  async function savePreferences() {
    setSavingPrefs(true);
    setPrefsNotice('');
    setPrefsError('');
    try {
      const response = await apiClient.patch<{ data: Preferences }>('/me/preferences', {
        travel_styles: toList(travelStyles),
        budget_level: budgetLevel || null,
        dietary: toList(dietary),
        preferred_transport: toList(preferredTransport),
        notify_email: notifyEmail,
        notify_push: notifyPush,
      });
      applyPreferences(response.data);
      setPrefsNotice('Đã lưu tùy chọn.');
    } catch (caught) {
      if (isAuthRequiredError(caught)) {
        setAuthRequired(true);
        setPrefsError('Hãy đăng nhập để cập nhật tùy chọn.');
      } else {
        setPrefsError(caught instanceof ApiError ? caught.message : 'Không thể lưu tùy chọn.');
      }
    } finally {
      setSavingPrefs(false);
    }
  }

  if (loading) {
    return (
      <main className="section-container max-w-3xl py-10">
        <p className="text-sm text-vivugo-neutral-500" role="status">
          Đang tải hồ sơ…
        </p>
      </main>
    );
  }

  if (error || !profile) {
    return (
      <main className="section-container max-w-3xl py-10">
        <div role="alert" className="rounded-xl bg-vivugo-red-50 p-4 text-sm text-vivugo-red-700">
          <p>{error || 'Không tìm thấy hồ sơ.'}</p>
          <div className="mt-3 flex flex-wrap gap-3">
            <button type="button" className="btn-secondary px-4 py-2 text-sm" onClick={load}>
              Thử lại
            </button>
            {authRequired && (
              <Link href="/auth/login" className="btn-primary px-4 py-2 text-sm">
                Đăng nhập
              </Link>
            )}
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="section-container max-w-3xl py-10">
      <header>
        <p className="text-sm font-semibold uppercase tracking-[0.15em] text-vivugo-teal-700">
          TÀI KHOẢN
        </p>
        <h1 className="mt-2 text-3xl font-bold text-vivugo-neutral-900">Hồ sơ &amp; tùy chọn</h1>
        <p className="mt-2 text-vivugo-neutral-500">
          {profile.email ?? 'Chưa có email'} · vai trò {profile.primaryRole}
        </p>
      </header>

      <section className="card mt-8 p-6" aria-labelledby="profile-title">
        <h2 id="profile-title" className="text-xl font-semibold text-vivugo-neutral-900">
          Thông tin cá nhân
        </h2>

        <div className="mt-5">
          <label htmlFor="display-name" className="block text-sm font-semibold text-vivugo-neutral-700">
            Tên hiển thị
          </label>
          <input
            id="display-name"
            type="text"
            value={displayName}
            maxLength={80}
            disabled={savingProfile}
            onChange={(event) => setDisplayName(event.target.value)}
            className="input-field mt-2"
            placeholder="Tên bạn muốn hiển thị"
          />
        </div>

        <div className="mt-5">
          <label htmlFor="avatar-url" className="block text-sm font-semibold text-vivugo-neutral-700">
            Ảnh đại diện (URL)
          </label>
          <input
            id="avatar-url"
            type="url"
            value={avatarUrl}
            disabled={savingProfile}
            onChange={(event) => setAvatarUrl(event.target.value)}
            className="input-field mt-2"
            placeholder="https://…"
          />
          <p className="mt-1 text-xs text-vivugo-neutral-500">
            Chỉ chấp nhận liên kết http(s). Để trống nếu không dùng ảnh.
          </p>
        </div>

        <div className="mt-5 grid gap-5 sm:grid-cols-2">
          <div>
            <label htmlFor="locale" className="block text-sm font-semibold text-vivugo-neutral-700">
              Ngôn ngữ
            </label>
            <select
              id="locale"
              value={locale}
              disabled={savingProfile}
              onChange={(event) => setLocale(event.target.value)}
              className="input-field mt-2"
            >
              {LOCALES.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="timezone" className="block text-sm font-semibold text-vivugo-neutral-700">
              Múi giờ
            </label>
            <input
              id="timezone"
              type="text"
              value={timezone}
              disabled={savingProfile}
              onChange={(event) => setTimezone(event.target.value)}
              className="input-field mt-2"
              placeholder="Asia/Ho_Chi_Minh"
            />
          </div>
        </div>

        {profileNotice && (
          <p role="status" className="mt-4 rounded-lg bg-vivugo-mint-50 p-3 text-sm text-vivugo-mint-700">
            {profileNotice}
          </p>
        )}
        {profileError && (
          <p role="alert" className="mt-4 rounded-lg bg-vivugo-red-50 p-3 text-sm text-vivugo-red-700">
            {profileError}
          </p>
        )}

        <div className="mt-5 flex justify-end">
          <button type="button" className="btn-primary" disabled={savingProfile} onClick={saveProfile}>
            {savingProfile ? 'Đang lưu…' : 'Lưu hồ sơ'}
          </button>
        </div>
      </section>

      <section className="card mt-6 p-6" aria-labelledby="preferences-title">
        <h2 id="preferences-title" className="text-xl font-semibold text-vivugo-neutral-900">
          Tùy chọn du lịch
        </h2>
        <p className="mt-1 text-sm text-vivugo-neutral-500">
          Dùng để cá nhân hóa gợi ý. Phân tách nhiều giá trị bằng dấu phẩy.
        </p>

        <div className="mt-5">
          <label htmlFor="travel-styles" className="block text-sm font-semibold text-vivugo-neutral-700">
            Phong cách du lịch
          </label>
          <input
            id="travel-styles"
            type="text"
            value={travelStyles}
            disabled={savingPrefs}
            onChange={(event) => setTravelStyles(event.target.value)}
            className="input-field mt-2"
            placeholder="biển, núi, văn hóa"
          />
        </div>

        <div className="mt-5">
          <label htmlFor="budget-level" className="block text-sm font-semibold text-vivugo-neutral-700">
            Mức ngân sách
          </label>
          <select
            id="budget-level"
            value={budgetLevel}
            disabled={savingPrefs}
            onChange={(event) => setBudgetLevel(event.target.value)}
            className="input-field mt-2"
          >
            {BUDGET_LEVELS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>

        <div className="mt-5 grid gap-5 sm:grid-cols-2">
          <div>
            <label htmlFor="dietary" className="block text-sm font-semibold text-vivugo-neutral-700">
              Chế độ ăn
            </label>
            <input
              id="dietary"
              type="text"
              value={dietary}
              disabled={savingPrefs}
              onChange={(event) => setDietary(event.target.value)}
              className="input-field mt-2"
              placeholder="chay, không hải sản"
            />
          </div>
          <div>
            <label
              htmlFor="preferred-transport"
              className="block text-sm font-semibold text-vivugo-neutral-700"
            >
              Phương tiện ưu tiên
            </label>
            <input
              id="preferred-transport"
              type="text"
              value={preferredTransport}
              disabled={savingPrefs}
              onChange={(event) => setPreferredTransport(event.target.value)}
              className="input-field mt-2"
              placeholder="xe máy, tàu hỏa"
            />
          </div>
        </div>

        <fieldset className="mt-6">
          <legend className="text-sm font-semibold text-vivugo-neutral-700">Nhận thông báo</legend>
          <div className="mt-3 space-y-3">
            <label htmlFor="notify-email" className="flex items-center gap-3 text-sm text-vivugo-neutral-700">
              <input
                id="notify-email"
                type="checkbox"
                checked={notifyEmail}
                disabled={savingPrefs}
                onChange={(event) => setNotifyEmail(event.target.checked)}
                className="h-5 w-5 rounded border-vivugo-neutral-300 text-vivugo-teal-700 focus:ring-vivugo-teal-500"
              />
              Email
            </label>
            <label htmlFor="notify-push" className="flex items-center gap-3 text-sm text-vivugo-neutral-700">
              <input
                id="notify-push"
                type="checkbox"
                checked={notifyPush}
                disabled={savingPrefs}
                onChange={(event) => setNotifyPush(event.target.checked)}
                className="h-5 w-5 rounded border-vivugo-neutral-300 text-vivugo-teal-700 focus:ring-vivugo-teal-500"
              />
              Thông báo đẩy
            </label>
          </div>
        </fieldset>

        {prefsNotice && (
          <p role="status" className="mt-4 rounded-lg bg-vivugo-mint-50 p-3 text-sm text-vivugo-mint-700">
            {prefsNotice}
          </p>
        )}
        {prefsError && (
          <p role="alert" className="mt-4 rounded-lg bg-vivugo-red-50 p-3 text-sm text-vivugo-red-700">
            {prefsError}
          </p>
        )}

        <div className="mt-5 flex justify-end">
          <button type="button" className="btn-primary" disabled={savingPrefs} onClick={savePreferences}>
            {savingPrefs ? 'Đang lưu…' : 'Lưu tùy chọn'}
          </button>
        </div>
      </section>

      <section className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-vivugo-teal-50 p-5">
        <div>
          <h2 className="text-base font-semibold text-vivugo-teal-800">Đánh giá chuyến đi</h2>
          <p className="mt-1 text-sm text-vivugo-teal-700">
            Xem các booking đã hoàn thành và chia sẻ trải nghiệm của bạn.
          </p>
        </div>
        <Link href="/reviews" className="btn-primary px-4 py-2 text-sm">
          Đi tới đánh giá
        </Link>
      </section>
    </main>
  );
}
