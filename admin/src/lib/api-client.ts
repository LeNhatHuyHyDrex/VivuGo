/**
 * VivuGo Admin — Authenticated API client
 *
 * Thin wrapper around fetch for backend communication.
 * - Base URL from NEXT_PUBLIC_API_BASE_URL (falls back to NEXT_PUBLIC_API_URL, then localhost:3000)
 * - Normalizes the base so it always carries the backend global `/v1` prefix
 * - Injects the Firebase ID token for protected backend routes
 * - Refreshes the ID token once and retries on HTTP 401
 * - Throws ApiError matching the backend error envelope (docs/api/API_CONTRACT.md §1.6)
 *
 * Mirrors web/src/lib/api-client.ts so every portal shares one request contract.
 */

const RAW_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL ??
  process.env.NEXT_PUBLIC_API_URL ??
  'http://localhost:3000';

/** Backend routes are served under the global `/v1` prefix (see backend/src/main.ts). */
export function normalizeApiBase(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (trimmed === '') return 'http://localhost:3000/v1';
  return trimmed.endsWith('/v1') ? trimmed : `${trimmed}/v1`;
}

export const API_BASE_URL = normalizeApiBase(RAW_BASE_URL);

/** Error envelope matching docs/api/API_CONTRACT.md §1.6 */
export interface ApiErrorEnvelope {
  error: {
    code: string;
    message: string;
    details?: Array<{ message?: string; field?: string }>;
    request_id?: string;
    retryable?: boolean;
  };
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: ApiErrorEnvelope['error']['details'];
  readonly requestId?: string;
  readonly retryable: boolean;

  constructor(envelope: ApiErrorEnvelope, status: number) {
    super(envelope.error.message);
    this.name = 'ApiError';
    this.status = status;
    this.code = envelope.error.code;
    this.details = envelope.error.details;
    this.requestId = envelope.error.request_id;
    this.retryable = envelope.error.retryable ?? (status >= 500 || status === 429);
  }
}

/**
 * True when a request was rejected for authentication/authorization reasons.
 * The backend RBAC returns 404 (not 403) for denied permissions per
 * docs/api/RBAC_MATRIX.md §3.5, so 401/403/404 are all treated as
 * "sign in with an authorized account" here.
 */
export function isAuthRequiredError(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    (error.status === 401 || error.status === 403 || error.status === 404)
  );
}

export interface ApiRequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  params?: Record<string, string | number | boolean | undefined | null>;
  /** Skip auth header injection (for public endpoints). */
  skipAuth?: boolean;
}

/** Lazy import keeps browser-only Firebase Auth code out of server execution. */
async function resolveIdToken(forceRefresh: boolean): Promise<string | null> {
  if (typeof window === 'undefined') return null;
  try {
    const { firebaseAuth } = await import('./firebase');
    const user = firebaseAuth.currentUser;
    if (!user) return null;
    return await user.getIdToken(forceRefresh);
  } catch {
    return null;
  }
}

function buildUrl(path: string, params?: ApiRequestOptions['params']): string {
  const suffix = path.startsWith('/') ? path : `/${path}`;
  let url = `${API_BASE_URL}${suffix}`;
  if (params) {
    const search = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== null) search.set(key, String(value));
    }
    const query = search.toString();
    if (query) url += `?${query}`;
  }
  return url;
}

async function readErrorEnvelope(response: Response): Promise<ApiErrorEnvelope> {
  try {
    const parsed = (await response.json()) as ApiErrorEnvelope | null;
    if (parsed && typeof parsed === 'object' && parsed.error) return parsed;
  } catch {
    // Non-JSON body — fall through to a generic envelope.
  }
  return {
    error: {
      code: 'INTERNAL_ERROR',
      message: `Request failed with status ${response.status}`,
      retryable: response.status >= 500 || response.status === 429,
    },
  };
}

/**
 * Perform an authenticated API request.
 * Automatically injects the Firebase ID token when a browser user is signed in.
 */
export async function apiFetch<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const { body, params, skipAuth = false, headers: inputHeaders, ...init } = options;

  const url = buildUrl(path, params);
  const headers = new Headers(inputHeaders);
  // FormData (file uploads) sets its own multipart boundary.
  const isForm = typeof FormData !== 'undefined' && body instanceof FormData;
  if (!isForm) headers.set('Content-Type', 'application/json');

  const token = skipAuth ? null : await resolveIdToken(false);
  if (token) headers.set('Authorization', `Bearer ${token}`);

  const requestInit: RequestInit = {
    ...init,
    headers,
    body: body === undefined ? undefined : isForm ? (body as FormData) : JSON.stringify(body),
  };

  let response = await fetch(url, requestInit);

  // An expired ID token is the one recoverable auth failure: refresh once, then retry.
  if (response.status === 401 && !skipAuth) {
    const refreshed = await resolveIdToken(true);
    if (refreshed) {
      headers.set('Authorization', `Bearer ${refreshed}`);
      response = await fetch(url, requestInit);
    }
  }

  if (!response.ok) {
    throw new ApiError(await readErrorEnvelope(response), response.status);
  }

  const contentType = response.headers.get('content-type');
  if (contentType?.includes('application/json')) {
    return (await response.json()) as T;
  }
  return undefined as T;
}

/** Pre-configured methods */
export const apiClient = {
  get: <T>(path: string, options?: ApiRequestOptions) =>
    apiFetch<T>(path, { ...options, method: 'GET' }),

  post: <T>(path: string, body?: unknown, options?: ApiRequestOptions) =>
    apiFetch<T>(path, { ...options, method: 'POST', body }),

  put: <T>(path: string, body?: unknown, options?: ApiRequestOptions) =>
    apiFetch<T>(path, { ...options, method: 'PUT', body }),

  patch: <T>(path: string, body?: unknown, options?: ApiRequestOptions) =>
    apiFetch<T>(path, { ...options, method: 'PATCH', body }),

  delete: <T>(path: string, options?: ApiRequestOptions) =>
    apiFetch<T>(path, { ...options, method: 'DELETE' }),
};

export default apiClient;
