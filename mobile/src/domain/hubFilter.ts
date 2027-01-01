import type { Hub, Province } from './types';
import { PROVINCES_34 } from './provinces';
import { removeAccents } from '../utils/format';
import { parseLocationSlashQuery, resolveSlashProvinceIds } from './locationSlashSearch';

export interface HubFilterCriteria {
  query: string;
  provinceId: string;
  district: string;
}

export function extractDistrictsForProvince(hubs: Hub[], provinceId: string): string[] {
  if (!provinceId || provinceId === 'ALL') return [];
  const unique = new Set(hubs.filter((h) => h.active && h.provinceId === provinceId).map((h) => h.district));
  return Array.from(unique).sort((a, b) => a.localeCompare(b, 'vi'));
}

export function filterHubs(hubs: Hub[], criteria: HubFilterCriteria, provinces: Province[] = PROVINCES_34): Hub[] {
  const parsed = parseLocationSlashQuery(criteria.query);
  const slashProvinceIds =
    parsed.hasSlash && parsed.rawProvinceQuery
      ? new Set(resolveSlashProvinceIds(provinces, parsed.rawProvinceQuery))
      : null;
  const slashWardNorm = removeAccents(parsed.rawWardQuery);
  const q = removeAccents(criteria.query);

  return hubs.filter((hub) => {
    if (!hub.active) return false;
    if (criteria.provinceId !== 'ALL' && hub.provinceId !== criteria.provinceId) return false;
    if (criteria.district !== 'ALL' && hub.district !== criteria.district) return false;

    if (parsed.hasSlash) {
      if (slashProvinceIds && !slashProvinceIds.has(hub.provinceId)) return false;
      if (slashWardNorm) {
        const wardHay = removeAccents(`${hub.district} ${hub.address} ${hub.name}`);
        if (!wardHay.includes(slashWardNorm)) return false;
      }
      return true;
    }

    if (q) {
      const hay = removeAccents(`${hub.name} ${hub.address} ${hub.district} ${hub.provinceName}`);
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export function isInsideVietnamBbox(lat: number, lng: number): boolean {
  return lat >= 8 && lat <= 24 && lng >= 102 && lng <= 110;
}
