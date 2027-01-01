import { describe, expect, it } from 'vitest';
import { PROVINCES_34 } from '../provinces34';
import { INITIAL_HUBS } from '../hubs';
import { createInitialSeedState } from '../seed';

describe('Vietnam 34 Provinces (2026) and Real Hub Seed Data', () => {
  it('includes all 34 Vietnam administrative units (9 cities, 25 provinces) across 3 regions', () => {
    expect(PROVINCES_34).toHaveLength(34);
    const codes = new Set(PROVINCES_34.map((p) => p.code));
    expect(codes.size).toBe(34);
    expect(PROVINCES_34.filter((p) => p.unitType === 'CITY')).toHaveLength(9);
    expect(PROVINCES_34.filter((p) => p.unitType === 'PROVINCE')).toHaveLength(25);
    expect(PROVINCES_34.some((p) => p.region === 'NORTH')).toBe(true);
    expect(PROVINCES_34.some((p) => p.region === 'CENTRAL')).toBe(true);
    expect(PROVINCES_34.some((p) => p.region === 'SOUTH')).toBe(true);
    expect(PROVINCES_34.some((p) => p.isRemote)).toBe(true);
  });

  it('ensures every province has at least 1 real PROVINCIAL_HUB inside Vietnam without synthetic addresses', () => {
    const hubProvinceIds = new Set(
      INITIAL_HUBS.filter((h) => h.hubType === 'PROVINCIAL_HUB').map(
        (h) => h.provinceId,
      ),
    );
    expect(hubProvinceIds.size).toBe(34);
    expect(INITIAL_HUBS.length).toBeGreaterThanOrEqual(150);

    for (const hub of INITIAL_HUBS) {
      expect(hub.lat).toBeGreaterThanOrEqual(8);
      expect(hub.lat).toBeLessThanOrEqual(24);
      expect(hub.lng).toBeGreaterThanOrEqual(102);
      expect(hub.lng).toBeLessThanOrEqual(110);
      expect(hub.address).not.toMatch(/Đường Trung tâm|Khu vực #/i);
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
