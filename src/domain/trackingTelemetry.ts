import type { Order, OrderStatus, RoadVehicleType, RoutePoint } from '../types/domain';
import { haversineKm } from '../utils/format';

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
  'LINEHAUL_IN_TRANSIT',
  'OUT_FOR_DELIVERY',
  'RETURNING',
]);

const DEFAULT_FALLBACK_POINT: RoutePoint = [105.8542, 21.0285];

const VEHICLE_CRUISE_SPEED_KMH: Record<RoadVehicleType, number> = {
  MOTORBIKE: 32,
  VAN: 38,
  TRUCK_2T: 48,
  TRUCK_5T: 60,
  TRUCK_CONTAINER: 56,
};

export interface LiveTrackingTelemetry {
  point: RoutePoint;
  progressPct: number;
  speedKmh: number;
  etaRemainingMin: number;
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
): number {
  if (status === 'DELIVERED') return 1;
  if (!isActiveTransitStatus(status)) return 0;

  const parsedUpdated = updatedAtIso ? Date.parse(updatedAtIso) : NaN;
  const baseMs = Number.isFinite(parsedUpdated) ? parsedUpdated : nowMs - 180_000;
  const elapsedSec = Math.max(0, (nowMs - baseMs) / 1000);

  // Advance smoothly across a 240s real-time loop from 0.28 -> 0.94 so movement stays clear and steady
  const baseRatio = status === 'OUT_FOR_DELIVERY' ? 0.34 : 0.28;
  const cycleSec = elapsedSec % 240;
  const span = 0.94 - baseRatio;
  return Number((baseRatio + (cycleSec / 240) * span).toFixed(4));
}

export function computeLiveTrackingTelemetry(
  order: Pick<Order, 'status' | 'vehicleType' | 'updatedAt' | 'standardDistanceKm'>,
  polyline: RoutePoint[],
  nowMs: number,
): LiveTrackingTelemetry | null {
  if (!isActiveTransitStatus(order.status) || polyline.length < 2) {
    return null;
  }

  const progress = computeRealtimeProgress(order.status, nowMs, order.updatedAt);
  const point = interpolatePolylinePoint(polyline, progress);
  const progressPct = Math.round(progress * 100);

  const baseSpeed = VEHICLE_CRUISE_SPEED_KMH[order.vehicleType] ?? 42;
  const waveOffset = Math.round(Math.sin(nowMs / 3500) * 3);
  const speedKmh = Math.max(18, baseSpeed + waveOffset);

  const legDistKm = Math.max(polylineTotalKm(polyline), order.standardDistanceKm || 12);
  const remainingKm = Math.max(0.4, legDistKm * (1 - progress));
  const etaRemainingMin = Math.max(2, Math.round((remainingKm / speedKmh) * 60));

  return {
    point,
    progressPct,
    speedKmh,
    etaRemainingMin,
  };
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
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
  const target = new Date(nowMs + offsetMinutes * 60_000);
  const yyyy = target.getFullYear();
  const mm = pad2(target.getMonth() + 1);
  const dd = pad2(target.getDate());
  const hh = pad2(target.getHours());
  const min = pad2(target.getMinutes());
  const ss = pad2(target.getSeconds());
  return `${yyyy}-${mm}-${dd}T${hh}:${min}:${ss}+07:00`;
}

export function formatTodayEtaLabel(
  daysOffset = 0,
  prefix = 'Trong ngày',
  nowMs: number = Date.now(),
): string {
  const target = new Date(nowMs + daysOffset * 86_400_000);
  return `${prefix} ${pad2(target.getDate())}/${pad2(target.getMonth() + 1)}/${target.getFullYear()}`;
}
