import type { Hub } from '../../types/domain';
import { haversineKm, removeAccents } from '../../utils/format';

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

export function filterHubs(hubs: Hub[], criteria: HubFilterCriteria): Hub[] {
  const q = removeAccents(criteria.query);
  return hubs.filter((hub) => {
    if (!hub.active) return false;
    if (criteria.provinceId !== 'ALL' && hub.provinceId !== criteria.provinceId) {
      return false;
    }
    if (criteria.district !== 'ALL' && hub.district !== criteria.district) {
      return false;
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
