import type { RoutePoint } from '../types/domain';
import { buildVietnamCorridorPolyline } from '../data/vietnamMapGeo';
import { haversineKm } from '../utils/format';

export type RoadRouteVariant =
  | 'CT01'
  | 'QL1A'
  | 'HCM'
  | 'LOCAL_FAST'
  | 'LOCAL_SHORT'
  | 'LOCAL_SAFE';

export interface SnappedRoadRoute {
  points: RoutePoint[];
  distanceKm: number;
  etaMinutes: number;
  source: string;
  variant: RoadRouteVariant;
}

const routeMemoryCache = new Map<string, SnappedRoadRoute>();
const inflightRequests = new Map<string, Promise<SnappedRoadRoute>>();

const INLAND_HIGHWAY_CHECKPOINTS: Record<'CT01' | 'QL1A' | 'HCM', RoutePoint[]> = {
  CT01: [
    [105.913, 20.545],
    [105.93, 20.21],
    [105.75, 19.79],
    [105.545, 18.97],
    [105.82, 18.34],
    [106.54, 17.46],
    [107.06, 16.81],
    [107.62, 16.36],
    [108.11, 16.03],
    [108.73, 15.13],
    [109.04, 13.84],
    [109.08, 12.25],
    [108.01, 10.97],
    [106.8427, 10.9574],
    [106.6297, 10.8231],
  ],
  QL1A: [
    [105.915, 20.538],
    [105.7852, 19.8067],
    [105.6813, 18.6796],
    [106.6223, 17.4689],
    [107.5909, 16.4637],
    [108.2022, 16.0544],
    [109.2197, 13.7829],
    [109.1967, 12.2388],
    [108.1021, 10.9289],
    [106.8427, 10.9574],
  ],
  HCM: [
    [105.574, 20.892],
    [105.382, 20.084],
    [105.432, 18.512],
    [106.73, 16.62],
    [107.23, 16.28],
    [107.79, 15.44],
    [108.0005, 14.3498],
    [108.05, 12.6667],
    [107.6907, 12.0033],
    [106.62, 11.42],
  ],
};

export function getRouteVariantForRouteOption(routeId: string): RoadRouteVariant {
  switch (routeId) {
    case 'route-ql1a':
      return 'QL1A';
    case 'route-hcm':
      return 'HCM';
    case 'route-local-1':
      return 'LOCAL_FAST';
    case 'route-local-2':
      return 'LOCAL_SHORT';
    case 'route-local-3':
      return 'LOCAL_SAFE';
    default:
      return 'CT01';
  }
}

export function buildRoadRouteCacheKey(
  origin: RoutePoint,
  dest: RoutePoint,
  variant: RoadRouteVariant = 'CT01',
): string {
  return `${variant}:${origin[0].toFixed(4)},${origin[1].toFixed(4)}->${dest[0].toFixed(4)},${dest[1].toFixed(4)}`;
}

export function getCachedRoadRoute(
  origin: RoutePoint,
  dest: RoutePoint,
  variant: RoadRouteVariant = 'CT01',
): SnappedRoadRoute | null {
  return routeMemoryCache.get(buildRoadRouteCacheKey(origin, dest, variant)) ?? null;
}

export function clearRoadRouteCache(): void {
  routeMemoryCache.clear();
  inflightRequests.clear();
}

function buildDirectOsrmWaypoints(
  origin: RoutePoint,
  dest: RoutePoint,
  variant: RoadRouteVariant,
): RoutePoint[] {
  const straightKm = haversineKm(origin[1], origin[0], dest[1], dest[0]);
  if (straightKm <= 85 || Math.abs(dest[1] - origin[1]) < 1.25) {
    return [origin, dest];
  }
  const poolKey =
    variant === 'QL1A' ? 'QL1A' : variant === 'HCM' ? 'HCM' : 'CT01';
  const pool = INLAND_HIGHWAY_CHECKPOINTS[poolKey];
  const vx = dest[0] - origin[0];
  const vy = dest[1] - origin[1];
  const lenSq = vx * vx + vy * vy;
  const maxCross = poolKey === 'HCM' ? 1.85 : 0.65;

  const candidates = pool
    .map((cp) => {
      const t = lenSq > 0 ? ((cp[0] - origin[0]) * vx + (cp[1] - origin[1]) * vy) / lenSq : 0;
      const projX = origin[0] + t * vx;
      const projY = origin[1] + t * vy;
      const cross = Math.hypot(cp[0] - projX, cp[1] - projY);
      return { cp, t, cross };
    })
    .filter(
      (c) =>
        c.t > 0.14 &&
        c.t < 0.86 &&
        c.cross <= maxCross &&
        haversineKm(origin[1], origin[0], c.cp[1], c.cp[0]) > 45 &&
        haversineKm(dest[1], dest[0], c.cp[1], c.cp[0]) > 45,
    )
    .sort((a, b) => a.t - b.t)
    .slice(0, 3)
    .map((c) => c.cp);

  return [origin, ...candidates, dest];
}

function buildFallbackRoute(
  origin: RoutePoint,
  dest: RoutePoint,
  variant: RoadRouteVariant,
): SnappedRoadRoute {
  const mappedVariant =
    variant === 'QL1A' || variant === 'LOCAL_SHORT'
      ? 'QL1A'
      : variant === 'HCM' || variant === 'LOCAL_SAFE'
        ? 'HCM'
        : 'CT01';
  const points = buildVietnamCorridorPolyline(origin, dest, mappedVariant);
  const km = Math.max(1, Math.round(haversineKm(origin[1], origin[0], dest[1], dest[0]) * 1.28));
  return {
    points,
    distanceKm: km,
    etaMinutes: Math.max(10, Math.round((km / 54) * 60)),
    source: 'CORRIDOR_FALLBACK',
    variant,
  };
}

export async function fetchRealRoadRoute(
  origin: RoutePoint,
  dest: RoutePoint,
  variant: RoadRouteVariant = 'CT01',
): Promise<SnappedRoadRoute> {
  const key = buildRoadRouteCacheKey(origin, dest, variant);
  const cached = routeMemoryCache.get(key);
  if (cached) return cached;

  const inflight = inflightRequests.get(key);
  if (inflight) return inflight;

  const mode = (import.meta as unknown as { env?: { MODE?: string } }).env?.MODE;
  if (mode === 'test') {
    return buildFallbackRoute(origin, dest, variant);
  }

  const task = (async (): Promise<SnappedRoadRoute> => {
    try {
      const apiBase =
        ((import.meta as unknown as { env?: { VITE_API_BASE_URL?: string } }).env
          ?.VITE_API_BASE_URL ?? '') || '';
      const params = new URLSearchParams({
        originLng: String(origin[0]),
        originLat: String(origin[1]),
        destLng: String(dest[0]),
        destLat: String(dest[1]),
        variant,
      });
      const res = await fetch(`${apiBase}/api/public/routing/road?${params.toString()}`);
      if (res.ok) {
        const data = (await res.json()) as {
          points?: RoutePoint[];
          distanceKm?: number;
          etaMinutes?: number;
          source?: string;
        };
        if (Array.isArray(data.points) && data.points.length >= 2) {
          const resolved: SnappedRoadRoute = {
            points: data.points,
            distanceKm: Number(data.distanceKm) || 1,
            etaMinutes: Number(data.etaMinutes) || 10,
            source: data.source || 'OSRM_OSM',
            variant,
          };
          routeMemoryCache.set(key, resolved);
          return resolved;
        }
      }
    } catch {
      // Fallback directly to browser OSRM when backend is unavailable
    }

    try {
      const wps = buildDirectOsrmWaypoints(origin, dest, variant);
      const coordStr = wps
        .map((p) => `${p[0].toFixed(5)},${p[1].toFixed(5)}`)
        .join(';');
      const res = await fetch(
        `https://router.project-osrm.org/route/v1/driving/${coordStr}?overview=full&geometries=geojson`,
      );
      if (res.ok) {
        const json = (await res.json()) as {
          code?: string;
          routes?: Array<{
            distance?: number;
            duration?: number;
            geometry?: { coordinates?: RoutePoint[] };
          }>;
        };
        const rt = json.routes?.[0];
        const coords = rt?.geometry?.coordinates;
        if (json.code === 'Ok' && Array.isArray(coords) && coords.length >= 2) {
          const resolved: SnappedRoadRoute = {
            points: coords,
            distanceKm: Math.round(((rt?.distance ?? 1000) / 1000) * 10) / 10,
            etaMinutes: Math.max(1, Math.round((rt?.duration ?? 600) / 60)),
            source: 'OSRM_DIRECT',
            variant,
          };
          routeMemoryCache.set(key, resolved);
          return resolved;
        }
      }
    } catch {
      // Offline corridor fallback below
    }

    const fallback = buildFallbackRoute(origin, dest, variant);
    routeMemoryCache.set(key, fallback);
    return fallback;
  })();

  inflightRequests.set(key, task);
  try {
    return await task;
  } finally {
    inflightRequests.delete(key);
  }
}
