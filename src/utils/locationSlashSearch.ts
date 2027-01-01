import type { Hub, Province } from '../types/domain';
import { removeAccents } from './format';
import { findMentionedProvincesOrdered } from './provinceAliases';

export interface ParsedSlashLocationQuery {
  hasSlash: boolean;
  rawProvinceQuery: string;
  rawWardQuery: string;
  trimmedQuery: string;
}

export interface ProvinceWardSuggestion {
  id: string;
  provinceId: string;
  provinceName: string;
  ward: string | null;
  hubCount: number;
  sampleHubName?: string;
  formattedValue: string;
  displayLabel: string;
  kind: 'WARD' | 'PROVINCE';
}

export function parseLocationSlashQuery(rawQuery: string): ParsedSlashLocationQuery {
  const trimmedQuery = rawQuery.trim();
  const slashIdx = rawQuery.indexOf('/');
  if (slashIdx === -1) {
    return {
      hasSlash: false,
      rawProvinceQuery: '',
      rawWardQuery: '',
      trimmedQuery,
    };
  }
  return {
    hasSlash: true,
    rawProvinceQuery: rawQuery.slice(0, slashIdx).trim(),
    rawWardQuery: rawQuery.slice(slashIdx + 1).trim(),
    trimmedQuery,
  };
}

export function resolveSlashProvinceIds(
  provinces: Province[],
  provinceText: string,
): string[] {
  const clean = removeAccents(provinceText);
  if (!clean) return [];

  const matchedIds = new Set<string>();
  for (const p of provinces) {
    if (
      removeAccents(p.name).includes(clean) ||
      removeAccents(p.code) === clean
    ) {
      matchedIds.add(p.id);
    }
  }

  for (const aliasMatch of findMentionedProvincesOrdered(provinceText, provinces)) {
    matchedIds.add(aliasMatch.id);
  }

  return Array.from(matchedIds);
}

export function buildProvinceWardSuggestions(
  provinces: Province[],
  hubs: Hub[],
  rawQuery: string,
  limit = 12,
): ProvinceWardSuggestion[] {
  const activeHubs = hubs.filter((h) => h.active);
  const parsed = parseLocationSlashQuery(rawQuery);
  const normProvinceQ = removeAccents(parsed.rawProvinceQuery);
  const normWardQ = removeAccents(parsed.rawWardQuery);
  const normFullQ = removeAccents(parsed.trimmedQuery);

  const provinceLookup = new Map(provinces.map((p) => [p.id, p]));
  const hubsByProvAndWard = new Map<
    string,
    { provinceId: string; provinceName: string; ward: string; hubs: Hub[] }
  >();

  for (const h of activeHubs) {
    const ward = h.district?.trim() || `Khu vực ${h.provinceName}`;
    const key = `${h.provinceId}::${removeAccents(ward)}`;
    const existing = hubsByProvAndWard.get(key);
    if (existing) {
      existing.hubs.push(h);
    } else {
      const provName = provinceLookup.get(h.provinceId)?.name ?? h.provinceName;
      hubsByProvAndWard.set(key, {
        provinceId: h.provinceId,
        provinceName: provName,
        ward,
        hubs: [h],
      });
    }
  }

  const results: ProvinceWardSuggestion[] = [];

  if (parsed.hasSlash) {
    const allowedProvIds = normProvinceQ
      ? new Set(resolveSlashProvinceIds(provinces, parsed.rawProvinceQuery))
      : new Set(provinces.map((p) => p.id));

    const wardCandidates: Array<{
      entry: { provinceId: string; provinceName: string; ward: string; hubs: Hub[] };
      score: number;
    }> = [];

    for (const entry of hubsByProvAndWard.values()) {
      if (!allowedProvIds.has(entry.provinceId)) continue;
      const normWard = removeAccents(entry.ward);
      const hubText = removeAccents(
        entry.hubs.map((h) => `${h.name} ${h.address}`).join(' '),
      );

      if (!normWardQ) {
        wardCandidates.push({ entry, score: entry.hubs.length });
        continue;
      }

      if (normWard.startsWith(normWardQ)) {
        wardCandidates.push({ entry, score: 100 + entry.hubs.length });
      } else if (normWard.includes(normWardQ)) {
        wardCandidates.push({ entry, score: 60 + entry.hubs.length });
      } else if (hubText.includes(normWardQ)) {
        wardCandidates.push({ entry, score: 25 + entry.hubs.length });
      }
    }

    wardCandidates.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return a.entry.ward.localeCompare(b.entry.ward, 'vi');
    });

    for (const { entry } of wardCandidates.slice(0, limit)) {
      const formatted = `${entry.provinceName} / ${entry.ward}`;
      results.push({
        id: `ward-${entry.provinceId}-${removeAccents(entry.ward)}`,
        provinceId: entry.provinceId,
        provinceName: entry.provinceName,
        ward: entry.ward,
        hubCount: entry.hubs.length,
        sampleHubName: entry.hubs[0]?.name,
        formattedValue: formatted,
        displayLabel: formatted,
        kind: 'WARD',
      });
    }
    return results;
  }

  // Non-slash typing: offer fast Province "/" prefix prompts + matching wards
  const matchedProvs = normFullQ
    ? resolveSlashProvinceIds(provinces, parsed.trimmedQuery)
        .map((id) => provinceLookup.get(id))
        .filter((p): p is Province => Boolean(p))
    : provinces.slice(0, 6);

  for (const prov of matchedProvs.slice(0, 4)) {
    const provHubCount = activeHubs.filter((h) => h.provinceId === prov.id).length;
    results.push({
      id: `prov-${prov.id}`,
      provinceId: prov.id,
      provinceName: prov.name,
      ward: null,
      hubCount: provHubCount,
      formattedValue: `${prov.name} / `,
      displayLabel: `${prov.name} / (nhập tiếp Phường/Xã/Thị xã)`,
      kind: 'PROVINCE',
    });
  }

  if (normFullQ.length >= 2) {
    for (const entry of hubsByProvAndWard.values()) {
      if (results.length >= limit) break;
      const hay = removeAccents(
        `${entry.provinceName} ${entry.ward} ${entry.hubs.map((h) => `${h.name} ${h.address}`).join(' ')}`,
      );
      if (!hay.includes(normFullQ)) continue;
      const formatted = `${entry.provinceName} / ${entry.ward}`;
      results.push({
        id: `ward-${entry.provinceId}-${removeAccents(entry.ward)}`,
        provinceId: entry.provinceId,
        provinceName: entry.provinceName,
        ward: entry.ward,
        hubCount: entry.hubs.length,
        sampleHubName: entry.hubs[0]?.name,
        formattedValue: formatted,
        displayLabel: formatted,
        kind: 'WARD',
      });
    }
  }

  return results.slice(0, limit);
}
