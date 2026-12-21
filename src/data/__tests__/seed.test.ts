import { describe, expect, it } from 'vitest';
import { PROVINCES_63 } from '../provinces63';
import { INITIAL_HUBS } from '../hubs';
import { createInitialSeedState } from '../seed';

describe('Vietnam 63 Provinces and Hub Seed Data', () => {
  it('includes all 63 Vietnam provinces across 3 regions with unique codes', () => {
    expect(PROVINCES_63).toHaveLength(63);
    const codes = new Set(PROVINCES_63.map((p) => p.code));
    expect(codes.size).toBe(63);
    expect(PROVINCES_63.some((p) => p.region === 'NORTH')).toBe(true);
    expect(PROVINCES_63.some((p) => p.region === 'CENTRAL')).toBe(true);
    expect(PROVINCES_63.some((p) => p.region === 'SOUTH')).toBe(true);
    expect(PROVINCES_63.some((p) => p.isRemote)).toBe(true);
  });

  it('ensures every province has at least 1 PROVINCIAL_HUB inside Vietnam coordinates', () => {
    const hubProvinceIds = new Set(
      INITIAL_HUBS.filter((h) => h.hubType === 'PROVINCIAL_HUB').map(
        (h) => h.provinceId,
      ),
    );
    expect(hubProvinceIds.size).toBe(63);

    for (const hub of INITIAL_HUBS) {
      expect(hub.lat).toBeGreaterThanOrEqual(8);
      expect(hub.lat).toBeLessThanOrEqual(24);
      expect(hub.lng).toBeGreaterThanOrEqual(102);
      expect(hub.lng).toBeLessThanOrEqual(110);
    }
  });

  it('seeds users across all 4 roles, pending drivers, manifests, orders, and pricing strategies', () => {
    const seed = createInitialSeedState();
    const roles = new Set(seed.users.map((u) => u.role));
    expect(roles).toEqual(
      new Set(['CUSTOMER', 'OPERATIONS_STAFF', 'DRIVER', 'ADMIN']),
    );
    expect(seed.orders.length).toBeGreaterThanOrEqual(8);
    expect(seed.manifests.length).toBeGreaterThanOrEqual(4);
    expect(seed.pricingRules.some((r) => r.pricingModel === 'ZONE_WEIGHT')).toBe(true);
    expect(seed.pricingRules.some((r) => r.pricingModel === 'DISTANCE_TIER')).toBe(true);
    expect(seed.pricingRules.some((r) => r.pricingModel === 'TRUCK_CHARTER')).toBe(true);
  });
});
