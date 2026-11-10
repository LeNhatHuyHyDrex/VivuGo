import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { User } from "firebase/auth";
import { useDispatch } from "react-redux";
import instance from "../utils/AxiosCustomize";
import {
  getCurrentFirebaseUser,
  observeFirebaseAuth,
  signOutFirebase,
} from "../services/firebase";
import {
  mapBackendUser,
  type BackendAuthUser,
  type BackendPreferences,
  type BackendProfile,
  type UserData,
} from "../services/userService";
import { loginSuccess, logout } from "../redux/slices/userSlice";
import type { BackendResponse } from "../types/backend";

export type SessionStatus = "loading" | "authenticated" | "unauthenticated" | "error";

interface SessionContextValue {
  status: SessionStatus;
  user: UserData | null;
  preferences: BackendPreferences | null;
  error: string | null;
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
}

const SessionContext = createContext<SessionContextValue | undefined>(undefined);

function messageFromError(reason: unknown): string {
  if (reason && typeof reason === "object" && "response" in reason) {
    const response = (reason as { response?: { data?: { error?: { message?: string }; message?: string } } }).response;
    return response?.data?.error?.message ?? response?.data?.message ?? "Không thể tải phiên VivuGo.";
  }
  return reason instanceof Error ? reason.message : "Không thể tải phiên VivuGo.";
}

async function loadBackendSession(firebaseUser: User): Promise<{
  user: UserData;
  preferences: BackendPreferences;
}> {
  // Every guarded request provisions the user, so the session probe and profile reads can run together.
  const [session, profile, preferences] = await Promise.all([
    instance.post<BackendResponse<BackendAuthUser>>("/auth/session", {}),
    instance.get<BackendResponse<BackendProfile>>("/me"),
    instance.get<BackendResponse<BackendPreferences>>("/me/preferences"),
  ]);

  const rawAuth = session.data.data;
  const rawProfile = profile.data.data;
  const rawPreferences = preferences.data.data ?? {
    travelStyles: [],
    budgetLevel: null,
    dietary: [],
    preferredTransport: [],
    notifyEmail: true,
    notifyPush: true,
    updatedAt: null,
  };

  if (!rawAuth && !firebaseUser.uid) {
    throw new Error("Phiên Firebase không có hồ sơ VivuGo.");
  }

  return {
    user: mapBackendUser(rawAuth, rawProfile, rawPreferences),
    preferences: rawPreferences,
  };
}

// Last confirmed user, shown immediately on reload while Firebase + the backend re-confirm the session.
const CACHE_KEY = "vivugo-session-user";

function readCachedUser(): UserData | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    return raw ? (JSON.parse(raw) as UserData) : null;
  } catch {
    return null;
  }
}

function writeCachedUser(user: UserData | null) {
  try {
    if (user) localStorage.setItem(CACHE_KEY, JSON.stringify(user));
    else localStorage.removeItem(CACHE_KEY);
  } catch {
    // Storage unavailable (private mode): fall back to the normal loading state.
  }
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const dispatch = useDispatch();
  const [cachedUser] = useState(readCachedUser);
  const [status, setStatus] = useState<SessionStatus>(cachedUser ? "authenticated" : "loading");
  const [user, setUser] = useState<UserData | null>(cachedUser);
  const [preferences, setPreferences] = useState<BackendPreferences | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (cachedUser) dispatch(loginSuccess(cachedUser));
  }, [cachedUser, dispatch]);

  const applyUnauthenticated = useCallback(() => {
    writeCachedUser(null);
    setUser(null);
    setPreferences(null);
    setError(null);
    setStatus("unauthenticated");
    dispatch(logout());
  }, [dispatch]);

  const load = useCallback(async (firebaseUser: User | null) => {
    if (!firebaseUser) {
      applyUnauthenticated();
      return;
    }

    // Keep showing a cached user while revalidating instead of flashing the login buttons.
    setStatus((prev) => (prev === "authenticated" ? prev : "loading"));
    setError(null);
    try {
      const result = await loadBackendSession(firebaseUser);
      writeCachedUser(result.user);
      setUser(result.user);
      setPreferences(result.preferences);
      setStatus("authenticated");
      dispatch(loginSuccess(result.user));
    } catch (reason) {
      writeCachedUser(null);
      setUser(null);
      setPreferences(null);
      setStatus("error");
      setError(messageFromError(reason));
      dispatch(logout());
    }
  }, [applyUnauthenticated, dispatch]);

  useEffect(() => {
    const unsubscribe = observeFirebaseAuth(
      (firebaseUser) => {
        void load(firebaseUser);
      },
      (reason) => {
        setStatus("error");
        setError(messageFromError(reason));
      },
    );

    const handleExpired = () => {
      void signOutFirebase().catch(() => undefined);
    };
    window.addEventListener("vivugo:auth-expired", handleExpired);

    return () => {
      unsubscribe();
      window.removeEventListener("vivugo:auth-expired", handleExpired);
    };
  }, [load]);

  // Safety net: if Firebase/backend never settle, surface an error with retry instead of an endless loader.
  useEffect(() => {
    if (status !== "loading") return;
    const timer = window.setTimeout(() => {
      setStatus((current) => {
        if (current !== "loading") return current;
        setError("Máy chủ phản hồi quá lâu. Vui lòng thử lại.");
        return "error";
      });
    }, 20_000);
    return () => window.clearTimeout(timer);
  }, [status]);

  const refresh = useCallback(async () => {
    await load(getCurrentFirebaseUser());
  }, [load]);

  const signOut = useCallback(async () => {
    await signOutFirebase();
    applyUnauthenticated();
  }, [applyUnauthenticated]);

  const value = useMemo<SessionContextValue>(
    () => ({ status, user, preferences, error, refresh, signOut }),
    [error, preferences, refresh, signOut, status, user],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionContextValue {
  const value = useContext(SessionContext);
  if (!value) throw new Error("useSession must be used inside SessionProvider");
  return value;
}
