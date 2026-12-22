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
    expect(INITIAL_HUBS.length).toBeGreaterThanOrEqual(900);

    for (const hub of INITIAL_HUBS) {
      expect(hub.lat).toBeGreaterThanOrEqual(8);
      expect(hub.lat).toBeLessThanOrEqual(24);
      expect(hub.lng).toBeGreaterThanOrEqual(102);
      expect(hub.lng).toBeLessThanOrEqual(110);
    }
  });

  it('seeds exact SRS counts: 1 Super Admin, 3 Sub-Admins, 18 Customers (90 orders), 18 Staff, 18 Drivers', () => {
    const seed = createInitialSeedState();

    const admins = seed.users.filter((u) => u.role === 'ADMIN');
    expect(admins).toHaveLength(4);
    expect(admins.filter((a) => a.isSuperAdmin)).toHaveLength(1);
    expect(admins.filter((a) => !a.isSuperAdmin)).toHaveLength(3);

    const customers = seed.users.filter((u) => u.role === 'CUSTOMER');
    expect(customers).toHaveLength(18);
    expect(seed.orders).toHaveLength(90);
    for (const cust of customers) {
      expect(seed.orders.filter((o) => o.customerId === cust.id)).toHaveLength(5);
    }

    const staff = seed.users.filter((u) => u.role === 'OPERATIONS_STAFF');
    expect(staff).toHaveLength(18);
    expect(staff.some((s) => s.accountStatus === 'PENDING_APPROVAL')).toBe(true);
    expect(staff.some((s) => s.accountStatus === 'LOCKED')).toBe(true);

    const drivers = seed.users.filter((u) => u.role === 'DRIVER');
    expect(drivers).toHaveLength(18);
    expect(seed.driverProfiles).toHaveLength(18);
    const vehicleTypes = new Set(seed.driverProfiles.map((d) => d.vehicleType));
    expect(vehicleTypes).toEqual(
      new Set(['MOTORBIKE', 'VAN', 'TRUCK_2T', 'TRUCK_5T', 'TRUCK_CONTAINER']),
    );

    // Every password hash is one-way hashed or backend-managed (no plaintext 'demo123')
    expect(seed.users.every((u) => u.passwordHash !== 'demo123')).toBe(true);
    expect(
      seed.orders.filter(
        (o) => o.status === 'DELIVERED' && o.codAmount > 0 && o.codSettlementId === null,
      ).length,
    ).toBeGreaterThanOrEqual(5);
  });
});
