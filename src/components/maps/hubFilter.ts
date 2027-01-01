import type { Hub, Province } from '../../types/domain';
import { PROVINCES_34 } from '../../data/provinces34';
import { haversineKm, removeAccents } from '../../utils/format';
import {
  parseLocationSlashQuery,
  resolveSlashProvinceIds,
} from '../../utils/locationSlashSearch';

export interface HubFilterCriteria {
  query: string;
  provinceId: string; // 'ALL' or province.id
  district: string; // 'ALL' or exact district name
}

export function extractDistrictsForProvince(
  hubs: Hub[],
  provinceId: string,
): string[] {
  if (!provinceId || provinceId === 'ALL') return [];
  const unique = new Set(
    hubs
      .filter((h) => h.active && h.provinceId === provinceId)
      .map((h) => h.district),
  );
  return Array.from(unique).sort((a, b) => a.localeCompare(b, 'vi'));
}

export function filterHubs(
  hubs: Hub[],
  criteria: HubFilterCriteria,
  provinces: Province[] = PROVINCES_34,
): Hub[] {
  const parsed = parseLocationSlashQuery(criteria.query);
  const slashProvinceIds =
    parsed.hasSlash && parsed.rawProvinceQuery
      ? new Set(resolveSlashProvinceIds(provinces, parsed.rawProvinceQuery))
      : null;
  const slashWardNorm = removeAccents(parsed.rawWardQuery);
  const q = removeAccents(criteria.query);

  return hubs.filter((hub) => {
    if (!hub.active) return false;
    if (criteria.provinceId !== 'ALL' && hub.provinceId !== criteria.provinceId) {
      return false;
    }
    if (criteria.district !== 'ALL' && hub.district !== criteria.district) {
      return false;
    }

    if (parsed.hasSlash) {
      if (slashProvinceIds && !slashProvinceIds.has(hub.provinceId)) {
        return false;
      }
      if (slashWardNorm) {
        const wardHay = removeAccents(
          `${hub.district} ${hub.address} ${hub.name}`,
        );
        if (!wardHay.includes(slashWardNorm)) return false;
      }
      return true;
    }

    if (q) {
      const hay = removeAccents(
        `${hub.name} ${hub.address} ${hub.district} ${hub.provinceName}`,
      );
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

// Strict Vietnam mainland & nearshore island bounding box per hub-network-map.md
export function isInsideVietnamBbox(lat: number, lng: number): boolean {
  return lat >= 8 && lat <= 24 && lng >= 102 && lng <= 110;
}

export interface AccurateLocationResult {
  ok: boolean;
  coords?: { lat: number; lng: number; accuracy: number };
  outOfVietnam?: boolean;
  permissionDenied?: boolean;
  message: string;
}

export function requestAccurateUserLocation(): Promise<AccurateLocationResult> {
  return new Promise((resolve) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      resolve({
        ok: false,
        message:
          'Trình duyệt không hỗ trợ API định vị GPS. Vui lòng chọn Tỉnh/Thành phố bên dưới hoặc dùng tọa độ mẫu.',
      });
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude, accuracy } = pos.coords;
        if (!isInsideVietnamBbox(latitude, longitude)) {
          resolve({
            ok: false,
            outOfVietnam: true,
            coords: { lat: latitude, lng: longitude, accuracy: Math.round(accuracy) },
            message: `Tọa độ thiết bị (${latitude.toFixed(4)}, ${longitude.toFixed(4)}) nằm ngoài phạm vi lãnh thổ Việt Nam.`,
          });
          return;
        }
        resolve({
          ok: true,
          coords: {
            lat: latitude,
            lng: longitude,
            accuracy: Math.round(accuracy || 0),
          },
          message: `Định vị chính xác (${latitude.toFixed(4)}, ${longitude.toFixed(4)}${accuracy ? ` • ±${Math.round(accuracy)}m` : ''}) — 10 bưu cục gần bạn nhất.`,
        });
      },
      (err) => {
        const denied = err.code === 1;
        resolve({
          ok: false,
          permissionDenied: denied,
          message: denied
            ? 'Trình duyệt chưa được cấp quyền Vị trí — hãy bấm biểu tượng ổ khóa trên thanh địa chỉ Chrome để bật "Vị trí" rồi thử lại.'
            : 'Không lấy được tín hiệu GPS chính xác (hãy bật Location Service trên Windows/thiết bị) hoặc chọn Tỉnh/Phường/Xã thủ công.',
        });
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 30000,
      },
    );
  });
}

export function sortHubsByDistance(
  hubs: Hub[],
  userLat: number,
  userLng: number,
  limit = 10,
): { hub: Hub; distanceKm: number }[] {
  return hubs
    .filter((h) => h.active)
    .map((hub) => ({
      hub,
      distanceKm: Number(haversineKm(userLat, userLng, hub.lat, hub.lng).toFixed(1)),
    }))
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .slice(0, limit);
}
