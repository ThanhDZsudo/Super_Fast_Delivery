import type {
  CargoType,
  CustomerTier,
  PricingRule,
  Province,
  QuoteBreakdown,
  QuoteInput,
  RoadVehicleType,
  ServiceSpeed,
  SurchargeConfig,
  ZoneType,
} from '../types/domain';
import { haversineKm } from '../utils/format';

export const VEHICLE_LABELS: Record<RoadVehicleType, string> = {
  MOTORBIKE: 'Xe máy',
  VAN: 'Xe van',
  TRUCK_2T: 'Xe tải 2T',
  TRUCK_5T: 'Xe tải 5–10T',
  TRUCK_CONTAINER: 'Container',
};

export const SPEED_LABELS: Record<ServiceSpeed, string> = {
  EXPRESS: 'Hỏa tốc (Express)',
  FAST: 'Nhanh (Fast)',
  STANDARD: 'Chuẩn (Standard)',
  ECONOMY: 'Tiết kiệm (Economy)',
};

export const CARGO_LABELS: Record<CargoType, string> = {
  NORMAL: 'Hàng thường / Tài liệu',
  FRAGILE: 'Hàng dễ vỡ (FRAGILE)',
  HIGH_VALUE: 'Hàng giá trị cao (HIGH_VALUE)',
  COLD_CHAIN: 'Hàng chuỗi lạnh (COLD_CHAIN)',
  BULKY: 'Hàng cồng kềnh / quá khổ (BULKY)',
  SPECIAL: 'Chất lỏng / Đặc thù (SPECIAL)',
};

export const ZONE_LABELS: Record<ZoneType, string> = {
  INTRA_PROVINCE: 'Nội tỉnh',
  INTRA_REGION: 'Nội miền',
  INTER_REGION: 'Liên miền',
  REMOTE: 'Vùng xa / Hải đảo',
};

export function resolveZoneType(origin: Province, dest: Province): ZoneType {
  if (origin.id === dest.id) return 'INTRA_PROVINCE';
  if (origin.isRemote || dest.isRemote) return 'REMOTE';
  if (origin.region === dest.region) return 'INTRA_REGION';
  return 'INTER_REGION';
}

export function computeStandardDistanceKm(
  origin: Province,
  dest: Province,
): number {
  if (origin.id === dest.id) return 18;
  // Road winding multiplier ~1.28 over straight-line Haversine mirrors Google Routes corridor distances
  const straight = haversineKm(
    origin.centerLat,
    origin.centerLng,
    dest.centerLat,
    dest.centerLng,
  );
  return Math.max(25, Math.round(straight * 1.28));
}

export function isVehicleAllowed(
  vehicle: RoadVehicleType,
  spec: {
    cargoType: CargoType;
    actualWeightKg: number;
    lengthCm: number;
    widthCm: number;
    heightCm: number;
  },
): { allowed: boolean; reason?: string } {
  const maxDim = Math.max(spec.lengthCm, spec.widthCm, spec.heightCm);
  const volumetric = (spec.lengthCm * spec.widthCm * spec.heightCm) / 4000;
  const effWeight = Math.max(spec.actualWeightKg, volumetric);

  if (vehicle === 'MOTORBIKE') {
    if (spec.cargoType === 'BULKY') {
      return { allowed: false, reason: 'Chặn xe máy với hàng cồng kềnh' };
    }
    if (spec.cargoType === 'COLD_CHAIN') {
      return { allowed: false, reason: 'Chuỗi lạnh yêu cầu xe van/tải lạnh' };
    }
    if (effWeight > 50 || maxDim > 80) {
      return { allowed: false, reason: 'Vượt tải/kích thước xe máy (>50kg)' };
    }
  }

  if (vehicle === 'VAN' && effWeight > 800) {
    return { allowed: false, reason: 'Vượt tải trọng xe van (>800kg)' };
  }
  if (vehicle === 'TRUCK_2T' && effWeight > 2000) {
    return { allowed: false, reason: 'Vượt tải trọng xe tải 2T (>2.000kg)' };
  }
  if (vehicle === 'TRUCK_5T' && effWeight > 10000) {
    return { allowed: false, reason: 'Vượt tải trọng xe tải 5–10T (>10.000kg)' };
  }

  return { allowed: true };
}

function getSurchargeValue(
  configs: SurchargeConfig[],
  key: string,
  fallback: number,
): number {
  return configs.find((c) => c.key === key)?.value ?? fallback;
}

function getEtaLabel(zone: ZoneType, speed: ServiceSpeed): string {
  const table: Record<ZoneType, Record<ServiceSpeed, string>> = {
    INTRA_PROVINCE: {
      EXPRESS: '2–4 giờ',
      FAST: '4–8 giờ',
      STANDARD: '1 ngày',
      ECONOMY: '1–2 ngày',
    },
    INTRA_REGION: {
      EXPRESS: '12–18 giờ',
      FAST: '18–24 giờ',
      STANDARD: '1–2 ngày',
      ECONOMY: '2–3 ngày',
    },
    INTER_REGION: {
      EXPRESS: '18–28 giờ',
      FAST: '24–36 giờ',
      STANDARD: '2–3 ngày',
      ECONOMY: '3–5 ngày',
    },
    REMOTE: {
      EXPRESS: '36–48 giờ',
      FAST: '2–3 ngày',
      STANDARD: '3–4 ngày',
      ECONOMY: '4–6 ngày',
    },
  };
  return table[zone][speed];
}

export function calculatePricingQuote(
  input: QuoteInput,
  provinces: Province[],
  rules: PricingRule[],
  surcharges: SurchargeConfig[],
): QuoteBreakdown {
  const origin =
    provinces.find((p) => p.id === input.originProvinceId) ?? provinces[0];
  const dest =
    provinces.find((p) => p.id === input.destProvinceId) ?? provinces[0];

  const zoneType = resolveZoneType(origin, dest);
  const standardDistanceKm = computeStandardDistanceKm(origin, dest);

  const safeL = Math.max(1, Number(input.lengthCm) || 1);
  const safeW = Math.max(1, Number(input.widthCm) || 1);
  const safeH = Math.max(1, Number(input.heightCm) || 1);
  const safeActual = Math.max(0.1, Number(input.actualWeightKg) || 0.1);

  const matchingRule =
    rules.find(
      (r) =>
        r.active &&
        r.pricingModel === input.pricingModel &&
        r.zoneType === zoneType &&
        r.vehicleType === input.vehicleType,
    ) ??
    rules.find(
      (r) =>
        r.active &&
        r.pricingModel === input.pricingModel &&
        r.zoneType === zoneType,
    ) ??
    rules.find((r) => r.active && r.pricingModel === input.pricingModel) ??
    rules[0];

  const divisor = matchingRule?.volumetricDivisor || 4000;
  const volumetricWeightKg = Number(
    ((safeL * safeW * safeH) / divisor).toFixed(2),
  );
  const chargeableWeightKg = Number(
    Math.max(safeActual, volumetricWeightKg).toFixed(2),
  );

  let baseFreightFee = 0;
  if (input.pricingModel === 'ZONE_WEIGHT') {
    const firstLimit = matchingRule?.maxUnit ?? 2;
    const stepUnit = Math.max(0.1, matchingRule?.stepUnit ?? 1);
    const stepPrice = matchingRule?.stepPrice ?? 5000;
    const basePrice = matchingRule?.basePrice ?? 35000;
    const extraUnits = Math.ceil(
      Math.max(0, chargeableWeightKg - firstLimit) / stepUnit,
    );
    baseFreightFee = basePrice + extraUnits * stepPrice;
  } else if (input.pricingModel === 'DISTANCE_TIER') {
    const openFee = matchingRule?.basePrice ?? 85000;
    const perKm = matchingRule?.stepPrice ?? 12000;
    const extraStops = Math.max(0, input.extraStops ?? 0);
    const stopFee = matchingRule?.stopFee ?? 35000;
    const tollFee =
      zoneType === 'INTRA_PROVINCE' ? 0 : (matchingRule?.tollFee ?? 120000);
    baseFreightFee =
      openFee + standardDistanceKm * perKm + extraStops * stopFee + tollFee;
  } else {
    // TRUCK_CHARTER - FTL
    const trips = Math.max(1, input.charterTrips ?? 1);
    const openTruckFee = matchingRule?.basePrice ?? 550000;
    const perKm = matchingRule?.stepPrice ?? 16500;
    const twoEndHandling = matchingRule?.twoEndHandlingFee ?? 350000;
    baseFreightFee =
      trips * (openTruckFee + standardDistanceKm * perKm) + twoEndHandling;
  }

  const speedKey = `SPEED_${input.serviceSpeed}`;
  const fallbackSpeedMap: Record<ServiceSpeed, number> = {
    EXPRESS: 1.8,
    FAST: 1.3,
    STANDARD: 1.0,
    ECONOMY: 0.8,
  };
  const speedMultiplier = getSurchargeValue(
    surcharges,
    speedKey,
    fallbackSpeedMap[input.serviceSpeed],
  );
  const speedAdjusted = Math.round(baseFreightFee * speedMultiplier);
  const speedSurcharge = speedAdjusted - baseFreightFee;

  const cargoKey = `CARGO_${input.cargoType}`;
  const cargoFallback: Record<CargoType, number> = {
    NORMAL: 0,
    FRAGILE: 20000,
    HIGH_VALUE: 35000,
    COLD_CHAIN: 65000,
    BULKY: 80000,
    SPECIAL: 50000,
  };
  const cargoSurcharge = getSurchargeValue(
    surcharges,
    cargoKey,
    cargoFallback[input.cargoType],
  );

  const fuelPct = getSurchargeValue(surcharges, 'FUEL_PCT', 5);
  const fuelSurcharge = Math.round((baseFreightFee * fuelPct) / 100);

  const tierKey = `DISCOUNT_${input.customerTier}`;
  const tierFallback: Record<CustomerTier, number> = {
    INDIVIDUAL: 0,
    SHOP: 8,
    ENTERPRISE: 15,
  };
  const discountRate = getSurchargeValue(
    surcharges,
    tierKey,
    tierFallback[input.customerTier],
  );

  const subtotalBeforeDiscount =
    speedAdjusted + cargoSurcharge + fuelSurcharge;
  const discountAmount = Math.round(
    (subtotalBeforeDiscount * discountRate) / 100,
  );

  const declared = Math.max(0, Number(input.declaredValue) || 0);
  const insPct = getSurchargeValue(surcharges, 'INSURANCE_PCT', 0.5);
  const insuranceFee =
    declared > 3_000_000 || input.cargoType === 'HIGH_VALUE'
      ? Math.max(15000, Math.round((declared * insPct) / 100))
      : 0;

  const cod = Math.max(0, Number(input.codAmount) || 0);
  const codPct = getSurchargeValue(surcharges, 'COD_PCT', 1.0);
  const codFee =
    cod > 0 ? Math.max(10000, Math.round((cod * codPct) / 100)) : 0;

  const totalShippingFee = Math.max(
    12000,
    subtotalBeforeDiscount - discountAmount + insuranceFee + codFee,
  );

  const vehicleCheck = isVehicleAllowed(input.vehicleType, {
    cargoType: input.cargoType,
    actualWeightKg: safeActual,
    lengthCm: safeL,
    widthCm: safeW,
    heightCm: safeH,
  });

  return {
    zoneType,
    standardDistanceKm,
    chargeableWeightKg,
    volumetricWeightKg,
    baseFreightFee,
    speedMultiplier,
    speedSurcharge,
    cargoSurcharge,
    fuelSurcharge,
    discountRate,
    discountAmount,
    insuranceFee,
    codFee,
    totalShippingFee,
    etaLabel: getEtaLabel(zoneType, input.serviceSpeed),
    vehicleCheck,
  };
}

export function validatePricingRuleOverlap(
  candidate: PricingRule,
  existing: PricingRule[],
): { valid: boolean; conflictRuleId?: string; message?: string } {
  if (candidate.minUnit < 0 || candidate.maxUnit <= candidate.minUnit) {
    return {
      valid: false,
      message: 'Khoảng min_unit phải >= 0 và nhỏ hơn max_unit.',
    };
  }
  const conflict = existing.find(
    (r) =>
      r.id !== candidate.id &&
      r.active &&
      r.pricingModel === candidate.pricingModel &&
      r.zoneType === candidate.zoneType &&
      r.vehicleType === candidate.vehicleType &&
      !(candidate.maxUnit <= r.minUnit || candidate.minUnit >= r.maxUnit),
  );
  if (conflict) {
    return {
      valid: false,
      conflictRuleId: conflict.id,
      message: `Xung đột khoảng (${candidate.minUnit}–${candidate.maxUnit}) với quy tắc ${conflict.code} (${conflict.minUnit}–${conflict.maxUnit}).`,
    };
  }
  return { valid: true };
}
