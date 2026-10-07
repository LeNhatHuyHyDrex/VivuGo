/** Public/owner view of the caller's account (`GET /v1/me`). */
export interface UserProfile {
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

/** `user_preferences` row; mirrors the Prisma model one-to-one. */
export interface UserPreferences {
  travelStyles: string[];
  budgetLevel: string | null;
  dietary: string[];
  preferredTransport: string[];
  notifyEmail: boolean;
  notifyPush: boolean;
  updatedAt: string | null;
}

export interface UpdateProfileInput {
  displayName?: string | null;
  avatarUrl?: string | null;
  locale?: string;
  timezone?: string;
}

export interface UpdatePreferencesInput {
  travelStyles?: string[];
  budgetLevel?: string | null;
  dietary?: string[];
  preferredTransport?: string[];
  notifyEmail?: boolean;
  notifyPush?: boolean;
}
