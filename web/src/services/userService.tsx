import type { AxiosResponse } from "axios";
import instance from "../utils/AxiosCustomize";
import { getIdToken, registerEmail, signInEmail, signInGoogleCredential, signInWithGooglePopup } from "./firebase";
import type { BackendResponse } from "../types/backend";
export { type BackendResponse } from "../types/backend";

export type TravelStyle = "Chill" | "Mạo hiểm" | "Văn hóa" | "Thiên nhiên" | "Lịch sử" | "Ẩm thực" | "Mua sắm" | "Gia đình";
export type DietPreference = "Chay" | "Mặn" | "Thuần chay" | "Không kiêng";
export type TastePreference = "Cay" | "Ngọt" | "Nhạt" | "Đậm đà";
export type TransportPreference = "Máy bay" | "Tàu hỏa" | "Xe khách" | "Ô tô cá nhân" | "Xe máy";
export type TravelPace = "Chậm rãi (Nghỉ dưỡng)" | "Vừa phải (Cân bằng)" | "Nhanh (Khám phá tối đa)";

export interface UserPreferences {
  travelStyles: TravelStyle[];
  allergies?: string[];
  diet?: DietPreference;
  taste?: TastePreference;
  transport?: TransportPreference;
  travelPace?: TravelPace;
  budgetLevel?: string | null;
  dietary?: string[];
  preferredTransport?: string[];
  notifyEmail?: boolean;
  notifyPush?: boolean;
  updatedAt?: string | null;
}

export interface UserTravelPreference {
  travelStyles: string[];
  foodTastes: string[];
  transportation: string;
}

export interface UserData {
  id: number | string;
  email: string;
  fullName: string;
  avatarUrl: string | null;
  role: string;
  isActive: boolean;
  address: string | null;
  createdAt: string;
  phone: string | null;
  bio: string | null;
  googleId: string | null;
  facebookId: string | null;
  isGoogleLinked: boolean;
  isFacebookLinked: boolean;
  isEmailVerified: boolean;
  locale?: string;
  timezone?: string;
  status?: string;
  roles?: string[];
  partnerId?: string | null;
  preferences?: UserPreferences;
}

export interface AuthResponseData {
  /** Deprecated compatibility fields. Firebase remains the token authority. */
  accessToken?: never;
  refreshToken?: never;
  type?: string;
  user: UserData;
}

export interface BackendAuthUser {
  id: string;
  firebaseUid?: string;
  email: string | null;
  displayName: string | null;
  roles?: string[];
  status?: string;
  partnerId?: string | null;
}

export interface BackendProfile {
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
}

export interface BackendPreferences {
  travelStyles: string[];
  budgetLevel: string | null;
  dietary: string[];
  preferredTransport: string[];
  notifyEmail: boolean;
  notifyPush: boolean;
  updatedAt: string | null;
}

function stringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

export function mapBackendPreferences(raw: BackendPreferences | null | undefined): UserPreferences | undefined {
  if (!raw) return undefined;
  return {
    travelStyles: stringArray(raw.travelStyles) as TravelStyle[],
    budgetLevel: raw.budgetLevel ?? null,
    dietary: stringArray(raw.dietary),
    preferredTransport: stringArray(raw.preferredTransport),
    notifyEmail: raw.notifyEmail,
    notifyPush: raw.notifyPush,
    updatedAt: raw.updatedAt,
  };
}

export function mapBackendUser(
  raw: Partial<BackendAuthUser> | null | undefined,
  profile?: Partial<BackendProfile> | null,
  preferences?: BackendPreferences | null,
): UserData {
  const source = { ...(raw ?? {}), ...(profile ?? {}) };
  const roles = stringArray(raw?.roles);
  const status = typeof source.status === "string" ? source.status : "ACTIVE";

  return {
    id: source.id ?? "",
    email: source.email ?? "",
    fullName: source.displayName ?? "",
    avatarUrl: source.avatarUrl ?? null,
    role: source.primaryRole ?? roles[0] ?? "USER",
    isActive: status === "ACTIVE",
    address: null,
    createdAt: source.createdAt ?? new Date().toISOString(),
    phone: source.phone ?? null,
    bio: null,
    googleId: null,
    facebookId: null,
    isGoogleLinked: false,
    isFacebookLinked: false,
    isEmailVerified: true,
    locale: source.locale,
    timezone: source.timezone,
    status,
    roles,
    partnerId: raw?.partnerId ?? null,
    preferences: mapBackendPreferences(preferences),
  };
}

async function createSessionForFirebaseUser(): Promise<AxiosResponse<BackendResponse<AuthResponseData>>> {
  const response = await instance.post<BackendResponse<BackendAuthUser>>("/auth/session", {});
  return {
    ...response,
    data: {
      ...response.data,
      status: response.data.status ?? response.status,
      data: { user: mapBackendUser(response.data.data) },
    },
  } as AxiosResponse<BackendResponse<AuthResponseData>>;
}

/** Register with Firebase, then provision the verified identity in VivuGo. */
export const postSignUp = async (
  fullName: string,
  email: string,
  password: string,
): Promise<AxiosResponse<BackendResponse<AuthResponseData>>> => {
  const user = await registerEmail(fullName, email, password);
  await getIdToken(user);
  return createSessionForFirebaseUser();
};

/** Sign in with Firebase, then provision/read the VivuGo session. */
export const postLogin = async (
  email: string,
  password: string,
): Promise<AxiosResponse<BackendResponse<AuthResponseData>>> => {
  const user = await signInEmail(email, password);
  await getIdToken(user);
  return createSessionForFirebaseUser();
};

export const postLoginGoogle = async (
  token: string,
): Promise<AxiosResponse<BackendResponse<AuthResponseData>>> => {
  const user = await signInGoogleCredential(token);
  await getIdToken(user);
  return createSessionForFirebaseUser();
};

/** Google sign-in via Firebase's own popup (no third-party Client ID needed). */
export const postLoginGooglePopup = async (): Promise<
  AxiosResponse<BackendResponse<AuthResponseData>>
> => {
  const user = await signInWithGooglePopup();
  await getIdToken(user);
  return createSessionForFirebaseUser();
};

export const postLoginFacebook = async (): Promise<AxiosResponse<BackendResponse<AuthResponseData>>> => {
  throw new Error("Facebook sign-in is not configured for VivuGo yet");
};

export const updatePasswordByEmail = async (
  _email: string,
  _password: string,
): Promise<AxiosResponse<BackendResponse<UserData | null>>> => {
  throw new Error("Password reset is handled by Firebase and is not available through this legacy method.");
};

export const postLogout = async (
  _refreshToken?: string,
): Promise<AxiosResponse<BackendResponse<unknown>>> => {
  throw new Error("Firebase sign-out is handled by the session provider.");
};

export const postRefreshToken = async (
  _refreshToken?: string,
): Promise<AxiosResponse<BackendResponse<AuthResponseData>>> => {
  throw new Error("Firebase refresh tokens are managed by the Firebase SDK.");
};

export interface SendOtpResponseData {
  expiresIn: number;
  email: string;
  status: string;
}

export const postSendOTP = async (
  _email: string,
): Promise<AxiosResponse<BackendResponse<SendOtpResponseData>>> => {
  throw new Error("OTP reset is handled by Firebase and is not available through this legacy method.");
};

export const postVerifyOTP = async (
  _email: string,
  _otp: number,
): Promise<AxiosResponse<BackendResponse<unknown>>> => {
  throw new Error("OTP reset is handled by Firebase and is not available through this legacy method.");
};

export const postResetPassword = async (
  _email: string,
  _newPassword: string,
): Promise<AxiosResponse<BackendResponse<unknown>>> => {
  throw new Error("Password reset is handled by Firebase and is not available through this legacy method.");
};

/** Update the authenticated user's preferences; ownership is derived from the Firebase token. */
export const postUserPreferences = (
  preferences: UserTravelPreference,
): Promise<AxiosResponse<BackendResponse<BackendPreferences>>> => {
  return instance.patch<BackendResponse<BackendPreferences>>("/me/preferences", {
    travel_styles: preferences.travelStyles,
    dietary: preferences.foodTastes,
    preferred_transport: [preferences.transportation],
  });
};

export const updateUserPreferences = (
  _userId: number | string,
  preferences: UserPreferences,
): Promise<AxiosResponse<BackendResponse<BackendPreferences>>> => {
  return instance.patch<BackendResponse<BackendPreferences>>("/me/preferences", {
    travel_styles: preferences.travelStyles,
    dietary: preferences.dietary ?? [],
    preferred_transport: preferences.preferredTransport ?? [],
  });
};
