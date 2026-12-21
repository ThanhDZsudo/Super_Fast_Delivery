import { describe, expect, it } from 'vitest';
import { PROVINCES_63 } from '../../data/provinces63';
import { createInitialSeedState } from '../../data/seed';
import {
  calculatePricingQuote,
  isVehicleAllowed,
  resolveZoneType,
  validatePricingRuleOverlap,
} from '../pricing';

describe('Road Pricing Engine (3 Strategies & P_final)', () => {
  const { pricingRules, surchargeConfigs } = createInitialSeedState();
  const haNoi = PROVINCES_63.find((p) => p.code === 'HN')!;
  const haiPhong = PROVINCES_63.find((p) => p.code === 'HP')!;
  const daNang = PROVINCES_63.find((p) => p.code === 'DN')!;
  const haGiang = PROVINCES_63.find((p) => p.code === 'HG')!;

  it('resolves INTRA_PROVINCE, INTRA_REGION, INTER_REGION, and REMOTE correctly', () => {
    expect(resolveZoneType(haNoi, haNoi)).toBe('INTRA_PROVINCE');
    expect(resolveZoneType(haNoi, haiPhong)).toBe('INTRA_REGION');
    expect(resolveZoneType(haNoi, daNang)).toBe('INTER_REGION');
    expect(resolveZoneType(haNoi, haGiang)).toBe('REMOTE');
  });

  it('blocks MOTORBIKE automatically for BULKY cargo or > 50kg weight', () => {
    const bulkyCheck = isVehicleAllowed('MOTORBIKE', {
      cargoType: 'BULKY',
      actualWeightKg: 10,
      lengthCm: 40,
      widthCm: 30,
      heightCm: 20,
    });
    expect(bulkyCheck.allowed).toBe(false);

    const heavyCheck = isVehicleAllowed('MOTORBIKE', {
      cargoType: 'NORMAL',
      actualWeightKg: 55,
      lengthCm: 40,
      widthCm: 30,
      heightCm: 20,
    });
    expect(heavyCheck.allowed).toBe(false);

    const validVan = isVehicleAllowed('VAN', {
      cargoType: 'BULKY',
      actualWeightKg: 120,
      lengthCm: 100,
      widthCm: 80,
      heightCm: 60,
    });
    expect(validVan.allowed).toBe(true);
  });

  it('computes W_charge = max(actual, D*R*C/4000) and applies speed, fuel, discount, insurance (>3M), and COD', () => {
    const quote = calculatePricingQuote(
      {
        originProvinceId: haNoi.id,
        destProvinceId: daNang.id,
        lengthCm: 40,
        widthCm: 30,
        heightCm: 20,
        actualWeightKg: 5.5,
        cargoType: 'FRAGILE',
        serviceSpeed: 'FAST',
        vehicleType: 'TRUCK_2T',
        pricingModel: 'ZONE_WEIGHT',
        customerTier: 'SHOP',
        declaredValue: 5_000_000,
        codAmount: 1_250_000,
      },
      PROVINCES_63,
      pricingRules,
      surchargeConfigs,
    );

    expect(quote.zoneType).toBe('INTER_REGION');
    expect(quote.volumetricWeightKg).toBe(6);
    expect(quote.chargeableWeightKg).toBe(6);
    expect(quote.speedMultiplier).toBe(1.3);
    expect(quote.insuranceFee).toBeGreaterThan(0);
    expect(quote.codFee).toBeGreaterThan(0);
    expect(quote.discountAmount).toBeGreaterThan(0);
    expect(quote.totalShippingFee).toBeGreaterThan(quote.baseFreightFee);
  });

  it('supports DISTANCE_TIER and TRUCK_CHARTER pricing models', () => {
    const distQuote = calculatePricingQuote(
      {
        originProvinceId: haNoi.id,
        destProvinceId: haiPhong.id,
        lengthCm: 60,
        widthCm: 40,
        heightCm: 40,
        actualWeightKg: 35,
        cargoType: 'NORMAL',
        serviceSpeed: 'STANDARD',
        vehicleType: 'VAN',
        pricingModel: 'DISTANCE_TIER',
        customerTier: 'INDIVIDUAL',
        declaredValue: 0,
        codAmount: 0,
        extraStops: 2,
      },
      PROVINCES_63,
      pricingRules,
      surchargeConfigs,
    );
    expect(distQuote.baseFreightFee).toBeGreaterThan(0);

    const ftlQuote = calculatePricingQuote(
      {
        originProvinceId: haNoi.id,
        destProvinceId: daNang.id,
        lengthCm: 200,
        widthCm: 150,
        heightCm: 150,
        actualWeightKg: 4500,
        cargoType: 'BULKY',
        serviceSpeed: 'STANDARD',
        vehicleType: 'TRUCK_5T',
        pricingModel: 'TRUCK_CHARTER',
        customerTier: 'ENTERPRISE',
        declaredValue: 20_000_000,
        codAmount: 0,
        charterTrips: 1,
      },
      PROVINCES_63,
      pricingRules,
      surchargeConfigs,
    );
    expect(ftlQuote.baseFreightFee).toBeGreaterThan(distQuote.baseFreightFee);
  });

  it('detects overlapping (minUnit, maxUnit) ranges within the same strategy bucket', () => {
    const sampleRule = pricingRules[0];
    const conflict = validatePricingRuleOverlap(
      {
        ...sampleRule,
        id: 'new-conflict',
        code: 'PR-TEST',
        minUnit: sampleRule.minUnit,
        maxUnit: sampleRule.maxUnit + 1,
      },
      pricingRules,
    );
    expect(conflict.valid).toBe(false);

    const validAdj = validatePricingRuleOverlap(
      {
        ...sampleRule,
        id: 'new-ok',
        code: 'PR-OK',
        minUnit: 50000,
        maxUnit: 60000,
      },
      pricingRules,
    );
    expect(validAdj.valid).toBe(true);
  });
});
