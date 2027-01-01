import { describe, expect, it } from 'vitest';
import { PROVINCES_34 } from '../../data/provinces34';
import { createInitialSeedState } from '../../data/seed';
import {
  calculatePricingQuote,
  GHN_PARCEL_TARIFF,
  isSpeedAllowedForVehicle,
  isVehicleAllowed,
  LUU_LE_LONG_CORRIDOR_TARIFF,
  LUU_LE_SHORT_DISTANCE_TARIFF,
  MOTORBIKE_MAX_DISTANCE_KM,
  resolveZoneType,
  validatePricingRuleOverlap,
} from '../pricing';

describe('Road Pricing Engine (3 Strategies & P_final)', () => {
  const { pricingRules, surchargeConfigs } = createInitialSeedState();
  const haNoi = PROVINCES_34.find((p) => p.code === 'HN')!;
  const haiPhong = PROVINCES_34.find((p) => p.code === 'HP')!;
  const daNang = PROVINCES_34.find((p) => p.code === 'DN')!;
  const caoBang = PROVINCES_34.find((p) => p.code === 'CB')!;

  it('resolves INTRA_PROVINCE, INTRA_REGION, INTER_REGION, and REMOTE correctly', () => {
    expect(resolveZoneType(haNoi, haNoi)).toBe('INTRA_PROVINCE');
    expect(resolveZoneType(haNoi, haiPhong)).toBe('INTRA_REGION');
    expect(resolveZoneType(haNoi, daNang)).toBe('INTER_REGION');
    expect(resolveZoneType(haNoi, caoBang)).toBe('REMOTE');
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

  it('computes W_charge = max(actual, D*R*C/5000) and applies speed, fuel, discount, insurance (>1M), and COD', () => {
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
        declaredValue: 2_000_000,
        codAmount: 1_250_000,
      },
      PROVINCES_34,
      pricingRules,
      surchargeConfigs,
    );

    expect(quote.zoneType).toBe('INTER_REGION');
    expect(quote.volumetricDivisor).toBe(5000);
    expect(quote.volumetricWeightKg).toBe(4.8);
    expect(quote.chargeableWeightKg).toBe(5.5);
    expect(quote.parcelTier).toBe('LIGHT');
    expect(quote.speedMultiplier).toBe(1.3);
    expect(quote.insuranceFee).toBe(15_000);
    expect(quote.codFee).toBe(12_500);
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
      PROVINCES_34,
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
      PROVINCES_34,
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

  it('enforces MOTORBIKE <= 20 km intra-province radius and 3-speed-only policy (STANDARD, FAST, EXPRESS; blocks ECONOMY)', () => {
    expect(MOTORBIKE_MAX_DISTANCE_KM).toBe(20);

    // Inter-province MUST be blocked for MOTORBIKE
    expect(
      isVehicleAllowed('MOTORBIKE', {
        cargoType: 'NORMAL',
        actualWeightKg: 5,
        lengthCm: 30,
        widthCm: 20,
        heightCm: 15,
        originProvinceId: haNoi.id,
        destProvinceId: haiPhong.id,
        distanceKm: 108,
        serviceSpeed: 'FAST',
      }).allowed,
    ).toBe(false);

    // Intra-province > 20 km MUST be blocked for MOTORBIKE
    expect(
      isVehicleAllowed('MOTORBIKE', {
        cargoType: 'NORMAL',
        actualWeightKg: 5,
        lengthCm: 30,
        widthCm: 20,
        heightCm: 15,
        originProvinceId: haNoi.id,
        destProvinceId: haNoi.id,
        distanceKm: 25,
        serviceSpeed: 'FAST',
      }).allowed,
    ).toBe(false);

    // Intra-province <= 20 km with ECONOMY MUST be blocked for MOTORBIKE
    expect(isSpeedAllowedForVehicle('MOTORBIKE', 'ECONOMY').allowed).toBe(false);
    expect(isSpeedAllowedForVehicle('MOTORBIKE', 'STANDARD').allowed).toBe(true);
    expect(isSpeedAllowedForVehicle('MOTORBIKE', 'FAST').allowed).toBe(true);
    expect(isSpeedAllowedForVehicle('MOTORBIKE', 'EXPRESS').allowed).toBe(true);
    expect(
      isVehicleAllowed('MOTORBIKE', {
        cargoType: 'NORMAL',
        actualWeightKg: 5,
        lengthCm: 30,
        widthCm: 20,
        heightCm: 15,
        originProvinceId: haNoi.id,
        destProvinceId: haNoi.id,
        distanceKm: 12,
        serviceSpeed: 'ECONOMY',
      }).allowed,
    ).toBe(false);

    // Intra-province <= 20 km with STANDARD/FAST/EXPRESS MUST be allowed
    for (const sp of ['STANDARD', 'FAST', 'EXPRESS'] as const) {
      expect(
        isVehicleAllowed('MOTORBIKE', {
          cargoType: 'NORMAL',
          actualWeightKg: 5,
          lengthCm: 30,
          widthCm: 20,
          heightCm: 15,
          originProvinceId: haNoi.id,
          destProvinceId: haNoi.id,
          distanceKm: 18,
          serviceSpeed: sp,
        }).allowed,
      ).toBe(true);
    }
  });

  it('applies Vận Tải Lưu Lê fixed inter-provincial truck charter & short-distance tariff schedule', () => {
    const hcm = PROVINCES_34.find((p) => p.code === 'HCM')!;
    expect(LUU_LE_SHORT_DISTANCE_TARIFF.length).toBeGreaterThanOrEqual(4);
    expect(LUU_LE_LONG_CORRIDOR_TARIFF.northToSouth.length).toBeGreaterThanOrEqual(4);
    expect(LUU_LE_LONG_CORRIDOR_TARIFF.southToNorth.length).toBeGreaterThanOrEqual(4);

    // North -> South fixed full-truck charter (5T = 14,000,000 VND base)
    const ns5t = calculatePricingQuote(
      {
        originProvinceId: haNoi.id,
        destProvinceId: hcm.id,
        lengthCm: 200,
        widthCm: 150,
        heightCm: 150,
        actualWeightKg: 4000,
        cargoType: 'NORMAL',
        serviceSpeed: 'STANDARD',
        vehicleType: 'TRUCK_5T',
        pricingModel: 'TRUCK_CHARTER',
        customerTier: 'INDIVIDUAL',
        declaredValue: 0,
        codAmount: 0,
      },
      PROVINCES_34,
      pricingRules,
      surchargeConfigs,
    );
    expect(ns5t.baseFreightFee).toBe(14_000_000);

    // South -> North fixed full-truck charter (5T = 16,000,000 VND base)
    const sn5t = calculatePricingQuote(
      {
        originProvinceId: hcm.id,
        destProvinceId: haNoi.id,
        lengthCm: 200,
        widthCm: 150,
        heightCm: 150,
        actualWeightKg: 4000,
        cargoType: 'NORMAL',
        serviceSpeed: 'STANDARD',
        vehicleType: 'TRUCK_5T',
        pricingModel: 'TRUCK_CHARTER',
        customerTier: 'INDIVIDUAL',
        declaredValue: 0,
        codAmount: 0,
      },
      PROVINCES_34,
      pricingRules,
      surchargeConfigs,
    );
    expect(sn5t.baseFreightFee).toBe(16_000_000);

    // North -> South Container (30M) vs South -> North Container (36M)
    const nsCont = calculatePricingQuote(
      {
        originProvinceId: haNoi.id,
        destProvinceId: hcm.id,
        lengthCm: 300,
        widthCm: 200,
        heightCm: 200,
        actualWeightKg: 18000,
        cargoType: 'NORMAL',
        serviceSpeed: 'STANDARD',
        vehicleType: 'TRUCK_CONTAINER',
        pricingModel: 'TRUCK_CHARTER',
        customerTier: 'INDIVIDUAL',
        declaredValue: 0,
        codAmount: 0,
      },
      PROVINCES_34,
      pricingRules,
      surchargeConfigs,
    );
    expect(nsCont.baseFreightFee).toBe(30_000_000);

    const snCont = calculatePricingQuote(
      {
        originProvinceId: hcm.id,
        destProvinceId: haNoi.id,
        lengthCm: 300,
        widthCm: 200,
        heightCm: 200,
        actualWeightKg: 18000,
        cargoType: 'NORMAL',
        serviceSpeed: 'STANDARD',
        vehicleType: 'TRUCK_CONTAINER',
        pricingModel: 'TRUCK_CHARTER',
        customerTier: 'INDIVIDUAL',
        declaredValue: 0,
        codAmount: 0,
      },
      PROVINCES_34,
      pricingRules,
      surchargeConfigs,
    );
    expect(snCont.baseFreightFee).toBe(36_000_000);

    // North -> Central (60% of North->South): 5T = 8,400,000 VND base
    const nc5t = calculatePricingQuote(
      {
        originProvinceId: haNoi.id,
        destProvinceId: daNang.id,
        lengthCm: 200,
        widthCm: 150,
        heightCm: 150,
        actualWeightKg: 2500,
        cargoType: 'NORMAL',
        serviceSpeed: 'STANDARD',
        vehicleType: 'TRUCK_5T',
        pricingModel: 'TRUCK_CHARTER',
        customerTier: 'ENTERPRISE',
        declaredValue: 0,
        codAmount: 0,
      },
      PROVINCES_34,
      pricingRules,
      surchargeConfigs,
    );
    expect(nc5t.baseFreightFee).toBe(8_400_000);
    expect(nc5t.totalShippingFee).toBe(7_497_000);
  });

  it('blocks MOTORBIKE when TRUCK_CHARTER fixed truck pricing model is selected', () => {
    const check = isVehicleAllowed('MOTORBIKE', {
      cargoType: 'NORMAL',
      actualWeightKg: 5,
      lengthCm: 25,
      widthCm: 20,
      heightCm: 15,
      originProvinceId: haNoi.id,
      destProvinceId: haNoi.id,
      distanceKm: 10,
      serviceSpeed: 'FAST',
      pricingModel: 'TRUCK_CHARTER',
    });
    expect(check.allowed).toBe(false);

    const quote = calculatePricingQuote(
      {
        originProvinceId: haNoi.id,
        destProvinceId: haNoi.id,
        lengthCm: 25,
        widthCm: 20,
        heightCm: 15,
        actualWeightKg: 5,
        cargoType: 'NORMAL',
        serviceSpeed: 'FAST',
        vehicleType: 'MOTORBIKE',
        pricingModel: 'TRUCK_CHARTER',
        customerTier: 'INDIVIDUAL',
        declaredValue: 0,
        codAmount: 0,
      },
      PROVINCES_34,
      pricingRules,
      surchargeConfigs,
    );
    expect(quote.vehicleCheck.allowed).toBe(false);
  });

  it('applies GHN Light (<20kg from 15.500đ) and Heavy (>=20kg: 4.000đ/kg first 20kg + 3.500đ/kg from 21st kg) parcel tariff & 1M insurance rule', () => {
    expect(GHN_PARCEL_TARIFF.volumetricDivisor).toBe(5000);

    // 1. Hàng nhẹ nội tỉnh Xe máy 1.5 kg -> 15.500 đ nền
    const lightIntra = calculatePricingQuote(
      {
        originProvinceId: haNoi.id,
        destProvinceId: haNoi.id,
        lengthCm: 30,
        widthCm: 20,
        heightCm: 15,
        actualWeightKg: 1.5,
        cargoType: 'NORMAL',
        serviceSpeed: 'STANDARD',
        vehicleType: 'MOTORBIKE',
        pricingModel: 'ZONE_WEIGHT',
        customerTier: 'INDIVIDUAL',
        declaredValue: 1_000_000,
        codAmount: 0,
        deliveryDistanceKm: 8,
      },
      PROVINCES_34,
      pricingRules,
      surchargeConfigs,
    );
    expect(lightIntra.parcelTier).toBe('LIGHT');
    expect(lightIntra.baseFreightFee).toBe(15_500);
    expect(lightIntra.insuranceFee).toBe(0);
    expect(lightIntra.totalShippingFee).toBe(16_275);

    // 2. Hàng nặng đúng mốc 20 kg (20 * 4.000 = 80.000 đ)
    const heavy20 = calculatePricingQuote(
      {
        originProvinceId: haNoi.id,
        destProvinceId: daNang.id,
        lengthCm: 30,
        widthCm: 20,
        heightCm: 20,
        actualWeightKg: 20,
        cargoType: 'NORMAL',
        serviceSpeed: 'STANDARD',
        vehicleType: 'TRUCK_2T',
        pricingModel: 'ZONE_WEIGHT',
        customerTier: 'INDIVIDUAL',
        declaredValue: 0,
        codAmount: 0,
      },
      PROVINCES_34,
      pricingRules,
      surchargeConfigs,
    );
    expect(heavy20.parcelTier).toBe('HEAVY');
    expect(heavy20.baseFreightFee).toBe(80_000);
    expect(heavy20.totalShippingFee).toBe(84_000);

    // 3. Hàng nặng 25 kg: 80.000 + 5 * 3.500 = 97.500 đ (+ 5% fuel = 102.375 đ)
    const heavy25 = calculatePricingQuote(
      {
        originProvinceId: haNoi.id,
        destProvinceId: daNang.id,
        lengthCm: 40,
        widthCm: 30,
        heightCm: 30,
        actualWeightKg: 25,
        cargoType: 'NORMAL',
        serviceSpeed: 'STANDARD',
        vehicleType: 'TRUCK_2T',
        pricingModel: 'ZONE_WEIGHT',
        customerTier: 'INDIVIDUAL',
        declaredValue: 0,
        codAmount: 0,
      },
      PROVINCES_34,
      pricingRules,
      surchargeConfigs,
    );
    expect(heavy25.parcelTier).toBe('HEAVY');
    expect(heavy25.baseFreightFee).toBe(97_500);
    expect(heavy25.totalShippingFee).toBe(102_375);

    // 4. Thực tế 5 kg nhưng thùng 60x50x40 (/5000 = 24 kg) -> tự động xếp Hàng nặng 24 kg
    const bulkyLightBox = calculatePricingQuote(
      {
        originProvinceId: haNoi.id,
        destProvinceId: daNang.id,
        lengthCm: 60,
        widthCm: 50,
        heightCm: 40,
        actualWeightKg: 5,
        cargoType: 'NORMAL',
        serviceSpeed: 'STANDARD',
        vehicleType: 'TRUCK_2T',
        pricingModel: 'ZONE_WEIGHT',
        customerTier: 'INDIVIDUAL',
        declaredValue: 2_000_000,
        codAmount: 0,
      },
      PROVINCES_34,
      pricingRules,
      surchargeConfigs,
    );
    expect(bulkyLightBox.volumetricWeightKg).toBe(24);
    expect(bulkyLightBox.chargeableWeightKg).toBe(24);
    expect(bulkyLightBox.parcelTier).toBe('HEAVY');
    expect(bulkyLightBox.baseFreightFee).toBe(94_000);
    expect(bulkyLightBox.insuranceFee).toBe(15_000);
    expect(bulkyLightBox.totalShippingFee).toBe(113_700);
  });
});
