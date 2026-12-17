import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import AOS from "aos";
import { getProfile } from "../../../services/profileService";
import type { ProfileData } from "../../../services/profileService";
import { anhmatdinh, cover } from "../../../assets/images/img";
import { useSession } from "../../../context/SessionContext";
import type { UserProfile } from "../types";

/** Loads the backend-owned profile and refreshes it after authenticated edits. */
export const useProfile = () => {
  const { user, refresh } = useSession();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [params, setParams] = useSearchParams();
  const activeTab = params.get("tab") || "info";
  const setActiveTab = (tab: string) => setParams({ tab }, { replace: true });
  const [showPasswordForm, setShowPasswordForm] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    AOS.init({ duration: 800, once: true });
  }, []);

  useEffect(() => {
    let cancelled = false;

    const fetchProfile = async () => {
      try {
        const response = await getProfile();
        const data = response.data.data as ProfileData | undefined;
        if (cancelled) return;
        if (!data) {
          setLoadError("Máy chủ không trả về hồ sơ của bạn.");
          return;
        }
        setLoadError("");
        setProfile(mapProfile(data));
      } catch (error) {
        console.warn("Không thể tải hồ sơ VivuGo:", error);
        if (cancelled) return;
        if (!user) {
          setLoadError("Không thể tải hồ sơ. Vui lòng kiểm tra kết nối và thử lại.");
        } else {
          setLoadError("");
          setProfile(mapProfile({
            id: String(user.id),
            email: user.email,
            phone: user.phone,
            displayName: user.fullName,
            avatarUrl: user.avatarUrl,
            locale: user.locale ?? "vi-VN",
            timezone: user.timezone ?? "Asia/Ho_Chi_Minh",
            primaryRole: user.role,
            status: user.status ?? (user.isActive ? "ACTIVE" : "INACTIVE"),
            createdAt: user.createdAt,
            updatedAt: user.createdAt,
          }));
        }
      }
    };

    void fetchProfile();
    return () => {
      cancelled = true;
    };
  }, [user, reloadKey]);

  const retry = () => {
    setLoadError("");
    setReloadKey((key) => key + 1);
  };

  const handleAvatarUpdate = (newUrl: string) => {
    setProfile((previous) => (previous ? { ...previous, avatarUrl: newUrl } : previous));
    void refresh();
  };

  const handleProfileUpdated = async () => {
    await refresh();
  };

  const handleEditClick = () => {
    setActiveTab("info");
    setTimeout(() => {
      const element = document.getElementById("profile-info-section");
      element?.scrollIntoView({ behavior: "smooth", block: "start" });
      (document.getElementById("fullNameInput") as HTMLInputElement | null)?.focus();
    }, 100);
  };

  return {
    profile,
    loadError,
    retry,
    activeTab,
    setActiveTab,
    handleAvatarUpdate,
    handleProfileUpdated,
    handleEditClick,
    showPasswordForm,
    setShowPasswordForm,
  };
};

function mapProfile(data: ProfileData): UserProfile {
  const createdAt = data.createdAt ? new Date(data.createdAt) : null;
  const joinDate = createdAt && !Number.isNaN(createdAt.valueOf())
    ? `${String(createdAt.getMonth() + 1).padStart(2, "0")}/${createdAt.getFullYear()}`
    : "Mới tham gia";

  return {
    fullName: data.displayName || data.email || "Thành viên",
    email: data.email || "",
    phone: data.phone || "",
    address: "",
    bio: "Sẵn sàng lên lịch trình tự động đi du lịch muôn nơi với VivuGo",
    avatarUrl: data.avatarUrl || anhmatdinh,
    coverUrl: cover,
    badge: data.primaryRole === "ADMIN" ? "Quản trị viên" : "Thành viên",
    joinDate,
    location: data.locale || "Việt Nam",
    locale: data.locale,
    timezone: data.timezone,
    primaryRole: data.primaryRole,
    status: data.status,
  };
}
