/**
 * VivuGo Partner — Authenticated API client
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

/** Builds an error envelope from a raw (possibly non-JSON) upload response body. */
function envelopeFromText(body: string, status: number): ApiErrorEnvelope {
  try {
    const parsed = JSON.parse(body) as ApiErrorEnvelope | null;
    if (parsed && typeof parsed === 'object' && parsed.error) return parsed;
  } catch {
    // Fall through to a generic envelope.
  }
  return {
    error: {
      code: 'INTERNAL_ERROR',
      message: `Request failed with status ${status}`,
      retryable: status >= 500 || status === 429,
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
  headers.set('Content-Type', 'application/json');

  const token = skipAuth ? null : await resolveIdToken(false);
  if (token) headers.set('Authorization', `Bearer ${token}`);

  const requestInit: RequestInit = {
    ...init,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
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

/** Upload progress for a multipart request, reported as the browser sends the body. */
export interface UploadProgress {
  loaded: number;
  total: number;
  percent: number;
}

export interface SignedUploadTicket {
  cloudName: string;
  apiKey: string;
  timestamp: number;
  signature: string;
  folder: string;
  resourceType: 'image' | 'video' | 'raw';
  uploadUrl: string;
  uploadPreset?: string;
  maxBytes: number;
  allowedFormats: string[];
}

export interface CloudinaryUploadResult {
  public_id: string;
  secure_url: string;
  resource_type: string;
  format: string;
  width?: number;
  height?: number;
  bytes: number;
}

export interface UploadOptions {
  /** Called as the browser sends the multipart body (real upload progress). */
  onProgress?: (progress: UploadProgress) => void;
  /** Abort the in-flight upload. */
  signal?: AbortSignal;
}

/**
 * Upload a `multipart/form-data` body with real progress reporting.
 *
 * `fetch` cannot report upload progress, so this uses `XMLHttpRequest`. It injects the Firebase ID
 * token the same way `apiFetch` does and refreshes it once on HTTP 401. The `Content-Type` header is
 * intentionally left unset so the browser adds the multipart boundary.
 */
export async function cloudinaryUpload(
  ticket: SignedUploadTicket,
  file: File,
  options: UploadOptions = {}
): Promise<CloudinaryUploadResult> {
  if (file.size > ticket.maxBytes) throw new Error('Ảnh vượt quá dung lượng cho phép.');
  const rawFormat = file.name.split('.').pop()?.toLowerCase();
  const format = rawFormat === 'jpeg' && !ticket.allowedFormats.includes('jpeg') && ticket.allowedFormats.includes('jpg') ? 'jpg' : rawFormat;
  if (!format || !ticket.allowedFormats.includes(format)) throw new Error('Định dạng ảnh chưa được hỗ trợ.');
  const formData = new FormData();
  formData.append('file', file);
  formData.append('api_key', ticket.apiKey);
  formData.append('timestamp', String(ticket.timestamp));
  formData.append('signature', ticket.signature);
  formData.append('folder', ticket.folder);
  if (ticket.uploadPreset) formData.append('upload_preset', ticket.uploadPreset);
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', ticket.uploadUrl);
    xhr.upload.onprogress = (event) => {
      if (!event.lengthComputable) return;
      options.onProgress?.({ loaded: event.loaded, total: event.total, percent: Math.round((event.loaded / event.total) * 100) });
    };
    xhr.onload = () => {
      if (xhr.status < 200 || xhr.status >= 300) {
        reject(new Error('Cloudinary không nhận được ảnh. Bạn có thể thử lại.'));
        return;
      }
      try { resolve(JSON.parse(xhr.responseText) as CloudinaryUploadResult); }
      catch { reject(new Error('Phản hồi upload không hợp lệ.')); }
    };
    xhr.onerror = () => reject(new Error('Không kết nối được Cloudinary.'));
    xhr.onabort = () => reject(new DOMException('Upload aborted', 'AbortError'));
    options.signal?.addEventListener('abort', () => xhr.abort(), { once: true });
    xhr.send(formData);
  });
}

export async function apiUpload<T>(
  path: string,
  formData: FormData,
  options: UploadOptions = {}
): Promise<T> {
  const url = buildUrl(path);

  const send = (token: string | null) =>
    new Promise<{ status: number; body: string }>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', url);
      if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);
      if (options.onProgress) {
        xhr.upload.onprogress = (event) => {
          if (!event.lengthComputable) return;
          options.onProgress?.({
            loaded: event.loaded,
            total: event.total,
            percent: Math.round((event.loaded / event.total) * 100),
          });
        };
      }
      xhr.onload = () => resolve({ status: xhr.status, body: xhr.responseText });
      xhr.onerror = () =>
        reject(
          new ApiError(
            { error: { code: 'NETWORK_ERROR', message: 'Upload failed.', retryable: true } },
            0
          )
        );
      xhr.onabort = () => reject(new DOMException('Upload aborted', 'AbortError'));
      options.signal?.addEventListener('abort', () => xhr.abort(), { once: true });
      xhr.send(formData);
    });

  let result = await send(await resolveIdToken(false));
  if (result.status === 401) {
    const refreshed = await resolveIdToken(true);
    if (refreshed) result = await send(refreshed);
  }

  if (result.status < 200 || result.status >= 300) {
    throw new ApiError(envelopeFromText(result.body, result.status), result.status);
  }
  return result.body ? (JSON.parse(result.body) as T) : (undefined as T);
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

  /** Multipart upload with progress — used for private claim evidence. */
  upload: <T>(path: string, formData: FormData, options?: UploadOptions) =>
    apiUpload<T>(path, formData, options),
};

export default apiClient;
