import { describe, expect, it } from 'vitest';
import { createInitialSeedState } from '../../data/seed';
import { scoreAndCheckDriverForLegs } from '../dispatch';

describe('Road Driver Dispatch Eligibility & Payload Guard', () => {
  const seed = createInitialSeedState();

  it('blocks MOTORBIKE when assigned legs exceed 50 kg capacity (68.5 / 50 kg)', () => {
    const motorbikeDriver = seed.driverProfiles.find((d) => d.vehicleType === 'MOTORBIKE')!;
    const heavyOrder = { ...seed.orders[0], actualWeightKg: 68.5, chargeableWeightKg: 68.5, lengthCm: 50, widthCm: 40, heightCm: 40 };
    const heavyLeg = { ...seed.shipmentLegs.find((l) => l.status === 'PENDING')!, orderId: heavyOrder.id };

    const check = scoreAndCheckDriverForLegs(
      motorbikeDriver,
      [heavyLeg],
      [heavyOrder],
      [],
    );
    expect(check.eligible).toBe(false);
    expect(check.reason).toContain('Vượt tải');
  });

  it('marks Van / Truck drivers eligible when weight, volume, and availability satisfy leg specs', () => {
    const vanDriver = seed.driverProfiles.find((d) => d.vehicleType === 'VAN')!;
    const pendingLegs = seed.shipmentLegs.filter((l) => l.status === 'PENDING').slice(0, 2);

    const check = scoreAndCheckDriverForLegs(
      vanDriver,
      pendingLegs,
      seed.orders,
      seed.shipmentLegs,
    );
    expect(check.eligible).toBe(true);
    expect(check.projectedWeightKg).toBeGreaterThan(0);
    expect(check.projectedWeightKg).toBeLessThanOrEqual(vanDriver.maxWeightKg);
  });

  it('rejects drivers with isAvailable = false', () => {
    const lockedDriver = { ...seed.driverProfiles[0], isAvailable: false };
    const pendingLeg = seed.shipmentLegs.find((l) => l.status === 'PENDING')!;
    const check = scoreAndCheckDriverForLegs(
      lockedDriver,
      [pendingLeg],
      seed.orders,
      seed.shipmentLegs,
    );
    expect(check.eligible).toBe(false);
  });
});
