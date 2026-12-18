const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? '/api').replace(/\/+$/, '');
const TOKEN_KEY = 'pharmacy_token';

export const AUTH_UNAUTHORIZED_EVENT = 'auth:unauthorized';
export const AUTH_SUBSCRIPTION_EXPIRED_EVENT = 'auth:subscription-expired';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

let csrfTokenCache: string | null = null;
let csrfFetchPromise: Promise<string> | null = null;

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string): void {
  localStorage.setItem(TOKEN_KEY, token);
}

export function clearStoredToken(): void {
  localStorage.removeItem(TOKEN_KEY);
}

export function setCsrfToken(token: string | null): void {
  csrfTokenCache = token;
}

async function ensureCsrfToken(forceRefresh = false): Promise<string> {
  if (!forceRefresh && csrfTokenCache) {
    return csrfTokenCache;
  }
  if (!forceRefresh && csrfFetchPromise) {
    return csrfFetchPromise;
  }

  csrfFetchPromise = (async () => {
    const res = await fetch(`${API_BASE}/auth/csrf`, {
      method: 'GET',
      credentials: 'include',
    });
    if (!res.ok) {
      const errBody = (await res.json().catch(() => ({}))) as {
        error?: string;
        message?: string;
      };
      throw new ApiError(
        res.status,
        errBody.error ?? errBody.message ?? 'Unable to initialize CSRF protection token',
      );
    }
    const data = (await res.json()) as { csrfToken?: string };
    if (!data.csrfToken) {
      throw new ApiError(500, 'Server did not return a CSRF token');
    }
    csrfTokenCache = data.csrfToken;
    return data.csrfToken;
  })();

  try {
    return await csrfFetchPromise;
  } finally {
    csrfFetchPromise = null;
  }
}

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly code?: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function performFetch<T>(
  path: string,
  init: RequestInit,
  hasRetriedCsrf: boolean,
): Promise<T> {
  const method = (init.method ?? 'GET').toUpperCase();
  const isMutation = !SAFE_METHODS.has(method);

  const token = getStoredToken();
  const headers = new Headers(init.headers);
  if (!headers.has('Content-Type') && init.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (isMutation) {
    const csrfToken = await ensureCsrfToken(false);
    headers.set('X-CSRF-Token', csrfToken);
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    credentials: 'include',
    headers,
  });

  if (response.status === 401 && !path.startsWith('/auth/login')) {
    clearStoredToken();
    window.dispatchEvent(new Event(AUTH_UNAUTHORIZED_EVENT));
  }

  if (!response.ok) {
    const payload = (await response.json().catch(() => ({}))) as {
      error?: string;
      message?: string;
      warning?: string;
      code?: string;
      subscription?: unknown;
    };

    if (
      response.status === 403 &&
      payload.code === 'CSRF_TOKEN_INVALID' &&
      isMutation &&
      !hasRetriedCsrf
    ) {
      csrfTokenCache = null;
      await ensureCsrfToken(true);
      return performFetch<T>(path, init, true);
    }

    if (response.status === 403 && payload.code === 'SUBSCRIPTION_EXPIRED') {
      window.dispatchEvent(
        new CustomEvent(AUTH_SUBSCRIPTION_EXPIRED_EVENT, {
          detail: payload.subscription ?? null,
        }),
      );
    }

    throw new ApiError(
      response.status,
      payload.error ?? payload.message ?? 'Request failed',
      payload.warning ?? payload.code,
    );
  }

  const json = (await response.json()) as T;
  if (
    json &&
    typeof json === 'object' &&
    'csrfToken' in json &&
    typeof (json as { csrfToken?: unknown }).csrfToken === 'string'
  ) {
    csrfTokenCache = (json as { csrfToken: string }).csrfToken;
  }
  return json;
}

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  return performFetch<T>(path, init, false);
}
