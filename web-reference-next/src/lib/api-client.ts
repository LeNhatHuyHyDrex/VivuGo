/**
 * VivuGo — API Client (web frontend)
 *
 * Thin wrapper around fetch for backend communication.
 * - Base URL from NEXT_PUBLIC_API_URL env (defaults to http://localhost:3000/v1)
 * - Auto-injects the Firebase ID token for protected backend routes
 * - Returns typed responses or throws ApiError with envelope shape
 * - Handles request ID propagation for tracing
 */

const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000/v1';

/** Error envelope matching docs/api/API_CONTRACT.md §1.6 */
export interface ApiErrorEnvelope {
  error: {
    code: string;
    message: string;
    details?: Array<{ message?: string; field?: string }>;
    request_id?: string;
    retryable: boolean;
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
    this.retryable = envelope.error.retryable;
  }
}

/**
 * True when a request was rejected for authentication/authorization reasons.
 * The backend RBAC returns 404 (not 403) for denied permissions per
 * docs/api/RBAC_MATRIX.md §3.5, so 401/403/404 are all treated as "sign in
 * with an authorized account" here.
 */
export function isAuthRequiredError(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    (error.status === 401 || error.status === 403 || error.status === 404)
  );
}

interface FetchOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  params?: Record<string, string | undefined>;
  /** Skip auth header injection (for public endpoints) */
  skipAuth?: boolean;
}

/**
 * Perform an authenticated API request.
 * Automatically injects the Firebase ID token when a browser user is signed in.
 */
async function apiFetch<T>(path: string, options: FetchOptions = {}): Promise<T> {
  const { body, params, skipAuth = false, ...fetchOptions } = options;

  // Build URL with query params
  let url = `${API_BASE}${path}`;
  if (params && Object.keys(params).length > 0) {
    const searchParams = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined) searchParams.set(key, value);
    }
    const qs = searchParams.toString();
    if (qs) url += `?${qs}`;
  }

  // Build headers
  const headers = new Headers(fetchOptions.headers as HeadersInit);
  headers.set('Content-Type', 'application/json');

  // Lazy import keeps browser-only Firebase Auth code out of server execution.
  if (!skipAuth && typeof window !== 'undefined') {
    try {
      const { firebaseAuth } = await import('./firebase');
      const token = await firebaseAuth.currentUser?.getIdToken();
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }
    } catch {
      // Supabase client not available — proceed unauthenticated
    }
  }

  const response = await fetch(url, {
    ...fetchOptions,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  // Handle error responses
  if (!response.ok) {
    let envelope: ApiErrorEnvelope;
    try {
      envelope = await response.json();
    } catch {
      envelope = {
        error: {
          code: 'INTERNAL_ERROR',
          message: `Request failed with status ${response.status}`,
          retryable: response.status >= 500,
        },
      };
    }
    throw new ApiError(envelope, response.status);
  }

  // Handle empty responses (204 No Content)
  const contentType = response.headers.get('content-type');
  if (contentType?.includes('application/json')) {
    return response.json() as Promise<T>;
  }
  return undefined as T;
}

/** Pre-configured methods */
export const apiClient = {
  get: <T>(path: string, options?: FetchOptions) =>
    apiFetch<T>(path, { ...options, method: 'GET' }),

  post: <T>(path: string, body?: unknown, options?: FetchOptions) =>
    apiFetch<T>(path, { ...options, method: 'POST', body }),

  put: <T>(path: string, body?: unknown, options?: FetchOptions) =>
    apiFetch<T>(path, { ...options, method: 'PUT', body }),

  patch: <T>(path: string, body?: unknown, options?: FetchOptions) =>
    apiFetch<T>(path, { ...options, method: 'PATCH', body }),

  delete: <T>(path: string, options?: FetchOptions) =>
    apiFetch<T>(path, { ...options, method: 'DELETE' }),
};

export default apiClient;
