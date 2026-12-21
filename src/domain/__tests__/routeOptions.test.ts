import { describe, expect, it } from 'vitest';
import { PROVINCES_63 } from '../../data/provinces63';
import { generateAlternativeRoutes } from '../routeOptions';

describe('Driver Self-Selected Alternative Road Routes', () => {
  const haNoi = PROVINCES_63.find((p) => p.code === 'HN')!;
  const daNang = PROVINCES_63.find((p) => p.code === 'DN')!;

  it('generates 3 distinct alternative inter-province road routes with polylines & ETAs', () => {
    const routes = generateAlternativeRoutes(haNoi, daNang, false);
    expect(routes).toHaveLength(3);
    expect(routes[0].name).toContain('Cao tốc Bắc – Nam');
    expect(routes[1].name).toContain('Quốc lộ 1A');
    expect(routes[2].name).toContain('Đường Hồ Chí Minh');
    for (const r of routes) {
      expect(r.distanceKm).toBeGreaterThan(100);
      expect(r.etaMinutes).toBeGreaterThan(60);
      expect(r.polyline.length).toBeGreaterThanOrEqual(3);
    }
  });

  it('generates 3 distinct intra-province last-mile routes when origin equals destination', () => {
    const routes = generateAlternativeRoutes(haNoi, haNoi, true);
    expect(routes).toHaveLength(3);
    expect(routes[0].distanceKm).toBeLessThan(60);
  });
});
