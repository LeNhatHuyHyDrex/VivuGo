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
  const session = await instance.post<BackendResponse<BackendAuthUser>>("/auth/session", {});
  const authMe = await instance.get<BackendResponse<BackendAuthUser>>("/auth/me");
  const profile = await instance.get<BackendResponse<BackendProfile>>("/me");
  const preferences = await instance.get<BackendResponse<BackendPreferences>>("/me/preferences");

  const rawAuth = authMe.data.data ?? session.data.data;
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

export function SessionProvider({ children }: { children: ReactNode }) {
  const dispatch = useDispatch();
  const [status, setStatus] = useState<SessionStatus>("loading");
  const [user, setUser] = useState<UserData | null>(null);
  const [preferences, setPreferences] = useState<BackendPreferences | null>(null);
  const [error, setError] = useState<string | null>(null);

  const applyUnauthenticated = useCallback(() => {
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

    setStatus("loading");
    setError(null);
    try {
      const result = await loadBackendSession(firebaseUser);
      setUser(result.user);
      setPreferences(result.preferences);
      setStatus("authenticated");
      dispatch(loginSuccess(result.user));
    } catch (reason) {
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
