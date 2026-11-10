import { getApp, getApps, initializeApp } from "firebase/app";
import {
  createUserWithEmailAndPassword,
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  reauthenticateWithCredential,
  sendPasswordResetEmail,
  signInWithCredential,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updatePassword,
  updateProfile,
  EmailAuthProvider,
  type Auth,
  type User,
  type Unsubscribe,
} from "firebase/auth";

const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

export const firebaseConfigured = Object.values(config).every(Boolean);

export function getFirebaseAuth(): Auth {
  if (!firebaseConfigured) {
    throw new Error(
      "Firebase web configuration is missing. Set VITE_FIREBASE_* in localgo-web/.env.local.",
    );
  }

  const app = getApps().length ? getApp() : initializeApp(config);
  return getAuth(app);
}

/**
 * Observe Firebase's authoritative browser session. No ID token is persisted by the client.
 * Missing local Firebase configuration is treated as an unauthenticated public session so the
 * discovery shell can still render honestly in development.
 */
export function observeFirebaseAuth(
  next: (user: User | null) => void,
  error?: (reason: Error) => void,
): Unsubscribe {
  if (!firebaseConfigured) {
    queueMicrotask(() => next(null));
    return () => undefined;
  }

  try {
    return onAuthStateChanged(getFirebaseAuth(), next, (reason) => {
      error?.(reason);
    });
  } catch (reason) {
    error?.(reason instanceof Error ? reason : new Error("Firebase auth could not be initialized."));
    return () => undefined;
  }
}

export function getCurrentFirebaseUser(): User | null {
  if (!firebaseConfigured) return null;
  return getFirebaseAuth().currentUser;
}

/** Resolves once Firebase has restored (or ruled out) a persisted session, then returns the user. */
export async function waitForFirebaseUser(): Promise<User | null> {
  if (!firebaseConfigured) return null;
  const auth = getFirebaseAuth();
  await auth.authStateReady();
  return auth.currentUser;
}

export async function signInEmail(email: string, password: string): Promise<User> {
  const result = await signInWithEmailAndPassword(getFirebaseAuth(), email, password);
  return result.user;
}

export async function registerEmail(displayName: string, email: string, password: string): Promise<User> {
  const result = await createUserWithEmailAndPassword(getFirebaseAuth(), email, password);
  if (displayName.trim()) await updateProfile(result.user, { displayName: displayName.trim() });
  return result.user;
}

export async function signInGoogleCredential(credential: string): Promise<User> {
  const provider = GoogleAuthProvider.credential(credential);
  const result = await signInWithCredential(getFirebaseAuth(), provider);
  return result.user;
}

/**
 * Firebase-native Google sign-in (popup). Uses Firebase's own managed OAuth
 * client, so no third-party Google Client ID configuration is required.
 */
export async function signInWithGooglePopup(): Promise<User> {
  const result = await signInWithPopup(getFirebaseAuth(), new GoogleAuthProvider());
  return result.user;
}

export async function getIdToken(user: User, forceRefresh = true): Promise<string> {
  return user.getIdToken(forceRefresh);
}

export async function signOutFirebase(): Promise<void> {
  if (!firebaseConfigured) return;
  await signOut(getFirebaseAuth());
}

/** Send Firebase's hosted password-reset email; no password is sent to VivuGo. */
export async function sendFirebasePasswordReset(email: string): Promise<void> {
  await sendPasswordResetEmail(getFirebaseAuth(), email.trim());
}

/** Re-authenticate the current Firebase user before changing their password. */
export async function changeFirebasePassword(
  currentPassword: string,
  newPassword: string,
): Promise<void> {
  const user = getCurrentFirebaseUser();
  if (!user?.email) {
    throw new Error("Không tìm thấy phiên Firebase hiện tại.");
  }

  await reauthenticateWithCredential(
    user,
    EmailAuthProvider.credential(user.email, currentPassword),
  );
  await updatePassword(user, newPassword);
}
