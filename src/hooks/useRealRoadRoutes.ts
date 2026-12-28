import { useEffect, useRef, useState } from 'react';
import type { RouteOption, RoutePoint } from '../types/domain';
import {
  buildRoadRouteCacheKey,
  fetchRealRoadRoute,
  getCachedRoadRoute,
  getRouteVariantForRouteOption,
  type RoadRouteVariant,
} from '../services/roadRoutingService';

const REAL_ROAD_MIN_POINTS = 40;

function stitchPinEndpoints(
  originPoint: RoutePoint,
  destPoint: RoutePoint,
  roadPoints: RoutePoint[],
): RoutePoint[] {
  if (roadPoints.length < 2) return roadPoints;
  const out = [...roadPoints];
  const first = out[0];
  const last = out[out.length - 1];
  const startGap = Math.hypot(originPoint[0] - first[0], originPoint[1] - first[1]);
  const endGap = Math.hypot(destPoint[0] - last[0], destPoint[1] - last[1]);
  if (startGap > 0.00035 && startGap < 0.15) {
    out.unshift(originPoint);
  }
  if (endGap > 0.00035 && endGap < 0.15) {
    out.push(destPoint);
  }
  return out;
}

/**
 * Upgrades coarse manual or chord polylines (< 40 vertices) to real OpenStreetMap
 * road-snapped coordinates asynchronously while preserving instant zero-latency initial render
 * and zero render-loop churn when endpoint array references recreate.
 */
export function useRealRoadPolyline(
  originPoint: RoutePoint,
  destPoint: RoutePoint,
  fallbackPolyline: RoutePoint[],
  variant: RoadRouteVariant = 'CT01',
  enabled = true,
): RoutePoint[] {
  const routeKey = buildRoadRouteCacheKey(originPoint, destPoint, variant);
  const alreadyDense = fallbackPolyline.length >= REAL_ROAD_MIN_POINTS;

  const originRef = useRef<RoutePoint>(originPoint);
  const destRef = useRef<RoutePoint>(destPoint);
  originRef.current = originPoint;
  destRef.current = destPoint;

  const fallbackLenRef = useRef<number>(fallbackPolyline.length);
  fallbackLenRef.current = fallbackPolyline.length;

  const [snappedState, setSnappedState] = useState<{
    sig: string;
    points: RoutePoint[];
  } | null>(null);

  useEffect(() => {
    if (!enabled || alreadyDense) {
      return;
    }

    const orig = originRef.current;
    const dest = destRef.current;
    const existing = getCachedRoadRoute(orig, dest, variant);
    if (existing && existing.points.length >= 2) {
      setSnappedState((prev) =>
        prev?.sig === routeKey
          ? prev
          : {
              sig: routeKey,
              points: stitchPinEndpoints(orig, dest, existing.points),
            },
      );
      return;
    }

    let alive = true;
    fetchRealRoadRoute(orig, dest, variant).then((res) => {
      if (!alive || res.points.length < 2) return;
      if (res.points.length > fallbackLenRef.current || res.source !== 'CORRIDOR_FALLBACK') {
        const stitched = stitchPinEndpoints(originRef.current, destRef.current, res.points);
        setSnappedState((prev) =>
          prev?.sig === routeKey && prev.points.length === stitched.length
            ? prev
            : { sig: routeKey, points: stitched },
        );
      }
    });

    return () => {
      alive = false;
    };
  }, [enabled, alreadyDense, routeKey, variant]);

  if (alreadyDense) {
    return fallbackPolyline;
  }

  const syncCached = enabled ? getCachedRoadRoute(originPoint, destPoint, variant) : null;
  if (syncCached && syncCached.points.length >= 2) {
    return stitchPinEndpoints(originPoint, destPoint, syncCached.points);
  }
  if (snappedState && snappedState.sig === routeKey && snappedState.points.length >= 2) {
    return snappedState.points;
  }
  return fallbackPolyline;
}

/**
 * Snaps every driver route option (CT01, QL1A, Ho Chi Minh Highway, or local street loops)
 * onto real OpenStreetMap roads without re-triggering on identical route sets.
 */
export function useRealRoadRouteOptions(
  baseRoutes: RouteOption[],
  enabled = true,
): RouteOption[] {
  const routesSig = baseRoutes
    .map((r) => {
      const s = r.polyline[0];
      const e = r.polyline[r.polyline.length - 1];
      return `${r.id}:${r.polyline.length}:${s?.[0].toFixed(3) ?? 0},${s?.[1].toFixed(3) ?? 0}->${e?.[0].toFixed(3) ?? 0},${e?.[1].toFixed(3) ?? 0}`;
    })
    .join('|');

  const baseRoutesRef = useRef(baseRoutes);
  baseRoutesRef.current = baseRoutes;

  const [resolvedState, setResolvedState] = useState<{
    sig: string;
    routes: RouteOption[];
  } | null>(null);

  useEffect(() => {
    const current = baseRoutesRef.current;
    if (!enabled || current.length === 0) return;

    const mode = (import.meta as unknown as { env?: { MODE?: string } }).env?.MODE;
    if (mode === 'test') return;

    let alive = true;
    Promise.all(
      current.map(async (rt) => {
        if (rt.polyline.length >= REAL_ROAD_MIN_POINTS) return rt;
        const start = rt.polyline[0];
        const end = rt.polyline[rt.polyline.length - 1];
        if (!start || !end) return rt;

        const variant = getRouteVariantForRouteOption(rt.id);
        const snapped = await fetchRealRoadRoute(start, end, variant);
        if (snapped.points.length >= 2 && snapped.source !== 'CORRIDOR_FALLBACK') {
          return {
            ...rt,
            polyline: stitchPinEndpoints(start, end, snapped.points),
          };
        }
        return rt;
      }),
    ).then((updated) => {
      if (alive) {
        setResolvedState({ sig: routesSig, routes: updated });
      }
    });

    return () => {
      alive = false;
    };
  }, [routesSig, enabled]);

  if (resolvedState && resolvedState.sig === routesSig) {
    return resolvedState.routes;
  }
  return baseRoutes;
}
