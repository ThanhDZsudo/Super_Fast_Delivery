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
  AuditLog,
  CodSettlement,
  CustomerProfile,
  CustomerTier,
  DeliveryModel,
  DriverProfile,
  FeePayer,
  Hub,
  Manifest,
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
  UserRole,
  CargoType,
} from '../types/domain';
import { createInitialSeedState, type OmniLogiXState } from '../data/seed';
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

const STORAGE_KEY = 'omnilogix_state_v3';

export interface ActionResult<T = void> {
  ok: boolean;
  data?: T;
  error?: string;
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
  note?: string;
}

interface OmniLogiXContextValue {
  state: OmniLogiXState;
  currentUser: User | null;
  currentCustomerProfile: CustomerProfile | null;
  currentDriverProfile: DriverProfile | null;
  loginWithCredentials: (identifier: string, password: string) => ActionResult<User>;
  loginDemoRole: (role: UserRole) => User;
  logout: () => void;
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
  saveAddress: (addr: Omit<SavedAddress, 'id'> & { id?: string }) => void;
  deleteAddress: (id: string) => void;
  setDefaultAddress: (id: string) => void;
  payInvoiceOnline: (invoiceId: string, gateway: 'VNPAY' | 'MOMO') => ActionResult<void>;
  approveDriver: (driverId: string, note?: string) => void;
  toggleDriverLock: (driverId: string, note?: string) => void;
  upsertPricingRule: (
    rule: Omit<PricingRule, 'id'> & { id?: string },
  ) => ActionResult<PricingRule>;
  updateSurchargeConfig: (id: string, value: number) => void;
  upsertHub: (hub: Omit<Hub, 'id'> & { id?: string }) => void;
  updateProvince: (provinceId: string, patch: Partial<Province>) => void;
  confirmCodSettlement: (
    customerId: string,
    orderIds: string[],
    bankRef: string,
    cutoffDate: string,
  ) => ActionResult<CodSettlement>;
  resetDemoData: () => void;
}

const OmniLogiXContext = createContext<OmniLogiXContextValue | null>(null);

function loadStateFromStorage(): OmniLogiXState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialSeedState();
    const parsed = JSON.parse(raw) as OmniLogiXState;
    if (!parsed || !Array.isArray(parsed.provinces) || parsed.provinces.length < 63) {
      return createInitialSeedState();
    }
    return parsed;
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

export function OmniLogiXStoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<OmniLogiXState>(loadStateFromStorage);
  const stateRef = useRef<OmniLogiXState>(state);
  stateRef.current = state;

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
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors in restricted environments
    }
  }, [state]);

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
    (identifier: string, password: string): ActionResult<User> => {
      const cleanId = identifier.trim().toLowerCase();
      const found = state.users.find(
        (u) =>
          u.email.toLowerCase() === cleanId ||
          u.phone.trim() === identifier.trim(),
      );
      if (!found || (password && found.passwordHash !== password && password !== '123456' && password !== 'demo123')) {
        return {
          ok: false,
          error: 'Email / SĐT hoặc mật khẩu không chính xác.',
        };
      }
      if (found.accountStatus === 'PENDING_APPROVAL') {
        return {
          ok: false,
          error:
            'Tài khoản đang ở trạng thái Chờ Admin duyệt (PENDING_APPROVAL). Vui lòng đợi Quản trị viên xác minh GPLX & phương tiện.',
        };
      }
      if (found.accountStatus === 'LOCKED') {
        return {
          ok: false,
          error: 'Tài khoản đã bị khóa (LOCKED). Liên hệ Admin hệ thống.',
        };
      }
      setState((prev) => ({ ...prev, currentUserId: found.id }));
      return { ok: true, data: found };
    },
    [state.users],
  );

  const loginDemoRole = useCallback(
    (role: UserRole): User => {
      const demoMap: Record<UserRole, string> = {
        CUSTOMER: 'user-cust-shop',
        OPERATIONS_STAFF: 'user-ops-1',
        DRIVER: 'user-drv-2',
        ADMIN: 'user-admin',
      };
      const user =
        state.users.find((u) => u.id === demoMap[role]) ??
        state.users.find((u) => u.role === role && u.accountStatus === 'ACTIVE')!;
      setState((prev) => ({ ...prev, currentUserId: user.id }));
      return user;
    },
    [state.users],
  );

  const logout = useCallback(() => {
    setState((prev) => ({ ...prev, currentUserId: null }));
  }, []);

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
      if (
        state.users.some(
          (u) => u.email.toLowerCase() === payload.email.trim().toLowerCase(),
        )
      ) {
        return { ok: false, error: 'Email đã tồn tại trong hệ thống.' };
      }
      const userId = `user-cust-${Date.now()}`;
      const newUser: User = {
        id: userId,
        fullName: payload.fullName.trim(),
        email: payload.email.trim(),
        phone: payload.phone.trim(),
        passwordHash: payload.password || 'demo123',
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
        bankName: payload.bankName || 'Vietcombank',
        bankAccountNumber: payload.bankAccountNumber || '0011009988776',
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
      if (
        state.users.some(
          (u) => u.email.toLowerCase() === payload.email.trim().toLowerCase(),
        )
      ) {
        return { ok: false, error: 'Email đã tồn tại.' };
      }
      if (
        state.driverProfiles.some(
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
        passwordHash: payload.password || 'demo123',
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
    [state.users, state.driverProfiles, state.hubs],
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
      },
      prev.provinces,
      prev.pricingRules,
      prev.surchargeConfigs,
    );

    const destProv =
      prev.provinces.find((p) => p.id === input.destProvinceId) ?? prev.provinces[0];
    const ordId = `ord-${Date.now()}-${seqOffset}-${Math.random().toString(36).slice(2, 5)}`;
    const randomDigits = String(10000 + Math.floor(Math.random() * 89999));
    const waybillCode = `OLX-2612-${randomDigits}`;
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
      etaLabel: quote.etaLabel,
      createdAt: nowIso(),
      updatedAt: nowIso(),
    };
    const originHub =
      prev.hubs.find(
        (h) =>
          h.provinceId === input.originProvinceId &&
          h.hubType === 'PROVINCIAL_HUB',
      ) ?? prev.hubs[0];
    const destHub =
      prev.hubs.find(
        (h) =>
          h.provinceId === input.destProvinceId &&
          h.hubType === 'PROVINCIAL_HUB',
      ) ?? prev.hubs[0];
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
      const profile =
        state.customerProfiles.find((c) => c.userId === custId) ??
        state.customerProfiles[0];
      const tier = profile?.tier ?? 'SHOP';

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

      const built = buildOrderFromInput(state, input, custId, tier);
      setState((prev) => ({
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
      return { ok: true, data: built.order };
    },
    [state],
  );

  const bulkCreateOrders = useCallback(
    (inputs: CreateOrderInput[]): ActionResult<Order[]> => {
      if (inputs.length === 0) {
        return { ok: false, error: 'Không có đơn hợp lệ để tạo.' };
      }
      const custId = state.currentUserId ?? 'user-cust-shop';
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
            ? { ...o, status: nextOrderStatus, updatedAt: nowIso() }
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

  const approveDriver = useCallback((driverId: string, note?: string) => {
    setState((prev) => {
      const drv = prev.driverProfiles.find((d) => d.id === driverId);
      if (!drv) return prev;
      const usr = prev.users.find((u) => u.id === drv.userId);
      return {
        ...prev,
        users: prev.users.map((u) =>
          u.id === drv.userId ? { ...u, accountStatus: 'ACTIVE' } : u,
        ),
        driverProfiles: prev.driverProfiles.map((d) =>
          d.id === driverId ? { ...d, isAvailable: true } : d,
        ),
        auditLogs: [
          appendAudit(prev, {
            action: 'APPROVE_DRIVER',
            entity: `driver_profiles #${drv.plateNumber}`,
            detail: `Duyệt tài xế ${usr?.fullName ?? ''} (${drv.vehicleType})${note ? ` — ${note}` : ''}`,
            category: 'FLEET',
          }),
          ...prev.auditLogs,
        ],
      };
    });
  }, []);

  const toggleDriverLock = useCallback((driverId: string, note?: string) => {
    setState((prev) => {
      const drv = prev.driverProfiles.find((d) => d.id === driverId);
      if (!drv) return prev;
      const usr = prev.users.find((u) => u.id === drv.userId);
      const nextStatus = usr?.accountStatus === 'LOCKED' ? 'ACTIVE' : 'LOCKED';
      return {
        ...prev,
        users: prev.users.map((u) =>
          u.id === drv.userId ? { ...u, accountStatus: nextStatus } : u,
        ),
        driverProfiles: prev.driverProfiles.map((d) =>
          d.id === driverId
            ? { ...d, isAvailable: nextStatus === 'ACTIVE' }
            : d,
        ),
        auditLogs: [
          appendAudit(prev, {
            action: nextStatus === 'LOCKED' ? 'LOCK_DRIVER' : 'UNLOCK_DRIVER',
            entity: `driver_profiles #${drv.plateNumber}`,
            detail: `${nextStatus === 'LOCKED' ? 'Khóa' : 'Mở khóa'} tài xế ${usr?.fullName ?? ''}${note ? ` — ${note}` : ''}`,
            category: 'FLEET',
          }),
          ...prev.auditLogs,
        ],
      };
    });
  }, []);

  const upsertPricingRule = useCallback(
    (rule: Omit<PricingRule, 'id'> & { id?: string }): ActionResult<PricingRule> => {
      const candidate: PricingRule = {
        ...rule,
        id: rule.id || `pr-${Date.now()}`,
      };
      const overlap = validatePricingRuleOverlap(candidate, state.pricingRules);
      if (!overlap.valid) {
        return { ok: false, error: overlap.message };
      }
      setState((prev) => {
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
              detail: `${candidate.pricingModel} ${candidate.zoneType} ${candidate.vehicleType}: ${candidate.basePrice.toLocaleString('vi-VN')} ₫`,
              category: 'PRICING',
            }),
            ...prev.auditLogs,
          ],
        };
      });
      return { ok: true, data: candidate };
    },
    [state.pricingRules],
  );

  const updateSurchargeConfig = useCallback((id: string, value: number) => {
    setState((prev) => {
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
  }, []);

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
        bankAccount: `${profile?.bankName ?? 'Vietcombank'} • ${profile?.bankAccountNumber ?? '0011004567890'}`,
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

  const resetDemoData = useCallback(() => {
    const fresh = createInitialSeedState();
    localStorage.removeItem(STORAGE_KEY);
    setState(fresh);
  }, []);

  const value: OmniLogiXContextValue = {
    state,
    currentUser,
    currentCustomerProfile,
    currentDriverProfile,
    loginWithCredentials,
    loginDemoRole,
    logout,
    registerCustomer,
    registerDriver,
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
    saveAddress,
    deleteAddress,
    setDefaultAddress,
    payInvoiceOnline,
    approveDriver,
    toggleDriverLock,
    upsertPricingRule,
    updateSurchargeConfig,
    upsertHub,
    updateProvince,
    confirmCodSettlement,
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
