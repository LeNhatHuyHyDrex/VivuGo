'use client';

/**
 * VivuGo Partner — Session provider
 *
 * Owns the Firebase auth lifecycle for the Partner portal:
 * - Watches Firebase auth state (email/password sign-in, sign-out, token refresh)
 * - Exchanges the Firebase ID token for a VivuGo session via POST /v1/auth/session
 * - Exposes the provisioned profile + session status to the route gate and pages
 *
 * The provider is role-agnostic; AuthGate decides which role the portal requires.
 */

import { FirebaseError } from 'firebase/app';
import { onAuthStateChanged, signInWithEmailAndPassword, signOut } from 'firebase/auth';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { ApiError, apiClient } from '@/lib/api-client';
import { firebaseAuth } from '@/lib/firebase';

export type Role = 'ADMIN' | 'PARTNER';

export interface SessionProfile {
  id: string;
  email: string | null;
  displayName: string | null;
  roles: string[];
  status?: string;
}

export type SessionStatus = 'loading' | 'authenticated' | 'unauthenticated' | 'error';

export interface SessionContextValue {
  status: SessionStatus;
  profile: SessionProfile | null;
  error: string | null;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  reload: () => Promise<void>;
}

const SessionContext = createContext<SessionContextValue | null>(null);

const SIGN_IN_MESSAGES: Record<string, string> = {
  'auth/invalid-credential': 'Email hoặc mật khẩu không đúng.',
  'auth/invalid-email': 'Địa chỉ email không hợp lệ.',
  'auth/user-disabled': 'Tài khoản này đã bị khoá.',
  'auth/too-many-requests': 'Bạn thử quá nhiều lần. Vui lòng đợi một lát rồi thử lại.',
  'auth/network-request-failed': 'Không thể kết nối Firebase. Hãy kiểm tra kết nối mạng.',
};

function describeSignInError(caught: unknown): string {
  if (caught instanceof FirebaseError) {
    return SIGN_IN_MESSAGES[caught.code] ?? 'Không thể đăng nhập. Vui lòng thử lại.';
  }
  return 'Không thể đăng nhập. Vui lòng thử lại.';
}

function describeSessionError(caught: unknown): string {
  if (caught instanceof ApiError) {
    if (caught.status === 401) return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.';
    if (caught.status === 403) return 'Tài khoản chưa được cấp quyền truy cập portal này.';
  }
  return 'Không thể khởi tạo phiên VivuGo. Kiểm tra backend đang chạy.';
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<SessionStatus>('loading');
  const [profile, setProfile] = useState<SessionProfile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const mounted = useRef(true);

  const establishSession = useCallback(async () => {
    try {
      const payload = await apiClient.post<{ data: SessionProfile }>('/auth/session');
      if (!mounted.current) return;
      setProfile(payload.data);
      setError(null);
      setStatus('authenticated');
    } catch (caught) {
      if (!mounted.current) return;
      setProfile(null);
      setError(describeSessionError(caught));
      setStatus('error');
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    const unsubscribe = onAuthStateChanged(firebaseAuth, (user) => {
      if (!mounted.current) return;
      if (!user) {
        setProfile(null);
        setError(null);
        setStatus('unauthenticated');
        return;
      }
      setProfile(null);
      setError(null);
      setStatus('loading');
      void establishSession();
    });
    return () => {
      mounted.current = false;
      unsubscribe();
    };
  }, [establishSession]);

  const signIn = useCallback(async (email: string, password: string) => {
    try {
      await signInWithEmailAndPassword(firebaseAuth, email.trim(), password);
    } catch (caught) {
      throw new Error(describeSignInError(caught));
    }
  }, []);

  const signOutNow = useCallback(async () => {
    await signOut(firebaseAuth);
  }, []);

  const reload = useCallback(async () => {
    if (!firebaseAuth.currentUser) {
      setProfile(null);
      setError(null);
      setStatus('unauthenticated');
      return;
    }
    setStatus('loading');
    setError(null);
    await establishSession();
  }, [establishSession]);

  const value = useMemo<SessionContextValue>(
    () => ({ status, profile, error, signIn, signOut: signOutNow, reload }),
    [status, profile, error, signIn, signOutNow, reload]
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionContextValue {
  const context = useContext(SessionContext);
  if (!context) {
    throw new Error('useSession must be used inside a SessionProvider.');
  }
  return context;
}
