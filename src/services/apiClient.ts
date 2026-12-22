import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';
import type { AdminPermission, ManagedRegion, UserRole } from '../types/domain';

export interface BackendUserDto {
  id: string;
  email: string;
  phone: string;
  fullName: string;
  role: UserRole;
  accountStatus: 'ACTIVE' | 'PENDING_APPROVAL' | 'LOCKED';
  isSuperAdmin: boolean;
  permissions: AdminPermission[];
  mustChangePassword: boolean;
  assignedHubId?: string | null;
  managedRegion?: ManagedRegion | null;
}

export interface BackendCustomerSummaryDto {
  id: string;
  email: string;
  phone: string;
  fullName: string;
  accountStatus: 'ACTIVE' | 'PENDING_APPROVAL' | 'LOCKED';
  rejectionReason?: string | null;
  tier: 'INDIVIDUAL' | 'SHOP' | 'ENTERPRISE';
  companyName?: string | null;
  taxCode?: string | null;
  discountRate: number;
  creditLimit: number;
  currentDebt: number;
  bankName: string;
  bankAccountNumber: string;
  orderCount: number;
}

export interface ApiErrorPayload {
  message: string;
  fieldErrors?: Record<string, string>;
}

export class ApiRequestError extends Error {
  readonly status: number;
  readonly fieldErrors: Record<string, string>;

  constructor(
    status: number,
    message: string,
    fieldErrors: Record<string, string> = {},
  ) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

const TOKEN_STORAGE_KEY = 'sfd_jwt_token_v1';

export function getAuthToken(): string | null {
  try {
    return window.localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setAuthToken(token: string | null): void {
  try {
    if (token) {
      window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      window.localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // ignore storage quota errors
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
  const entries = Object.entries(error.fieldErrors ?? {});
  for (const [field, msg] of entries) {
    if (!validKeys || validKeys.includes(field)) {
      setError(field as Path<T>, { type: 'server', message: msg });
    }
  }
  return error.message;
}

async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const token = getAuthToken();
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(path, { ...options, headers });
  let data: unknown = null;
  try {
    const text = await res.text();
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }

  if (!res.ok) {
    const payload = (data ?? {}) as Partial<ApiErrorPayload>;
    throw new ApiRequestError(
      res.status,
      payload.message || `Yêu cầu thất bại (HTTP ${res.status})`,
      payload.fieldErrors ?? {},
    );
  }
  return data as T;
}

export const backendApi = {
  login(identifier: string, password: string) {
    return apiFetch<{ token: string; message: string; user: BackendUserDto }>(
      '/api/auth/login',
      {
        method: 'POST',
        body: JSON.stringify({ identifier, password }),
      },
    );
  },

  register(payload: Record<string, unknown>) {
    return apiFetch<{ token: string | null; message: string; user: BackendUserDto }>(
      '/api/auth/register',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    );
  },

  changePassword(currentPassword: string, newPassword: string) {
    return apiFetch<BackendUserDto>('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    });
  },

  createOrder(payload: Record<string, unknown>) {
    return apiFetch<Record<string, unknown>>('/api/orders', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  importOrders(orders: Record<string, unknown>[]) {
    return apiFetch<Record<string, unknown>[]>('/api/orders/import', {
      method: 'POST',
      body: JSON.stringify({ orders }),
    });
  },

  listSubAdmins() {
    return apiFetch<BackendUserDto[]>('/api/admin/sub-admins');
  },

  listUsersByRole(role: 'DRIVER' | 'OPERATIONS_STAFF' | 'CUSTOMER' | 'ADMIN') {
    return apiFetch<BackendUserDto[]>(`/api/admin/users?role=${encodeURIComponent(role)}`);
  },

  listCustomers() {
    return apiFetch<BackendCustomerSummaryDto[]>('/api/admin/customers');
  },

  createSubAdmin(payload: Record<string, unknown>) {
    return apiFetch<BackendUserDto>('/api/admin/sub-admins', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateSubAdmin(id: string, payload: Record<string, unknown>) {
    return apiFetch<BackendUserDto>(`/api/admin/sub-admins/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  createInternalAccount(payload: Record<string, unknown>) {
    return apiFetch<BackendUserDto>('/api/admin/internal-accounts', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  approveUser(id: string, reason?: string) {
    return apiFetch<BackendUserDto>(`/api/admin/users/${id}/approve`, {
      method: 'PATCH',
      body: JSON.stringify({ reason: reason ?? '' }),
    });
  },

  lockUser(id: string, reason: string) {
    return apiFetch<BackendUserDto>(`/api/admin/users/${id}/lock`, {
      method: 'PATCH',
      body: JSON.stringify({ reason }),
    });
  },

  fetchPublicTracking(waybillCode: string) {
    return apiFetch<Record<string, unknown>>(
      `/api/public/tracking/${encodeURIComponent(waybillCode)}`,
    );
  },
};
