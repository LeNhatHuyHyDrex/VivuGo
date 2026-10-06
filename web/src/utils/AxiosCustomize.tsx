import axios from "axios";
import type {
  AxiosError,
  AxiosRequestConfig,
  InternalAxiosRequestConfig,
  AxiosResponse,
} from "axios";
import NProgress from "nprogress";
import "nprogress/nprogress.css";
import { getCurrentFirebaseUser, getIdToken } from "../services/firebase";

NProgress.configure({ showSpinner: false, trickleSpeed: 100 });

type VivuGoRequestConfig = InternalAxiosRequestConfig & {
  _authRetry?: boolean;
};

function normalizeBaseUrl(value: string | undefined): string {
  const configured = value?.trim().replace(/\/+$/, "");
  if (!configured) return "/v1";
  return `${configured.replace(/\/v1$/i, "")}/v1`;
}

const instance = axios.create({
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
    const firebaseUser = getCurrentFirebaseUser();

    if (firebaseUser && !config.headers.Authorization) {
      const token = await getIdToken(firebaseUser, false);
      config.headers.Authorization = `Bearer ${token}`;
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
      const firebaseUser = getCurrentFirebaseUser();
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
