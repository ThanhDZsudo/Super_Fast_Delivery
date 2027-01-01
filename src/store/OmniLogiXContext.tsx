import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { ReactNode } from 'react';
import type {
  AccountStatus,
  AdminPermission,
  AuditLog,
  B2b2cStage,
  CodSettlement,
  CustomerProfile,
  CustomerTier,
  DeliveryModel,
  DriverProfile,
  FeePayer,
  HeroBanner,
  Hub,
  ManagedRegion,
  Manifest,
  NewsArticle,
  Order,
  OrderStatus,
  PricingModel,
  PricingRule,
  Province,
  RoadVehicleType,
  RoutePoint,
  SavedAddress,
  ServiceSpeed,
  ShipmentLeg,
  User,
  CargoType,
} from '../types/domain';
import { createInitialSeedState, type OmniLogiXState } from '../data/seed';
import { INITIAL_HUBS } from '../data/hubs';
import { INITIAL_HERO_BANNERS, INITIAL_NEWS_ARTICLES } from '../data/seedCms';
import {
  calculatePricingQuote,
  validatePricingRuleOverlap,
} from '../domain/pricing';
import {
  canEditOrCancelOrder,
  canRescheduleFailedOrder,
  decomposeRoadLegs,
} from '../domain/stateMachine';
import { scoreAndCheckDriverForLegs } from '../domain/dispatch';
import { isValidVnPhone } from '../utils/format';
import { hashPasswordDigest, verifyPasswordDigest } from '../utils/passwordHash';
import {
  ApiRequestError,
  type BackendOrderDto,
  backendApi,
  getAuthToken,
  setAuthToken,
} from '../services/apiClient';
import {
  HANOI_LONG_BIEN_TO_CAU_GIAY_ROUTE,
  computeOrderSlaSpec,
  formatVnIsoFromMs,
  reconcileAllOrdersLifecycle,
  shiftIsoMinutesFromNow,
} from '../domain/trackingTelemetry';
import {
  buildDefaultStampCode,
  recommendDestHubCandidates,
  recommendNearestOriginHub,
} from '../domain/b2b2c';

import {
  TAB_SESSION_USER_KEY,
  isSessionPersistenceAllowed,
} from '../utils/cookieConsentStorage';

const STORAGE_KEY = 'sfd_state_v4';
const SYNC_CHANNEL_NAME = 'sfd_tracking_sync_v1';

export interface ActionResult<T = void> {
  ok: boolean;
  data?: T;
  error?: string;
  fieldErrors?: Record<string, string>;
}

export interface CreateOrderInput {
  originProvinceId: string;
  destProvinceId: string;
  senderName: string;
  senderPhone: string;
  senderAddress: string;
  receiverName: string;
  receiverPhone: string;
  receiverAddress: string;
  receiverLat?: number;
  receiverLng?: number;
  lengthCm: number;
  widthCm: number;
  heightCm: number;
  actualWeightKg: number;
  cargoType: CargoType;
  serviceSpeed: ServiceSpeed;
  deliveryModel: DeliveryModel;
  feePayer: FeePayer;
  vehicleType: RoadVehicleType;
  pricingModel: PricingModel;
  declaredValue: number;
  codAmount: number;
  deliveryDistanceKm?: number;
  note?: string;
}

interface OmniLogiXContextValue {
  state: OmniLogiXState;
  currentUser: User | null;
  currentCustomerProfile: CustomerProfile | null;
  currentDriverProfile: DriverProfile | null;
  hasPermission: (perm: AdminPermission) => boolean;
  loginWithCredentials: (
    identifier: string,
    password: string,
    rememberMe?: boolean,
  ) => ActionResult<User>;
  loginRemoteOrLocal: (
    identifier: string,
    password: string,
    rememberMe?: boolean,
  ) => Promise<ActionResult<User>>;
  logout: () => void;
  changePasswordAsync: (
    currentPassword: string,
    newPassword: string,
  ) => Promise<ActionResult<User>>;
  registerCustomer: (payload: {
    fullName: string;
    email: string;
    phone: string;
    password: string;
    tier: CustomerTier;
    companyName?: string;
    taxCode?: string;
    bankName?: string;
    bankAccountNumber?: string;
  }) => ActionResult<User>;
  registerDriver: (payload: {
    fullName: string;
    email: string;
    phone: string;
    password: string;
    homeProvinceId: string;
    vehicleType: RoadVehicleType;
    plateNumber: string;
    licenseNumber: string;
    maxWeightKg: number;
    maxVolumeCbm: number;
    gplxDocName?: string;
    vehicleDocName?: string;
  }) => ActionResult<User>;
  registerOperationsStaff: (payload: {
    fullName: string;
    email: string;
    phone: string;
    password: string;
    assignedHubId: string;
  }) => ActionResult<User>;
  registerAccountAsync: (payload: {
    role: 'CUSTOMER' | 'DRIVER' | 'OPERATIONS_STAFF';
    fullName: string;
    email: string;
    phone: string;
    password: string;
    tier?: CustomerTier;
    companyName?: string;
    taxCode?: string;
    homeProvinceId?: string;
    assignedHubId?: string;
    vehicleType?: RoadVehicleType;
    plateNumber?: string;
    licenseNumber?: string;
    maxWeightKg?: number;
    maxVolumeCbm?: number;
  }) => Promise<ActionResult<User>>;
  createOrder: (input: CreateOrderInput) => ActionResult<Order>;
  bulkCreateOrders: (inputs: CreateOrderInput[]) => ActionResult<Order[]>;
  updateOrderReceiver: (
    orderId: string,
    patch: { receiverName: string; receiverPhone: string; receiverAddress: string },
  ) => ActionResult<void>;
  cancelOrder: (orderId: string) => ActionResult<void>;
  setActiveOpsHub: (hubId: string) => void;
  scanHubOrder: (
    waybillCode: string,
    mode: 'INBOUND' | 'OUTBOUND',
  ) => ActionResult<{ order: Order; message: string }>;
  createManifest: (payload: {
    destProvinceId: string;
    driverId: string;
    orderIds: string[];
  }) => ActionResult<Manifest>;
  addOrderToManifest: (manifestId: string, waybillCode: string) => ActionResult<void>;
  removeOrderFromManifest: (manifestId: string, orderId: string) => void;
  sealAndDepartManifest: (manifestId: string) => ActionResult<void>;
  arriveManifest: (manifestId: string) => ActionResult<void>;
  assignLegsToDriver: (driverId: string, legIds: string[]) => ActionResult<void>;
  toggleDriverAvailability: (driverId?: string) => void;
  selectDriverRoute: (
    legId: string,
    route: {
      routeName: string;
      distanceKm: number;
      etaMinutes: number;
      polyline: RoutePoint[];
      customNote?: string;
    },
  ) => ActionResult<void>;
  completeLegDelivery: (
    legId: string,
    payload: {
      podImageUrl: string;
      lat: number;
      lng: number;
      note?: string;
      codCollected: boolean;
    },
  ) => ActionResult<void>;
  reportLegFailure: (
    legId: string,
    payload: { reason: string; note?: string; photoUrl: string },
  ) => ActionResult<void>;
  addFailedCallNote: (orderId: string, note: string) => void;
  rescheduleFailedOrder: (
    orderId: string,
    date: string,
    shift: string,
  ) => ActionResult<void>;
  triggerReturnOrder: (orderId: string) => ActionResult<void>;
  approveB2b2cOriginOrder: (
    orderId: string,
    driver1Id?: string,
  ) => ActionResult<Order>;
  acceptB2b2cLeg: (legId: string) => ActionResult<void>;
  pickupB2b2cFromShop: (orderId: string) => ActionResult<Order>;
  inspectAndStockOriginHub: (
    orderId: string,
    payload: { passed: boolean; stampCode?: string; note?: string },
  ) => ActionResult<Order>;
  dispatchB2b2cOriginToDest: (
    orderId: string,
    payload: { destHubId: string; driver2Id?: string },
  ) => ActionResult<Order>;
  pickupB2b2cFromOriginHub: (orderId: string) => ActionResult<Order>;
  dropoffB2b2cAtDestHub: (orderId: string) => ActionResult<Order>;
  inspectAndStockDestHub: (
    orderId: string,
    payload: { scannedStampCode: string; conditionOk: boolean; note?: string },
  ) => ActionResult<Order>;
  publishB2b2cLastMile: (
    orderId: string,
    driver3Id?: string,
  ) => ActionResult<Order>;
  pickupB2b2cLastMileFromDestHub: (orderId: string) => ActionResult<Order>;
  saveAddress: (addr: Omit<SavedAddress, 'id'> & { id?: string }) => void;
  deleteAddress: (id: string) => void;
  setDefaultAddress: (id: string) => void;
  payInvoiceOnline: (invoiceId: string, gateway: 'VNPAY' | 'MOMO') => ActionResult<void>;
  approveDriver: (driverId: string, note?: string) => ActionResult<void>;
  toggleDriverLock: (driverId: string, note?: string) => ActionResult<void>;
  approveUserAccount: (userId: string, note?: string) => ActionResult<void>;
  toggleUserLockAccount: (userId: string, reason: string) => ActionResult<void>;
  createSubAdmin: (payload: {
    fullName: string;
    email: string;
    phone: string;
    password: string;
    permissions: AdminPermission[];
    managedRegion: ManagedRegion;
    assignedHubId?: string;
  }) => Promise<ActionResult<User>>;
  updateSubAdmin: (
    userId: string,
    patch: {
      permissions: AdminPermission[];
      managedRegion: ManagedRegion;
      assignedHubId?: string;
      accountStatus: Extract<AccountStatus, 'ACTIVE' | 'LOCKED'>;
    },
  ) => Promise<ActionResult<User>>;
  createInternalAccount: (payload: {
    role: 'DRIVER' | 'OPERATIONS_STAFF';
    fullName: string;
    email: string;
    phone: string;
    password: string;
    homeProvinceId?: string;
    assignedHubId?: string;
    vehicleType?: RoadVehicleType;
    plateNumber?: string;
    licenseNumber?: string;
    maxWeightKg?: number;
    maxVolumeCbm?: number;
  }) => Promise<ActionResult<User>>;
  syncAdminGovernanceFromBackend: () => Promise<Record<string, number>>;
  syncAdminPricingFromBackend: () => Promise<{ ok: boolean; error?: string }>;
  upsertPricingRule: (
    rule: Omit<PricingRule, 'id'> & { id?: string },
    onBackendResult?: (err: string | null) => void,
  ) => ActionResult<PricingRule>;
  updateSurchargeConfig: (
    id: string,
    value: number,
    onBackendResult?: (err: string | null) => void,
  ) => void;
  upsertHub: (hub: Omit<Hub, 'id'> & { id?: string }) => void;
  updateProvince: (provinceId: string, patch: Partial<Province>) => void;
  confirmCodSettlement: (
    customerId: string,
    orderIds: string[],
    bankRef: string,
    cutoffDate: string,
  ) => ActionResult<CodSettlement>;
  syncAdminCmsFromBackend: () => Promise<void>;
  saveHeroBanner: (
    payload: Omit<HeroBanner, 'id' | 'updatedBy' | 'updatedAt'> & { id?: string },
  ) => Promise<ActionResult<HeroBanner>>;
  toggleHeroBanner: (id: string) => Promise<ActionResult<HeroBanner>>;
  deleteHeroBanner: (id: string) => Promise<ActionResult<void>>;
  saveNewsArticle: (
    payload: Omit<NewsArticle, 'id' | 'slug'> & { id?: string; slug?: string },
  ) => Promise<ActionResult<NewsArticle>>;
  toggleNewsArticle: (id: string) => Promise<ActionResult<NewsArticle>>;
  deleteNewsArticle: (id: string) => Promise<ActionResult<void>>;
  resetDemoData: () => void;
}

const OmniLogiXContext = createContext<OmniLogiXContextValue | null>(null);

function loadStateFromStorage(): OmniLogiXState {
  const allowPersist = isSessionPersistenceAllowed();
  let tabUserId: string | null = null;
  try {
    tabUserId = window.sessionStorage.getItem(TAB_SESSION_USER_KEY) || null;
  } catch {
    tabUserId = null;
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const fresh = createInitialSeedState();
      return !allowPersist && tabUserId && fresh.users.some((u) => u.id === tabUserId)
        ? { ...fresh, currentUserId: tabUserId }
        : fresh;
    }
    const parsed = JSON.parse(raw) as OmniLogiXState;
    if (
      !parsed ||
      !Array.isArray(parsed.provinces) ||
      parsed.provinces.length !== 34 ||
      parsed.hubs?.some((h) => h.address?.includes('Đường Trung tâm'))
    ) {
      const fresh = createInitialSeedState();
      return !allowPersist && tabUserId && fresh.users.some((u) => u.id === tabUserId)
        ? { ...fresh, currentUserId: tabUserId }
        : fresh;
    }
    const hasLegacyStaticDates = parsed.orders?.some(
      (o) =>
        (o.id === 'ord-1' || o.id === 'ord-2') &&
        typeof o.updatedAt === 'string' &&
        o.updatedAt.startsWith('2026-12-21'),
    );

    const migratedOrdersBase = Array.isArray(parsed.orders)
      ? parsed.orders.map((o) => {
          if (o.id === 'ord-1' && o.updatedAt?.startsWith('2026-12-21')) {
            const c = shiftIsoMinutesFromNow(-840);
            const sla = computeOrderSlaSpec({
              zoneType: o.zoneType,
              serviceSpeed: o.serviceSpeed,
              standardDistanceKm: o.standardDistanceKm,
              createdAt: c,
            });
            return {
              ...o,
              etaLabel: sla.etaDisplayLabel,
              estimatedDeliveryAt: sla.estimatedDeliveryAtIso,
              createdAt: c,
              updatedAt: shiftIsoMinutesFromNow(-12),
            };
          }
          if (o.id === 'ord-2' && o.updatedAt?.startsWith('2026-12-21')) {
            const c = shiftIsoMinutesFromNow(-255);
            const sla = computeOrderSlaSpec({
              zoneType: o.zoneType,
              serviceSpeed: o.serviceSpeed,
              standardDistanceKm: o.standardDistanceKm,
              createdAt: c,
            });
            return {
              ...o,
              etaLabel: sla.etaDisplayLabel,
              estimatedDeliveryAt: sla.estimatedDeliveryAtIso,
              createdAt: c,
              updatedAt: shiftIsoMinutesFromNow(-15),
            };
          }
          if (o.id === 'ord-10' && o.createdAt?.startsWith('2026-12-20')) {
            const c = shiftIsoMinutesFromNow(-750);
            const sla = computeOrderSlaSpec({
              zoneType: o.zoneType,
              serviceSpeed: o.serviceSpeed,
              standardDistanceKm: o.standardDistanceKm,
              createdAt: c,
            });
            return {
              ...o,
              status: 'IN_DEST_HUB' as const,
              etaLabel: sla.etaDisplayLabel,
              estimatedDeliveryAt: sla.estimatedDeliveryAtIso,
              createdAt: c,
              updatedAt: shiftIsoMinutesFromNow(-30),
            };
          }
          return o;
        })
      : [];

    const seedSnapshot = !migratedOrdersBase.some((o) => o.id === 'ord-11')
      ? createInitialSeedState()
      : null;
    const migratedOrders = seedSnapshot
      ? [
          ...migratedOrdersBase,
          ...seedSnapshot.orders.filter((so) => so.id === 'ord-11'),
        ]
      : migratedOrdersBase;

    const migratedLegs = Array.isArray(parsed.shipmentLegs)
      ? parsed.shipmentLegs.map((leg) =>
          leg.id === 'leg-90124-2' &&
          (!Array.isArray(leg.selectedPolyline) || leg.selectedPolyline.length <= 3)
            ? { ...leg, selectedPolyline: HANOI_LONG_BIEN_TO_CAU_GIAY_ROUTE }
            : leg,
        )
      : parsed.shipmentLegs;

    const historyOffsets: Record<string, number> = {
      'hist-1': -840,
      'hist-2': -760,
      'hist-3': -640,
      'hist-4': -480,
      'hist-5': -12,
      'hist-ord2-1': -255,
      'hist-ord2-2': -180,
      'hist-ord2-3': -110,
      'hist-ord2-4': -15,
    };

    const migratedHistories =
      hasLegacyStaticDates && Array.isArray(parsed.statusHistories)
        ? parsed.statusHistories.map((h) => {
            const offset = historyOffsets[h.id];
            if (
              offset !== undefined &&
              typeof h.createdAt === 'string' &&
              (h.createdAt.startsWith('2026-12-20') || h.createdAt.startsWith('2026-12-21'))
            ) {
              return { ...h, createdAt: shiftIsoMinutesFromNow(offset) };
            }
            return h;
          })
        : parsed.statusHistories;

    const baseState: OmniLogiXState = {
      ...parsed,
      orders: migratedOrders,
      shipmentLegs: migratedLegs,
      statusHistories: migratedHistories,
      hubs:
        Array.isArray(parsed.hubs) && parsed.hubs.length >= INITIAL_HUBS.length
          ? parsed.hubs
          : [
              ...INITIAL_HUBS,
              ...(Array.isArray(parsed.hubs)
                ? parsed.hubs.filter((h) => h.id.startsWith('hub-custom-'))
                : []),
            ],
      heroBanners:
        Array.isArray(parsed.heroBanners) && parsed.heroBanners.length > 0
          ? parsed.heroBanners
          : INITIAL_HERO_BANNERS,
      newsArticles: (() => {
        if (!Array.isArray(parsed.newsArticles) || parsed.newsArticles.length === 0) {
          return INITIAL_NEWS_ARTICLES;
        }
        const existingIds = new Set(parsed.newsArticles.map((n) => n.id));
        const existingSlugs = new Set(parsed.newsArticles.map((n) => n.slug));
        const missing = INITIAL_NEWS_ARTICLES.filter(
          (n) => !existingIds.has(n.id) && !existingSlugs.has(n.slug),
        );
        return missing.length > 0
          ? [...parsed.newsArticles, ...missing]
          : parsed.newsArticles;
      })(),
    };

    const effectiveUserId = allowPersist
      ? (baseState.currentUserId ?? null)
      : tabUserId;

    return reconcileAllOrdersLifecycle({
      ...baseState,
      currentUserId: effectiveUserId,
    }).nextState;
  } catch {
    return createInitialSeedState();
  }
}

function nowIso(): string {
  return new Date().toISOString();
}

function makeDisplayTimestamp(): string {
  const d = new Date();
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} ${hh}:${min}`;
}

function mapBackendOrderToUi(dto: BackendOrderDto, existing?: Order): Order {
  const totalFee = Number(dto.totalShippingFee) || existing?.totalShippingFee || 0;
  return {
    id: existing?.id ?? dto.id,
    waybillCode: dto.waybillCode,
    customerId: dto.customerId,
    originProvinceId: dto.originProvinceId,
    destProvinceId: dto.destProvinceId,
    senderName: dto.senderName,
    senderPhone: dto.senderPhone,
    senderAddress: dto.senderAddress,
    receiverName: dto.receiverName,
    receiverPhone: dto.receiverPhone,
    receiverAddress: dto.receiverAddress,
    receiverLat: Number(dto.receiverLat) || existing?.receiverLat || 21.0285,
    receiverLng: Number(dto.receiverLng) || existing?.receiverLng || 105.8542,
    lengthCm: Number(dto.lengthCm) || 30,
    widthCm: Number(dto.widthCm) || 20,
    heightCm: Number(dto.heightCm) || 15,
    actualWeightKg: Number(dto.actualWeightKg) || 1,
    chargeableWeightKg: Number(dto.chargeableWeightKg) || 1,
    cargoType: (dto.cargoType as CargoType) || 'NORMAL',
    serviceSpeed: (dto.serviceSpeed as ServiceSpeed) || 'STANDARD',
    deliveryModel: (dto.deliveryModel as DeliveryModel) || 'DOOR_TO_DOOR',
    feePayer: (dto.feePayer as FeePayer) || 'SENDER',
    vehicleType: (dto.vehicleType as RoadVehicleType) || 'VAN',
    pricingModel: (dto.pricingModel as PricingModel) || 'ZONE_WEIGHT',
    zoneType: (dto.zoneType as Order['zoneType']) || 'INTER_REGION',
    standardDistanceKm: Number(dto.standardDistanceKm) || 18,
    declaredValue: Number(dto.declaredValue) || 0,
    codAmount: Number(dto.codAmount) || 0,
    baseFreightFee: existing?.baseFreightFee ?? totalFee,
    speedSurcharge: existing?.speedSurcharge ?? 0,
    cargoSurcharge: existing?.cargoSurcharge ?? 0,
    fuelSurcharge: existing?.fuelSurcharge ?? 0,
    discountAmount: existing?.discountAmount ?? 0,
    insuranceFee: existing?.insuranceFee ?? 0,
    codFee: existing?.codFee ?? 0,
    totalShippingFee: totalFee,
    status: dto.status as OrderStatus,
    failedAttempts: Number(dto.failedAttempts) || 0,
    codSettlementId: dto.codSettlementId ?? null,
    note: existing?.note,
    etaLabel: dto.etaLabel || existing?.etaLabel || 'Dự kiến theo SLA',
    estimatedDeliveryAt: dto.estimatedDeliveryAt ?? existing?.estimatedDeliveryAt,
    originHubId: dto.originHubId ?? existing?.originHubId,
    destHubId: dto.destHubId ?? existing?.destHubId,
    b2b2cStage: (dto.b2b2cStage as B2b2cStage) ?? existing?.b2b2cStage,
    stampCode: dto.stampCode ?? existing?.stampCode,
    originStocked: dto.originStocked ?? existing?.originStocked,
    destStocked: dto.destStocked ?? existing?.destStocked,
    createdAt: dto.createdAt,
    updatedAt: dto.updatedAt,
  };
}

export function OmniLogiXStoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<OmniLogiXState>(loadStateFromStorage);
  const stateRef = useRef<OmniLogiXState>(state);
  stateRef.current = state;
  const rememberLoginRef = useRef<boolean>(true);
  const tabIdRef = useRef(
    `tab-${Math.random().toString(36).slice(2, 9)}`,
  );
  const skipNextBroadcastRef = useRef(false);
  const syncChannelRef = useRef<BroadcastChannel | null>(null);

  const commitState = useCallback(
    (updater: (prev: OmniLogiXState) => OmniLogiXState) => {
      const next = updater(stateRef.current);
      stateRef.current = next;
      setState(next);
    },
    [],
  );

  useEffect(() => {
    try {
      const allowPersistUser =
        isSessionPersistenceAllowed() && rememberLoginRef.current;
      if (state.currentUserId) {
        window.sessionStorage.setItem(TAB_SESSION_USER_KEY, state.currentUserId);
      } else {
        window.sessionStorage.removeItem(TAB_SESSION_USER_KEY);
      }
      const snapshot = allowPersistUser
        ? state
        : { ...state, currentUserId: null };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
      if (!skipNextBroadcastRef.current) {
        syncChannelRef.current?.postMessage({
          type: 'STATE_SYNC',
          sender: tabIdRef.current,
        });
      }
      skipNextBroadcastRef.current = false;
    } catch {
      // Ignore quota errors in restricted environments
    }
  }, [state]);

  useEffect(() => {
    const syncConsentSnapshot = () => {
      try {
        const cur = stateRef.current;
        const allowPersistUser =
          isSessionPersistenceAllowed() && rememberLoginRef.current;
        localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify(
            allowPersistUser ? cur : { ...cur, currentUserId: null },
          ),
        );
      } catch {
        // ignore storage errors
      }
    };
    window.addEventListener('sfd-cookie-consent-change', syncConsentSnapshot);
    return () =>
      window.removeEventListener('sfd-cookie-consent-change', syncConsentSnapshot);
  }, []);

  // Real-time cross-tab synchronization via BroadcastChannel + window storage events
  useEffect(() => {
    const mode = (import.meta as unknown as { env?: { MODE?: string } }).env?.MODE;
    if (typeof window === 'undefined' || mode === 'test') return;

    const applyRemoteSnapshot = (rawJson?: string | null) => {
      try {
        const next = rawJson
          ? (JSON.parse(rawJson) as OmniLogiXState)
          : loadStateFromStorage();
        if (!next || !Array.isArray(next.provinces)) return;
        skipNextBroadcastRef.current = true;
        stateRef.current = next;
        setState(next);
      } catch {
        // Ignore malformed storage frames
      }
    };

    const onStorage = (ev: StorageEvent) => {
      if (ev.key === STORAGE_KEY && ev.newValue) {
        applyRemoteSnapshot(ev.newValue);
      }
    };
    window.addEventListener('storage', onStorage);

    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      channel = new BroadcastChannel(SYNC_CHANNEL_NAME);
      syncChannelRef.current = channel;
      channel.onmessage = (ev: MessageEvent<{ type?: string; sender?: string }>) => {
        if (
          ev.data?.type === 'STATE_SYNC' &&
          ev.data.sender !== tabIdRef.current
        ) {
          applyRemoteSnapshot();
        }
      };
    }

    return () => {
      window.removeEventListener('storage', onStorage);
      channel?.close();
      syncChannelRef.current = null;
    };
  }, []);

  // Automatically reconcile active orders against real elapsed SLA time every 15s
  useEffect(() => {
    const mode = (import.meta as unknown as { env?: { MODE?: string } }).env?.MODE;
    if (typeof window === 'undefined' || mode === 'test') return;
    const timer = window.setInterval(() => {
      const { nextState, anyChanged } = reconcileAllOrdersLifecycle(
        stateRef.current,
        Date.now(),
      );
      if (anyChanged) {
        stateRef.current = nextState;
        setState(nextState);
      }
    }, 15_000);
    return () => window.clearInterval(timer);
  }, []);

  // Gently sync public active banners & news from L1 RAM cache on backend if running
  useEffect(() => {
    const mode = (import.meta as unknown as { env?: { MODE?: string } }).env?.MODE;
    if (typeof window === 'undefined' || mode === 'test') return;
    let alive = true;
    Promise.allSettled([
      backendApi.listPublicBanners(),
      backendApi.listPublicNews(),
      backendApi.getPublicBootstrap(),
    ]).then(([bannersRes, newsRes, bootRes]) => {
      if (!alive) return;
      commitState((prev) => {
        let next = prev;
        if (
          bootRes.status === 'fulfilled' &&
          Array.isArray(bootRes.value?.hubs) &&
          bootRes.value.hubs.length > 0
        ) {
          const prevStocks = new Map(
            prev.hubs.map((h) => [h.id, h.stockCount ?? 0]),
          );
          next = {
            ...next,
            hubs: bootRes.value.hubs.map((h) => ({
              ...h,
              stockCount: h.stockCount ?? prevStocks.get(h.id) ?? 0,
            })),
          };
        }
        if (
          bootRes.status === 'fulfilled' &&
          Array.isArray(bootRes.value?.pricingRules) &&
          bootRes.value.pricingRules.length > 0
        ) {
          next = {
            ...next,
            pricingRules: bootRes.value.pricingRules.map((r) => ({
              id: r.id,
              code: r.code,
              pricingModel: r.pricingModel,
              zoneType: r.zoneType,
              vehicleType: r.vehicleType,
              minUnit: Number(r.minUnit),
              maxUnit: Number(r.maxUnit),
              basePrice: Number(r.basePrice),
              stepUnit: Number(r.stepUnit),
              stepPrice: Number(r.stepPrice),
              volumetricDivisor: Number(r.volumetricDivisor) || 4000,
              active: Boolean(r.active),
            })),
          };
        }
        if (
          bootRes.status === 'fulfilled' &&
          Array.isArray(bootRes.value?.surchargeConfigs) &&
          bootRes.value.surchargeConfigs.length > 0
        ) {
          next = {
            ...next,
            surchargeConfigs: bootRes.value.surchargeConfigs.map((sc) => ({
              id: sc.id,
              key: sc.configKey,
              label: sc.label,
              category: sc.category,
              value: Number(sc.configValue),
              minFee: sc.minFee != null ? Number(sc.minFee) : undefined,
              unit: sc.unit,
            })),
          };
        }
        if (
          bannersRes.status === 'fulfilled' &&
          Array.isArray(bannersRes.value) &&
          bannersRes.value.length > 0
        ) {
          const activeIds = new Set(bannersRes.value.map((b) => b.id));
          const archivedLocals = prev.heroBanners.filter(
            (b) => !b.active && !activeIds.has(b.id),
          );
          next = {
            ...next,
            heroBanners: [...bannersRes.value, ...archivedLocals],
          };
        }
        if (
          newsRes.status === 'fulfilled' &&
          Array.isArray(newsRes.value) &&
          newsRes.value.length > 0
        ) {
          const activeIds = new Set(newsRes.value.map((n) => n.id));
          const hiddenLocals = prev.newsArticles.filter(
            (n) => !n.active && !activeIds.has(n.id),
          );
          next = {
            ...next,
            newsArticles: [...newsRes.value, ...hiddenLocals],
          };
        }
        return next;
      });
    });
    return () => {
      alive = false;
    };
  }, [commitState]);

  const syncOrdersFromBackend = useCallback(async () => {
    const mode = (import.meta as unknown as { env?: { MODE?: string } }).env?.MODE;
    if (typeof window === 'undefined' || mode === 'test' || !getAuthToken()) return;
    try {
      const [remoteOrders, syncSnap] = await Promise.all([
        backendApi.listOrders(),
        backendApi.b2b2cSync().catch(() => null),
      ]);
      if (!Array.isArray(remoteOrders)) return;
      commitState((prev) => {
        const byCode = new Map(
          prev.orders.map((o) => [o.waybillCode.toUpperCase(), o]),
        );
        const remoteByCode = new Map<string, Order>();
        for (const dto of remoteOrders) {
          const key = dto.waybillCode.toUpperCase();
          remoteByCode.set(key, mapBackendOrderToUi(dto, byCode.get(key)));
        }
        const mergedExisting = prev.orders.map((o) => {
          const updated = remoteByCode.get(o.waybillCode.toUpperCase());
          return updated ?? o;
        });
        const newRemotes: Order[] = [];
        for (const [code, ord] of remoteByCode.entries()) {
          if (!byCode.has(code)) {
            newRemotes.push(ord);
          }
        }
        const mergedOrders = [...newRemotes, ...mergedExisting];
        const orderIdByWaybill = new Map(
          mergedOrders.map((o) => [o.waybillCode.toUpperCase(), o.id]),
        );

        let nextLegs = prev.shipmentLegs;
        if (syncSnap && Array.isArray(syncSnap.legs)) {
          const existingByKey = new Map(
            prev.shipmentLegs.map((el) => [
              `${el.waybillCode.toUpperCase()}:${el.legType}`,
              el,
            ]),
          );
          const mappedLegs: ShipmentLeg[] = syncSnap.legs.map((l) => {
            const prevLeg = existingByKey.get(
              `${l.waybillCode.toUpperCase()}:${l.legType}`,
            );
            return {
              id: l.id,
              orderId: orderIdByWaybill.get(l.waybillCode.toUpperCase()) ?? l.orderId,
              waybillCode: l.waybillCode,
              legSequence: l.legSequence,
              legType: l.legType as ShipmentLeg['legType'],
              fromProvinceId: l.fromProvinceId,
              toProvinceId: l.toProvinceId,
              fromLabel: l.fromLabel,
              toLabel: l.toLabel,
              district: l.district ?? undefined,
              hubId: l.hubId ?? undefined,
              driverId: l.driverId ?? undefined,
              manifestId: l.manifestId ?? undefined,
              status: l.status as ShipmentLeg['status'],
              selectedRouteName: l.selectedRouteName ?? prevLeg?.selectedRouteName,
              selectedDistanceKm: l.selectedDistanceKm ?? prevLeg?.selectedDistanceKm,
              selectedEtaMinutes: l.selectedEtaMinutes ?? prevLeg?.selectedEtaMinutes,
              acceptedAt: l.acceptedAt ?? prevLeg?.acceptedAt,
              podImageUrl: prevLeg?.podImageUrl,
              podLat: prevLeg?.podLat,
              podLng: prevLeg?.podLng,
              podCapturedAt: prevLeg?.podCapturedAt,
              podNote: prevLeg?.podNote,
              codCollected: prevLeg?.codCollected,
            };
          });
          const remoteLegKey = new Set(
            mappedLegs.map((l) => `${l.waybillCode.toUpperCase()}:${l.legType}`),
          );
          const remoteLegIds = new Set(mappedLegs.map((l) => l.id));
          nextLegs = [
            ...mappedLegs,
            ...prev.shipmentLegs.filter(
              (l) =>
                !remoteLegIds.has(l.id) &&
                !remoteLegKey.has(`${l.waybillCode.toUpperCase()}:${l.legType}`),
            ),
          ];
        }

        const nextHubs =
          syncSnap && syncSnap.hubStocks
            ? prev.hubs.map((h) =>
                syncSnap.hubStocks[h.id] !== undefined
                  ? { ...h, stockCount: syncSnap.hubStocks[h.id] }
                  : h,
              )
            : prev.hubs;

        let nextDriverProfiles = prev.driverProfiles;
        if (syncSnap && Array.isArray(syncSnap.driverProfiles) && syncSnap.driverProfiles.length > 0) {
          nextDriverProfiles = syncSnap.driverProfiles.map((dp) => ({
            id: dp.id,
            userId: dp.userId,
            homeProvinceId: dp.homeProvinceId,
            homeHubId: dp.homeHubId,
            vehicleType: dp.vehicleType as RoadVehicleType,
            plateNumber: dp.plateNumber,
            licenseNumber: dp.licenseNumber,
            maxWeightKg: Number(dp.maxWeightKg) || 2000,
            maxVolumeCbm: Number(dp.maxVolumeCbm) || 10,
            isAvailable: dp.available ?? dp.isAvailable ?? true,
            gplxDocName: dp.gplxDocName ?? undefined,
            vehicleDocName: dp.vehicleDocName ?? undefined,
            submittedAt: dp.submittedAt ?? makeDisplayTimestamp().split(' ')[0],
          }));
        }

        let nextUsers = prev.users;
        if (syncSnap && Array.isArray(syncSnap.driverUsers) && syncSnap.driverUsers.length > 0) {
          const byId = new Map(prev.users.map((u) => [u.id, u]));
          for (const du of syncSnap.driverUsers) {
            const existingUser = byId.get(du.id);
            byId.set(du.id, {
              ...(existingUser ?? {
                passwordHash: '__BACKEND_MANAGED__',
                role: 'DRIVER' as const,
              }),
              id: du.id,
              email: du.email,
              phone: du.phone,
              fullName: du.fullName,
              role: (du.role as User['role']) ?? 'DRIVER',
              accountStatus: (du.accountStatus as AccountStatus) ?? 'ACTIVE',
            });
          }
          nextUsers = Array.from(byId.values());
        }

        return reconcileAllOrdersLifecycle({
          ...prev,
          orders: mergedOrders,
          shipmentLegs: nextLegs,
          hubs: nextHubs,
          driverProfiles: nextDriverProfiles,
          users: nextUsers,
        }).nextState;
      });
    } catch {
      // Keep local snapshot if offline
    }
  }, [commitState]);

  useEffect(() => {
    void syncOrdersFromBackend();
  }, [syncOrdersFromBackend]);

  const currentUser = useMemo(
    () => state.users.find((u) => u.id === state.currentUserId) ?? null,
    [state.users, state.currentUserId],
  );

  const currentCustomerProfile = useMemo(
    () =>
      currentUser
        ? (state.customerProfiles.find((c) => c.userId === currentUser.id) ?? null)
        : null,
    [state.customerProfiles, currentUser],
  );

  const currentDriverProfile = useMemo(
    () =>
      currentUser
        ? (state.driverProfiles.find((d) => d.userId === currentUser.id) ?? null)
        : null,
    [state.driverProfiles, currentUser],
  );

  const singleOrderRateRef = useRef<Record<string, number[]>>({});
  const bulkImportRateRef = useRef<Record<string, number[]>>({});

  const hasPermission = useCallback(
    (perm: AdminPermission): boolean => {
      if (!currentUser || currentUser.role !== 'ADMIN') return false;
      if (currentUser.isSuperAdmin) return true;
      return Boolean(currentUser.permissions?.includes(perm));
    },
    [currentUser],
  );

  const appendAudit = (
    prev: OmniLogiXState,
    entry: Omit<AuditLog, 'id' | 'createdAt' | 'actorName' | 'actorRole'>,
  ): AuditLog => {
    const actor = prev.users.find((u) => u.id === prev.currentUserId);
    return {
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      actorName: actor?.fullName ?? 'Hệ thống',
      actorRole: actor?.role ?? 'ADMIN',
      createdAt: makeDisplayTimestamp(),
      ...entry,
    };
  };

  const loginWithCredentials = useCallback(
    (
      identifier: string,
      password: string,
      rememberMe = true,
    ): ActionResult<User> => {
      const cleanId = identifier.trim().toLowerCase();
      const rawPhone = identifier.trim();
      const found = stateRef.current.users.find(
        (u) =>
          u.email.toLowerCase() === cleanId ||
          u.phone.trim() === rawPhone,
      );
      if (!found) {
        return {
          ok: false,
          error: 'Email / SĐT hoặc mật khẩu không chính xác.',
        };
      }
      if (found.passwordHash === '__BACKEND_MANAGED__') {
        return {
          ok: false,
          error:
            'Tài khoản Admin tổng yêu cầu máy chủ Backend đang chạy để xác thực BCrypt.',
        };
      }
      if (!verifyPasswordDigest(password, found.passwordHash)) {
        return {
          ok: false,
          error: 'Email / SĐT hoặc mật khẩu không chính xác.',
        };
      }
      if (found.accountStatus === 'PENDING_APPROVAL') {
        return {
          ok: false,
          error: 'Tài khoản đang chờ Admin thẩm định và kích hoạt.',
        };
      }
      if (found.accountStatus === 'LOCKED') {
        return {
          ok: false,
          error:
            found.rejectionReason
              ? `Tài khoản đã bị khóa (${found.accountStatus}): ${found.rejectionReason}`
              : 'Tài khoản đã bị khóa (LOCKED). Liên hệ Admin hệ thống.',
        };
      }
      rememberLoginRef.current = rememberMe;
      commitState((prev) => ({ ...prev, currentUserId: found.id }));
      return { ok: true, data: found };
    },
    [commitState],
  );

  const loginRemoteOrLocal = useCallback(
    async (
      identifier: string,
      password: string,
      rememberMe = true,
    ): Promise<ActionResult<User>> => {
      try {
        const res = await backendApi.login(identifier.trim(), password);
        rememberLoginRef.current = rememberMe;
        setAuthToken(res.token, rememberMe);
        const syncedUser: User = {
          id: res.user.id,
          email: res.user.email,
          phone: res.user.phone,
          fullName: res.user.fullName,
          passwordHash: '__BACKEND_MANAGED__',
          role: res.user.role,
          accountStatus: res.user.accountStatus,
          isSuperAdmin: res.user.isSuperAdmin,
          permissions: res.user.permissions,
          mustChangePassword: res.user.mustChangePassword,
          assignedHubId: res.user.assignedHubId ?? undefined,
          managedRegion: res.user.managedRegion ?? undefined,
        };
        commitState((prev) => {
          const exists = prev.users.some((u) => u.id === syncedUser.id);
          const resolvedTier: CustomerTier =
            res.user.customerTier ??
            (syncedUser.fullName.toLowerCase().includes('doanh nghiệp') ||
            syncedUser.fullName.toLowerCase().includes('công ty')
              ? 'ENTERPRISE'
              : syncedUser.fullName.toLowerCase().includes('shop')
                ? 'SHOP'
                : 'INDIVIDUAL');
          const hasCustProf =
            syncedUser.role !== 'CUSTOMER' ||
            prev.customerProfiles.some((cp) => cp.userId === syncedUser.id);
          const fallbackCustProf: CustomerProfile[] = hasCustProf
            ? []
            : [
                {
                  id: `cp-${syncedUser.id}`,
                  userId: syncedUser.id,
                  tier: resolvedTier,
                  companyName: syncedUser.fullName,
                  discountRate:
                    resolvedTier === 'ENTERPRISE'
                      ? 15
                      : resolvedTier === 'SHOP'
                        ? 8
                        : 0,
                  creditLimit: resolvedTier === 'ENTERPRISE' ? 50_000_000 : 0,
                  currentDebt: 0,
                  bankName: 'Chưa liên kết',
                  bankAccountNumber: '—',
                },
              ];
          const hasDrvProf =
            syncedUser.role !== 'DRIVER' ||
            prev.driverProfiles.some((d) => d.userId === syncedUser.id);
          const fallbackDriverProf: DriverProfile[] = hasDrvProf
            ? []
            : [
                {
                  id: `drv-${syncedUser.id}`,
                  userId: syncedUser.id,
                  homeProvinceId: 'prov-hn',
                  homeHubId: syncedUser.assignedHubId ?? 'hub-hn-01',
                  vehicleType: 'TRUCK_2T',
                  plateNumber: '29H-NEW-DRV',
                  licenseNumber: '010199000999',
                  maxWeightKg: 2000,
                  maxVolumeCbm: 10,
                  isAvailable: true,
                  submittedAt: makeDisplayTimestamp().split(' ')[0],
                },
              ];
          return {
            ...prev,
            users: exists
              ? prev.users.map((u) => (u.id === syncedUser.id ? syncedUser : u))
              : [...prev.users, syncedUser],
            customerProfiles: [...prev.customerProfiles, ...fallbackCustProf],
            driverProfiles: [...prev.driverProfiles, ...fallbackDriverProf],
            currentUserId: syncedUser.id,
          };
        });
        await syncOrdersFromBackend();
        return { ok: true, data: syncedUser };
      } catch (err) {
        const mode = (import.meta as unknown as { env?: { MODE?: string } }).env?.MODE;
        if (err instanceof ApiRequestError) {
          return {
            ok: false,
            error: err.message,
            fieldErrors: err.fieldErrors,
          };
        }
        if (mode !== 'test') {
          return {
            ok: false,
            error: 'Không kết nối được tới máy chủ Backend. Vui lòng thử lại sau ít giây.',
          };
        }
        return loginWithCredentials(identifier, password, rememberMe);
      }
    },
    [commitState, loginWithCredentials, syncOrdersFromBackend],
  );

  const logout = useCallback(() => {
    setAuthToken(null);
    try {
      window.sessionStorage.removeItem(TAB_SESSION_USER_KEY);
    } catch {
      // ignore
    }
    commitState((prev) => ({ ...prev, currentUserId: null }));
  }, [commitState]);

  const changePasswordAsync = useCallback(
    async (
      currentPassword: string,
      newPassword: string,
    ): Promise<ActionResult<User>> => {
      const curUser = stateRef.current.users.find(
        (u) => u.id === stateRef.current.currentUserId,
      );
      if (!curUser) {
        return { ok: false, error: 'Chưa đăng nhập.' };
      }
      if (getAuthToken()) {
        try {
          await backendApi.changePassword(currentPassword, newPassword);
        } catch (err) {
          if (err instanceof ApiRequestError && err.status < 500) {
            return {
              ok: false,
              error: err.message,
              fieldErrors: err.fieldErrors,
            };
          }
        }
      } else if (
        curUser.passwordHash !== '__BACKEND_MANAGED__' &&
        !verifyPasswordDigest(currentPassword, curUser.passwordHash)
      ) {
        return {
          ok: false,
          error: 'Mật khẩu hiện tại không chính xác.',
          fieldErrors: { currentPassword: 'Mật khẩu hiện tại không chính xác.' },
        };
      }

      const nextHash =
        curUser.passwordHash === '__BACKEND_MANAGED__'
          ? '__BACKEND_MANAGED__'
          : hashPasswordDigest(newPassword);
      let updatedUser: User = {
        ...curUser,
        passwordHash: nextHash,
        mustChangePassword: false,
      };
      commitState((prev) => ({
        ...prev,
        users: prev.users.map((u) => {
          if (u.id === curUser.id) {
            updatedUser = { ...u, passwordHash: nextHash, mustChangePassword: false };
            return updatedUser;
          }
          return u;
        }),
        auditLogs: [
          appendAudit(prev, {
            action: 'CHANGE_PASSWORD',
            entity: `users #${curUser.email}`,
            detail: `${curUser.fullName} đổi mật khẩu thành công`,
            category: 'STAFF',
          }),
          ...prev.auditLogs,
        ],
      }));
      return { ok: true, data: updatedUser };
    },
    [commitState],
  );

  const registerCustomer = useCallback(
    (payload: {
      fullName: string;
      email: string;
      phone: string;
      password: string;
      tier: CustomerTier;
      companyName?: string;
      taxCode?: string;
      bankName?: string;
      bankAccountNumber?: string;
    }): ActionResult<User> => {
      if (!isValidVnPhone(payload.phone)) {
        return { ok: false, error: 'Số điện thoại phải gồm đúng 10 chữ số bắt đầu bằng 0.' };
      }
      if (!payload.password || payload.password.length < 8) {
        return { ok: false, error: 'Mật khẩu phải dài tối thiểu 8 ký tự theo chuẩn bảo mật.' };
      }
      if (
        stateRef.current.users.some(
          (u) => u.email.toLowerCase() === payload.email.trim().toLowerCase(),
        )
      ) {
        return { ok: false, error: 'Email đã tồn tại trong hệ thống.' };
      }
      if (
        stateRef.current.users.some((u) => u.phone.trim() === payload.phone.trim())
      ) {
        return { ok: false, error: 'Số điện thoại đã được đăng ký.' };
      }
      const userId = `user-cust-${Date.now()}`;
      const newUser: User = {
        id: userId,
        fullName: payload.fullName.trim(),
        email: payload.email.trim(),
        phone: payload.phone.trim(),
        passwordHash: hashPasswordDigest(payload.password),
        role: 'CUSTOMER',
        accountStatus: 'ACTIVE',
      };
      const newProfile: CustomerProfile = {
        id: `cp-${Date.now()}`,
        userId,
        tier: payload.tier,
        companyName: payload.companyName || payload.fullName.trim(),
        taxCode: payload.taxCode,
        discountRate:
          payload.tier === 'ENTERPRISE' ? 15 : payload.tier === 'SHOP' ? 8 : 0,
        creditLimit: payload.tier === 'ENTERPRISE' ? 50_000_000 : 0,
        currentDebt: 0,
        bankName: payload.bankName || 'Chưa liên kết',
        bankAccountNumber: payload.bankAccountNumber || '—',
      };
      setState((prev) => ({
        ...prev,
        users: [...prev.users, newUser],
        customerProfiles: [...prev.customerProfiles, newProfile],
        currentUserId: userId,
      }));
      return { ok: true, data: newUser };
    },
    [state.users],
  );

  const registerDriver = useCallback(
    (payload: {
      fullName: string;
      email: string;
      phone: string;
      password: string;
      homeProvinceId: string;
      vehicleType: RoadVehicleType;
      plateNumber: string;
      licenseNumber: string;
      maxWeightKg: number;
      maxVolumeCbm: number;
      gplxDocName?: string;
      vehicleDocName?: string;
    }): ActionResult<User> => {
      if (!isValidVnPhone(payload.phone)) {
        return { ok: false, error: 'Số điện thoại phải gồm đúng 10 chữ số bắt đầu bằng 0.' };
      }
      if (!payload.password || payload.password.length < 8) {
        return { ok: false, error: 'Mật khẩu phải dài tối thiểu 8 ký tự theo chuẩn bảo mật.' };
      }
      if (
        stateRef.current.users.some(
          (u) => u.email.toLowerCase() === payload.email.trim().toLowerCase(),
        )
      ) {
        return { ok: false, error: 'Email đã tồn tại.' };
      }
      if (
        stateRef.current.driverProfiles.some(
          (d) =>
            d.plateNumber.toUpperCase() ===
            payload.plateNumber.trim().toUpperCase(),
        )
      ) {
        return { ok: false, error: 'Biển số xe đã được đăng ký.' };
      }
      const userId = `user-drv-${Date.now()}`;
      const newUser: User = {
        id: userId,
        fullName: payload.fullName.trim(),
        email: payload.email.trim(),
        phone: payload.phone.trim(),
        passwordHash: hashPasswordDigest(payload.password),
        role: 'DRIVER',
        accountStatus: 'PENDING_APPROVAL',
      };
      const homeHub =
        state.hubs.find(
          (h) =>
            h.provinceId === payload.homeProvinceId &&
            h.hubType === 'PROVINCIAL_HUB',
        ) ?? state.hubs[0];
      const newDriver: DriverProfile = {
        id: `drv-${Date.now()}`,
        userId,
        homeProvinceId: payload.homeProvinceId,
        homeHubId: homeHub.id,
        vehicleType: payload.vehicleType,
        plateNumber: payload.plateNumber.trim().toUpperCase(),
        licenseNumber: payload.licenseNumber.trim(),
        maxWeightKg: payload.maxWeightKg,
        maxVolumeCbm: payload.maxVolumeCbm,
        isAvailable: false,
        gplxDocName: payload.gplxDocName || 'gplx_upload.jpg',
        vehicleDocName: payload.vehicleDocName || 'dang_kiem_xe.jpg',
        submittedAt: makeDisplayTimestamp().split(' ')[0],
      };
      setState((prev) => ({
        ...prev,
        users: [...prev.users, newUser],
        driverProfiles: [...prev.driverProfiles, newDriver],
        auditLogs: [
          appendAudit(prev, {
            action: 'REGISTER_DRIVER_PENDING',
            entity: `driver_profiles #${newDriver.plateNumber}`,
            detail: `${newUser.fullName} gửi hồ sơ xe ${newDriver.vehicleType} chờ duyệt`,
            category: 'FLEET',
          }),
          ...prev.auditLogs,
        ],
      }));
      return { ok: true, data: newUser };
    },
    [],
  );

  const registerOperationsStaff = useCallback(
    (payload: {
      fullName: string;
      email: string;
      phone: string;
      password: string;
      assignedHubId: string;
    }): ActionResult<User> => {
      if (!isValidVnPhone(payload.phone)) {
        return { ok: false, error: 'Số điện thoại phải gồm đúng 10 chữ số bắt đầu bằng 0.' };
      }
      if (!payload.password || payload.password.length < 8) {
        return { ok: false, error: 'Mật khẩu phải dài tối thiểu 8 ký tự theo chuẩn bảo mật.' };
      }
      if (
        stateRef.current.users.some(
          (u) => u.email.toLowerCase() === payload.email.trim().toLowerCase(),
        )
      ) {
        return { ok: false, error: 'Email đã tồn tại trong hệ thống.' };
      }
      const hub = stateRef.current.hubs.find((h) => h.id === payload.assignedHubId);
      if (!hub) {
        return { ok: false, error: 'Vui lòng chọn Bưu cục / Kho làm việc hợp lệ.' };
      }
      const userId = `user-staff-${Date.now()}`;
      const newUser: User = {
        id: userId,
        fullName: payload.fullName.trim(),
        email: payload.email.trim(),
        phone: payload.phone.trim(),
        passwordHash: hashPasswordDigest(payload.password),
        role: 'OPERATIONS_STAFF',
        accountStatus: 'PENDING_APPROVAL',
        assignedHubId: hub.id,
      };
      commitState((prev) => ({
        ...prev,
        users: [...prev.users, newUser],
        auditLogs: [
          appendAudit(prev, {
            action: 'REGISTER_STAFF_PENDING',
            entity: `users #${newUser.email}`,
            detail: `${newUser.fullName} đăng ký Nhân viên Kho ${hub.name} (chờ Admin duyệt)`,
            category: 'STAFF',
          }),
          ...prev.auditLogs,
        ],
      }));
      return { ok: true, data: newUser };
    },
    [commitState],
  );

  const registerAccountAsync = useCallback(
    async (payload: {
      role: 'CUSTOMER' | 'DRIVER' | 'OPERATIONS_STAFF';
      fullName: string;
      email: string;
      phone: string;
      password: string;
      tier?: CustomerTier;
      companyName?: string;
      taxCode?: string;
      homeProvinceId?: string;
      assignedHubId?: string;
      vehicleType?: RoadVehicleType;
      plateNumber?: string;
      licenseNumber?: string;
      maxWeightKg?: number;
      maxVolumeCbm?: number;
    }): Promise<ActionResult<User>> => {
      try {
        const res = await backendApi.register(payload);
        if (res.token) {
          setAuthToken(res.token);
        }
        const newUser: User = {
          id: res.user.id,
          email: res.user.email,
          phone: res.user.phone,
          fullName: res.user.fullName,
          passwordHash: '__BACKEND_MANAGED__',
          role: res.user.role,
          accountStatus: res.user.accountStatus,
          isSuperAdmin: res.user.isSuperAdmin,
          permissions: res.user.permissions,
          mustChangePassword: res.user.mustChangePassword,
          assignedHubId: res.user.assignedHubId ?? undefined,
          managedRegion: res.user.managedRegion ?? undefined,
        };
        commitState((prev) => {
          const tier: CustomerTier = payload.tier ?? 'SHOP';
          const newCustProfiles: CustomerProfile[] =
            payload.role === 'CUSTOMER' &&
            !prev.customerProfiles.some((c) => c.userId === newUser.id)
              ? [
                  {
                    id: `cp-${newUser.id}`,
                    userId: newUser.id,
                    tier,
                    companyName: payload.companyName || newUser.fullName,
                    taxCode: payload.taxCode,
                    discountRate:
                      tier === 'ENTERPRISE' ? 15 : tier === 'SHOP' ? 8 : 0,
                    creditLimit: tier === 'ENTERPRISE' ? 50_000_000 : 0,
                    currentDebt: 0,
                    bankName: 'Chưa liên kết',
                    bankAccountNumber: '—',
                  },
                ]
              : [];
          const homeHub =
            prev.hubs.find(
              (h) =>
                h.provinceId === (payload.homeProvinceId ?? 'prov-hn') &&
                h.hubType === 'PROVINCIAL_HUB',
            ) ?? prev.hubs[0];
          const newDriverProfiles: DriverProfile[] =
            payload.role === 'DRIVER' &&
            !prev.driverProfiles.some((d) => d.userId === newUser.id)
              ? [
                  {
                    id: `drv-${newUser.id}`,
                    userId: newUser.id,
                    homeProvinceId: payload.homeProvinceId ?? 'prov-hn',
                    homeHubId: homeHub.id,
                    vehicleType: payload.vehicleType ?? 'TRUCK_5T',
                    plateNumber: (payload.plateNumber ?? '').trim().toUpperCase(),
                    licenseNumber: (payload.licenseNumber ?? '').trim(),
                    maxWeightKg: payload.maxWeightKg ?? 5000,
                    maxVolumeCbm: payload.maxVolumeCbm ?? 22,
                    isAvailable: false,
                    gplxDocName: 'gplx_upload.jpg',
                    vehicleDocName: 'dang_kiem_xe.jpg',
                    submittedAt: makeDisplayTimestamp().split(' ')[0],
                  },
                ]
              : [];
          return {
            ...prev,
            users: [...prev.users, newUser],
            customerProfiles: [...prev.customerProfiles, ...newCustProfiles],
            driverProfiles: [...prev.driverProfiles, ...newDriverProfiles],
            currentUserId: res.token ? newUser.id : prev.currentUserId,
          };
        });
        if (res.token) {
          await syncOrdersFromBackend();
        }
        return { ok: true, data: newUser };
      } catch (err) {
        const mode = (import.meta as unknown as { env?: { MODE?: string } }).env?.MODE;
        if (err instanceof ApiRequestError) {
          return {
            ok: false,
            error: err.message,
            fieldErrors: err.fieldErrors,
          };
        }
        if (mode !== 'test') {
          return {
            ok: false,
            error: 'Không kết nối được tới máy chủ Backend để lưu tài khoản. Vui lòng thử lại sau.',
          };
        }
        if (payload.role === 'CUSTOMER') {
          return registerCustomer({
            fullName: payload.fullName,
            email: payload.email,
            phone: payload.phone,
            password: payload.password,
            tier: payload.tier ?? 'SHOP',
            companyName: payload.companyName,
            taxCode: payload.taxCode,
          });
        }
        if (payload.role === 'DRIVER') {
          return registerDriver({
            fullName: payload.fullName,
            email: payload.email,
            phone: payload.phone,
            password: payload.password,
            homeProvinceId: payload.homeProvinceId ?? 'prov-hn',
            vehicleType: payload.vehicleType ?? 'TRUCK_5T',
            plateNumber: payload.plateNumber ?? '',
            licenseNumber: payload.licenseNumber ?? '',
            maxWeightKg: payload.maxWeightKg ?? 5000,
            maxVolumeCbm: payload.maxVolumeCbm ?? 22,
          });
        }
        return registerOperationsStaff({
          fullName: payload.fullName,
          email: payload.email,
          phone: payload.phone,
          password: payload.password,
          assignedHubId: payload.assignedHubId ?? 'hub-hn-01',
        });
      }
    },
    [commitState, registerCustomer, registerDriver, registerOperationsStaff, syncOrdersFromBackend],
  );

  const buildOrderFromInput = (
    prev: OmniLogiXState,
    input: CreateOrderInput,
    custId: string,
    tier: CustomerTier,
    seqOffset = 0,
  ): { order: Order; legs: ShipmentLeg[]; history: Order['status'] } => {
    const quote = calculatePricingQuote(
      {
        originProvinceId: input.originProvinceId,
        destProvinceId: input.destProvinceId,
        lengthCm: input.lengthCm,
        widthCm: input.widthCm,
        heightCm: input.heightCm,
        actualWeightKg: input.actualWeightKg,
        cargoType: input.cargoType,
        serviceSpeed: input.serviceSpeed,
        vehicleType: input.vehicleType,
        pricingModel: input.pricingModel,
        customerTier: tier,
        declaredValue: input.declaredValue,
        codAmount: input.codAmount,
        deliveryDistanceKm: input.deliveryDistanceKm,
      },
      prev.provinces,
      prev.pricingRules,
      prev.surchargeConfigs,
    );

    const destProv =
      prev.provinces.find((p) => p.id === input.destProvinceId) ?? prev.provinces[0];
    const ordId = `ord-${Date.now()}-${seqOffset}-${Math.random().toString(36).slice(2, 5)}`;
    const randomDigits = String(10000 + Math.floor(Math.random() * 89999));
    const waybillCode = `SFD-2612-${randomDigits}`;
    const createdAtIso = formatVnIsoFromMs(Date.now());
    const sla = computeOrderSlaSpec({
      zoneType: quote.zoneType,
      serviceSpeed: input.serviceSpeed,
      standardDistanceKm: quote.standardDistanceKm,
      createdAt: createdAtIso,
    });
    const order: Order = {
      id: ordId,
      waybillCode,
      customerId: custId,
      originProvinceId: input.originProvinceId,
      destProvinceId: input.destProvinceId,
      senderName: input.senderName,
      senderPhone: input.senderPhone,
      senderAddress: input.senderAddress,
      receiverName: input.receiverName,
      receiverPhone: input.receiverPhone,
      receiverAddress: input.receiverAddress,
      receiverLat: input.receiverLat ?? destProv.centerLat,
      receiverLng: input.receiverLng ?? destProv.centerLng,
      lengthCm: input.lengthCm,
      widthCm: input.widthCm,
      heightCm: input.heightCm,
      actualWeightKg: input.actualWeightKg,
      chargeableWeightKg: quote.chargeableWeightKg,
      cargoType: input.cargoType,
      serviceSpeed: input.serviceSpeed,
      deliveryModel: input.deliveryModel,
      feePayer: input.feePayer,
      vehicleType: input.vehicleType,
      pricingModel: input.pricingModel,
      zoneType: quote.zoneType,
      standardDistanceKm: quote.standardDistanceKm,
      declaredValue: input.declaredValue,
      codAmount: input.codAmount,
      baseFreightFee: quote.baseFreightFee,
      speedSurcharge: quote.speedSurcharge,
      cargoSurcharge: quote.cargoSurcharge,
      fuelSurcharge: quote.fuelSurcharge,
      discountAmount: quote.discountAmount,
      insuranceFee: quote.insuranceFee,
      codFee: quote.codFee,
      totalShippingFee: quote.totalShippingFee,
      status: 'CREATED',
      failedAttempts: 0,
      codSettlementId: null,
      note: input.note,
      etaLabel: sla.etaDisplayLabel,
      estimatedDeliveryAt: sla.estimatedDeliveryAtIso,
      createdAt: createdAtIso,
      updatedAt: createdAtIso,
    };
    const originHub =
      recommendNearestOriginHub(
        input.originProvinceId,
        prev.hubs,
        prev.provinces,
      )?.hub ??
      prev.hubs.find(
        (h) =>
          h.provinceId === input.originProvinceId &&
          h.hubType === 'PROVINCIAL_HUB',
      ) ??
      prev.hubs[0];
    const destHub =
      recommendDestHubCandidates(
        input.destProvinceId,
        prev.hubs,
        prev.provinces,
        input.receiverLat,
        input.receiverLng,
        1,
      )[0]?.hub ??
      prev.hubs.find(
        (h) =>
          h.provinceId === input.destProvinceId &&
          h.hubType === 'PROVINCIAL_HUB',
      ) ??
      prev.hubs[0];
    order.originHubId = originHub?.id;
    order.destHubId = destHub?.id;
    order.b2b2cStage = 'SUBMITTED_TO_ORIGIN_HUB';
    const legs = decomposeRoadLegs(order, originHub, destHub);
    return { order, legs, history: 'CREATED' };
  };

  const createOrder = useCallback(
    (input: CreateOrderInput): ActionResult<Order> => {
      if (!isValidVnPhone(input.receiverPhone)) {
        return { ok: false, error: 'Số điện thoại người nhận phải đủ 10 chữ số bắt đầu bằng 0.' };
      }
      if (input.codAmount < 0 || input.codAmount > 100_000_000) {
        return { ok: false, error: 'Tiền thu hộ COD không vượt quá 100.000.000 ₫.' };
      }
      if (input.cargoType === 'HIGH_VALUE' && input.declaredValue <= 0) {
        return { ok: false, error: 'Hàng giá trị cao bắt buộc nhập giá trị khai báo > 0.' };
      }
      const custId = state.currentUserId ?? 'user-cust-shop';
      const nowMs = Date.now();
      const recentSingles = (singleOrderRateRef.current[custId] ?? []).filter(
        (t) => nowMs - t < 60_000,
      );
      if (recentSingles.length >= 5) {
        return {
          ok: false,
          error:
            'Bạn đã đạt giới hạn 5 đơn lẻ/phút (HTTP 429). Vui lòng đợi ít giây hoặc sử dụng Import Excel.',
        };
      }
      singleOrderRateRef.current[custId] = [...recentSingles, nowMs];
      const profile = state.customerProfiles.find((c) => c.userId === custId);
      const tier = profile?.tier ?? 'INDIVIDUAL';

      const quote = calculatePricingQuote(
        {
          originProvinceId: input.originProvinceId,
          destProvinceId: input.destProvinceId,
          lengthCm: input.lengthCm,
          widthCm: input.widthCm,
          heightCm: input.heightCm,
          actualWeightKg: input.actualWeightKg,
          cargoType: input.cargoType,
          serviceSpeed: input.serviceSpeed,
          vehicleType: input.vehicleType,
          pricingModel: input.pricingModel,
          customerTier: tier,
          declaredValue: input.declaredValue,
          codAmount: input.codAmount,
          deliveryDistanceKm: input.deliveryDistanceKm,
        },
        state.provinces,
        state.pricingRules,
        state.surchargeConfigs,
      );

      if (!quote.vehicleCheck.allowed) {
        return {
          ok: false,
          error: quote.vehicleCheck.reason || 'Phương tiện không hợp lệ cho kiện hàng.',
        };
      }

      if (input.feePayer === 'MONTHLY_DEBT') {
        if (!profile || profile.tier !== 'ENTERPRISE') {
          return {
            ok: false,
            error: 'Chỉ khách hàng Doanh nghiệp B2B (ENTERPRISE) mới được dùng Công nợ tháng.',
          };
        }
        if (profile.currentDebt + quote.totalShippingFee > profile.creditLimit) {
          return {
            ok: false,
            error: 'Vượt hạn mức công nợ tháng B2B (MONTHLY_DEBT). Vui lòng thanh toán hoặc chọn hình thức trả cước khác.',
          };
        }
      }

      const built = buildOrderFromInput(stateRef.current, input, custId, tier);
      commitState((prev) => ({
        ...prev,
        orders: [built.order, ...prev.orders],
        shipmentLegs: [...prev.shipmentLegs, ...built.legs],
        customerProfiles:
          input.feePayer === 'MONTHLY_DEBT' && profile
            ? prev.customerProfiles.map((cp) =>
                cp.id === profile.id
                  ? { ...cp, currentDebt: cp.currentDebt + built.order.totalShippingFee }
                  : cp,
              )
            : prev.customerProfiles,
        statusHistories: [
          {
            id: `hist-${Date.now()}`,
            orderId: built.order.id,
            status: 'CREATED',
            title: 'Đơn hàng được khởi tạo (CREATED)',
            description: `Tạo vận đơn ${built.order.waybillCode} qua Cổng Khách hàng.`,
            actorName: input.senderName,
            location: input.senderAddress,
            createdAt: nowIso(),
          },
          ...prev.statusHistories,
        ],
        notifications: [
          {
            id: `noti-${Date.now()}`,
            channel: 'EMAIL',
            to: input.receiverPhone,
            message: `Tạo thành công vận đơn ${built.order.waybillCode}`,
            retries: 0,
            createdAt: makeDisplayTimestamp(),
          },
          ...prev.notifications,
        ],
      }));

      const mode = (import.meta as unknown as { env?: { MODE?: string } }).env?.MODE;
      if (getAuthToken() && mode !== 'test') {
        void backendApi
          .createOrder({
            originProvinceId: input.originProvinceId,
            destProvinceId: input.destProvinceId,
            senderName: input.senderName,
            senderPhone: input.senderPhone,
            senderAddress: input.senderAddress,
            receiverName: input.receiverName,
            receiverPhone: input.receiverPhone,
            receiverAddress: input.receiverAddress,
            lengthCm: input.lengthCm,
            widthCm: input.widthCm,
            heightCm: input.heightCm,
            actualWeightKg: input.actualWeightKg,
            cargoType: input.cargoType,
            serviceSpeed: input.serviceSpeed,
            deliveryModel: input.deliveryModel,
            feePayer: input.feePayer,
            vehicleType: input.vehicleType,
            pricingModel: input.pricingModel,
            declaredValue: input.declaredValue,
            codAmount: input.codAmount,
            waybillCode: built.order.waybillCode,
            deliveryDistanceKm: input.deliveryDistanceKm ?? null,
          })
          .catch(() => undefined);
      }
      return { ok: true, data: built.order };
    },
    [state],
  );

  const bulkCreateOrders = useCallback(
    (inputs: CreateOrderInput[]): ActionResult<Order[]> => {
      if (inputs.length === 0) {
        return { ok: false, error: 'Không có đơn hợp lệ để tạo.' };
      }
      if (inputs.length > 500) {
        return { ok: false, error: 'Mỗi lượt Import tối đa 500 vận đơn.' };
      }
      const custId = state.currentUserId ?? 'user-cust-shop';
      const nowMs = Date.now();
      const recentImports = (bulkImportRateRef.current[custId] ?? []).filter(
        (t) => nowMs - t < 60_000,
      );
      if (recentImports.length >= 2) {
        return {
          ok: false,
          error:
            'Giới hạn tối đa 2 lượt Import Excel/CSV trong 1 phút (HTTP 429). Vui lòng đợi ít giây.',
        };
      }
      bulkImportRateRef.current[custId] = [...recentImports, nowMs];
      const profile = state.customerProfiles.find((c) => c.userId === custId);
      const tier = profile?.tier ?? 'SHOP';
      const createdOrders: Order[] = [];
      const createdLegs: ShipmentLeg[] = [];
      inputs.forEach((inp, idx) => {
        const built = buildOrderFromInput(state, inp, custId, tier, idx);
        createdOrders.push(built.order);
        createdLegs.push(...built.legs);
      });
      setState((prev) => ({
        ...prev,
        orders: [...createdOrders, ...prev.orders],
        shipmentLegs: [...prev.shipmentLegs, ...createdLegs],
      }));
      const mode = (import.meta as unknown as { env?: { MODE?: string } }).env?.MODE;
      if (getAuthToken() && mode !== 'test') {
        void backendApi
          .importOrders(
            createdOrders.map((ord) => ({
              originProvinceId: ord.originProvinceId,
              destProvinceId: ord.destProvinceId,
              senderName: ord.senderName,
              senderPhone: ord.senderPhone,
              senderAddress: ord.senderAddress,
              receiverName: ord.receiverName,
              receiverPhone: ord.receiverPhone,
              receiverAddress: ord.receiverAddress,
              lengthCm: ord.lengthCm,
              widthCm: ord.widthCm,
              heightCm: ord.heightCm,
              actualWeightKg: ord.actualWeightKg,
              cargoType: ord.cargoType,
              serviceSpeed: ord.serviceSpeed,
              deliveryModel: ord.deliveryModel,
              feePayer: ord.feePayer,
              vehicleType: ord.vehicleType,
              pricingModel: ord.pricingModel,
              declaredValue: ord.declaredValue,
              codAmount: ord.codAmount,
              waybillCode: ord.waybillCode,
            })),
          )
          .catch(() => undefined);
      }
      return { ok: true, data: createdOrders };
    },
    [state],
  );

  const updateOrderReceiver = useCallback(
    (
      orderId: string,
      patch: { receiverName: string; receiverPhone: string; receiverAddress: string },
    ): ActionResult<void> => {
      const ord = state.orders.find((o) => o.id === orderId);
      if (!ord) return { ok: false, error: 'Không tìm thấy vận đơn.' };
      if (!canEditOrCancelOrder(ord.status)) {
        return {
          ok: false,
          error: 'Không thể sửa địa chỉ khi đơn đã lấy hàng hoặc đã nhập kho (FR-09).',
        };
      }
      if (!isValidVnPhone(patch.receiverPhone)) {
        return { ok: false, error: 'SĐT người nhận phải đủ 10 số bắt đầu bằng 0.' };
      }
      setState((prev) => ({
        ...prev,
        orders: prev.orders.map((o) =>
          o.id === orderId
            ? { ...o, ...patch, updatedAt: nowIso() }
            : o,
        ),
      }));
      const mode = (import.meta as unknown as { env?: { MODE?: string } }).env?.MODE;
      if (getAuthToken() && mode !== 'test') {
        void backendApi
          .updateOrderReceiver(ord.waybillCode, patch)
          .catch(() => undefined);
      }
      return { ok: true };
    },
    [state.orders],
  );

  const cancelOrder = useCallback(
    (orderId: string): ActionResult<void> => {
      const ord = state.orders.find((o) => o.id === orderId);
      if (!ord) return { ok: false, error: 'Không tìm thấy vận đơn.' };
      if (!canEditOrCancelOrder(ord.status)) {
        return {
          ok: false,
          error: 'Chỉ được hủy đơn ở trạng thái CREATED hoặc PICKUP_REQUESTED (FR-09).',
        };
      }
      setState((prev) => ({
        ...prev,
        orders: prev.orders.map((o) =>
          o.id === orderId ? { ...o, status: 'CANCELLED', updatedAt: nowIso() } : o,
        ),
        statusHistories: [
          {
            id: `hist-${Date.now()}`,
            orderId,
            status: 'CANCELLED',
            title: 'Khách hàng hủy đơn (CANCELLED)',
            description: 'Hủy vận đơn trước khi bàn giao tài xế / nhập kho.',
            actorName: currentUser?.fullName ?? 'Khách hàng',
            location: 'Cổng Khách hàng',
            createdAt: nowIso(),
          },
          ...prev.statusHistories,
        ],
      }));
      const mode = (import.meta as unknown as { env?: { MODE?: string } }).env?.MODE;
      if (getAuthToken() && mode !== 'test') {
        void backendApi.cancelOrder(ord.waybillCode).catch(() => undefined);
      }
      return { ok: true };
    },
    [state.orders, currentUser],
  );

  const setActiveOpsHub = useCallback((hubId: string) => {
    setState((prev) => ({ ...prev, activeOpsHubId: hubId }));
  }, []);

  const scanHubOrder = useCallback(
    (
      waybillCode: string,
      mode: 'INBOUND' | 'OUTBOUND',
    ): ActionResult<{ order: Order; message: string }> => {
      const cleanCode = waybillCode.trim().toUpperCase();
      const ord = state.orders.find((o) => o.waybillCode.toUpperCase() === cleanCode);
      if (!ord) {
        return { ok: false, error: `Không tìm thấy mã vận đơn ${cleanCode}.` };
      }
      const activeHub =
        state.hubs.find((h) => h.id === state.activeOpsHubId) ?? state.hubs[0];
      const destProv =
        state.provinces.find((p) => p.id === ord.destProvinceId) ?? state.provinces[0];

      let nextStatus: OrderStatus = ord.status;
      if (mode === 'INBOUND') {
        if (ord.status === 'LINEHAUL_IN_TRANSIT') {
          nextStatus = 'IN_DEST_HUB';
        } else if (
          ord.status === 'CREATED' ||
          ord.status === 'PICKUP_REQUESTED' ||
          ord.status === 'PICKED_UP'
        ) {
          nextStatus = 'IN_ORIGIN_HUB';
        }
      } else {
        if (ord.originProvinceId === ord.destProvinceId) {
          nextStatus = 'OUT_FOR_DELIVERY';
        } else if (ord.status === 'IN_ORIGIN_HUB') {
          nextStatus = 'LINEHAUL_IN_TRANSIT';
        } else if (ord.status === 'IN_DEST_HUB') {
          nextStatus = 'OUT_FOR_DELIVERY';
        }
      }

      const updatedOrder: Order = {
        ...ord,
        status: nextStatus,
        updatedAt: nowIso(),
      };
      const message =
        mode === 'INBOUND'
          ? `Nhập Kho thành công: ${ord.waybillCode} — Tự động phân luồng: Mốc Tỉnh ${destProv.name.toUpperCase()}`
          : `Quét Xuất Kho thành công: ${ord.waybillCode} → ${nextStatus}`;

      setState((prev) => ({
        ...prev,
        orders: prev.orders.map((o) => (o.id === ord.id ? updatedOrder : o)),
        statusHistories: [
          {
            id: `hist-${Date.now()}`,
            orderId: ord.id,
            status: nextStatus,
            title:
              mode === 'INBOUND'
                ? `Đã quét Nhập kho (${nextStatus})`
                : `Đã quét Xuất kho (${nextStatus})`,
            description: message,
            actorName: currentUser?.fullName ?? 'NV Kho',
            location: activeHub.name,
            createdAt: nowIso(),
          },
          ...prev.statusHistories,
        ],
      }));
      return { ok: true, data: { order: updatedOrder, message } };
    },
    [state.orders, state.hubs, state.activeOpsHubId, state.provinces, currentUser],
  );

  const createManifest = useCallback(
    (payload: {
      destProvinceId: string;
      driverId: string;
      orderIds: string[];
    }): ActionResult<Manifest> => {
      const originHub =
        state.hubs.find((h) => h.id === state.activeOpsHubId) ?? state.hubs[0];
      const destHub =
        state.hubs.find(
          (h) =>
            h.provinceId === payload.destProvinceId &&
            h.hubType === 'PROVINCIAL_HUB',
        ) ?? state.hubs[0];
      const drv = state.driverProfiles.find((d) => d.id === payload.driverId);
      const drvUser = state.users.find((u) => u.id === drv?.userId);
      if (!drv || !drvUser) {
        return { ok: false, error: 'Chưa chọn tài xế / xe tải hợp lệ.' };
      }
      const oProv = state.provinces.find((p) => p.id === originHub.provinceId);
      const dProv = state.provinces.find((p) => p.id === payload.destProvinceId);
      const code = `MNF-${oProv?.code ?? 'HN'}-${dProv?.code ?? 'DN'}-${String(Date.now()).slice(-4)}`;
      const manifest: Manifest = {
        id: `mnf-${Date.now()}`,
        manifestCode: code,
        originHubId: originHub.id,
        destHubId: destHub.id,
        originProvinceId: originHub.provinceId,
        destProvinceId: payload.destProvinceId,
        driverId: drv.id,
        driverName: drvUser.fullName,
        vehiclePlate: drv.plateNumber,
        vehicleType: drv.vehicleType,
        maxWeightKg: drv.maxWeightKg,
        maxVolumeCbm: drv.maxVolumeCbm,
        orderIds: payload.orderIds,
        status: 'PACKING',
        createdAt: nowIso(),
      };
      setState((prev) => ({
        ...prev,
        manifests: [manifest, ...prev.manifests],
      }));
      return { ok: true, data: manifest };
    },
    [state.hubs, state.activeOpsHubId, state.driverProfiles, state.users, state.provinces],
  );

  const addOrderToManifest = useCallback(
    (manifestId: string, waybillCode: string): ActionResult<void> => {
      const ord = state.orders.find(
        (o) => o.waybillCode.toUpperCase() === waybillCode.trim().toUpperCase(),
      );
      if (!ord) return { ok: false, error: 'Không tìm thấy mã vận đơn.' };
      const mnf = state.manifests.find((m) => m.id === manifestId);
      if (!mnf) return { ok: false, error: 'Không tìm thấy Manifest.' };
      if (mnf.orderIds.includes(ord.id)) {
        return { ok: false, error: 'Vận đơn đã có trong Manifest này.' };
      }
      setState((prev) => ({
        ...prev,
        manifests: prev.manifests.map((m) =>
          m.id === manifestId ? { ...m, orderIds: [...m.orderIds, ord.id] } : m,
        ),
      }));
      return { ok: true };
    },
    [state.orders, state.manifests],
  );

  const removeOrderFromManifest = useCallback(
    (manifestId: string, orderId: string) => {
      setState((prev) => ({
        ...prev,
        manifests: prev.manifests.map((m) =>
          m.id === manifestId
            ? { ...m, orderIds: m.orderIds.filter((id) => id !== orderId) }
            : m,
        ),
      }));
    },
    [],
  );

  const sealAndDepartManifest = useCallback(
    (manifestId: string): ActionResult<void> => {
      const mnf = state.manifests.find((m) => m.id === manifestId);
      if (!mnf || mnf.orderIds.length === 0) {
        return { ok: false, error: 'Manifest cần ít nhất 1 vận đơn để niêm phong.' };
      }
      setState((prev) => ({
        ...prev,
        manifests: prev.manifests.map((m) =>
          m.id === manifestId
            ? { ...m, status: 'IN_TRANSIT', sealedAt: nowIso() }
            : m,
        ),
        orders: prev.orders.map((o) =>
          mnf.orderIds.includes(o.id)
            ? { ...o, status: 'LINEHAUL_IN_TRANSIT', updatedAt: nowIso() }
            : o,
        ),
      }));
      return { ok: true };
    },
    [state.manifests],
  );

  const arriveManifest = useCallback(
    (manifestId: string): ActionResult<void> => {
      const mnf = state.manifests.find((m) => m.id === manifestId);
      if (!mnf) return { ok: false, error: 'Không tìm thấy Manifest.' };
      setState((prev) => ({
        ...prev,
        manifests: prev.manifests.map((m) =>
          m.id === manifestId
            ? { ...m, status: 'ARRIVED', arrivedAt: nowIso() }
            : m,
        ),
        orders: prev.orders.map((o) =>
          mnf.orderIds.includes(o.id) && o.status === 'LINEHAUL_IN_TRANSIT'
            ? { ...o, status: 'IN_DEST_HUB', updatedAt: nowIso() }
            : o,
        ),
      }));
      return { ok: true };
    },
    [state.manifests],
  );

  const assignLegsToDriver = useCallback(
    (driverId: string, legIds: string[]): ActionResult<void> => {
      if (legIds.length === 0) {
        return { ok: false, error: 'Vui lòng chọn ít nhất 1 chặng vận chuyển.' };
      }
      const cur = stateRef.current;
      const driver = cur.driverProfiles.find((d) => d.id === driverId);
      if (!driver) return { ok: false, error: 'Không tìm thấy tài xế.' };

      const targetLegs = cur.shipmentLegs.filter((l) => legIds.includes(l.id));
      // ACID SELECT ... FOR UPDATE simulation: reject if any selected leg is no longer PENDING
      const conflict = targetLegs.find((l) => l.status !== 'PENDING');
      if (conflict) {
        return {
          ok: false,
          error: `409 Conflict (Khóa dòng FOR UPDATE): Chặng #${conflict.waybillCode} đã được điều phối viên khác gán trước đó!`,
        };
      }

      const check = scoreAndCheckDriverForLegs(
        driver,
        targetLegs,
        cur.orders,
        cur.shipmentLegs,
      );
      if (!check.eligible) {
        return { ok: false, error: check.reason || 'Tài xế không đủ tải trọng.' };
      }

      const orderIdsUpdated = new Set(targetLegs.map((l) => l.orderId));
      commitState((prev) => ({
        ...prev,
        shipmentLegs: prev.shipmentLegs.map((l) =>
          legIds.includes(l.id) ? { ...l, driverId, status: 'ASSIGNED' } : l,
        ),
        orders: prev.orders.map((o) => {
          if (!orderIdsUpdated.has(o.id)) return o;
          const leg = targetLegs.find((tl) => tl.orderId === o.id);
          const nextSt: OrderStatus =
            leg?.legType === 'LAST_MILE'
              ? 'OUT_FOR_DELIVERY'
              : leg?.legType === 'FIRST_MILE' && o.status === 'CREATED'
                ? 'PICKUP_REQUESTED'
                : o.status;
          return { ...o, status: nextSt, updatedAt: nowIso() };
        }),
      }));
      return { ok: true };
    },
    [commitState],
  );

  const toggleDriverAvailability = useCallback((driverId?: string) => {
    setState((prev) => {
      const targetId =
        driverId ??
        prev.driverProfiles.find((d) => d.userId === prev.currentUserId)?.id;
      if (!targetId) return prev;
      return {
        ...prev,
        driverProfiles: prev.driverProfiles.map((d) =>
          d.id === targetId ? { ...d, isAvailable: !d.isAvailable } : d,
        ),
      };
    });
  }, []);

  const selectDriverRoute = useCallback(
    (
      legId: string,
      route: {
        routeName: string;
        distanceKm: number;
        etaMinutes: number;
        polyline: RoutePoint[];
        customNote?: string;
      },
    ): ActionResult<void> => {
      const leg = state.shipmentLegs.find((l) => l.id === legId);
      if (!leg) return { ok: false, error: 'Không tìm thấy chặng.' };

      // SRS Section 2.5 #2: updating driver chosen route MUST NOT alter order.totalShippingFee
      setState((prev) => ({
        ...prev,
        shipmentLegs: prev.shipmentLegs.map((l) =>
          l.id === legId
            ? {
                ...l,
                status: 'IN_PROGRESS',
                selectedRouteName: route.routeName,
                selectedDistanceKm: route.distanceKm,
                selectedEtaMinutes: route.etaMinutes,
                selectedPolyline: route.polyline,
                customRouteNote: route.customNote,
              }
            : l,
        ),
        orders: prev.orders.map((o) => {
          if (o.id !== leg.orderId) return o;
          const nextStatus: OrderStatus =
            leg.legType === 'LAST_MILE'
              ? 'OUT_FOR_DELIVERY'
              : leg.legType === 'INTER_PROVINCE'
                ? 'LINEHAUL_IN_TRANSIT'
                : o.status;
          return { ...o, status: nextStatus, updatedAt: nowIso() };
        }),
        statusHistories: [
          {
            id: `hist-${Date.now()}`,
            orderId: leg.orderId,
            status:
              leg.legType === 'LAST_MILE'
                ? 'OUT_FOR_DELIVERY'
                : 'LINEHAUL_IN_TRANSIT',
            title: `Tài xế tự chọn tuyến: ${route.routeName}`,
            description: `Tuyến dài ${route.distanceKm} km (cước khách hàng giữ nguyên).`,
            actorName: currentUser?.fullName ?? 'Tài xế Đường bộ',
            location: leg.fromLabel,
            createdAt: nowIso(),
          },
          ...prev.statusHistories,
        ],
      }));
      return { ok: true };
    },
    [state.shipmentLegs, currentUser],
  );

  const completeLegDelivery = useCallback(
    (
      legId: string,
      payload: {
        podImageUrl: string;
        lat: number;
        lng: number;
        note?: string;
        codCollected: boolean;
      },
    ): ActionResult<void> => {
      if (!payload.podImageUrl) {
        return { ok: false, error: 'Bắt buộc chụp/tải ảnh chứng từ e-POD (FR-15).' };
      }
      const leg = state.shipmentLegs.find((l) => l.id === legId);
      if (!leg) return { ok: false, error: 'Không tìm thấy chặng.' };
      const ord = state.orders.find((o) => o.id === leg.orderId);
      if (ord && ord.codAmount > 0 && leg.legType === 'LAST_MILE' && !payload.codCollected) {
        return { ok: false, error: 'Vui lòng xác nhận đã thu đủ tiền COD từ người nhận.' };
      }

      const nextOrderStatus: OrderStatus =
        leg.legType === 'LAST_MILE'
          ? 'DELIVERED'
          : leg.legType === 'FIRST_MILE'
            ? 'IN_ORIGIN_HUB'
            : 'IN_DEST_HUB';

      setState((prev) => ({
        ...prev,
        shipmentLegs: prev.shipmentLegs.map((l) =>
          l.id === legId
            ? {
                ...l,
                status: 'COMPLETED',
                podImageUrl: payload.podImageUrl,
                podLat: payload.lat,
                podLng: payload.lng,
                podCapturedAt: nowIso(),
                podNote: payload.note,
                codCollected: payload.codCollected,
              }
            : l,
        ),
        orders: prev.orders.map((o) =>
          o.id === leg.orderId
            ? {
                ...o,
                status: nextOrderStatus,
                b2b2cStage:
                  nextOrderStatus === 'DELIVERED'
                    ? ('DELIVERED_TO_CUSTOMER' as B2b2cStage)
                    : o.b2b2cStage,
                updatedAt: nowIso(),
              }
            : o,
        ),
        statusHistories: [
          {
            id: `hist-${Date.now()}`,
            orderId: leg.orderId,
            status: nextOrderStatus,
            title:
              nextOrderStatus === 'DELIVERED'
                ? 'Giao hàng thành công (DELIVERED • e-POD)'
                : `Hoàn tất chặng ${leg.legType}`,
            description: `Đã lưu ảnh chứng từ e-POD & tọa độ GPS (${payload.lat.toFixed(4)}, ${payload.lng.toFixed(4)}).`,
            actorName: currentUser?.fullName ?? 'Tài xế Đường bộ',
            location: leg.toLabel,
            createdAt: nowIso(),
          },
          ...prev.statusHistories,
        ],
        notifications: [
          {
            id: `noti-${Date.now()}`,
            channel: 'SMS',
            to: ord?.receiverPhone ?? '',
            message: `Đơn ${leg.waybillCode} đã cập nhật ${nextOrderStatus}`,
            retries: 0,
            createdAt: makeDisplayTimestamp(),
          },
          ...prev.notifications,
        ],
      }));
      if (
        getAuthToken() &&
        (import.meta as unknown as { env?: { MODE?: string } }).env?.MODE !== 'test' &&
        nextOrderStatus === 'DELIVERED' &&
        ord?.b2b2cStage
      ) {
        void backendApi
          .b2b2cDeliver(ord.waybillCode, {
            podImageUrl: payload.podImageUrl,
            podNote: payload.note,
            codCollected: payload.codCollected,
            lat: payload.lat,
            lng: payload.lng,
          })
          .catch(() => undefined);
      }
      return { ok: true };
    },
    [state.shipmentLegs, state.orders, currentUser],
  );

  const reportLegFailure = useCallback(
    (
      legId: string,
      payload: { reason: string; note?: string; photoUrl: string },
    ): ActionResult<void> => {
      const leg = state.shipmentLegs.find((l) => l.id === legId);
      if (!leg) return { ok: false, error: 'Không tìm thấy chặng.' };
      if (!payload.reason.trim()) {
        return { ok: false, error: 'Vui lòng chọn lý do giao thất bại.' };
      }

      setState((prev) => ({
        ...prev,
        shipmentLegs: prev.shipmentLegs.map((l) =>
          l.id === legId ? { ...l, status: 'FAILED' } : l,
        ),
        orders: prev.orders.map((o) =>
          o.id === leg.orderId
            ? {
                ...o,
                status: 'DELIVERY_FAILED',
                failedAttempts: o.failedAttempts + 1,
                failedReason: payload.reason,
                failedNote: payload.note,
                failedPhotoUrl: payload.photoUrl,
                updatedAt: nowIso(),
              }
            : o,
        ),
        failedCallLogs: [
          {
            id: `call-${Date.now()}`,
            orderId: leg.orderId,
            actorName: currentUser?.fullName ?? 'Tài xế',
            note: `${payload.reason}${payload.note ? ` — ${payload.note}` : ''}`,
            createdAt: makeDisplayTimestamp(),
          },
          ...prev.failedCallLogs,
        ],
      }));
      return { ok: true };
    },
    [state.shipmentLegs, currentUser],
  );

  const addFailedCallNote = useCallback(
    (orderId: string, note: string) => {
      if (!note.trim()) return;
      setState((prev) => ({
        ...prev,
        failedCallLogs: [
          {
            id: `call-${Date.now()}`,
            orderId,
            actorName: currentUser?.fullName ?? 'NV Điều phối',
            note: note.trim(),
            createdAt: makeDisplayTimestamp(),
          },
          ...prev.failedCallLogs,
        ],
      }));
    },
    [currentUser],
  );

  const rescheduleFailedOrder = useCallback(
    (orderId: string, date: string, shift: string): ActionResult<void> => {
      const ord = state.orders.find((o) => o.id === orderId);
      if (!ord) return { ok: false, error: 'Không tìm thấy đơn hàng.' };
      if (!canRescheduleFailedOrder(ord)) {
        return {
          ok: false,
          error:
            'Đơn đã hết lượt giao lại (3/3 lần). Bắt buộc kích hoạt Hoàn hàng về Mốc Tỉnh gửi (RETURNING).',
        };
      }
      setState((prev) => ({
        ...prev,
        orders: prev.orders.map((o) =>
          o.id === orderId
            ? {
                ...o,
                status: 'OUT_FOR_DELIVERY',
                rescheduledDate: date,
                rescheduledShift: shift,
                updatedAt: nowIso(),
              }
            : o,
        ),
        failedCallLogs: [
          {
            id: `call-${Date.now()}`,
            orderId,
            actorName: currentUser?.fullName ?? 'NV Điều phối',
            note: `Đã hẹn giao lại ngày ${date} • Ca ${shift}`,
            createdAt: makeDisplayTimestamp(),
          },
          ...prev.failedCallLogs,
        ],
      }));
      return { ok: true };
    },
    [state.orders, currentUser],
  );

  const triggerReturnOrder = useCallback(
    (orderId: string): ActionResult<void> => {
      const ord = state.orders.find((o) => o.id === orderId);
      if (!ord) return { ok: false, error: 'Không tìm thấy đơn hàng.' };
      setState((prev) => ({
        ...prev,
        orders: prev.orders.map((o) =>
          o.id === orderId
            ? { ...o, status: 'RETURNING', updatedAt: nowIso() }
            : o,
        ),
        statusHistories: [
          {
            id: `hist-${Date.now()}`,
            orderId,
            status: 'RETURNING',
            title: 'Kích hoạt hoàn hàng đường bộ (RETURNING)',
            description: 'Tạo chặng hoàn trả bưu kiện về Kho Tỉnh gửi.',
            actorName: currentUser?.fullName ?? 'NV Điều phối',
            location: 'Kho tổng xử lý hoàn',
            createdAt: nowIso(),
          },
          ...prev.statusHistories,
        ],
      }));
      return { ok: true };
    },
    [state.orders, currentUser],
  );

  const approveB2b2cOriginOrder = useCallback(
    (orderId: string, driver1Id?: string): ActionResult<Order> => {
      const cur = stateRef.current;
      const ord = cur.orders.find((o) => o.id === orderId);
      if (!ord) return { ok: false, error: 'Không tìm thấy vận đơn.' };
      if (ord.b2b2cStage && ord.b2b2cStage !== 'SUBMITTED_TO_ORIGIN_HUB') {
        return { ok: false, error: 'Đơn hàng không ở trạng thái chờ Kho gốc duyệt.' };
      }
      const actor = cur.users.find((u) => u.id === cur.currentUserId);
      const originHub =
        cur.hubs.find((h) => h.id === ord.originHubId) ??
        recommendNearestOriginHub(ord.originProvinceId, cur.hubs, cur.provinces)?.hub ??
        cur.hubs[0];
      const now = nowIso();
      const updatedOrder: Order = {
        ...ord,
        originHubId: originHub.id,
        status: 'PICKUP_REQUESTED',
        b2b2cStage: 'ORIGIN_HUB_APPROVED',
        updatedAt: now,
      };
      const hasLeg1 = cur.shipmentLegs.some(
        (l) => l.orderId === ord.id && l.legType === 'FIRST_MILE',
      );
      commitState((prev) => ({
        ...prev,
        orders: prev.orders.map((o) => (o.id === ord.id ? updatedOrder : o)),
        shipmentLegs: hasLeg1
          ? prev.shipmentLegs.map((l) =>
              l.orderId === ord.id && l.legType === 'FIRST_MILE'
                ? {
                    ...l,
                    fromLabel: ord.senderAddress,
                    toLabel: originHub.name,
                    hubId: originHub.id,
                    driverId: driver1Id ?? l.driverId,
                    status: driver1Id ? 'ASSIGNED' : 'PENDING',
                  }
                : l,
            )
          : [
              ...prev.shipmentLegs,
              {
                id: `leg-b2b1-${Date.now()}`,
                orderId: ord.id,
                waybillCode: ord.waybillCode,
                legSequence: 1,
                legType: 'FIRST_MILE',
                fromProvinceId: ord.originProvinceId,
                toProvinceId: ord.originProvinceId,
                fromLabel: ord.senderAddress,
                toLabel: originHub.name,
                hubId: originHub.id,
                driverId: driver1Id,
                status: driver1Id ? 'ASSIGNED' : 'PENDING',
              },
            ],
        statusHistories: [
          {
            id: `hist-b2b2c-${Date.now()}`,
            orderId: ord.id,
            status: 'PICKUP_REQUESTED',
            title: 'Kho gốc đã duyệt đơn & đẩy Chặng 1 cho Tài xế',
            description: `Kho ${originHub.name} đã duyệt đơn và mở lấy hàng từ Shop.`,
            actorName: actor?.fullName ?? 'NV Kho gốc',
            location: originHub.name,
            createdAt: now,
          },
          ...prev.statusHistories,
        ],
      }));
      if (getAuthToken() && (import.meta as unknown as { env?: { MODE?: string } }).env?.MODE !== 'test') {
        void backendApi
          .b2b2cOriginApprove(ord.waybillCode, driver1Id)
          .then((res) => {
            const remoteLeg = res?.activeLeg as { id?: string; driverId?: string } | undefined;
            if (!remoteLeg?.id) return;
            commitState((prev) => ({
              ...prev,
              shipmentLegs: prev.shipmentLegs.map((l) =>
                l.orderId === ord.id && l.legType === 'FIRST_MILE'
                  ? { ...l, id: remoteLeg.id!, driverId: remoteLeg.driverId ?? l.driverId }
                  : l,
              ),
            }));
          })
          .catch(() => undefined);
      }
      return { ok: true, data: updatedOrder };
    },
    [commitState],
  );

  const acceptB2b2cLeg = useCallback(
    (legId: string): ActionResult<void> => {
      const cur = stateRef.current;
      const leg = cur.shipmentLegs.find((l) => l.id === legId);
      if (!leg) return { ok: false, error: 'Không tìm thấy chặng vận chuyển.' };
      if (leg.status === 'COMPLETED') {
        return { ok: false, error: 'Chặng này đã hoàn tất.' };
      }
      const actor = cur.users.find((u) => u.id === cur.currentUserId);
      const drvProfile = cur.driverProfiles.find((d) => d.userId === cur.currentUserId);
      const now = nowIso();
      commitState((prev) => ({
        ...prev,
        shipmentLegs: prev.shipmentLegs.map((l) =>
          l.id === legId
            ? {
                ...l,
                driverId: drvProfile?.id ?? l.driverId ?? actor?.id,
                acceptedAt: now,
                status: 'IN_PROGRESS',
              }
            : l,
        ),
        orders: prev.orders.map((o) =>
          o.id === leg.orderId && leg.legType === 'FIRST_MILE'
            ? { ...o, b2b2cStage: 'LEG1_DRIVER_ACCEPTED', updatedAt: now }
            : o,
        ),
      }));
      if (getAuthToken() && (import.meta as unknown as { env?: { MODE?: string } }).env?.MODE !== 'test') {
        void backendApi.b2b2cAcceptLeg(legId).catch(() => undefined);
      }
      return { ok: true };
    },
    [commitState],
  );

  const pickupB2b2cFromShop = useCallback(
    (orderId: string): ActionResult<Order> => {
      const cur = stateRef.current;
      const ord = cur.orders.find((o) => o.id === orderId);
      if (!ord) return { ok: false, error: 'Không tìm thấy vận đơn.' };
      const leg1 = cur.shipmentLegs.find(
        (l) => l.orderId === ord.id && l.legType === 'FIRST_MILE',
      );
      if (!leg1 || !leg1.acceptedAt) {
        return { ok: false, error: 'Tài xế Chặng 1 phải xác nhận nhận đơn trước khi lấy hàng.' };
      }
      const actor = cur.users.find((u) => u.id === cur.currentUserId);
      const now = nowIso();
      const updatedOrder: Order = {
        ...ord,
        status: 'PICKED_UP',
        b2b2cStage: 'LEG1_PICKED_UP_FROM_SHOP',
        updatedAt: now,
      };
      commitState((prev) => ({
        ...prev,
        orders: prev.orders.map((o) => (o.id === ord.id ? updatedOrder : o)),
        statusHistories: [
          {
            id: `hist-b2b2c-p1-${Date.now()}`,
            orderId: ord.id,
            status: 'PICKED_UP',
            title: 'Tài xế Chặng 1 đã lấy hàng từ Shop về Kho gốc',
            description: `Tài xế ${actor?.fullName ?? ''} đã nhận hàng tại ${ord.senderAddress}.`,
            actorName: actor?.fullName ?? 'Tài xế',
            location: ord.senderAddress,
            createdAt: now,
          },
          ...prev.statusHistories,
        ],
      }));
      if (getAuthToken() && (import.meta as unknown as { env?: { MODE?: string } }).env?.MODE !== 'test') {
        void backendApi.b2b2cPickupFromShop(ord.waybillCode).catch(() => undefined);
      }
      return { ok: true, data: updatedOrder };
    },
    [commitState],
  );

  const inspectAndStockOriginHub = useCallback(
    (
      orderId: string,
      payload: { passed: boolean; stampCode?: string; note?: string },
    ): ActionResult<Order> => {
      const cur = stateRef.current;
      const ord = cur.orders.find((o) => o.id === orderId);
      if (!ord) return { ok: false, error: 'Không tìm thấy vận đơn.' };
      if (ord.b2b2cStage !== 'LEG1_PICKED_UP_FROM_SHOP' && ord.status !== 'PICKED_UP') {
        return { ok: false, error: 'Đơn chưa được Tài xế lấy từ Shop về Kho gốc.' };
      }
      if (!payload.passed) {
        return {
          ok: false,
          error: `Kiểm tra kiện hàng không đạt: ${payload.note || 'Cần xử lý ngoại quan'}`,
        };
      }
      const actor = cur.users.find((u) => u.id === cur.currentUserId);
      const originHub =
        cur.hubs.find((h) => h.id === ord.originHubId) ?? cur.hubs[0];
      const now = nowIso();
      const stamp =
        payload.stampCode?.trim().toUpperCase() ||
        buildDefaultStampCode(originHub.hubCode, ord.waybillCode);

      const updatedOrder: Order = {
        ...ord,
        originHubId: originHub.id,
        stampCode: stamp,
        originInspectedAt: now,
        originStocked: true,
        status: 'IN_ORIGIN_HUB',
        b2b2cStage: 'ORIGIN_HUB_INSPECTED_STAMPED',
        updatedAt: now,
      };
      commitState((prev) => ({
        ...prev,
        hubs: prev.hubs.map((h) =>
          h.id === originHub.id
            ? { ...h, stockCount: (h.stockCount ?? 0) + 1 }
            : h,
        ),
        shipmentLegs: prev.shipmentLegs.map((l) =>
          l.orderId === ord.id && l.legType === 'FIRST_MILE'
            ? { ...l, status: 'COMPLETED' }
            : l,
        ),
        orders: prev.orders.map((o) => (o.id === ord.id ? updatedOrder : o)),
        statusHistories: [
          {
            id: `hist-b2b2c-os-${Date.now()}`,
            orderId: ord.id,
            status: 'IN_ORIGIN_HUB',
            title: `Kho gốc đã kiểm tra, dán tem ${stamp} & nhập kho (+1)`,
            description: `Kho ${originHub.name} xác nhận kiện đạt chuẩn & nhập tồn kho.`,
            actorName: actor?.fullName ?? 'NV Kho gốc',
            location: originHub.name,
            createdAt: now,
          },
          ...prev.statusHistories,
        ],
      }));
      if (getAuthToken() && (import.meta as unknown as { env?: { MODE?: string } }).env?.MODE !== 'test') {
        void backendApi
          .b2b2cOriginInspectStock(ord.waybillCode, { ...payload, stampCode: stamp })
          .catch(() => undefined);
      }
      return { ok: true, data: updatedOrder };
    },
    [commitState],
  );

  const dispatchB2b2cOriginToDest = useCallback(
    (
      orderId: string,
      payload: { destHubId: string; driver2Id?: string },
    ): ActionResult<Order> => {
      const cur = stateRef.current;
      const ord = cur.orders.find((o) => o.id === orderId);
      if (!ord) return { ok: false, error: 'Không tìm thấy vận đơn.' };
      if (
        !ord.originStocked ||
        !ord.stampCode ||
        ord.b2b2cStage !== 'ORIGIN_HUB_INSPECTED_STAMPED'
      ) {
        return {
          ok: false,
          error: 'Đơn chưa nhập kho/dán tem hoặc đã trừ kho gốc xuất chuyến trước đó.',
        };
      }
      const originHub = cur.hubs.find((h) => h.id === ord.originHubId);
      const destHub = cur.hubs.find((h) => h.id === payload.destHubId);
      if (!originHub || (originHub.stockCount ?? 0) < 1) {
        return { ok: false, error: 'Tồn kho gốc không đủ để trừ kho xuất hàng.' };
      }
      if (!destHub) {
        return { ok: false, error: 'Không tìm thấy Kho đích được chỉ định.' };
      }

      const actor = cur.users.find((u) => u.id === cur.currentUserId);
      const now = nowIso();
      const updatedOrder: Order = {
        ...ord,
        destHubId: destHub.id,
        originStocked: false,
        originDeductedAt: now,
        b2b2cStage: 'ORIGIN_DISPATCHED_DEDUCTED',
        updatedAt: now,
      };
      const hasLeg2 = cur.shipmentLegs.some(
        (l) => l.orderId === ord.id && l.legType === 'INTER_PROVINCE',
      );
      commitState((prev) => ({
        ...prev,
        hubs: prev.hubs.map((h) =>
          h.id === originHub.id
            ? { ...h, stockCount: Math.max(0, (h.stockCount ?? 0) - 1) }
            : h,
        ),
        orders: prev.orders.map((o) => (o.id === ord.id ? updatedOrder : o)),
        shipmentLegs: hasLeg2
          ? prev.shipmentLegs.map((l) =>
              l.orderId === ord.id && l.legType === 'INTER_PROVINCE'
                ? {
                    ...l,
                    fromLabel: originHub.name,
                    toLabel: destHub.name,
                    hubId: destHub.id,
                    driverId: payload.driver2Id ?? l.driverId,
                    acceptedAt: undefined,
                    status: payload.driver2Id ? 'ASSIGNED' : 'PENDING',
                  }
                : l,
            )
          : [
              ...prev.shipmentLegs,
              {
                id: `leg-b2b2-${Date.now()}`,
                orderId: ord.id,
                waybillCode: ord.waybillCode,
                legSequence: 2,
                legType: 'INTER_PROVINCE',
                fromProvinceId: originHub.provinceId,
                toProvinceId: destHub.provinceId,
                fromLabel: originHub.name,
                toLabel: destHub.name,
                hubId: destHub.id,
                driverId: payload.driver2Id,
                status: payload.driver2Id ? 'ASSIGNED' : 'PENDING',
              },
            ],
        statusHistories: [
          {
            id: `hist-b2b2c-od-${Date.now()}`,
            orderId: ord.id,
            status: 'IN_ORIGIN_HUB',
            title: 'Đã kiểm tra hệ thống, trừ Kho gốc (-1) & đẩy Chặng 2',
            description: `Chỉ định Kho đích ${destHub.name} (gần Khách hàng) và chuyển Chặng 2 lên hệ thống.`,
            actorName: actor?.fullName ?? 'NV Kho gốc',
            location: originHub.name,
            createdAt: now,
          },
          ...prev.statusHistories,
        ],
      }));
      if (getAuthToken() && (import.meta as unknown as { env?: { MODE?: string } }).env?.MODE !== 'test') {
        void backendApi
          .b2b2cOriginDispatchDest(ord.waybillCode, payload)
          .then((res) => {
            const remoteLeg = res?.activeLeg as { id?: string; driverId?: string } | undefined;
            if (!remoteLeg?.id) return;
            commitState((prev) => ({
              ...prev,
              shipmentLegs: prev.shipmentLegs.map((l) =>
                l.orderId === ord.id && l.legType === 'INTER_PROVINCE'
                  ? { ...l, id: remoteLeg.id!, driverId: remoteLeg.driverId ?? l.driverId }
                  : l,
              ),
            }));
          })
          .catch(() => undefined);
      }
      return { ok: true, data: updatedOrder };
    },
    [commitState],
  );

  const pickupB2b2cFromOriginHub = useCallback(
    (orderId: string): ActionResult<Order> => {
      const cur = stateRef.current;
      const ord = cur.orders.find((o) => o.id === orderId);
      if (!ord || ord.b2b2cStage !== 'ORIGIN_DISPATCHED_DEDUCTED') {
        return { ok: false, error: 'Đơn chưa sẵn sàng lấy hàng tại Kho gốc.' };
      }
      const leg2 = cur.shipmentLegs.find(
        (l) => l.orderId === ord.id && l.legType === 'INTER_PROVINCE',
      );
      if (!leg2 || !leg2.acceptedAt) {
        return { ok: false, error: 'Tài xế Chặng 2 phải xác nhận nhận đơn trước.' };
      }
      const now = nowIso();
      const updatedOrder: Order = {
        ...ord,
        status: 'LINEHAUL_IN_TRANSIT',
        b2b2cStage: 'LEG2_DRIVER_ACCEPTED',
        updatedAt: now,
      };
      commitState((prev) => ({
        ...prev,
        orders: prev.orders.map((o) => (o.id === ord.id ? updatedOrder : o)),
        shipmentLegs: prev.shipmentLegs.map((l) =>
          l.id === leg2.id ? { ...l, status: 'IN_PROGRESS' } : l,
        ),
      }));
      if (getAuthToken() && (import.meta as unknown as { env?: { MODE?: string } }).env?.MODE !== 'test') {
        void backendApi.b2b2cPickupOriginHub(ord.waybillCode).catch(() => undefined);
      }
      return { ok: true, data: updatedOrder };
    },
    [commitState],
  );

  const dropoffB2b2cAtDestHub = useCallback(
    (orderId: string): ActionResult<Order> => {
      const cur = stateRef.current;
      const ord = cur.orders.find((o) => o.id === orderId);
      if (!ord || (ord.b2b2cStage !== 'LEG2_DRIVER_ACCEPTED' && ord.status !== 'LINEHAUL_IN_TRANSIT')) {
        return { ok: false, error: 'Đơn chưa trong trạng thái Chặng 2 đang vận chuyển.' };
      }
      const now = nowIso();
      const updatedOrder: Order = {
        ...ord,
        b2b2cStage: 'LEG2_DELIVERED_TO_DEST_HUB',
        updatedAt: now,
      };
      commitState((prev) => ({
        ...prev,
        orders: prev.orders.map((o) => (o.id === ord.id ? updatedOrder : o)),
        shipmentLegs: prev.shipmentLegs.map((l) =>
          l.orderId === ord.id && l.legType === 'INTER_PROVINCE'
            ? { ...l, status: 'COMPLETED' }
            : l,
        ),
      }));
      if (getAuthToken() && (import.meta as unknown as { env?: { MODE?: string } }).env?.MODE !== 'test') {
        void backendApi.b2b2cDropoffDestHub(ord.waybillCode).catch(() => undefined);
      }
      return { ok: true, data: updatedOrder };
    },
    [commitState],
  );

  const inspectAndStockDestHub = useCallback(
    (
      orderId: string,
      payload: { scannedStampCode: string; conditionOk: boolean; note?: string },
    ): ActionResult<Order> => {
      const cur = stateRef.current;
      const ord = cur.orders.find((o) => o.id === orderId);
      if (!ord || ord.b2b2cStage !== 'LEG2_DELIVERED_TO_DEST_HUB') {
        return { ok: false, error: 'Đơn chưa được Tài xế 2 giao tới Kho đích.' };
      }
      if (!payload.conditionOk) {
        return { ok: false, error: 'Kiểm tra ngoại quan tại Kho đích không đạt.' };
      }
      if (
        !ord.stampCode ||
        ord.stampCode.toUpperCase() !== payload.scannedStampCode.trim().toUpperCase()
      ) {
        return {
          ok: false,
          error: `Sai mã tem (${payload.scannedStampCode}) so với tem Kho gốc (${ord.stampCode ?? 'N/A'}).`,
        };
      }
      const destHub = cur.hubs.find((h) => h.id === ord.destHubId) ?? cur.hubs[0];
      const actor = cur.users.find((u) => u.id === cur.currentUserId);
      const now = nowIso();
      const updatedOrder: Order = {
        ...ord,
        destHubId: destHub.id,
        destInspectedAt: now,
        destStocked: true,
        status: 'IN_DEST_HUB',
        b2b2cStage: 'DEST_HUB_INSPECTED_STOCKED',
        updatedAt: now,
      };
      commitState((prev) => ({
        ...prev,
        hubs: prev.hubs.map((h) =>
          h.id === destHub.id ? { ...h, stockCount: (h.stockCount ?? 0) + 1 } : h,
        ),
        orders: prev.orders.map((o) => (o.id === ord.id ? updatedOrder : o)),
        statusHistories: [
          {
            id: `hist-b2b2c-ds-${Date.now()}`,
            orderId: ord.id,
            status: 'IN_DEST_HUB',
            title: `Kho đích đã kiểm tra đúng tem ${ord.stampCode} & nhập kho (+1)`,
            description: `Kho ${destHub.name} đã đối chiếu tem hợp lệ và nhập tồn kho đích.`,
            actorName: actor?.fullName ?? 'NV Kho đích',
            location: destHub.name,
            createdAt: now,
          },
          ...prev.statusHistories,
        ],
      }));
      if (getAuthToken() && (import.meta as unknown as { env?: { MODE?: string } }).env?.MODE !== 'test') {
        void backendApi.b2b2cDestInspectStock(ord.waybillCode, payload).catch(() => undefined);
      }
      return { ok: true, data: updatedOrder };
    },
    [commitState],
  );

  const publishB2b2cLastMile = useCallback(
    (orderId: string, driver3Id?: string): ActionResult<Order> => {
      const cur = stateRef.current;
      const ord = cur.orders.find((o) => o.id === orderId);
      if (!ord || ord.b2b2cStage !== 'DEST_HUB_INSPECTED_STOCKED' || !ord.destStocked) {
        return { ok: false, error: 'Kho đích chưa kiểm tra tem & nhập kho xong.' };
      }
      const destHub = cur.hubs.find((h) => h.id === ord.destHubId) ?? cur.hubs[0];
      const now = nowIso();
      const updatedOrder: Order = {
        ...ord,
        b2b2cStage: 'DEST_DISPATCHED_TO_LAST_MILE',
        updatedAt: now,
      };
      const hasLeg3 = cur.shipmentLegs.some(
        (l) => l.orderId === ord.id && l.legType === 'LAST_MILE',
      );
      commitState((prev) => ({
        ...prev,
        orders: prev.orders.map((o) => (o.id === ord.id ? updatedOrder : o)),
        shipmentLegs: hasLeg3
          ? prev.shipmentLegs.map((l) =>
              l.orderId === ord.id && l.legType === 'LAST_MILE'
                ? {
                    ...l,
                    fromLabel: destHub.name,
                    toLabel: ord.receiverAddress,
                    hubId: destHub.id,
                    driverId: driver3Id ?? l.driverId,
                    acceptedAt: undefined,
                    status: driver3Id ? 'ASSIGNED' : 'PENDING',
                  }
                : l,
            )
          : [
              ...prev.shipmentLegs,
              {
                id: `leg-b2b3-${Date.now()}`,
                orderId: ord.id,
                waybillCode: ord.waybillCode,
                legSequence: 3,
                legType: 'LAST_MILE',
                fromProvinceId: destHub.provinceId,
                toProvinceId: ord.destProvinceId,
                fromLabel: destHub.name,
                toLabel: ord.receiverAddress,
                hubId: destHub.id,
                driverId: driver3Id,
                status: driver3Id ? 'ASSIGNED' : 'PENDING',
              },
            ],
      }));
      if (getAuthToken() && (import.meta as unknown as { env?: { MODE?: string } }).env?.MODE !== 'test') {
        void backendApi
          .b2b2cDestPublishLastMile(ord.waybillCode, driver3Id)
          .then((res) => {
            const remoteLeg = res?.activeLeg as { id?: string; driverId?: string } | undefined;
            if (!remoteLeg?.id) return;
            commitState((prev) => ({
              ...prev,
              shipmentLegs: prev.shipmentLegs.map((l) =>
                l.orderId === ord.id && l.legType === 'LAST_MILE'
                  ? { ...l, id: remoteLeg.id!, driverId: remoteLeg.driverId ?? l.driverId }
                  : l,
              ),
            }));
          })
          .catch(() => undefined);
      }
      return { ok: true, data: updatedOrder };
    },
    [commitState],
  );

  const pickupB2b2cLastMileFromDestHub = useCallback(
    (orderId: string): ActionResult<Order> => {
      const cur = stateRef.current;
      const ord = cur.orders.find((o) => o.id === orderId);
      if (!ord || ord.b2b2cStage !== 'DEST_DISPATCHED_TO_LAST_MILE' || !ord.destStocked) {
        return { ok: false, error: 'Chưa mở Chặng 3 hoặc không còn tồn kho tại Kho đích.' };
      }
      const leg3 = cur.shipmentLegs.find(
        (l) => l.orderId === ord.id && l.legType === 'LAST_MILE',
      );
      if (!leg3 || !leg3.acceptedAt) {
        return { ok: false, error: 'Tài xế Chặng 3 phải xác nhận nhận đơn trước khi lấy hàng.' };
      }
      const destHub = cur.hubs.find((h) => h.id === ord.destHubId);
      if (!destHub || (destHub.stockCount ?? 0) < 1) {
        return { ok: false, error: 'Tồn kho tại Kho đích không đủ.' };
      }
      const now = nowIso();
      const updatedOrder: Order = {
        ...ord,
        destStocked: false,
        destDeductedAt: now,
        status: 'OUT_FOR_DELIVERY',
        b2b2cStage: 'LEG3_DRIVER_ACCEPTED_DELIVERING',
        updatedAt: now,
      };
      commitState((prev) => ({
        ...prev,
        hubs: prev.hubs.map((h) =>
          h.id === destHub.id
            ? { ...h, stockCount: Math.max(0, (h.stockCount ?? 0) - 1) }
            : h,
        ),
        shipmentLegs: prev.shipmentLegs.map((l) =>
          l.id === leg3.id ? { ...l, status: 'IN_PROGRESS' } : l,
        ),
        orders: prev.orders.map((o) => (o.id === ord.id ? updatedOrder : o)),
      }));
      if (getAuthToken() && (import.meta as unknown as { env?: { MODE?: string } }).env?.MODE !== 'test') {
        void backendApi.b2b2cLastMilePickup(ord.waybillCode).catch(() => undefined);
      }
      return { ok: true, data: updatedOrder };
    },
    [commitState],
  );

  const saveAddress = useCallback(
    (addr: Omit<SavedAddress, 'id'> & { id?: string }) => {
      setState((prev) => {
        const id = addr.id || `addr-${Date.now()}`;
        const normalizedList = addr.isDefault
          ? prev.savedAddresses.map((a) =>
              a.customerId === addr.customerId ? { ...a, isDefault: false } : a,
            )
          : prev.savedAddresses;
        const exists = normalizedList.some((a) => a.id === id);
        return {
          ...prev,
          savedAddresses: exists
            ? normalizedList.map((a) => (a.id === id ? { ...addr, id } : a))
            : [{ ...addr, id }, ...normalizedList],
        };
      });
    },
    [],
  );

  const deleteAddress = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      savedAddresses: prev.savedAddresses.filter((a) => a.id !== id),
    }));
  }, []);

  const setDefaultAddress = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      savedAddresses: prev.savedAddresses.map((a) => ({
        ...a,
        isDefault: a.id === id,
      })),
    }));
  }, []);

  const payInvoiceOnline = useCallback(
    (invoiceId: string, gateway: 'VNPAY' | 'MOMO'): ActionResult<void> => {
      const inv = state.invoices.find((i) => i.id === invoiceId);
      if (!inv || inv.status === 'PAID') {
        return { ok: false, error: 'Hóa đơn không hợp lệ hoặc đã thanh toán.' };
      }
      setState((prev) => ({
        ...prev,
        invoices: prev.invoices.map((i) =>
          i.id === invoiceId
            ? {
                ...i,
                status: 'PAID',
                paymentGateway: gateway,
                paidAt: makeDisplayTimestamp(),
                hmacVerified: true,
              }
            : i,
        ),
        customerProfiles: prev.customerProfiles.map((cp) =>
          cp.userId === inv.customerId
            ? { ...cp, currentDebt: Math.max(0, cp.currentDebt - inv.amount) }
            : cp,
        ),
        auditLogs: [
          appendAudit(prev, {
            action: `PAY_INVOICE_${gateway}`,
            entity: `invoices #${inv.invoiceCode}`,
            detail: `Thanh toán ${inv.amount.toLocaleString('vi-VN')} ₫ qua ${gateway} (IPN HMAC-SHA512)`,
            category: 'COD',
          }),
          ...prev.auditLogs,
        ],
      }));
      return { ok: true };
    },
    [state.invoices],
  );

  const approveUserAccount = useCallback(
    (userId: string, note?: string): ActionResult<void> => {
      const cur = stateRef.current;
      const actor = cur.users.find((u) => u.id === cur.currentUserId);
      const target = cur.users.find((u) => u.id === userId);
      if (!target) {
        return { ok: false, error: 'Không tìm thấy tài khoản.' };
      }
      if (!actor || actor.role !== 'ADMIN') {
        return { ok: false, error: '403 Forbidden: Chỉ Admin mới có quyền phê duyệt.' };
      }
      if (!actor.isSuperAdmin) {
        if (target.role === 'ADMIN') {
          return {
            ok: false,
            error: '403 Forbidden: Admin phụ không được phép tác động lên Admin.',
          };
        }
        const needPerm: AdminPermission =
          target.role === 'DRIVER' ? 'MANAGE_DRIVERS' : 'MANAGE_STAFF';
        if (!actor.permissions?.includes(needPerm)) {
          return {
            ok: false,
            error: `403 Forbidden: Thiếu quyền ${needPerm} để phê duyệt tài khoản này.`,
          };
        }
      }
      commitState((prev) => ({
        ...prev,
        users: prev.users.map((u) =>
          u.id === userId
            ? { ...u, accountStatus: 'ACTIVE', rejectionReason: undefined }
            : u,
        ),
        driverProfiles: prev.driverProfiles.map((d) =>
          d.userId === userId ? { ...d, isAvailable: true } : d,
        ),
        auditLogs: [
          appendAudit(prev, {
            action: target.role === 'DRIVER' ? 'APPROVE_DRIVER' : 'APPROVE_STAFF',
            entity: `users #${target.email}`,
            detail: `Duyệt tài khoản ${target.fullName} (${target.role})${note ? ` — ${note}` : ''}`,
            category: target.role === 'DRIVER' ? 'FLEET' : 'STAFF',
          }),
          ...prev.auditLogs,
        ],
      }));
      if (getAuthToken()) {
        void backendApi.approveUser(userId, note).catch(() => {});
      }
      return { ok: true };
    },
    [commitState],
  );

  const toggleUserLockAccount = useCallback(
    (userId: string, reason: string): ActionResult<void> => {
      const cleanReason = reason.trim();
      const cur = stateRef.current;
      const actor = cur.users.find((u) => u.id === cur.currentUserId);
      const target = cur.users.find((u) => u.id === userId);
      if (!target) return { ok: false, error: 'Không tìm thấy tài khoản.' };
      if (!actor || actor.role !== 'ADMIN') {
        return { ok: false, error: '403 Forbidden: Chỉ Admin mới có quyền khóa/mở khóa.' };
      }
      if (target.isSuperAdmin || target.id === actor.id) {
        return {
          ok: false,
          error: 'Không thể tự khóa hoặc xóa tài khoản Admin tổng duy nhất.',
        };
      }
      if (!actor.isSuperAdmin) {
        if (target.role === 'ADMIN') {
          return {
            ok: false,
            error: '403 Forbidden: Admin phụ không được phép khóa hoặc sửa Admin khác.',
          };
        }
        const needPerm: AdminPermission =
          target.role === 'DRIVER'
            ? 'MANAGE_DRIVERS'
            : target.role === 'OPERATIONS_STAFF'
              ? 'MANAGE_STAFF'
              : 'MANAGE_COD';
        if (!actor.permissions?.includes(needPerm)) {
          return {
            ok: false,
            error: `403 Forbidden: Thiếu quyền ${needPerm}.`,
          };
        }
      }
      const nextStatus: AccountStatus =
        target.accountStatus === 'LOCKED' ? 'ACTIVE' : 'LOCKED';
      if (nextStatus === 'LOCKED' && cleanReason.length < 3) {
        return {
          ok: false,
          error: 'Bắt buộc nhập lý do khóa/từ chối tối thiểu 3 ký tự.',
        };
      }
      commitState((prev) => ({
        ...prev,
        users: prev.users.map((u) =>
          u.id === userId
            ? {
                ...u,
                accountStatus: nextStatus,
                rejectionReason: nextStatus === 'LOCKED' ? cleanReason : undefined,
              }
            : u,
        ),
        driverProfiles: prev.driverProfiles.map((d) =>
          d.userId === userId
            ? { ...d, isAvailable: nextStatus === 'ACTIVE' }
            : d,
        ),
        auditLogs: [
          appendAudit(prev, {
            action: nextStatus === 'LOCKED' ? 'LOCK_USER' : 'UNLOCK_USER',
            entity: `users #${target.email}`,
            detail: `${nextStatus === 'LOCKED' ? 'Khóa' : 'Mở khóa'} tài khoản ${target.fullName} (${target.role}): ${cleanReason}`,
            category:
              target.role === 'ADMIN'
                ? 'ADMIN'
                : target.role === 'DRIVER'
                  ? 'FLEET'
                  : target.role === 'CUSTOMER'
                    ? 'COD'
                    : 'STAFF',
          }),
          ...prev.auditLogs,
        ],
      }));
      if (getAuthToken()) {
        void backendApi.lockUser(userId, cleanReason).catch(() => {});
      }
      return { ok: true };
    },
    [commitState],
  );

  const approveDriver = useCallback(
    (driverId: string, note?: string): ActionResult<void> => {
      const drv = stateRef.current.driverProfiles.find((d) => d.id === driverId);
      if (!drv) return { ok: false, error: 'Không tìm thấy hồ sơ tài xế.' };
      return approveUserAccount(drv.userId, note);
    },
    [approveUserAccount],
  );

  const toggleDriverLock = useCallback(
    (driverId: string, note?: string): ActionResult<void> => {
      const drv = stateRef.current.driverProfiles.find((d) => d.id === driverId);
      if (!drv) return { ok: false, error: 'Không tìm thấy hồ sơ tài xế.' };
      return toggleUserLockAccount(
        drv.userId,
        note?.trim() || 'Điều chỉnh trạng thái hồ sơ tài xế',
      );
    },
    [toggleUserLockAccount],
  );

  const createSubAdmin = useCallback(
    async (payload: {
      fullName: string;
      email: string;
      phone: string;
      password: string;
      permissions: AdminPermission[];
      managedRegion: ManagedRegion;
      assignedHubId?: string;
    }): Promise<ActionResult<User>> => {
      const cur = stateRef.current;
      const actor = cur.users.find((u) => u.id === cur.currentUserId);
      if (!actor?.isSuperAdmin) {
        return {
          ok: false,
          error: '403 Forbidden: Chỉ Admin tổng mới có quyền tạo Admin phụ.',
        };
      }
      if (getAuthToken()) {
        try {
          const dto = await backendApi.createSubAdmin(payload);
          const created: User = {
            id: dto.id,
            email: dto.email,
            phone: dto.phone,
            fullName: dto.fullName,
            passwordHash: '__BACKEND_MANAGED__',
            role: 'ADMIN',
            accountStatus: dto.accountStatus,
            isSuperAdmin: false,
            permissions: dto.permissions,
            mustChangePassword: dto.mustChangePassword,
            assignedHubId: dto.assignedHubId ?? undefined,
            managedRegion: dto.managedRegion ?? payload.managedRegion,
          };
          commitState((prev) => ({
            ...prev,
            users: [...prev.users, created],
            auditLogs: [
              appendAudit(prev, {
                action: 'CREATE_SUB_ADMIN',
                entity: `users #${created.email}`,
                detail: `Cấp Admin phụ ${created.fullName} (${created.managedRegion})`,
                category: 'ADMIN',
              }),
              ...prev.auditLogs,
            ],
          }));
          return { ok: true, data: created };
        } catch (err) {
          if (err instanceof ApiRequestError && err.status < 500) {
            return { ok: false, error: err.message, fieldErrors: err.fieldErrors };
          }
        }
      }
      if (
        cur.users.some((u) => u.email.toLowerCase() === payload.email.trim().toLowerCase())
      ) {
        return { ok: false, error: 'Email Admin phụ đã tồn tại.', fieldErrors: { email: 'Email đã tồn tại' } };
      }
      const created: User = {
        id: `user-sub-${Date.now()}`,
        fullName: payload.fullName.trim(),
        email: payload.email.trim(),
        phone: payload.phone.trim(),
        passwordHash: hashPasswordDigest(payload.password),
        role: 'ADMIN',
        accountStatus: 'ACTIVE',
        isSuperAdmin: false,
        permissions: payload.permissions,
        mustChangePassword: true,
        managedRegion: payload.managedRegion,
        assignedHubId: payload.assignedHubId,
      };
      commitState((prev) => ({
        ...prev,
        users: [...prev.users, created],
        auditLogs: [
          appendAudit(prev, {
            action: 'CREATE_SUB_ADMIN',
            entity: `users #${created.email}`,
            detail: `Cấp Admin phụ ${created.fullName} (${created.permissions?.join(', ')})`,
            category: 'ADMIN',
          }),
          ...prev.auditLogs,
        ],
      }));
      return { ok: true, data: created };
    },
    [commitState],
  );

  const updateSubAdmin = useCallback(
    async (
      userId: string,
      patch: {
        permissions: AdminPermission[];
        managedRegion: ManagedRegion;
        assignedHubId?: string;
        accountStatus: Extract<AccountStatus, 'ACTIVE' | 'LOCKED'>;
      },
    ): Promise<ActionResult<User>> => {
      const cur = stateRef.current;
      const actor = cur.users.find((u) => u.id === cur.currentUserId);
      if (!actor?.isSuperAdmin) {
        return {
          ok: false,
          error: '403 Forbidden: Chỉ Admin tổng mới được sửa quyền Admin phụ.',
        };
      }
      const target = cur.users.find((u) => u.id === userId && u.role === 'ADMIN');
      if (!target || target.isSuperAdmin) {
        return { ok: false, error: 'Không thể sửa tài khoản Admin tổng.' };
      }
      if (getAuthToken()) {
        try {
          await backendApi.updateSubAdmin(userId, patch);
        } catch (err) {
          if (err instanceof ApiRequestError && err.status < 500) {
            return { ok: false, error: err.message, fieldErrors: err.fieldErrors };
          }
        }
      }
      let updated: User = { ...target, ...patch };
      commitState((prev) => ({
        ...prev,
        users: prev.users.map((u) => {
          if (u.id === userId) {
            updated = { ...u, ...patch };
            return updated;
          }
          return u;
        }),
        auditLogs: [
          appendAudit(prev, {
            action: 'UPDATE_SUB_ADMIN',
            entity: `users #${target.email}`,
            detail: `Cập nhật quyền Admin phụ ${target.fullName}: [${patch.permissions.join(', ')}] • Miền ${patch.managedRegion} • ${patch.accountStatus}`,
            category: 'ADMIN',
          }),
          ...prev.auditLogs,
        ],
      }));
      return { ok: true, data: updated };
    },
    [commitState],
  );

  const createInternalAccount = useCallback(
    async (payload: {
      role: 'DRIVER' | 'OPERATIONS_STAFF';
      fullName: string;
      email: string;
      phone: string;
      password: string;
      homeProvinceId?: string;
      assignedHubId?: string;
      vehicleType?: RoadVehicleType;
      plateNumber?: string;
      licenseNumber?: string;
      maxWeightKg?: number;
      maxVolumeCbm?: number;
    }): Promise<ActionResult<User>> => {
      const cur = stateRef.current;
      const actor = cur.users.find((u) => u.id === cur.currentUserId);
      const needPerm: AdminPermission =
        payload.role === 'DRIVER' ? 'MANAGE_DRIVERS' : 'MANAGE_STAFF';
      if (!actor || actor.role !== 'ADMIN' || (!actor.isSuperAdmin && !actor.permissions?.includes(needPerm))) {
        return {
          ok: false,
          error: `403 Forbidden: Thiếu quyền ${needPerm} để cấp tài khoản nội bộ.`,
        };
      }
      if (getAuthToken()) {
        try {
          const dto = await backendApi.createInternalAccount(payload);
          const created: User = {
            id: dto.id,
            email: dto.email,
            phone: dto.phone,
            fullName: dto.fullName,
            passwordHash: '__BACKEND_MANAGED__',
            role: dto.role,
            accountStatus: 'ACTIVE',
            mustChangePassword: dto.mustChangePassword,
            assignedHubId: dto.assignedHubId ?? payload.assignedHubId,
          };
          const createdDriverProfile: DriverProfile | null =
            payload.role === 'DRIVER'
              ? {
                  id: `drv-${created.id}`,
                  userId: created.id,
                  homeProvinceId: payload.homeProvinceId ?? 'prov-hn',
                  homeHubId: payload.assignedHubId ?? 'hub-hn-01',
                  vehicleType: payload.vehicleType ?? 'TRUCK_2T',
                  plateNumber: (payload.plateNumber ?? '29H-999.01').trim().toUpperCase(),
                  licenseNumber: (payload.licenseNumber ?? '010199000999').trim(),
                  maxWeightKg: payload.maxWeightKg ?? 2000,
                  maxVolumeCbm: payload.maxVolumeCbm ?? 10,
                  isAvailable: true,
                  gplxDocName: 'cap_noi_bo_gplx.pdf',
                  vehicleDocName: 'cap_noi_bo_dang_kiem.pdf',
                  submittedAt: makeDisplayTimestamp().split(' ')[0],
                }
              : null;
          commitState((prev) => ({
            ...prev,
            users: [...prev.users, created],
            driverProfiles:
              createdDriverProfile &&
              !prev.driverProfiles.some((d) => d.userId === created.id)
                ? [createdDriverProfile, ...prev.driverProfiles]
                : prev.driverProfiles,
            auditLogs: [
              appendAudit(prev, {
                action: 'CREATE_INTERNAL_ACCOUNT',
                entity: `users #${created.email}`,
                detail: `Cấp trực tiếp tài khoản ${payload.role} cho ${created.fullName} (ACTIVE)`,
                category: payload.role === 'DRIVER' ? 'FLEET' : 'STAFF',
              }),
              ...prev.auditLogs,
            ],
          }));
          return { ok: true, data: created };
        } catch (err) {
          if (err instanceof ApiRequestError && err.status < 500) {
            return { ok: false, error: err.message, fieldErrors: err.fieldErrors };
          }
        }
      }
      if (
        cur.users.some((u) => u.email.toLowerCase() === payload.email.trim().toLowerCase())
      ) {
        return { ok: false, error: 'Email đã tồn tại trong hệ thống.', fieldErrors: { email: 'Email đã tồn tại' } };
      }
      const userId = `user-int-${Date.now()}`;
      const newUser: User = {
        id: userId,
        fullName: payload.fullName.trim(),
        email: payload.email.trim(),
        phone: payload.phone.trim(),
        passwordHash: hashPasswordDigest(payload.password),
        role: payload.role,
        accountStatus: 'ACTIVE',
        mustChangePassword: true,
        assignedHubId: payload.assignedHubId,
      };
      const nextDriver =
        payload.role === 'DRIVER'
          ? {
              id: `drv-int-${Date.now()}`,
              userId,
              homeProvinceId: payload.homeProvinceId ?? 'prov-hn',
              homeHubId: payload.assignedHubId ?? 'hub-hn-01',
              vehicleType: payload.vehicleType ?? 'TRUCK_2T',
              plateNumber: (payload.plateNumber ?? '29H-999.01').trim().toUpperCase(),
              licenseNumber: (payload.licenseNumber ?? '010199000999').trim(),
              maxWeightKg: payload.maxWeightKg ?? 2000,
              maxVolumeCbm: payload.maxVolumeCbm ?? 10,
              isAvailable: true,
              gplxDocName: 'cap_noi_bo_gplx.pdf',
              vehicleDocName: 'cap_noi_bo_dang_kiem.pdf',
              submittedAt: makeDisplayTimestamp().split(' ')[0],
            }
          : null;
      commitState((prev) => ({
        ...prev,
        users: [...prev.users, newUser],
        driverProfiles: nextDriver
          ? [nextDriver, ...prev.driverProfiles]
          : prev.driverProfiles,
        auditLogs: [
          appendAudit(prev, {
            action: 'CREATE_INTERNAL_ACCOUNT',
            entity: `users #${newUser.email}`,
            detail: `Admin cấp thẳng tài khoản ${payload.role} (${newUser.fullName}) — must_change_password=true`,
            category: payload.role === 'DRIVER' ? 'FLEET' : 'STAFF',
          }),
          ...prev.auditLogs,
        ],
      }));
      return { ok: true, data: newUser };
    },
    [commitState],
  );

  const syncAdminGovernanceFromBackend = useCallback(async (): Promise<
    Record<string, number>
  > => {
    if (!getAuthToken()) return {};
    const cur = stateRef.current;
    const actor = cur.users.find((u) => u.id === cur.currentUserId);
    if (!actor || actor.role !== 'ADMIN') return {};

    const remoteOrderCounts: Record<string, number> = {};
    const incomingUsers: User[] = [];
    const incomingCustomerProfiles: CustomerProfile[] = [];

    const canDrivers = Boolean(actor.isSuperAdmin || actor.permissions?.includes('MANAGE_DRIVERS'));
    const canStaff = Boolean(actor.isSuperAdmin || actor.permissions?.includes('MANAGE_STAFF'));
    const canCustomers = Boolean(
      actor.isSuperAdmin ||
        actor.permissions?.includes('MANAGE_COD') ||
        actor.permissions?.includes('VIEW_REPORTS'),
    );

    const mergeUserDto = (dto: {
      id: string;
      email: string;
      phone: string;
      fullName: string;
      role: User['role'];
      accountStatus: AccountStatus;
      isSuperAdmin: boolean;
      permissions: AdminPermission[];
      mustChangePassword: boolean;
      assignedHubId?: string | null;
      managedRegion?: ManagedRegion | null;
    }) => {
      incomingUsers.push({
        id: dto.id,
        email: dto.email,
        phone: dto.phone,
        fullName: dto.fullName,
        passwordHash: '__BACKEND_MANAGED__',
        role: dto.role,
        accountStatus: dto.accountStatus,
        isSuperAdmin: dto.isSuperAdmin,
        permissions: dto.permissions,
        mustChangePassword: dto.mustChangePassword,
        assignedHubId: dto.assignedHubId ?? undefined,
        managedRegion: dto.managedRegion ?? undefined,
      });
    };

    try {
      if (canDrivers) {
        const list = await backendApi.listUsersByRole('DRIVER');
        list.forEach(mergeUserDto);
      }
      if (canStaff) {
        const list = await backendApi.listUsersByRole('OPERATIONS_STAFF');
        list.forEach(mergeUserDto);
      }
      if (actor.isSuperAdmin) {
        const list = await backendApi.listSubAdmins();
        list.forEach(mergeUserDto);
      }
      if (canCustomers) {
        const custs = await backendApi.listCustomers();
        for (const c of custs) {
          remoteOrderCounts[c.id] = c.orderCount;
          incomingUsers.push({
            id: c.id,
            email: c.email,
            phone: c.phone,
            fullName: c.fullName,
            passwordHash: '__BACKEND_MANAGED__',
            role: 'CUSTOMER',
            accountStatus: c.accountStatus,
            rejectionReason: c.rejectionReason ?? undefined,
          });
          incomingCustomerProfiles.push({
            id: `cp-${c.id}`,
            userId: c.id,
            tier: c.tier,
            companyName: c.companyName || c.fullName,
            taxCode: c.taxCode ?? undefined,
            discountRate: c.discountRate,
            creditLimit: Number(c.creditLimit ?? 0),
            currentDebt: Number(c.currentDebt ?? 0),
            bankName: c.bankName || 'Vietcombank',
            bankAccountNumber: c.bankAccountNumber || '',
          });
        }
      }

      if (incomingUsers.length > 0 || incomingCustomerProfiles.length > 0) {
        commitState((prev) => {
          const userMap = new Map(prev.users.map((u) => [u.id, u]));
          for (const u of incomingUsers) {
            userMap.set(u.id, { ...(userMap.get(u.id) ?? u), ...u });
          }
          const cpMap = new Map(prev.customerProfiles.map((cp) => [cp.userId, cp]));
          for (const cp of incomingCustomerProfiles) {
            cpMap.set(cp.userId, { ...(cpMap.get(cp.userId) ?? cp), ...cp });
          }
          return {
            ...prev,
            users: Array.from(userMap.values()),
            customerProfiles: Array.from(cpMap.values()),
          };
        });
      }
    } catch {
      // Ignore sync errors if backend unavailable
    }

    return remoteOrderCounts;
  }, [commitState]);

  const syncAdminPricingFromBackend = useCallback(async (): Promise<{
    ok: boolean;
    error?: string;
  }> => {
    if (!getAuthToken()) return { ok: true };
    const cur = stateRef.current;
    const actor = cur.users.find((u) => u.id === cur.currentUserId);
    if (
      !actor ||
      actor.role !== 'ADMIN' ||
      (!actor.isSuperAdmin && !actor.permissions?.includes('MANAGE_PRICING'))
    ) {
      return { ok: true };
    }

    const [rulesRes, surchargesRes, logsRes] = await Promise.allSettled([
      backendApi.listAdminPricingRules(),
      backendApi.listAdminSurcharges(),
      backendApi.listAdminAuditLogs(),
    ]);

    let syncError: string | undefined;
    commitState((prev) => {
      let next = prev;
      if (rulesRes.status === 'fulfilled' && Array.isArray(rulesRes.value)) {
        next = {
          ...next,
          pricingRules: rulesRes.value.map((r) => ({
            id: r.id,
            code: r.code,
            pricingModel: r.pricingModel,
            zoneType: r.zoneType,
            vehicleType: r.vehicleType,
            minUnit: Number(r.minUnit),
            maxUnit: Number(r.maxUnit),
            basePrice: Number(r.basePrice),
            stepUnit: Number(r.stepUnit),
            stepPrice: Number(r.stepPrice),
            volumetricDivisor: Number(r.volumetricDivisor) || 4000,
            active: Boolean(r.active),
          })),
        };
      } else if (rulesRes.status === 'rejected') {
        syncError =
          rulesRes.reason instanceof Error
            ? rulesRes.reason.message
            : 'Không tải được quy tắc giá từ máy chủ.';
      }
      if (surchargesRes.status === 'fulfilled' && Array.isArray(surchargesRes.value)) {
        next = {
          ...next,
          surchargeConfigs: surchargesRes.value.map((sc) => ({
            id: sc.id,
            key: sc.configKey,
            label: sc.label,
            category: sc.category,
            value: Number(sc.configValue),
            minFee: sc.minFee != null ? Number(sc.minFee) : undefined,
            unit: sc.unit,
          })),
        };
      } else if (!syncError && surchargesRes.status === 'rejected') {
        syncError =
          surchargesRes.reason instanceof Error
            ? surchargesRes.reason.message
            : 'Không tải được cấu hình phụ phí từ máy chủ.';
      }
      if (logsRes.status === 'fulfilled' && Array.isArray(logsRes.value)) {
        next = {
          ...next,
          auditLogs: logsRes.value,
        };
      }
      return next;
    });

    return syncError ? { ok: false, error: syncError } : { ok: true };
  }, [commitState]);

  const upsertPricingRule = useCallback(
    (
      rule: Omit<PricingRule, 'id'> & { id?: string },
      onBackendResult?: (err: string | null) => void,
    ): ActionResult<PricingRule> => {
      const actor = stateRef.current.users.find(
        (u) => u.id === stateRef.current.currentUserId,
      );
      const allowedToEditPricing =
        actor?.role === 'ADMIN' &&
        (Boolean(actor.isSuperAdmin) ||
          Boolean(actor.permissions?.includes('MANAGE_PRICING')));
      if (!allowedToEditPricing) {
        return {
          ok: false,
          error:
            'Chỉ Admin tổng hoặc Admin phụ có quyền Quản lý Bảng giá (MANAGE_PRICING) mới được chỉnh sửa bảng giá.',
        };
      }
      const isEdit = Boolean(
        rule.id && stateRef.current.pricingRules.some((r) => r.id === rule.id),
      );
      const candidate: PricingRule = {
        ...rule,
        id: rule.id || `pr-${Date.now()}`,
      };
      const overlap = validatePricingRuleOverlap(
        candidate,
        stateRef.current.pricingRules,
      );
      if (!overlap.valid) {
        return { ok: false, error: overlap.message };
      }
      commitState((prev) => {
        const exists = prev.pricingRules.some((r) => r.id === candidate.id);
        return {
          ...prev,
          pricingRules: exists
            ? prev.pricingRules.map((r) => (r.id === candidate.id ? candidate : r))
            : [...prev.pricingRules, candidate],
          auditLogs: [
            appendAudit(prev, {
              action: exists ? 'UPDATE_PRICING_RULE' : 'CREATE_PRICING_RULE',
              entity: `pricing_rules #${candidate.code}`,
              detail: `${candidate.pricingModel} ${candidate.zoneType} ${candidate.vehicleType}: ${candidate.basePrice.toLocaleString('vi-VN')} ₫ (step ${candidate.stepPrice.toLocaleString('vi-VN')} ₫)`,
              category: 'PRICING',
            }),
            ...prev.auditLogs,
          ],
        };
      });

      const mode = (import.meta as unknown as { env?: { MODE?: string } }).env?.MODE;
      if (getAuthToken() && mode !== 'test') {
        const payload = {
          code: candidate.code,
          pricingModel: candidate.pricingModel,
          zoneType: candidate.zoneType,
          vehicleType: candidate.vehicleType,
          minUnit: candidate.minUnit,
          maxUnit: candidate.maxUnit,
          basePrice: candidate.basePrice,
          stepUnit: candidate.stepUnit,
          stepPrice: candidate.stepPrice,
          volumetricDivisor: candidate.volumetricDivisor,
          active: candidate.active,
        };
        const req = isEdit
          ? backendApi.updateAdminPricingRule(candidate.id, payload)
          : backendApi.createAdminPricingRule(payload);
        void req
          .then((saved) => {
            commitState((prev) => ({
              ...prev,
              pricingRules: prev.pricingRules.map((r) =>
                r.id === candidate.id
                  ? {
                      ...r,
                      id: saved.id,
                      code: saved.code,
                      basePrice: Number(saved.basePrice),
                      stepPrice: Number(saved.stepPrice),
                    }
                  : r,
              ),
            }));
            void syncAdminPricingFromBackend();
            onBackendResult?.(null);
          })
          .catch((err) => {
            void syncAdminPricingFromBackend();
            onBackendResult?.(
              err instanceof Error
                ? err.message
                : 'Không thể lưu quy tắc giá lên máy chủ.',
            );
          });
      }

      return { ok: true, data: candidate };
    },
    [commitState, syncAdminPricingFromBackend],
  );

  const updateSurchargeConfig = useCallback(
    (
      id: string,
      value: number,
      onBackendResult?: (err: string | null) => void,
    ) => {
      const actor = stateRef.current.users.find(
        (u) => u.id === stateRef.current.currentUserId,
      );
      const allowedToEditPricing =
        actor?.role === 'ADMIN' &&
        (Boolean(actor.isSuperAdmin) ||
          Boolean(actor.permissions?.includes('MANAGE_PRICING')));
      if (!allowedToEditPricing) {
        return;
      }
      const existing = stateRef.current.surchargeConfigs.find((c) => c.id === id);
      if (!existing) return;
      commitState((prev) => {
        const old = prev.surchargeConfigs.find((c) => c.id === id);
        if (!old) return prev;
        return {
          ...prev,
          surchargeConfigs: prev.surchargeConfigs.map((c) =>
            c.id === id ? { ...c, value } : c,
          ),
          auditLogs: [
            appendAudit(prev, {
              action: 'UPDATE_SURCHARGE',
              entity: `surcharge_configs #${old.key}`,
              detail: `${old.label}: ${old.value} → ${value}`,
              category: 'SURCHARGE',
            }),
            ...prev.auditLogs,
          ],
        };
      });

      const mode = (import.meta as unknown as { env?: { MODE?: string } }).env?.MODE;
      if (getAuthToken() && mode !== 'test') {
        void backendApi
          .updateAdminSurcharge(id, {
            configValue: value,
            minFee: existing.minFee ?? null,
          })
          .then(() => {
            void syncAdminPricingFromBackend();
            onBackendResult?.(null);
          })
          .catch((err) => {
            void syncAdminPricingFromBackend();
            onBackendResult?.(
              err instanceof Error
                ? err.message
                : 'Không thể cập nhật phụ phí lên máy chủ.',
            );
          });
      }
    },
    [commitState, syncAdminPricingFromBackend],
  );

  const upsertHub = useCallback((hub: Omit<Hub, 'id'> & { id?: string }) => {
    setState((prev) => {
      const id = hub.id || `hub-custom-${Date.now()}`;
      const exists = prev.hubs.some((h) => h.id === id);
      return {
        ...prev,
        hubs: exists
          ? prev.hubs.map((h) => (h.id === id ? { ...hub, id } : h))
          : [{ ...hub, id }, ...prev.hubs],
        auditLogs: [
          appendAudit(prev, {
            action: exists ? 'UPDATE_HUB' : 'CREATE_HUB',
            entity: `hubs #${hub.hubCode}`,
            detail: `${hub.name} (${hub.provinceName})`,
            category: 'HUB',
          }),
          ...prev.auditLogs,
        ],
      };
    });
  }, []);

  const updateProvince = useCallback(
    (provinceId: string, patch: Partial<Province>) => {
      setState((prev) => {
        const prov = prev.provinces.find((p) => p.id === provinceId);
        return {
          ...prev,
          provinces: prev.provinces.map((p) =>
            p.id === provinceId ? { ...p, ...patch } : p,
          ),
          auditLogs: [
            appendAudit(prev, {
              action: 'UPDATE_PROVINCE',
              entity: `provinces #${prov?.code ?? provinceId}`,
              detail: `Cập nhật cấu hình mốc Tỉnh ${prov?.name ?? ''}`,
              category: 'HUB',
            }),
            ...prev.auditLogs,
          ],
        };
      });
    },
    [],
  );

  const confirmCodSettlement = useCallback(
    (
      customerId: string,
      orderIds: string[],
      bankRef: string,
      cutoffDate: string,
    ): ActionResult<CodSettlement> => {
      if (!bankRef.trim()) {
        return { ok: false, error: 'Bắt buộc nhập mã tham chiếu giao dịch ngân hàng (bank_ref).' };
      }
      if (orderIds.length === 0) {
        return { ok: false, error: 'Không có đơn DELIVERED nào để chốt phiên COD.' };
      }

      const cur = stateRef.current;
      const eligibleOrders = cur.orders.filter((o) => orderIds.includes(o.id));
      // ACID FOR UPDATE simulation: reject if any selected order was already settled or isn't DELIVERED
      const invalidOrder = eligibleOrders.find(
        (o) =>
          o.customerId !== customerId ||
          o.status !== 'DELIVERED' ||
          o.codAmount <= 0 ||
          o.codSettlementId !== null,
      );
      if (invalidOrder || eligibleOrders.length !== orderIds.length) {
        return {
          ok: false,
          error:
            '409 Conflict (Khóa dòng FOR UPDATE): Vận đơn đã được chốt ở phiên COD trước hoặc không đủ điều kiện DELIVERED.',
        };
      }

      const customer = cur.users.find((u) => u.id === customerId);
      const profile = cur.customerProfiles.find((c) => c.userId === customerId);
      const actor = cur.users.find((u) => u.id === cur.currentUserId);
      const grossCod = eligibleOrders.reduce((acc, o) => acc + o.codAmount, 0);
      const totalFeeDeducted = eligibleOrders.reduce(
        (acc, o) => acc + o.totalShippingFee,
        0,
      );
      const netPayout = grossCod - totalFeeDeducted;
      const settlementId = `set-${Date.now()}`;
      const settlementCode = `COD-202612-${String(cur.codSettlements.length + 19).padStart(2, '0')}`;

      const settlement: CodSettlement = {
        id: settlementId,
        settlementCode,
        customerId,
        customerName: customer?.fullName ?? 'Khách hàng',
        cutoffDate,
        orderIds,
        grossCodAmount: grossCod,
        totalFeeDeducted,
        netPayoutAmount: netPayout,
        bankAccount: `${profile?.bankName ?? 'Vietcombank'} • ${
          profile?.bankAccountNumber && profile.bankAccountNumber !== '—'
            ? (profile.bankAccountNumber.startsWith('****')
                ? profile.bankAccountNumber
                : `****${profile.bankAccountNumber.slice(-4)}`)
            : '****7890'
        }`,
        bankRef: bankRef.trim(),
        status: 'PAID',
        settledBy: actor?.fullName ?? 'Admin',
        settledAt: makeDisplayTimestamp(),
      };

      commitState((prev) => ({
        ...prev,
        codSettlements: [settlement, ...prev.codSettlements],
        orders: prev.orders.map((o) =>
          orderIds.includes(o.id)
            ? { ...o, codSettlementId: settlementId, updatedAt: nowIso() }
            : o,
        ),
        auditLogs: [
          appendAudit(prev, {
            action: 'SETTLE_COD_PAID',
            entity: `cod_settlements #${settlementCode}`,
            detail: `Chốt phiên ${settlementCode} cho ${settlement.customerName} (${orderIds.length} đơn) • Net Payout: ${netPayout.toLocaleString('vi-VN')} ₫`,
            category: 'COD',
          }),
          ...prev.auditLogs,
        ],
      }));
      return { ok: true, data: settlement };
    },
    [commitState],
  );

  const syncAdminCmsFromBackend = useCallback(async () => {
    if (!getAuthToken()) return;
    try {
      const [banners, news] = await Promise.all([
        backendApi.listAdminBanners(),
        backendApi.listAdminNews(),
      ]);
      commitState((prev) => ({
        ...prev,
        heroBanners: banners,
        newsArticles: news,
      }));
    } catch {
      // Keep local snapshot in offline mode
    }
  }, [commitState]);

  const saveHeroBanner = useCallback(
    async (
      payload: Omit<HeroBanner, 'id' | 'updatedBy' | 'updatedAt'> & { id?: string },
    ): Promise<ActionResult<HeroBanner>> => {
      if (getAuthToken()) {
        try {
          const { id, ...body } = payload;
          const saved = id
            ? await backendApi.updateAdminBanner(id, body)
            : await backendApi.createAdminBanner(body);
          commitState((prev) => {
            const exists = prev.heroBanners.some((b) => b.id === saved.id);
            return {
              ...prev,
              heroBanners: exists
                ? prev.heroBanners.map((b) => (b.id === saved.id ? saved : b))
                : [saved, ...prev.heroBanners],
            };
          });
          return { ok: true, data: saved };
        } catch (err) {
          if (err instanceof ApiRequestError) {
            return { ok: false, error: err.message, fieldErrors: err.fieldErrors };
          }
          return { ok: false, error: 'Không thể lưu banner lên máy chủ.' };
        }
      }

      const id = payload.id || `bnr-${Date.now()}`;
      const entity: HeroBanner = {
        ...payload,
        id,
        updatedBy: stateRef.current.users.find((u) => u.id === stateRef.current.currentUserId)?.fullName ?? 'Admin',
        updatedAt: nowIso(),
      };
      commitState((prev) => {
        const exists = prev.heroBanners.some((b) => b.id === id);
        return {
          ...prev,
          heroBanners: exists
            ? prev.heroBanners.map((b) => (b.id === id ? entity : b))
            : [entity, ...prev.heroBanners],
          auditLogs: [
            appendAudit(prev, {
              action: exists ? 'UPDATE_HERO_BANNER' : 'CREATE_HERO_BANNER',
              entity: `hero_banners #${id}`,
              detail: `${entity.title} (Dịp: ${entity.occasionTag}, active=${entity.active})`,
              category: 'PRICING',
            }),
            ...prev.auditLogs,
          ],
        };
      });
      return { ok: true, data: entity };
    },
    [commitState],
  );

  const toggleHeroBanner = useCallback(
    async (id: string): Promise<ActionResult<HeroBanner>> => {
      if (getAuthToken()) {
        try {
          const updated = await backendApi.toggleAdminBanner(id);
          commitState((prev) => ({
            ...prev,
            heroBanners: prev.heroBanners.map((b) => (b.id === id ? updated : b)),
          }));
          return { ok: true, data: updated };
        } catch (err) {
          if (err instanceof ApiRequestError) {
            return { ok: false, error: err.message };
          }
          return { ok: false, error: 'Không thể cập nhật trạng thái banner.' };
        }
      }

      let updatedItem: HeroBanner | undefined;
      commitState((prev) => ({
        ...prev,
        heroBanners: prev.heroBanners.map((b) => {
          if (b.id !== id) return b;
          updatedItem = { ...b, active: !b.active, updatedAt: nowIso() };
          return updatedItem;
        }),
      }));
      return updatedItem
        ? { ok: true, data: updatedItem }
        : { ok: false, error: 'Không tìm thấy banner.' };
    },
    [commitState],
  );

  const deleteHeroBanner = useCallback(
    async (id: string): Promise<ActionResult<void>> => {
      if (getAuthToken()) {
        try {
          await backendApi.deleteAdminBanner(id);
          commitState((prev) => ({
            ...prev,
            heroBanners: prev.heroBanners.filter((b) => b.id !== id),
          }));
          return { ok: true };
        } catch (err) {
          if (err instanceof ApiRequestError) {
            return { ok: false, error: err.message };
          }
          return { ok: false, error: 'Không thể xóa banner.' };
        }
      }
      commitState((prev) => ({
        ...prev,
        heroBanners: prev.heroBanners.filter((b) => b.id !== id),
      }));
      return { ok: true };
    },
    [commitState],
  );

  const saveNewsArticle = useCallback(
    async (
      payload: Omit<NewsArticle, 'id' | 'slug'> & { id?: string; slug?: string },
    ): Promise<ActionResult<NewsArticle>> => {
      if (getAuthToken()) {
        try {
          const { id, ...body } = payload;
          const saved = id
            ? await backendApi.updateAdminNews(id, body)
            : await backendApi.createAdminNews(body);
          commitState((prev) => {
            const exists = prev.newsArticles.some((n) => n.id === saved.id);
            return {
              ...prev,
              newsArticles: exists
                ? prev.newsArticles.map((n) => (n.id === saved.id ? saved : n))
                : [saved, ...prev.newsArticles],
            };
          });
          return { ok: true, data: saved };
        } catch (err) {
          if (err instanceof ApiRequestError) {
            return { ok: false, error: err.message, fieldErrors: err.fieldErrors };
          }
          return { ok: false, error: 'Không thể lưu bài viết lên máy chủ.' };
        }
      }

      const id = payload.id || `news-${Date.now()}`;
      const slug =
        payload.slug?.trim() ||
        payload.title
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/[đĐ]/g, 'd')
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '') ||
        `tin-tuc-${Date.now()}`;
      const entity: NewsArticle = {
        ...payload,
        id,
        slug,
        publishedDate: payload.publishedDate?.trim() || makeDisplayTimestamp().split(' ')[0],
      };
      commitState((prev) => {
        const exists = prev.newsArticles.some((n) => n.id === id);
        return {
          ...prev,
          newsArticles: exists
            ? prev.newsArticles.map((n) => (n.id === id ? entity : n))
            : [entity, ...prev.newsArticles],
        };
      });
      return { ok: true, data: entity };
    },
    [commitState],
  );

  const toggleNewsArticle = useCallback(
    async (id: string): Promise<ActionResult<NewsArticle>> => {
      if (getAuthToken()) {
        try {
          const updated = await backendApi.toggleAdminNews(id);
          commitState((prev) => ({
            ...prev,
            newsArticles: prev.newsArticles.map((n) => (n.id === id ? updated : n)),
          }));
          return { ok: true, data: updated };
        } catch (err) {
          if (err instanceof ApiRequestError) return { ok: false, error: err.message };
          return { ok: false, error: 'Không thể đổi trạng thái bài viết.' };
        }
      }
      let updatedItem: NewsArticle | undefined;
      commitState((prev) => ({
        ...prev,
        newsArticles: prev.newsArticles.map((n) => {
          if (n.id !== id) return n;
          updatedItem = { ...n, active: !n.active };
          return updatedItem;
        }),
      }));
      return updatedItem
        ? { ok: true, data: updatedItem }
        : { ok: false, error: 'Không tìm thấy bài viết.' };
    },
    [commitState],
  );

  const deleteNewsArticle = useCallback(
    async (id: string): Promise<ActionResult<void>> => {
      if (getAuthToken()) {
        try {
          await backendApi.deleteAdminNews(id);
          commitState((prev) => ({
            ...prev,
            newsArticles: prev.newsArticles.filter((n) => n.id !== id),
          }));
          return { ok: true };
        } catch (err) {
          if (err instanceof ApiRequestError) return { ok: false, error: err.message };
          return { ok: false, error: 'Không thể xóa bài viết.' };
        }
      }
      commitState((prev) => ({
        ...prev,
        newsArticles: prev.newsArticles.filter((n) => n.id !== id),
      }));
      return { ok: true };
    },
    [commitState],
  );

  const resetDemoData = useCallback(() => {
    const fresh = createInitialSeedState();
    localStorage.removeItem(STORAGE_KEY);
    setAuthToken(null);
    setState(fresh);
  }, []);

  const value: OmniLogiXContextValue = {
    state,
    currentUser,
    currentCustomerProfile,
    currentDriverProfile,
    hasPermission,
    loginWithCredentials,
    loginRemoteOrLocal,
    logout,
    changePasswordAsync,
    registerCustomer,
    registerDriver,
    registerOperationsStaff,
    registerAccountAsync,
    createOrder,
    bulkCreateOrders,
    updateOrderReceiver,
    cancelOrder,
    setActiveOpsHub,
    scanHubOrder,
    createManifest,
    addOrderToManifest,
    removeOrderFromManifest,
    sealAndDepartManifest,
    arriveManifest,
    assignLegsToDriver,
    toggleDriverAvailability,
    selectDriverRoute,
    completeLegDelivery,
    reportLegFailure,
    addFailedCallNote,
    rescheduleFailedOrder,
    triggerReturnOrder,
    approveB2b2cOriginOrder,
    acceptB2b2cLeg,
    pickupB2b2cFromShop,
    inspectAndStockOriginHub,
    dispatchB2b2cOriginToDest,
    pickupB2b2cFromOriginHub,
    dropoffB2b2cAtDestHub,
    inspectAndStockDestHub,
    publishB2b2cLastMile,
    pickupB2b2cLastMileFromDestHub,
    saveAddress,
    deleteAddress,
    setDefaultAddress,
    payInvoiceOnline,
    approveDriver,
    toggleDriverLock,
    approveUserAccount,
    toggleUserLockAccount,
    createSubAdmin,
    updateSubAdmin,
    createInternalAccount,
    syncAdminGovernanceFromBackend,
    syncAdminPricingFromBackend,
    upsertPricingRule,
    updateSurchargeConfig,
    upsertHub,
    updateProvince,
    confirmCodSettlement,
    syncAdminCmsFromBackend,
    saveHeroBanner,
    toggleHeroBanner,
    deleteHeroBanner,
    saveNewsArticle,
    toggleNewsArticle,
    deleteNewsArticle,
    resetDemoData,
  };

  return (
    <OmniLogiXContext.Provider value={value}>
      {children}
    </OmniLogiXContext.Provider>
  );
}

export function useOmniLogiXStore(): OmniLogiXContextValue {
  const ctx = useContext(OmniLogiXContext);
  if (!ctx) {
    throw new Error('useOmniLogiXStore must be used inside OmniLogiXStoreProvider');
  }
  return ctx;
}
