import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';
import type {
  AdminPermission,
  AuditLog,
  HeroBanner,
  Hub,
  ManagedRegion,
  NewsArticle,
  PricingModel,
  RoadVehicleType,
  UserRole,
  ZoneType,
} from '../types/domain';

export interface BackendPricingRuleDto {
  id: string;
  code: string;
  pricingModel: PricingModel;
  zoneType: ZoneType;
  vehicleType: RoadVehicleType;
  minUnit: number;
  maxUnit: number;
  basePrice: number;
  stepUnit: number;
  stepPrice: number;
  volumetricDivisor: number;
  active: boolean;
}

export interface BackendSurchargeConfigDto {
  id: string;
  configKey: string;
  label: string;
  category: 'SPEED' | 'CARGO' | 'FUEL' | 'DISCOUNT' | 'INSURANCE' | 'COD';
  configValue: number;
  minFee?: number | null;
  unit: 'MULTIPLIER' | 'VND' | 'PERCENT';
}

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
  customerTier?: 'INDIVIDUAL' | 'SHOP' | 'ENTERPRISE' | null;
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

export interface AiConfigStatusDto {
  provider: string;
  modelName: string;
  hasApiKey: boolean;
  maskedApiKey?: string | null;
  chatbotEnabled: boolean;
  mcpEnabled: boolean;
  updatedBy?: string | null;
  updatedAt?: string | null;
}

export interface CacheTelemetryDto {
  l1Ram: {
    engine: string;
    datasets: string[];
    totalEntries: number;
    hits: number;
    misses: number;
    caches: Record<string, { entries: number; hits: number; misses: number }>;
  };
  l2Redis: {
    engine: string;
    redisConnected: boolean;
    datasets: string[];
    fallbackEntries: number;
    hits: number;
    misses: number;
    writes: number;
    evictions: number;
  };
}

export interface AiChatTurnDto {
  role: 'user' | 'assistant';
  content: string;
}

export interface AiChatMessageDto {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  engineUsed?: string;
  toolsInvoked?: string[];
  extractedOrder?: Record<string, unknown> | null;
  createdAt?: string;
}

export interface AiChatResponseDto {
  reply: string;
  engineUsed: string;
  toolsInvoked: string[];
  extractedOrder?: Record<string, unknown> | null;
  suggestions?: string[];
}

export interface BackendOrderDto {
  id: string;
  waybillCode: string;
  customerId: string;
  originProvinceId: string;
  destProvinceId: string;
  senderName: string;
  senderPhone: string;
  senderAddress: string;
  receiverName: string;
  receiverPhone: string;
  receiverAddress: string;
  receiverLat: number;
  receiverLng: number;
  lengthCm: number;
  widthCm: number;
  heightCm: number;
  actualWeightKg: number;
  chargeableWeightKg: number;
  cargoType: string;
  serviceSpeed: string;
  deliveryModel: string;
  feePayer: string;
  vehicleType: string;
  pricingModel: string;
  zoneType: string;
  standardDistanceKm: number;
  declaredValue: number;
  codAmount: number;
  totalShippingFee: number;
  status: string;
  failedAttempts: number;
  codSettlementId: string | null;
  etaLabel: string;
  estimatedDeliveryAt?: string | null;
  originHubId?: string | null;
  destHubId?: string | null;
  b2b2cStage?: string | null;
  stampCode?: string | null;
  originStocked?: boolean;
  destStocked?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PublicTrackingResponseDto {
  waybillCode: string;
  status: string;
  originProvinceId?: string;
  destProvinceId?: string;
  senderName: string;
  senderPhone: string;
  senderAddress?: string;
  receiverName: string;
  receiverPhone: string;
  receiverAddress?: string;
  cargoType?: string;
  serviceSpeed?: string;
  vehicleType?: string;
  standardDistanceKm?: number;
  chargeableWeightKg?: number;
  codAmount?: number | null;
  totalShippingFee?: number | null;
  financialsRedacted?: boolean;
  etaLabel: string;
  createdAt?: string;
  estimatedDeliveryAt?: string;
  routeTier?: 'SHORT' | 'LONG';
  routeTierLabel?: string;
  totalSlaHours?: number;
  elapsedHours?: number;
  slaProgressPct?: number;
  arrived?: boolean;
  arrivedAtDestHub?: boolean;
  updatedAt?: string;
  serverTime?: string;
  legs: Array<{
    id: string;
    orderId: string;
    waybillCode: string;
    legSequence: number;
    legType: 'FIRST_MILE' | 'INTER_PROVINCE' | 'LAST_MILE';
    fromProvinceId: string;
    toProvinceId: string;
    fromLabel: string;
    toLabel: string;
    district?: string | null;
    status: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED';
    selectedRouteName?: string | null;
    selectedDistanceKm?: number | null;
    selectedEtaMinutes?: number | null;
  }>;
  histories: Array<{
    id: string;
    orderId: string;
    status: string;
    title: string;
    description: string;
    actorName: string;
    location: string;
    createdAt: string;
  }>;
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

import { isSessionPersistenceAllowed } from '../utils/cookieConsentStorage';

const TOKEN_STORAGE_KEY = 'sfd_jwt_token_v1';

export function getAuthToken(): string | null {
  try {
    if (isSessionPersistenceAllowed()) {
      return (
        window.localStorage.getItem(TOKEN_STORAGE_KEY) ??
        window.sessionStorage.getItem(TOKEN_STORAGE_KEY)
      );
    }
    window.localStorage.removeItem(TOKEN_STORAGE_KEY);
    return window.sessionStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setAuthToken(
  token: string | null,
  persistAcrossBrowser = true,
): void {
  try {
    if (!token) {
      window.localStorage.removeItem(TOKEN_STORAGE_KEY);
      window.sessionStorage.removeItem(TOKEN_STORAGE_KEY);
      return;
    }
    if (persistAcrossBrowser && isSessionPersistenceAllowed()) {
      window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
      window.sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    } else {
      window.sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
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
    const fallbackMessage =
      res.status >= 500
        ? 'Không thể kết nối tới máy chủ Backend (có thể đang khởi động lại). Vui lòng thử lại sau vài giây.'
        : `Yêu cầu thất bại (HTTP ${res.status})`;
    throw new ApiRequestError(
      res.status,
      payload.message || fallbackMessage,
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

  forgotPassword(email: string) {
    return apiFetch<{ message: string; email: string; expiresInMinutes: number }>(
      '/api/auth/forgot-password',
      {
        method: 'POST',
        body: JSON.stringify({ email }),
      },
    );
  },

  resetPasswordWithOtp(payload: {
    email: string;
    otp: string;
    newPassword: string;
  }) {
    return apiFetch<{ message: string; email: string; expiresInMinutes: number }>(
      '/api/auth/reset-password',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    );
  },

  listOrders() {
    return apiFetch<BackendOrderDto[]>('/api/orders');
  },

  createOrder(payload: Record<string, unknown>) {
    return apiFetch<BackendOrderDto>('/api/orders', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  importOrders(orders: Record<string, unknown>[]) {
    return apiFetch<BackendOrderDto[]>('/api/orders/import', {
      method: 'POST',
      body: JSON.stringify({ orders }),
    });
  },

  updateOrderReceiver(
    orderId: string,
    payload: { receiverName: string; receiverPhone: string; receiverAddress: string },
  ) {
    return apiFetch<BackendOrderDto>(
      `/api/orders/${encodeURIComponent(orderId)}/receiver`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      },
    );
  },

  cancelOrder(orderId: string) {
    return apiFetch<BackendOrderDto>(
      `/api/orders/${encodeURIComponent(orderId)}/cancel`,
      {
        method: 'POST',
      },
    );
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

  getPublicAiStatus() {
    return apiFetch<AiConfigStatusDto>('/api/public/ai-status');
  },

  getAdminAiConfig() {
    return apiFetch<{
      config: AiConfigStatusDto;
      cacheTelemetry: CacheTelemetryDto;
    }>('/api/admin/ai-config');
  },

  updateAdminAiConfig(payload: {
    modelName: string;
    apiKey?: string;
    clearApiKey?: boolean;
    chatbotEnabled: boolean;
    mcpEnabled: boolean;
  }) {
    return apiFetch<AiConfigStatusDto>('/api/admin/ai-config', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  testAdminAiConnection(override?: { apiKey?: string; modelName?: string }) {
    return apiFetch<{ ok: boolean; mode: string; message: string }>(
      '/api/admin/ai-config/test',
      {
        method: 'POST',
        body: override ? JSON.stringify(override) : undefined,
      },
    );
  },

  clearAdminCaches() {
    return apiFetch<{ message: string; cacheTelemetry: CacheTelemetryDto }>(
      '/api/admin/cache/clear',
      { method: 'POST' },
    );
  },

  chatWithAi(payload: {
    message: string;
    history?: AiChatTurnDto[];
    sessionId?: string;
    apiKey?: string;
  }) {
    const headers: Record<string, string> = {};
    if (payload.apiKey?.trim()) {
      headers['X-Gemini-Api-Key'] = payload.apiKey.trim();
    }
    return apiFetch<AiChatResponseDto>('/api/ai/chat', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        message: payload.message,
        history: payload.history ?? [],
        sessionId: payload.sessionId,
      }),
    });
  },

  getAiHistory(sessionId?: string) {
    const q = sessionId ? `?sessionId=${encodeURIComponent(sessionId)}` : '';
    return apiFetch<AiChatMessageDto[]>(`/api/ai/history${q}`);
  },

  clearAiHistory(sessionId?: string) {
    const q = sessionId ? `?sessionId=${encodeURIComponent(sessionId)}` : '';
    return apiFetch<{ ok: boolean; message: string }>(`/api/ai/history${q}`, {
      method: 'DELETE',
    });
  },

  parseOrderWithAi(text: string) {
    return apiFetch<Record<string, unknown>>('/api/ai/parse-order', {
      method: 'POST',
      body: JSON.stringify({ text }),
    });
  },

  listPublicBanners() {
    return apiFetch<HeroBanner[]>('/api/public/banners');
  },

  listPublicNews() {
    return apiFetch<NewsArticle[]>('/api/public/news');
  },

  getPublicNewsBySlug(slug: string) {
    return apiFetch<NewsArticle>(`/api/public/news/${encodeURIComponent(slug)}`);
  },

  getCaptcha() {
    return apiFetch<{
      captchaId: string;
      imageSvg: string;
      expiresInSeconds: number;
    }>('/api/public/captcha');
  },

  verifyTracking(payload: {
    waybillCode: string;
    phoneLast4: string;
    captchaId: string;
    captchaCode: string;
  }) {
    return apiFetch<{
      verified: boolean;
      waybillCode: string;
      trackingToken: string;
      expiresInSeconds: number;
      tracking: PublicTrackingResponseDto;
    }>('/api/public/tracking/verify', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  trackWaybill(waybillCode: string, trackingToken?: string | null) {
    const headers: Record<string, string> = {};
    if (trackingToken) {
      headers['X-Tracking-Token'] = trackingToken;
    }
    return apiFetch<PublicTrackingResponseDto>(
      `/api/public/tracking/${encodeURIComponent(waybillCode.trim().toUpperCase())}`,
      { headers },
    );
  },

  recommendB2b2cHubs(params: {
    originProvinceId: string;
    destProvinceId: string;
    senderLat?: number;
    senderLng?: number;
    receiverLat?: number;
    receiverLng?: number;
  }) {
    const q = new URLSearchParams({
      originProvinceId: params.originProvinceId,
      destProvinceId: params.destProvinceId,
    });
    if (params.senderLat != null) q.set('senderLat', String(params.senderLat));
    if (params.senderLng != null) q.set('senderLng', String(params.senderLng));
    if (params.receiverLat != null) q.set('receiverLat', String(params.receiverLat));
    if (params.receiverLng != null) q.set('receiverLng', String(params.receiverLng));
    return apiFetch<{
      originHub: Record<string, unknown> | null;
      originDistanceKm: number;
      destHubs: Array<{ hub: Record<string, unknown>; distanceKm: number }>;
    }>(`/api/b2b2c/recommend-hubs?${q.toString()}`);
  },

  b2b2cOriginApprove(orderId: string, driver1Id?: string) {
    return apiFetch<Record<string, unknown>>(
      `/api/b2b2c/orders/${encodeURIComponent(orderId)}/origin-approve`,
      { method: 'POST', body: JSON.stringify({ driver1Id }) },
    );
  },

  b2b2cAcceptLeg(legId: string) {
    return apiFetch<Record<string, unknown>>(
      `/api/b2b2c/legs/${encodeURIComponent(legId)}/accept`,
      { method: 'POST' },
    );
  },

  b2b2cPickupFromShop(orderId: string) {
    return apiFetch<Record<string, unknown>>(
      `/api/b2b2c/orders/${encodeURIComponent(orderId)}/pickup-from-shop`,
      { method: 'POST' },
    );
  },

  b2b2cOriginInspectStock(
    orderId: string,
    payload: { passed: boolean; stampCode?: string; note?: string },
  ) {
    return apiFetch<Record<string, unknown>>(
      `/api/b2b2c/orders/${encodeURIComponent(orderId)}/origin-inspect-stock`,
      { method: 'POST', body: JSON.stringify(payload) },
    );
  },

  b2b2cOriginDispatchDest(
    orderId: string,
    payload: { destHubId: string; driver2Id?: string },
  ) {
    return apiFetch<Record<string, unknown>>(
      `/api/b2b2c/orders/${encodeURIComponent(orderId)}/origin-dispatch-dest`,
      { method: 'POST', body: JSON.stringify(payload) },
    );
  },

  b2b2cPickupOriginHub(orderId: string) {
    return apiFetch<Record<string, unknown>>(
      `/api/b2b2c/orders/${encodeURIComponent(orderId)}/pickup-origin-hub`,
      { method: 'POST' },
    );
  },

  b2b2cDropoffDestHub(orderId: string) {
    return apiFetch<Record<string, unknown>>(
      `/api/b2b2c/orders/${encodeURIComponent(orderId)}/dropoff-dest-hub`,
      { method: 'POST' },
    );
  },

  b2b2cDestInspectStock(
    orderId: string,
    payload: { scannedStampCode: string; conditionOk: boolean; note?: string },
  ) {
    return apiFetch<Record<string, unknown>>(
      `/api/b2b2c/orders/${encodeURIComponent(orderId)}/dest-inspect-stock`,
      { method: 'POST', body: JSON.stringify(payload) },
    );
  },

  b2b2cDestPublishLastMile(orderId: string, driver3Id?: string) {
    return apiFetch<Record<string, unknown>>(
      `/api/b2b2c/orders/${encodeURIComponent(orderId)}/dest-publish-lastmile`,
      { method: 'POST', body: JSON.stringify({ driver3Id }) },
    );
  },

  b2b2cLastMilePickup(orderId: string) {
    return apiFetch<Record<string, unknown>>(
      `/api/b2b2c/orders/${encodeURIComponent(orderId)}/lastmile-pickup`,
      { method: 'POST' },
    );
  },

  b2b2cDeliver(
    orderId: string,
    payload: {
      podImageUrl?: string;
      podNote?: string;
      codCollected: boolean;
      lat?: number;
      lng?: number;
    },
  ) {
    return apiFetch<Record<string, unknown>>(
      `/api/b2b2c/orders/${encodeURIComponent(orderId)}/deliver`,
      { method: 'POST', body: JSON.stringify(payload) },
    );
  },

  b2b2cSync() {
    return apiFetch<{
      legs: Array<{
        id: string;
        orderId: string;
        waybillCode: string;
        legSequence: number;
        legType: string;
        fromProvinceId: string;
        toProvinceId: string;
        fromLabel: string;
        toLabel: string;
        district?: string | null;
        hubId?: string | null;
        driverId?: string | null;
        manifestId?: string | null;
        status: string;
        selectedRouteName?: string | null;
        selectedDistanceKm?: number | null;
        selectedEtaMinutes?: number | null;
        acceptedAt?: string | null;
      }>;
      hubStocks: Record<string, number>;
      driverProfiles: Array<{
        id: string;
        userId: string;
        homeProvinceId: string;
        homeHubId: string;
        vehicleType: string;
        plateNumber: string;
        licenseNumber: string;
        maxWeightKg: number;
        maxVolumeCbm: number;
        available?: boolean;
        isAvailable?: boolean;
        gplxDocName?: string | null;
        vehicleDocName?: string | null;
        submittedAt?: string | null;
      }>;
      driverUsers: Array<{
        id: string;
        email: string;
        phone: string;
        fullName: string;
        role: string;
        accountStatus: string;
      }>;
    }>('/api/b2b2c/sync');
  },

  getPublicBootstrap() {
    return apiFetch<{
      brand: string;
      hubs: Hub[];
      pricingRules?: BackendPricingRuleDto[];
      surchargeConfigs?: BackendSurchargeConfigDto[];
    }>('/api/public/bootstrap');
  },

  listAdminPricingRules() {
    return apiFetch<BackendPricingRuleDto[]>('/api/admin/pricing/rules');
  },

  listAdminSurcharges() {
    return apiFetch<BackendSurchargeConfigDto[]>('/api/admin/pricing/surcharges');
  },

  listAdminAuditLogs() {
    return apiFetch<AuditLog[]>('/api/admin/audit-logs');
  },

  createAdminPricingRule(payload: Omit<BackendPricingRuleDto, 'id'>) {
    return apiFetch<BackendPricingRuleDto>('/api/admin/pricing/rules', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateAdminPricingRule(id: string, payload: Omit<BackendPricingRuleDto, 'id'>) {
    return apiFetch<BackendPricingRuleDto>(
      `/api/admin/pricing/rules/${encodeURIComponent(id)}`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      },
    );
  },

  updateAdminSurcharge(
    id: string,
    payload: { configValue: number; minFee?: number | null },
  ) {
    return apiFetch<BackendSurchargeConfigDto>(
      `/api/admin/pricing/surcharges/${encodeURIComponent(id)}`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      },
    );
  },

  listAdminBanners() {
    return apiFetch<HeroBanner[]>('/api/admin/cms/banners');
  },

  createAdminBanner(payload: Omit<HeroBanner, 'id' | 'updatedBy' | 'updatedAt'>) {
    return apiFetch<HeroBanner>('/api/admin/cms/banners', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateAdminBanner(
    id: string,
    payload: Omit<HeroBanner, 'id' | 'updatedBy' | 'updatedAt'>,
  ) {
    return apiFetch<HeroBanner>(`/api/admin/cms/banners/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  toggleAdminBanner(id: string) {
    return apiFetch<HeroBanner>(
      `/api/admin/cms/banners/${encodeURIComponent(id)}/toggle`,
      { method: 'PATCH' },
    );
  },

  deleteAdminBanner(id: string) {
    return apiFetch<{ message: string }>(
      `/api/admin/cms/banners/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
    );
  },

  listAdminNews() {
    return apiFetch<NewsArticle[]>('/api/admin/cms/news');
  },

  createAdminNews(payload: Omit<NewsArticle, 'id' | 'slug'> & { slug?: string }) {
    return apiFetch<NewsArticle>('/api/admin/cms/news', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateAdminNews(
    id: string,
    payload: Omit<NewsArticle, 'id' | 'slug'> & { slug?: string },
  ) {
    return apiFetch<NewsArticle>(`/api/admin/cms/news/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  toggleAdminNews(id: string) {
    return apiFetch<NewsArticle>(
      `/api/admin/cms/news/${encodeURIComponent(id)}/toggle`,
      { method: 'PATCH' },
    );
  },

  deleteAdminNews(id: string) {
    return apiFetch<{ message: string }>(
      `/api/admin/cms/news/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
    );
  },
};
