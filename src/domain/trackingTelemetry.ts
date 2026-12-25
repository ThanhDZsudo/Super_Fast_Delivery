import type {
  LegStatus,
  Order,
  OrderStatus,
  OrderStatusHistory,
  Province,
  RoadVehicleType,
  RoutePoint,
  ServiceSpeed,
  ShipmentLeg,
  ZoneType,
} from '../types/domain';
import { formatDateTimeVi, haversineKm } from '../utils/format';

/**
 * Multi-waypoint street path in Hanoi: Kho tổng Long Biên -> Cầu Chương Dương ->
 * Trần Quang Khải -> Phan Đình Phùng -> Thụy Khuê -> Đường Bưởi -> Cầu Giấy -> Xuân Thủy.
 */
export const HANOI_LONG_BIEN_TO_CAU_GIAY_ROUTE: RoutePoint[] = [
  [105.8872, 21.0504],
  [105.8758, 21.0442],
  [105.8628, 21.0398],
  [105.8548, 21.0372],
  [105.8452, 21.0412],
  [105.8336, 21.0425],
  [105.8188, 21.0395],
  [105.8056, 21.0342],
  [105.7928, 21.0352],
  [105.7824, 21.0368],
];

const ACTIVE_TRANSIT_STATUSES = new Set<OrderStatus>([
  'PICKUP_REQUESTED',
  'PICKED_UP',
  'IN_ORIGIN_HUB',
  'LINEHAUL_IN_TRANSIT',
  'IN_TRANSIT_HUB',
  'IN_DEST_HUB',
  'OUT_FOR_DELIVERY',
  'RETURNING',
]);

const TERMINAL_OR_EXCEPTION = new Set<OrderStatus>([
  'DELIVERED',
  'DELIVERY_FAILED',
  'RETURNING',
  'RETURNED',
  'CANCELLED',
]);

const STATUS_RANK: Record<OrderStatus, number> = {
  CREATED: 0,
  PICKUP_REQUESTED: 1,
  PICKED_UP: 2,
  IN_ORIGIN_HUB: 3,
  LINEHAUL_IN_TRANSIT: 4,
  IN_TRANSIT_HUB: 5,
  IN_DEST_HUB: 6,
  OUT_FOR_DELIVERY: 7,
  DELIVERED: 8,
  DELIVERY_FAILED: 9,
  RETURNING: 10,
  RETURNED: 11,
  CANCELLED: 12,
};

const DEFAULT_FALLBACK_POINT: RoutePoint = [105.8542, 21.0285];

export type RouteDurationTier = 'SHORT' | 'LONG';

export interface OrderSlaSpec {
  routeTier: RouteDurationTier;
  routeTierLabel: string;
  totalSlaHours: number;
  createdAtMs: number;
  estimatedDeliveryAtMs: number;
  estimatedDeliveryAtIso: string;
  etaDisplayLabel: string;
}

export interface OrderArrivalAssessment {
  arrived: boolean;
  arrivedAtDestHub: boolean;
  isException: boolean;
  routeTier: RouteDurationTier;
  routeTierLabel: string;
  totalSlaHours: number;
  slaDurationLabel: string;
  progressPct: number;
  elapsedLabel: string;
  remainingLabel: string;
  headline: string;
  subDetail: string;
  createdAtFormatted: string;
  estimatedDeliveryFormatted: string;
  estimatedDeliveryAtIso: string;
}

export interface LiveTrackingTelemetry {
  point: RoutePoint;
  progressPct: number;
  etaRemainingMin: number;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function formatVnIsoFromMs(ms: number): string {
  const d = new Date(ms);
  const yyyy = d.getFullYear();
  const mm = pad2(d.getMonth() + 1);
  const dd = pad2(d.getDate());
  const hh = pad2(d.getHours());
  const min = pad2(d.getMinutes());
  const ss = pad2(d.getSeconds());
  return `${yyyy}-${mm}-${dd}T${hh}:${min}:${ss}+07:00`;
}

export function formatClockDayVi(ms: number): string {
  const d = new Date(ms);
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())} • ${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${d.getFullYear()}`;
}

export function formatDurationCompactVi(ms: number): string {
  const totalMinutes = Math.max(0, Math.round(ms / 60_000));
  if (totalMinutes < 60) {
    return `${Math.max(1, totalMinutes)} phút`;
  }
  const totalHours = Math.floor(totalMinutes / 60);
  const remMin = totalMinutes % 60;
  if (totalHours < 24) {
    return remMin >= 10 ? `${totalHours} giờ ${remMin} phút` : `${totalHours} giờ`;
  }
  const days = Math.floor(totalHours / 24);
  const remHours = totalHours % 24;
  return remHours > 0 ? `${days} ngày ${remHours} giờ` : `${days} ngày`;
}

export function computeOrderSlaSpec(input: {
  zoneType: ZoneType | string;
  serviceSpeed: ServiceSpeed | string;
  standardDistanceKm: number;
  createdAt?: string;
}): OrderSlaSpec {
  const nowMs = Date.now();
  const parsedCreated = input.createdAt ? Date.parse(input.createdAt) : NaN;
  const createdAtMs = Number.isFinite(parsedCreated) ? parsedCreated : nowMs;
  const zone = String(input.zoneType || 'INTER_REGION').toUpperCase();
  const speed = String(input.serviceSpeed || 'STANDARD').toUpperCase();
  const safeDist = Math.max(10, Number(input.standardDistanceKm) || 18);

  const isShort =
    zone === 'INTRA_PROVINCE' || (zone === 'INTRA_REGION' && safeDist < 250);
  const routeTier: RouteDurationTier = isShort ? 'SHORT' : 'LONG';
  const routeTierLabel = isShort ? 'Đơn ngắn' : 'Đơn dài';

  let totalSlaHours: number;
  if (zone === 'INTRA_PROVINCE') {
    totalSlaHours =
      speed === 'EXPRESS' ? 3 : speed === 'FAST' ? 6 : speed === 'STANDARD' ? 16 : 28;
  } else if (isShort) {
    totalSlaHours =
      speed === 'EXPRESS' ? 10 : speed === 'FAST' ? 18 : speed === 'STANDARD' ? 32 : 48;
  } else {
    totalSlaHours =
      speed === 'EXPRESS'
        ? Math.max(18, Math.round(10 + safeDist / 75))
        : speed === 'FAST'
          ? Math.max(24, Math.round(14 + safeDist / 50))
          : speed === 'STANDARD'
            ? Math.max(40, Math.round(20 + safeDist / 30))
            : Math.max(60, Math.round(28 + safeDist / 22));
    if (zone === 'REMOTE') {
      totalSlaHours = Math.min(144, Math.round(totalSlaHours * 1.35));
    }
  }

  const estimatedDeliveryAtMs = createdAtMs + totalSlaHours * 3_600_000;
  const estimatedDeliveryAtIso = formatVnIsoFromMs(estimatedDeliveryAtMs);
  const etaDisplayLabel = `Dự kiến: ${formatClockDayVi(estimatedDeliveryAtMs)}`;

  return {
    routeTier,
    routeTierLabel,
    totalSlaHours,
    createdAtMs,
    estimatedDeliveryAtMs,
    estimatedDeliveryAtIso,
    etaDisplayLabel,
  };
}

export function computeOrderArrivalAssessment(
  order: Pick<
    Order,
    | 'status'
    | 'zoneType'
    | 'serviceSpeed'
    | 'standardDistanceKm'
    | 'createdAt'
    | 'updatedAt'
    | 'estimatedDeliveryAt'
  >,
  nowMs: number = Date.now(),
): OrderArrivalAssessment {
  const spec = computeOrderSlaSpec(order);
  const parsedExplicitEta = order.estimatedDeliveryAt
    ? Date.parse(order.estimatedDeliveryAt)
    : NaN;
  const etaMs = Number.isFinite(parsedExplicitEta)
    ? parsedExplicitEta
    : spec.estimatedDeliveryAtMs;
  const totalMs = Math.max(60_000, etaMs - spec.createdAtMs);
  const elapsedMs = Math.max(0, nowMs - spec.createdAtMs);
  const remainingMs = Math.max(0, etaMs - nowMs);

  const arrived = order.status === 'DELIVERED';
  const arrivedAtDestHub =
    order.status === 'IN_DEST_HUB' ||
    order.status === 'OUT_FOR_DELIVERY' ||
    order.status === 'DELIVERED';
  const isException =
    order.status === 'DELIVERY_FAILED' ||
    order.status === 'RETURNING' ||
    order.status === 'RETURNED' ||
    order.status === 'CANCELLED';

  const slaDurationLabel =
    spec.totalSlaHours < 24
      ? `${spec.totalSlaHours} giờ`
      : `${spec.totalSlaHours} giờ (~${(spec.totalSlaHours / 24).toFixed(1).replace('.0', '')} ngày)`;

  const floorByStatus: Record<OrderStatus, number> = {
    CREATED: 4,
    PICKUP_REQUESTED: 8,
    PICKED_UP: 14,
    IN_ORIGIN_HUB: 24,
    LINEHAUL_IN_TRANSIT: 45,
    IN_TRANSIT_HUB: 56,
    IN_DEST_HUB: 70,
    OUT_FOR_DELIVERY: 85,
    DELIVERED: 100,
    DELIVERY_FAILED: 82,
    RETURNING: 60,
    RETURNED: 100,
    CANCELLED: 0,
  };

  let progressPct: number;
  if (arrived || order.status === 'RETURNED') {
    progressPct = 100;
  } else if (order.status === 'CANCELLED') {
    progressPct = 0;
  } else if (isException) {
    progressPct = floorByStatus[order.status] ?? 75;
  } else {
    const rawPct = Math.round((elapsedMs / totalMs) * 100);
    progressPct = Math.max(floorByStatus[order.status] ?? 4, Math.min(99, rawPct));
  }

  const parsedUpdated = order.updatedAt ? Date.parse(order.updatedAt) : etaMs;
  const actualArrivalMs = Number.isFinite(parsedUpdated) ? parsedUpdated : etaMs;

  let headline: string;
  let subDetail: string;
  let remainingLabel: string;

  if (arrived) {
    headline = 'Hàng đã đến nơi & Giao thành công';
    subDetail = `Đơn đã hoàn tất và giao thành công lúc ${formatClockDayVi(actualArrivalMs)} (theo lịch dự kiến ${formatClockDayVi(etaMs)}).`;
    remainingLabel = `Đã đến lúc ${formatClockDayVi(actualArrivalMs)}`;
  } else if (order.status === 'IN_DEST_HUB') {
    headline = 'Hàng đã đến Kho tỉnh nhận — Chờ bưu tá giao';
    subDetail = `Đơn đã tới kho đích sau ${formatDurationCompactVi(elapsedMs)}. Dự kiến giao tận tay lúc ${formatClockDayVi(etaMs)}.`;
    remainingLabel = remainingMs > 0 ? `Còn ${formatDurationCompactVi(remainingMs)}` : 'Chuẩn bị giao ngay hôm nay';
  } else if (order.status === 'OUT_FOR_DELIVERY') {
    headline = 'Hàng đã đến khu vực nhận — Đang giao chặng cuối';
    subDetail = `Bưu tá đang đi giao. Thời điểm dự kiến hoàn tất: ${formatClockDayVi(etaMs)}.`;
    remainingLabel = remainingMs > 0 ? `Còn ${formatDurationCompactVi(remainingMs)}` : 'Giao trong hôm nay';
  } else if (order.status === 'DELIVERY_FAILED') {
    headline = 'Giao chưa thành công — Chờ hẹn giao lại';
    subDetail = 'Người nhận chưa nhận được hàng. Hệ thống giữ trạng thái chờ điều phối giao lại hoặc hoàn hàng.';
    remainingLabel = 'Chờ xác nhận giao lại';
  } else if (order.status === 'RETURNING' || order.status === 'RETURNED') {
    headline =
      order.status === 'RETURNED'
        ? 'Đã hoàn hàng về người gửi'
        : 'Đang trên đường hoàn hàng về điểm gửi';
    subDetail = 'Đơn hàng đang thực hiện luồng hoàn trả theo yêu cầu điều phối.';
    remainingLabel = order.status === 'RETURNED' ? 'Đã hoàn tất' : 'Đang hoàn trả';
  } else if (order.status === 'CANCELLED') {
    headline = 'Vận đơn đã hủy';
    subDetail = 'Đơn hàng đã được hủy theo yêu cầu trước khi bàn giao vận chuyển.';
    remainingLabel = 'Đã hủy';
  } else {
    headline = 'Hàng chưa đến — Đang trên đường vận chuyển';
    subDetail = `Đã trôi qua ${formatDurationCompactVi(elapsedMs)} trên lịch trình ${slaDurationLabel}. Dự kiến đến: ${formatClockDayVi(etaMs)}.`;
    remainingLabel = remainingMs > 0 ? `Còn ${formatDurationCompactVi(remainingMs)}` : 'Sắp cập bến';
  }

  return {
    arrived,
    arrivedAtDestHub,
    isException,
    routeTier: spec.routeTier,
    routeTierLabel: spec.routeTierLabel,
    totalSlaHours: spec.totalSlaHours,
    slaDurationLabel,
    progressPct,
    elapsedLabel: `${formatDurationCompactVi(elapsedMs)} trước`,
    remainingLabel,
    headline,
    subDetail,
    createdAtFormatted: formatDateTimeVi(order.createdAt),
    estimatedDeliveryFormatted: formatClockDayVi(etaMs),
    estimatedDeliveryAtIso: formatVnIsoFromMs(etaMs),
  };
}

interface MilestoneDef {
  fraction: number;
  status: OrderStatus;
  title: string;
  description: string;
  actorName: string;
  locationKind: 'ORIGIN' | 'DEST';
}

function buildSchedule(
  intraProvince: boolean,
  originName: string,
  destName: string,
): MilestoneDef[] {
  const created: MilestoneDef = {
    fraction: 0,
    status: 'CREATED',
    title: 'Đơn hàng được khởi tạo (CREATED)',
    description: `Khởi tạo vận đơn tuyến ${originName} → ${destName}.`,
    actorName: 'Hệ thống Super Fast Delivery',
    locationKind: 'ORIGIN',
  };

  if (intraProvince) {
    return [
      created,
      {
        fraction: 0.1,
        status: 'PICKED_UP',
        title: 'Đã lấy hàng tại điểm gửi (PICKED_UP)',
        description: `Nhân viên đã nhận kiện hàng nội tỉnh tại ${originName}.`,
        actorName: 'Bưu tá lấy hàng nội tỉnh',
        locationKind: 'ORIGIN',
      },
      {
        fraction: 0.28,
        status: 'IN_ORIGIN_HUB',
        title: 'Đã phân loại tại Kho địa phương (IN_ORIGIN_HUB)',
        description: `Phân loại và gán tuyến giao nhanh nội tỉnh ${destName}.`,
        actorName: `Kho khai thác ${originName}`,
        locationKind: 'ORIGIN',
      },
      {
        fraction: 0.52,
        status: 'OUT_FOR_DELIVERY',
        title: 'Đang giao hàng chặng cuối (OUT_FOR_DELIVERY)',
        description: `Bưu tá đang giao kiện hàng tới địa chỉ người nhận tại ${destName}.`,
        actorName: 'Tài xế giao hàng chặng cuối',
        locationKind: 'DEST',
      },
      {
        fraction: 1.0,
        status: 'DELIVERED',
        title: 'Giao thành công — Hàng đã đến nơi (DELIVERED)',
        description: `Đơn hàng đã đến tay người nhận đúng lịch dự kiến tại ${destName}.`,
        actorName: 'Tài xế giao hàng',
        locationKind: 'DEST',
      },
    ];
  }

  return [
    created,
    {
      fraction: 0.05,
      status: 'PICKED_UP',
      title: 'Đã lấy hàng tại điểm gửi (PICKED_UP)',
      description: `Bưu tá đã nhận hàng thành công tại ${originName}.`,
      actorName: 'Bưu tá lấy hàng',
      locationKind: 'ORIGIN',
    },
    {
      fraction: 0.14,
      status: 'IN_ORIGIN_HUB',
      title: 'Đã nhập Kho đi & đóng chuyến (IN_ORIGIN_HUB)',
      description: `Quét mã vạch nhập kho tổng ${originName} & xếp xe liên tỉnh.`,
      actorName: `Kho tổng ${originName}`,
      locationKind: 'ORIGIN',
    },
    {
      fraction: 0.26,
      status: 'LINEHAUL_IN_TRANSIT',
      title: 'Xe tải liên tỉnh đang vận chuyển (LINEHAUL_IN_TRANSIT)',
      description: `Xe tải đường dài đang vận chuyển tuyến ${originName} → ${destName}.`,
      actorName: 'Đội xe liên tỉnh SFD',
      locationKind: 'ORIGIN',
    },
    {
      fraction: 0.64,
      status: 'IN_DEST_HUB',
      title: 'Hàng đã đến Kho tỉnh nhận (IN_DEST_HUB)',
      description: `Kiện hàng đã cập bến Kho tổng ${destName}, chuẩn bị phân bưu tá đi phát.`,
      actorName: `Kho tổng ${destName}`,
      locationKind: 'DEST',
    },
    {
      fraction: 0.8,
      status: 'OUT_FOR_DELIVERY',
      title: 'Đang giao hàng chặng cuối (OUT_FOR_DELIVERY)',
      description: `Tài xế đang trên đường giao tận tay người nhận tại ${destName}.`,
      actorName: `Bưu tá giao hàng ${destName}`,
      locationKind: 'DEST',
    },
    {
      fraction: 1.0,
      status: 'DELIVERED',
      title: 'Giao thành công — Hàng đã đến nơi (DELIVERED)',
      description: `Hoàn tất toàn trình vận chuyển đường bộ và giao thành công tại ${destName}.`,
      actorName: `Bưu tá giao hàng ${destName}`,
      locationKind: 'DEST',
    },
  ];
}

export function reconcileSingleOrderLifecycle(
  order: Order,
  legs: ShipmentLeg[],
  histories: OrderStatusHistory[],
  provinces: Province[],
  nowMs: number = Date.now(),
): {
  order: Order;
  legs: ShipmentLeg[];
  addedHistories: OrderStatusHistory[];
  changed: boolean;
} {
  const spec = computeOrderSlaSpec(order);
  const etaIso = order.estimatedDeliveryAt || spec.estimatedDeliveryAtIso;

  if (TERMINAL_OR_EXCEPTION.has(order.status)) {
    if (
      order.status === 'DELIVERED' &&
      (!order.estimatedDeliveryAt || order.etaLabel === 'Đã giao')
    ) {
      const updatedMs = order.updatedAt ? Date.parse(order.updatedAt) : spec.estimatedDeliveryAtMs;
      const safeMs = Number.isFinite(updatedMs) ? updatedMs : spec.estimatedDeliveryAtMs;
      return {
        order: {
          ...order,
          estimatedDeliveryAt: etaIso,
          etaLabel:
            order.etaLabel === 'Đã giao'
              ? `Đã đến • ${formatClockDayVi(safeMs)}`
              : order.etaLabel,
        },
        legs,
        addedHistories: [],
        changed: true,
      };
    }
    if (!order.estimatedDeliveryAt) {
      return {
        order: { ...order, estimatedDeliveryAt: etaIso },
        legs,
        addedHistories: [],
        changed: true,
      };
    }
    return { order, legs, addedHistories: [], changed: false };
  }

  const totalMs = Math.max(60_000, spec.totalSlaHours * 3_600_000);
  const elapsedMs = Math.max(0, nowMs - spec.createdAtMs);
  const ratio = elapsedMs / totalMs;

  const originName =
    provinces.find((p) => p.id === order.originProvinceId)?.name ?? 'Điểm gửi';
  const destName =
    provinces.find((p) => p.id === order.destProvinceId)?.name ?? 'Điểm nhận';
  const schedule = buildSchedule(order.zoneType === 'INTRA_PROVINCE', originName, destName);

  const currentRank = STATUS_RANK[order.status] ?? 0;
  let targetIdx = 0;
  for (let i = 0; i < schedule.length; i += 1) {
    if (ratio >= schedule[i].fraction) {
      targetIdx = i;
    }
  }

  const target = schedule[targetIdx];
  const targetRank = STATUS_RANK[target.status] ?? 0;

  if (targetRank <= currentRank) {
    const needsEtaUpgrade =
      !order.estimatedDeliveryAt ||
      (order.etaLabel.includes('–') && !order.etaLabel.startsWith('Dự kiến:'));
    if (!needsEtaUpgrade) {
      return { order, legs, addedHistories: [], changed: false };
    }
    return {
      order: {
        ...order,
        estimatedDeliveryAt: etaIso,
        etaLabel: spec.etaDisplayLabel,
      },
      legs,
      addedHistories: [],
      changed: true,
    };
  }

  const existingStatuses = new Set(
    histories.filter((h) => h.orderId === order.id).map((h) => h.status),
  );
  const addedHistories: OrderStatusHistory[] = [];
  let latestTsMs = order.updatedAt ? Date.parse(order.updatedAt) : spec.createdAtMs;
  if (!Number.isFinite(latestTsMs)) latestTsMs = spec.createdAtMs;

  for (let i = 0; i <= targetIdx; i += 1) {
    const m = schedule[i];
    if (m.status === 'CREATED' || existingStatuses.has(m.status)) continue;
    const rawTs = spec.createdAtMs + Math.round(totalMs * m.fraction);
    const tsMs = Math.min(nowMs, rawTs);
    latestTsMs = Math.max(latestTsMs, tsMs);
    addedHistories.push({
      id: `hist-sla-${order.id}-${m.status.toLowerCase()}`,
      orderId: order.id,
      status: m.status,
      title: m.title,
      description: m.description,
      actorName: m.actorName,
      location: m.locationKind === 'DEST' ? destName : originName,
      createdAt: formatVnIsoFromMs(tsMs),
    });
    existingStatuses.add(m.status);
  }

  const deliveredNow = target.status === 'DELIVERED';
  const finalUpdatedMs =
    deliveredNow && spec.estimatedDeliveryAtMs <= nowMs
      ? spec.estimatedDeliveryAtMs
      : latestTsMs;

  const updatedOrder: Order = {
    ...order,
    status: target.status,
    updatedAt: formatVnIsoFromMs(finalUpdatedMs),
    estimatedDeliveryAt: etaIso,
    etaLabel: deliveredNow
      ? `Đã đến • ${formatClockDayVi(finalUpdatedMs)}`
      : spec.etaDisplayLabel,
  };

  const updatedLegs = legs.map((leg) => {
    if (leg.orderId !== order.id) return leg;
    let nextStatus: LegStatus = leg.status;
    if (target.status === 'DELIVERED') {
      nextStatus = 'COMPLETED';
    } else if (target.status === 'OUT_FOR_DELIVERY') {
      nextStatus = leg.legType === 'LAST_MILE' ? 'IN_PROGRESS' : 'COMPLETED';
    } else if (target.status === 'IN_DEST_HUB') {
      if (leg.legType === 'FIRST_MILE' || leg.legType === 'INTER_PROVINCE') {
        nextStatus = 'COMPLETED';
      }
    } else if (target.status === 'LINEHAUL_IN_TRANSIT') {
      if (leg.legType === 'FIRST_MILE') nextStatus = 'COMPLETED';
      else if (leg.legType === 'INTER_PROVINCE') nextStatus = 'IN_PROGRESS';
    } else if (target.status === 'IN_ORIGIN_HUB') {
      if (leg.legType === 'FIRST_MILE') nextStatus = 'COMPLETED';
    }
    return nextStatus === leg.status ? leg : { ...leg, status: nextStatus };
  });

  return {
    order: updatedOrder,
    legs: updatedLegs,
    addedHistories,
    changed: true,
  };
}

export function reconcileAllOrdersLifecycle<
  TState extends {
    orders: Order[];
    shipmentLegs: ShipmentLeg[];
    statusHistories: OrderStatusHistory[];
    provinces: Province[];
  },
>(state: TState, nowMs: number = Date.now()): { nextState: TState; anyChanged: boolean } {
  let anyChanged = false;
  let currentLegs = state.shipmentLegs;
  const prependedHistories: OrderStatusHistory[] = [];

  const nextOrders = state.orders.map((ord) => {
    const res = reconcileSingleOrderLifecycle(
      ord,
      currentLegs,
      state.statusHistories,
      state.provinces,
      nowMs,
    );
    if (res.changed) {
      anyChanged = true;
      currentLegs = res.legs;
      if (res.addedHistories.length > 0) {
        prependedHistories.push(...res.addedHistories);
      }
      return res.order;
    }
    return ord;
  });

  if (!anyChanged) {
    return { nextState: state, anyChanged: false };
  }

  return {
    anyChanged: true,
    nextState: {
      ...state,
      orders: nextOrders,
      shipmentLegs: currentLegs,
      statusHistories:
        prependedHistories.length > 0
          ? [...prependedHistories.reverse(), ...state.statusHistories]
          : state.statusHistories,
    },
  };
}

export function isActiveTransitStatus(status: OrderStatus): boolean {
  return ACTIVE_TRANSIT_STATUSES.has(status);
}

export function polylineTotalKm(polyline: RoutePoint[]): number {
  if (polyline.length < 2) return 0;
  let total = 0;
  for (let i = 1; i < polyline.length; i += 1) {
    total += haversineKm(
      polyline[i - 1][1],
      polyline[i - 1][0],
      polyline[i][1],
      polyline[i][0],
    );
  }
  return total;
}

export function interpolatePolylinePoint(
  polyline: RoutePoint[],
  progress01: number,
): RoutePoint {
  if (!polyline || polyline.length === 0) return DEFAULT_FALLBACK_POINT;
  if (polyline.length === 1) return polyline[0];

  const clamped = Math.max(0, Math.min(1, progress01));
  if (clamped <= 0) return polyline[0];
  if (clamped >= 1) return polyline[polyline.length - 1];

  const segLengths: number[] = [];
  let totalKm = 0;
  for (let i = 1; i < polyline.length; i += 1) {
    const seg = haversineKm(
      polyline[i - 1][1],
      polyline[i - 1][0],
      polyline[i][1],
      polyline[i][0],
    );
    segLengths.push(seg);
    totalKm += seg;
  }

  if (totalKm <= 0.0001) return polyline[0];

  const targetKm = totalKm * clamped;
  let accKm = 0;
  for (let i = 0; i < segLengths.length; i += 1) {
    const seg = segLengths[i];
    if (accKm + seg >= targetKm && seg > 0) {
      const localRatio = (targetKm - accKm) / seg;
      const a = polyline[i];
      const b = polyline[i + 1];
      return [
        Number((a[0] + (b[0] - a[0]) * localRatio).toFixed(5)),
        Number((a[1] + (b[1] - a[1]) * localRatio).toFixed(5)),
      ];
    }
    accKm += seg;
  }

  return polyline[polyline.length - 1];
}

export function computeRealtimeProgress(
  status: OrderStatus,
  nowMs: number,
  updatedAtIso?: string,
  orderMeta?: Partial<
    Pick<
      Order,
      'zoneType' | 'serviceSpeed' | 'standardDistanceKm' | 'createdAt' | 'estimatedDeliveryAt'
    >
  >,
): number {
  if (status === 'DELIVERED') return 1;
  if (!isActiveTransitStatus(status)) return 0;

  if (orderMeta?.createdAt && orderMeta.zoneType && orderMeta.serviceSpeed) {
    const spec = computeOrderSlaSpec({
      zoneType: orderMeta.zoneType,
      serviceSpeed: orderMeta.serviceSpeed,
      standardDistanceKm: orderMeta.standardDistanceKm ?? 18,
      createdAt: orderMeta.createdAt,
    });
    const parsedEta = orderMeta.estimatedDeliveryAt
      ? Date.parse(orderMeta.estimatedDeliveryAt)
      : NaN;
    const etaMs = Number.isFinite(parsedEta) ? parsedEta : spec.estimatedDeliveryAtMs;
    const totalMs = Math.max(60_000, etaMs - spec.createdAtMs);
    const ratio = Math.max(0.05, Math.min(0.96, (nowMs - spec.createdAtMs) / totalMs));
    return Number(ratio.toFixed(4));
  }

  const parsedUpdated = updatedAtIso ? Date.parse(updatedAtIso) : NaN;
  const baseMs = Number.isFinite(parsedUpdated) ? parsedUpdated : nowMs - 180_000;
  const elapsedMin = Math.max(0, (nowMs - baseMs) / 60_000);
  const stageBase =
    status === 'OUT_FOR_DELIVERY'
      ? 0.72
      : status === 'IN_DEST_HUB'
        ? 0.68
        : status === 'LINEHAUL_IN_TRANSIT'
          ? 0.45
          : 0.25;
  return Number(Math.min(0.96, stageBase + elapsedMin * 0.004).toFixed(4));
}

export function computeLiveTrackingTelemetry(
  order: Pick<
    Order,
    | 'status'
    | 'vehicleType'
    | 'updatedAt'
    | 'standardDistanceKm'
    | 'zoneType'
    | 'serviceSpeed'
    | 'createdAt'
    | 'estimatedDeliveryAt'
  >,
  polyline: RoutePoint[],
  nowMs: number,
): LiveTrackingTelemetry | null {
  if (!isActiveTransitStatus(order.status) || polyline.length < 2) {
    return null;
  }

  const progress = computeRealtimeProgress(order.status, nowMs, order.updatedAt, order);
  const point = interpolatePolylinePoint(polyline, progress);
  const progressPct = Math.round(progress * 100);

  let etaRemainingMin = 15;
  if (order.createdAt && order.zoneType && order.serviceSpeed) {
    const assessment = computeOrderArrivalAssessment(
      {
        status: order.status,
        zoneType: order.zoneType,
        serviceSpeed: order.serviceSpeed,
        standardDistanceKm: order.standardDistanceKm ?? 18,
        createdAt: order.createdAt,
        updatedAt: order.updatedAt,
        estimatedDeliveryAt: order.estimatedDeliveryAt,
      },
      nowMs,
    );
    const parsedEta = Date.parse(assessment.estimatedDeliveryAtIso);
    etaRemainingMin = Math.max(1, Math.round((parsedEta - nowMs) / 60_000));
  } else {
    const legDistKm = Math.max(polylineTotalKm(polyline), order.standardDistanceKm || 12);
    const remainingKm = Math.max(0.4, legDistKm * (1 - progress));
    const speedKmh: Record<RoadVehicleType, number> = {
      MOTORBIKE: 32,
      VAN: 38,
      TRUCK_2T: 48,
      TRUCK_5T: 60,
      TRUCK_CONTAINER: 56,
    };
    const cruise = speedKmh[order.vehicleType] ?? 42;
    etaRemainingMin = Math.max(2, Math.round((remainingKm / cruise) * 60));
  }

  return {
    point,
    progressPct,
    etaRemainingMin,
  };
}

export function formatLiveClockVi(ms: number): string {
  const d = new Date(ms);
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())} • ${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${d.getFullYear()}`;
}

export function formatRelativeSyncVi(lastSyncedMs: number, nowMs: number): string {
  const diffSec = Math.max(0, Math.floor((nowMs - lastSyncedMs) / 1000));
  if (diffSec < 3) return 'Vừa đồng bộ xong';
  if (diffSec < 60) return `Cách đây ${diffSec} giây`;
  const diffMin = Math.floor(diffSec / 60);
  return `Cách đây ${diffMin} phút`;
}

export function shiftIsoMinutesFromNow(
  offsetMinutes: number,
  nowMs: number = Date.now(),
): string {
  return formatVnIsoFromMs(nowMs + offsetMinutes * 60_000);
}

export function formatTodayEtaLabel(
  daysOffset = 0,
  prefix = 'Trong ngày',
  nowMs: number = Date.now(),
): string {
  const target = new Date(nowMs + daysOffset * 86_400_000);
  return `${prefix} ${pad2(target.getDate())}/${pad2(target.getMonth() + 1)}/${target.getFullYear()}`;
}
