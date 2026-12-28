import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  buildRoadRouteCacheKey,
  clearRoadRouteCache,
  fetchRealRoadRoute,
  getRouteVariantForRouteOption,
} from '../roadRoutingService';

describe('Road Routing Service (OSRM / OSM Map Snapping)', () => {
  afterEach(() => {
    clearRoadRouteCache();
    vi.restoreAllMocks();
  });

  it('maps driver route IDs cleanly to highway and urban variants', () => {
    expect(getRouteVariantForRouteOption('route-ct01')).toBe('CT01');
    expect(getRouteVariantForRouteOption('route-ql1a')).toBe('QL1A');
    expect(getRouteVariantForRouteOption('route-hcm')).toBe('HCM');
    expect(getRouteVariantForRouteOption('route-local-1')).toBe('LOCAL_FAST');
    expect(getRouteVariantForRouteOption('route-local-2')).toBe('LOCAL_SHORT');
    expect(getRouteVariantForRouteOption('route-local-3')).toBe('LOCAL_SAFE');
  });

  it('rounds coordinates deterministically for cache deduplication and builds valid fallback corridors', async () => {
    const key = buildRoadRouteCacheKey(
      [105.85424, 21.02854],
      [105.91304, 20.54504],
      'CT01',
    );
    expect(key).toBe('CT01:105.8542,21.0285->105.9130,20.5450');

    const res = await fetchRealRoadRoute(
      [105.8542, 21.0285],
      [108.2022, 16.0544],
      'CT01',
    );
    expect(res.points.length).toBeGreaterThanOrEqual(4);
    expect(res.distanceKm).toBeGreaterThan(500);
    expect(res.etaMinutes).toBeGreaterThan(100);
    for (const [lng] of res.points) {
      expect(lng).toBeGreaterThanOrEqual(102.0);
      expect(lng).toBeLessThanOrEqual(109.6);
    }
  });
});
