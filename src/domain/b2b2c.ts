import type { B2b2cStage, Hub, Province } from '../types/domain';
import { haversineKm } from '../utils/format';

export const B2B2C_STAGE_LABELS: Record<B2b2cStage, string> = {
  SUBMITTED_TO_ORIGIN_HUB: '1. Shop đã gửi lên Kho gốc gần nhất',
  ORIGIN_HUB_APPROVED: '2. Kho gốc đã duyệt & phát Tài xế Chặng 1',
  LEG1_DRIVER_ACCEPTED: '3a. Tài xế 1 đã nhận đơn tới lấy hàng',
  LEG1_PICKED_UP_FROM_SHOP: '3b. Tài xế 1 đã lấy hàng từ Shop về Kho gốc',
  ORIGIN_HUB_INSPECTED_STAMPED: '4. Kho gốc đã kiểm tra, dán tem & nhập kho (+1)',
  ORIGIN_DISPATCHED_DEDUCTED: '5. Đã chọn Kho đích, trừ Kho gốc (-1) & đẩy Chặng 2',
  LEG2_DRIVER_ACCEPTED: '6a. Tài xế 2 đã nhận hàng tại Kho gốc đi giao Kho đích',
  LEG2_DELIVERED_TO_DEST_HUB: '6b. Tài xế 2 đã giao tới Kho đích chỉ định',
  DEST_HUB_INSPECTED_STOCKED: '7. Kho đích đã kiểm tra tem & nhập kho (+1)',
  DEST_DISPATCHED_TO_LAST_MILE: '8a. Kho đích đã đẩy Chặng 3 cho Tài xế chặng cuối',
  LEG3_DRIVER_ACCEPTED_DELIVERING: '8b. Tài xế 3 đã lấy hàng, trừ Kho đích (-1) đi giao Khách',
  DELIVERED_TO_CUSTOMER: 'Hoàn tất B2B2C — Khách đã nhận hàng (e-POD)',
};

export interface RecommendedHubMatch {
  hub: Hub;
  distanceKm: number;
}

export function recommendDestHubCandidates(
  provinceId: string,
  hubs: Hub[],
  provinces: Province[],
  targetLat?: number,
  targetLng?: number,
  limit = 3,
): RecommendedHubMatch[] {
  const prov = provinces.find((p) => p.id === provinceId) ?? provinces[0];
  const refLat = targetLat ?? prov?.centerLat ?? 21.0285;
  const refLng = targetLng ?? prov?.centerLng ?? 105.8542;

  const activeHubs = hubs.filter((h) => h.active);
  const inProvince = activeHubs.filter((h) => h.provinceId === provinceId);
  const pool = inProvince.length > 0 ? inProvince : activeHubs;

  return pool
    .map((hub) => ({
      hub,
      distanceKm: Math.round(haversineKm(refLat, refLng, hub.lat, hub.lng) * 10) / 10,
    }))
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .slice(0, Math.max(1, limit));
}

export function recommendNearestOriginHub(
  originProvinceId: string,
  hubs: Hub[],
  provinces: Province[],
  senderLat?: number,
  senderLng?: number,
): RecommendedHubMatch | null {
  return (
    recommendDestHubCandidates(
      originProvinceId,
      hubs,
      provinces,
      senderLat,
      senderLng,
      1,
    )[0] ?? null
  );
}

export function buildDefaultStampCode(hubCode: string, waybillCode: string): string {
  const cleanHub = hubCode.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
  const cleanWaybill = waybillCode.trim().toUpperCase().replace(/^SFD-/, '');
  return `TEM-${cleanHub}-${cleanWaybill}`;
}
