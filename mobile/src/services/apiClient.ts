import * as SecureStore from 'expo-secure-store';
import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';
import {
  getDefaultConsent,
  isSessionPersistenceAllowed,
  JWT_SECURESTORE_KEY,
  type PrivacyConsentState,
} from './privacyConsent';

export class ApiRequestError extends Error {
  readonly status: number;
  readonly fieldErrors: Record<string, string>;

  constructor(status: number, message: string, fieldErrors: Record<string, string> = {}) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

let inMemoryJwtToken: string | null = null;
let onUnauthorizedCallback: (() => void) | null = null;

export function setOnUnauthorizedHandler(handler: (() => void) | null): void {
  onUnauthorizedCallback = handler;
}

export function getAuthToken(): string | null {
  return inMemoryJwtToken;
}

export async function hydrateAuthToken(consent: PrivacyConsentState): Promise<string | null> {
  if (!isSessionPersistenceAllowed(consent)) {
    inMemoryJwtToken = null;
    try {
      await SecureStore.deleteItemAsync(JWT_SECURESTORE_KEY);
    } catch {
      // ignore
    }
    return null;
  }
  try {
    const stored = await SecureStore.getItemAsync(JWT_SECURESTORE_KEY);
    inMemoryJwtToken = stored ?? null;
    return inMemoryJwtToken;
  } catch {
    return inMemoryJwtToken;
  }
}

export async function setAuthToken(
  token: string | null,
  consent: PrivacyConsentState = getDefaultConsent(),
  persistAllowed = true,
): Promise<void> {
  inMemoryJwtToken = token;
  try {
    if (!token || !persistAllowed || !isSessionPersistenceAllowed(consent)) {
      await SecureStore.deleteItemAsync(JWT_SECURESTORE_KEY);
    } else {
      await SecureStore.setItemAsync(JWT_SECURESTORE_KEY, token);
    }
  } catch {
    // ignore SecureStore errors
  }
}

export interface ApiRequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  headers?: Record<string, string>;
  timeoutMs?: number;
  skipAuth?: boolean;
}

export async function apiRequest<T>(
  baseUrl: string,
  path: string,
  options: ApiRequestOptions = {},
): Promise<T> {
  const { method = 'GET', body, headers = {}, timeoutMs = 12000, skipAuth = false } = options;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const reqHeaders: Record<string, string> = {
    Accept: 'application/json',
    ...headers,
  };
  if (body !== undefined) {
    reqHeaders['Content-Type'] = 'application/json';
  }
  if (!skipAuth && inMemoryJwtToken) {
    reqHeaders.Authorization = `Bearer ${inMemoryJwtToken}`;
  }

  try {
    const cleanBase = baseUrl.replace(/\/+$/, '');
    const cleanPath = path.startsWith('/') ? path : `/${path}`;
    const res = await fetch(`${cleanBase}${cleanPath}`, {
      method,
      headers: reqHeaders,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });

    if (!res.ok) {
      let msg = `Yêu cầu thất bại (HTTP ${res.status})`;
      let fieldErrors: Record<string, string> = {};
      try {
        const errBody = (await res.json()) as { message?: string; fieldErrors?: Record<string, string> };
        if (errBody?.message) msg = errBody.message;
        if (errBody?.fieldErrors) fieldErrors = errBody.fieldErrors;
      } catch {
        // non-JSON response
      }
      if (res.status === 429 && msg.startsWith('Yêu cầu thất bại')) {
        msg = 'Thao tác quá nhanh (vượt giới hạn). Vui lòng đợi ít giây rồi thử lại.';
      }
      if (res.status === 401 && !skipAuth) {
        onUnauthorizedCallback?.();
      }
      throw new ApiRequestError(res.status, msg, fieldErrors);
    }

    if (res.status === 204) {
      return undefined as T;
    }
    return (await res.json()) as T;
  } catch (err) {
    if (err instanceof ApiRequestError) {
      throw err;
    }
    if ((err as { name?: string })?.name === 'AbortError') {
      throw new ApiRequestError(0, 'Hết thời gian kết nối máy chủ (12 giây). Vui lòng kiểm tra Wi-Fi/Tailscale.');
    }
    throw new ApiRequestError(
      0,
      'Không kết nối được tới Backend :8080. Kiểm tra Wi-Fi chung mạng hoặc chuyển chế độ Tailscale HTTPS trong Cài đặt.',
    );
  } finally {
    clearTimeout(timer);
  }
}

export function applyBackendFieldErrors<T extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<T>,
  validKeys?: readonly string[],
): string | null {
  if (!(error instanceof ApiRequestError)) {
    return error instanceof Error ? error.message : 'Có lỗi xảy ra';
  }
  for (const [field, msg] of Object.entries(error.fieldErrors ?? {})) {
    if (!validKeys || validKeys.includes(field)) {
      setError(field as Path<T>, { type: 'server', message: msg });
    }
  }
  return error.message;
}
