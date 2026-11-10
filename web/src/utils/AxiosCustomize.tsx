import axios from "axios";
import type {
  AxiosError,
  AxiosRequestConfig,
  InternalAxiosRequestConfig,
  AxiosResponse,
} from "axios";
import NProgress from "nprogress";
import "nprogress/nprogress.css";
import { getIdToken, waitForFirebaseUser } from "../services/firebase";

NProgress.configure({ showSpinner: false, trickleSpeed: 100 });

type VivuGoRequestConfig = InternalAxiosRequestConfig & {
  _authRetry?: boolean;
};

function normalizeBaseUrl(value: string | undefined): string {
  const configured = value?.trim().replace(/\/+$/, "");
  if (!configured) return "/v1";
  return `${configured.replace(/\/v1$/i, "")}/v1`;
}

/** Every request must settle: a hung network/Firebase call would otherwise leave pages on a skeleton forever. */
const REQUEST_TIMEOUT_MS = 20_000;
const AUTH_WAIT_TIMEOUT_MS = 8_000;

/** Wait for Firebase to restore its session, but never block a request indefinitely. */
async function waitForFirebaseUserBounded() {
  return Promise.race([
    waitForFirebaseUser().catch(() => null),
    new Promise<null>((resolve) => setTimeout(() => resolve(null), AUTH_WAIT_TIMEOUT_MS)),
  ]);
}

const instance = axios.create({
  timeout: REQUEST_TIMEOUT_MS,
  baseURL: normalizeBaseUrl(
    import.meta.env.VITE_API_BASE_URL || import.meta.env.VITE_API_URL,
  ),
  headers: {
    Accept: "application/json",
  },
});

instance.interceptors.request.use(
  async (config: InternalAxiosRequestConfig) => {
    NProgress.start();
    // AI generation legitimately takes longer than a normal API call.
    if (/^\/(ai|travel-plans-ai)/.test(config.url ?? "") && config.timeout === REQUEST_TIMEOUT_MS) {
      config.timeout = 90_000;
    }
    const firebaseUser = config.headers.Authorization ? null : await waitForFirebaseUserBounded();

    if (firebaseUser && !config.headers.Authorization) {
      try {
        const token = await getIdToken(firebaseUser, false);
        config.headers.Authorization = `Bearer ${token}`;
      } catch {
        // Token refresh failed: send the request anyway so the caller gets a real 401/error instead of hanging.
      }
    }

    return config;
  },
  (error: AxiosError) => {
    NProgress.done();
    return Promise.reject(error);
  },
);

instance.interceptors.response.use(
  (response: AxiosResponse) => {
    NProgress.done();
    return response;
  },
  async (error: AxiosError) => {
    NProgress.done();

    const originalRequest = error.config as VivuGoRequestConfig | undefined;
    if (error.response?.status === 401 && originalRequest && !originalRequest._authRetry) {
      const firebaseUser = await waitForFirebaseUserBounded();
      if (firebaseUser) {
        originalRequest._authRetry = true;
        try {
          const token = await getIdToken(firebaseUser, true);
          originalRequest.headers.Authorization = `Bearer ${token}`;
          return instance(originalRequest as AxiosRequestConfig);
        } catch {
          // Firebase/session provider owns sign-out. Do not treat localStorage as auth authority.
        }
      }

      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("vivugo:auth-expired"));
      }
    }

    return Promise.reject(error);
  },
);

export default instance;
