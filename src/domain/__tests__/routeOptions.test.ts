import { describe, expect, it } from 'vitest';
import { PROVINCES_63 } from '../../data/provinces63';
import { buildVietnamCorridorPolyline } from '../../data/vietnamMapGeo';
import { generateAlternativeRoutes } from '../routeOptions';

describe('Driver Self-Selected Alternative Road Routes', () => {
  const haNoi = PROVINCES_63.find((p) => p.code === 'HN')!;
  const daNang = PROVINCES_63.find((p) => p.code === 'DN')!;
  const dongThap = PROVINCES_63.find((p) => p.name.includes('Đồng Tháp'))!;

  it('hugs the Vietnamese S-curve corridor along CT01/QL1A instead of flying straight over Laos/Cambodia', () => {
    const line = buildVietnamCorridorPolyline(
      [haNoi.centerLng, haNoi.centerLat],
      [dongThap.centerLng, dongThap.centerLat],
      'CT01',
    );
    expect(line.length).toBeGreaterThanOrEqual(10);
    // Must curve east through Central/South-Central Vietnam (Hue/Da Nang/Nha Trang > 107.8°E)
    expect(line.some(([lng]) => lng >= 108.0)).toBe(true);
    // Southbound must go through TP.HCM gateway rather than straight line through Cambodia
    expect(line.some(([lng, lat]) => lng >= 106.5 && lat >= 10.6 && lat <= 11.2)).toBe(true);
  });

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
