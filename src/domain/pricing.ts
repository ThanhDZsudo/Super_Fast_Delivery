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

export const MOTORBIKE_MAX_DISTANCE_KM = 20;

export const MOTORBIKE_ALLOWED_SPEEDS: readonly ServiceSpeed[] = [
  'STANDARD',
  'FAST',
  'EXPRESS',
] as const;

export const LUU_LE_SOURCE_URL =
  'https://vantailuule.vn/blogs/gia-cuoc-xe-tai-cho-hang';

export const GHN_SOURCE_URL =
  'https://ghn.vn/blogs/thong-tin-giao-hang/gia-dich-vu-van-chuyen-hang-nhe-hang-nang';

export const GHN_INSURANCE_FREE_THRESHOLD_VND = 1_000_000;

export const GHN_PARCEL_TARIFF = {
  volumetricDivisor: 5000,
  maxParcelWeightKg: 50,
  maxSingleDimensionCm: 200,
  lightThresholdKg: 20,
  lightTiers: [
    {
      code: 'PR-01 / PR-02',
      zoneLabel: 'Nội tỉnh (Xe máy ≤ 20 km / Xe van)',
      basePrice: 15_500,
    },
    {
      code: 'PR-03',
      zoneLabel: 'Nội miền (cùng Bắc / Trung / Nam)',
      basePrice: 22_000,
    },
    {
      code: 'PR-09',
      zoneLabel: 'Liên miền (Xe van)',
      basePrice: 26_000,
    },
    {
      code: 'PR-04',
      zoneLabel: 'Liên miền (Xe tải 2T)',
      basePrice: 29_000,
    },
    {
      code: 'PR-05',
      zoneLabel: 'Liên miền (Xe tải 5T)',
      basePrice: 35_000,
    },
    {
      code: 'PR-08',
      zoneLabel: 'Vùng xa / Hải đảo',
      basePrice: 39_000,
    },
  ],
  heavyFirst20KgPerKg: 4_000,
  heavyFirst20KgTotal: 80_000,
  heavyStepPerKg: 3_500,
  heavyRemoteFirst20KgTotal: 95_000,
  heavyRemoteStepPerKg: 4_000,
  insuranceFreeLimitVnd: 1_000_000,
} as const;

export interface LuuLeShortDistanceRow {
  vehicleType: Exclude<RoadVehicleType, 'MOTORBIKE'>;
  vehicleLabel: string;
  capacityLabel: string;
  openFee: number;
  under10Km: number;
  km11To25: number;
  km26To50: number;
  km51To100: number;
  km101To150: number;
  km151To200: number;
  km201To300: number;
}

export interface LuuLeLongCorridorRow {
  vehicleType: Exclude<RoadVehicleType, 'MOTORBIKE'>;
  vehicleLabel: string;
  weightRange: string;
  charterPrice: number;
  consolidatedPerKg: number;
  consolidatedPerCbm: number;
}

/**
 * Bảng giá tham khảo cự ly ngắn (≤ 300 km) tham chiếu từ Vận Tải Lưu Lê (vantailuule.vn).
 */
export const LUU_LE_SHORT_DISTANCE_TARIFF: readonly LuuLeShortDistanceRow[] = [
  {
    vehicleType: 'VAN',
    vehicleLabel: 'Xe van / tải < 1 Tấn',
    capacityLabel: '≤ 1 tấn • 3 m³',
    openFee: 200_000,
    under10Km: 20_000,
    km11To25: 17_000,
    km26To50: 14_000,
    km51To100: 11_000,
    km101To150: 9_000,
    km151To200: 8_000,
    km201To300: 7_000,
  },
  {
    vehicleType: 'TRUCK_2T',
    vehicleLabel: 'Xe tải 2 – 2.5 Tấn',
    capacityLabel: '2 – 2.5 tấn • 8 m³',
    openFee: 250_000,
    under10Km: 30_000,
    km11To25: 20_000,
    km26To50: 17_000,
    km51To100: 13_000,
    km101To150: 10_000,
    km151To200: 9_000,
    km201To300: 8_000,
  },
  {
    vehicleType: 'TRUCK_5T',
    vehicleLabel: 'Xe tải 5 Tấn',
    capacityLabel: '5 tấn • 16 m³',
    openFee: 500_000,
    under10Km: 50_000,
    km11To25: 45_000,
    km26To50: 35_000,
    km51To100: 20_000,
    km101To150: 15_000,
    km151To200: 10_000,
    km201To300: 9_000,
  },
  {
    vehicleType: 'TRUCK_CONTAINER',
    vehicleLabel: 'Xe tải nặng / Container 18T',
    capacityLabel: '18 – 30 tấn • 54 m³',
    openFee: 1_000_000,
    under10Km: 75_000,
    km11To25: 67_500,
    km26To50: 52_500,
    km51To100: 30_000,
    km101To150: 22_500,
    km151To200: 15_000,
    km201To300: 13_500,
  },
] as const;

/**
 * Bảng giá cố định tuyến đường liên tỉnh Bắc ↔ Nam tham chiếu Vận Tải Lưu Lê (vantailuule.vn).
 */
export const LUU_LE_LONG_CORRIDOR_TARIFF: {
  northToSouth: readonly LuuLeLongCorridorRow[];
  southToNorth: readonly LuuLeLongCorridorRow[];
} = {
  northToSouth: [
    {
      vehicleType: 'VAN',
      vehicleLabel: 'Xe van / tải ≤ 1 Tấn',
      weightRange: '501 kg – 1 tấn',
      charterPrice: 10_000_000,
      consolidatedPerKg: 1_500,
      consolidatedPerCbm: 400_000,
    },
    {
      vehicleType: 'TRUCK_2T',
      vehicleLabel: 'Xe tải 1.1 – 2.5 Tấn',
      weightRange: '1.1 – 2.5 tấn',
      charterPrice: 11_000_000,
      consolidatedPerKg: 1_400,
      consolidatedPerCbm: 350_000,
    },
    {
      vehicleType: 'TRUCK_5T',
      vehicleLabel: 'Xe tải 2.6 – 5 Tấn',
      weightRange: '2.6 – 5 tấn',
      charterPrice: 14_000_000,
      consolidatedPerKg: 1_300,
      consolidatedPerCbm: 330_000,
    },
    {
      vehicleType: 'TRUCK_CONTAINER',
      vehicleLabel: 'Container 18 – 30 Tấn',
      weightRange: '18 – 30 tấn',
      charterPrice: 30_000_000,
      consolidatedPerKg: 900,
      consolidatedPerCbm: 260_000,
    },
  ],
  southToNorth: [
    {
      vehicleType: 'VAN',
      vehicleLabel: 'Xe van / tải ≤ 1 Tấn',
      weightRange: '501 kg – 1 tấn',
      charterPrice: 14_000_000,
      consolidatedPerKg: 2_000,
      consolidatedPerCbm: 500_000,
    },
    {
      vehicleType: 'TRUCK_2T',
      vehicleLabel: 'Xe tải 1.1 – 2.5 Tấn',
      weightRange: '1.1 – 2.5 tấn',
      charterPrice: 15_000_000,
      consolidatedPerKg: 1_800,
      consolidatedPerCbm: 450_000,
    },
    {
      vehicleType: 'TRUCK_5T',
      vehicleLabel: 'Xe tải 2.6 – 5 Tấn',
      weightRange: '2.6 – 5 tấn',
      charterPrice: 16_000_000,
      consolidatedPerKg: 1_700,
      consolidatedPerCbm: 400_000,
    },
    {
      vehicleType: 'TRUCK_CONTAINER',
      vehicleLabel: 'Container 18 – 30 Tấn',
      weightRange: '18 – 30 tấn',
      charterPrice: 36_000_000,
      consolidatedPerKg: 1_200,
      consolidatedPerCbm: 350_000,
    },
  ],
};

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
  // Road winding multiplier ~1.28 over straight-line Haversine mirrors standard corridor distances
  const straight = haversineKm(
    origin.centerLat,
    origin.centerLng,
    dest.centerLat,
    dest.centerLng,
  );
  return Math.max(25, Math.round(straight * 1.28));
}

export function isSpeedAllowedForVehicle(
  vehicle: RoadVehicleType,
  speed: ServiceSpeed,
): { allowed: boolean; reason?: string } {
  if (vehicle === 'MOTORBIKE' && speed === 'ECONOMY') {
    return {
      allowed: false,
      reason:
        'Xe máy chỉ áp dụng 3 gói: Chuẩn (Standard), Nhanh (Fast) và Hỏa tốc (Express).',
    };
  }
  return { allowed: true };
}

export function isVehicleAllowed(
  vehicle: RoadVehicleType,
  spec: {
    cargoType: CargoType;
    actualWeightKg: number;
    lengthCm: number;
    widthCm: number;
    heightCm: number;
    originProvinceId?: string;
    destProvinceId?: string;
    distanceKm?: number;
    serviceSpeed?: ServiceSpeed;
    pricingModel?: QuoteInput['pricingModel'];
    volumetricDivisor?: number;
  },
): { allowed: boolean; reason?: string } {
  const maxDim = Math.max(spec.lengthCm, spec.widthCm, spec.heightCm);
  const divisor =
    spec.volumetricDivisor && spec.volumetricDivisor > 0
      ? spec.volumetricDivisor
      : spec.pricingModel === 'DISTANCE_TIER' ||
          spec.pricingModel === 'TRUCK_CHARTER'
        ? 4000
        : GHN_PARCEL_TARIFF.volumetricDivisor;
  const volumetric = (spec.lengthCm * spec.widthCm * spec.heightCm) / divisor;
  const effWeight = Math.max(spec.actualWeightKg, volumetric);

  if (vehicle === 'MOTORBIKE') {
    if (spec.pricingModel === 'TRUCK_CHARTER') {
      return {
        allowed: false,
        reason: 'Xe máy không hỗ trợ gói thuê xe tải nguyên chuyến (TRUCK_CHARTER)',
      };
    }
    if (spec.cargoType === 'BULKY') {
      return { allowed: false, reason: 'Chặn xe máy với hàng cồng kềnh' };
    }
    if (spec.cargoType === 'COLD_CHAIN') {
      return { allowed: false, reason: 'Chuỗi lạnh yêu cầu xe van/tải lạnh' };
    }
    if (effWeight > 50 || maxDim > 80) {
      return { allowed: false, reason: 'Vượt tải/kích thước xe máy (>50kg)' };
    }
    if (
      spec.originProvinceId &&
      spec.destProvinceId &&
      spec.originProvinceId !== spec.destProvinceId
    ) {
      return {
        allowed: false,
        reason: `Xe máy chỉ áp dụng nội tỉnh trong bán kính ≤ ${MOTORBIKE_MAX_DISTANCE_KM} km`,
      };
    }
    if (
      typeof spec.distanceKm === 'number' &&
      Number.isFinite(spec.distanceKm) &&
      spec.distanceKm > MOTORBIKE_MAX_DISTANCE_KM
    ) {
      return {
        allowed: false,
        reason: `Xe máy chỉ áp dụng trong bán kính ≤ ${MOTORBIKE_MAX_DISTANCE_KM} km từ điểm lấy đến điểm giao/bưu cục`,
      };
    }
    if (spec.serviceSpeed) {
      const speedCheck = isSpeedAllowedForVehicle('MOTORBIKE', spec.serviceSpeed);
      if (!speedCheck.allowed) {
        return speedCheck;
      }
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

function findMatchingRule(
  rules: PricingRule[],
  pricingModel: QuoteInput['pricingModel'],
  zoneType: ZoneType,
  vehicleType: RoadVehicleType,
  chargeableWeightKg?: number,
): PricingRule | undefined {
  const active = rules.filter((r) => r.active);
  const pickByWeight = (candidates: PricingRule[]): PricingRule | undefined => {
    if (candidates.length === 0) return undefined;
    if (typeof chargeableWeightKg !== 'number' || pricingModel !== 'ZONE_WEIGHT') {
      return candidates[0];
    }
    const inBracket = candidates.find(
      (r) => chargeableWeightKg >= r.minUnit && chargeableWeightKg < r.maxUnit,
    );
    if (inBracket) return inBracket;
    const sorted = [...candidates].sort((a, b) => b.maxUnit - a.maxUnit);
    if (chargeableWeightKg >= sorted[0].maxUnit) {
      return sorted[0];
    }
    return [...candidates].sort((a, b) => a.minUnit - b.minUnit)[0];
  };

  const exactMatches = active.filter(
    (r) =>
      r.pricingModel === pricingModel &&
      r.zoneType === zoneType &&
      r.vehicleType === vehicleType,
  );
  const exact = pickByWeight(exactMatches);
  if (exact) return exact;

  if (pricingModel === 'TRUCK_CHARTER' || pricingModel === 'DISTANCE_TIER') {
    return (
      pickByWeight(
        active.filter(
          (r) =>
            r.pricingModel === pricingModel &&
            r.zoneType === 'INTER_REGION' &&
            r.vehicleType === vehicleType,
        ),
      ) ??
      pickByWeight(
        active.filter(
          (r) => r.pricingModel === pricingModel && r.vehicleType === vehicleType,
        ),
      ) ??
      pickByWeight(
        active.filter(
          (r) => r.pricingModel === pricingModel && r.zoneType === zoneType,
        ),
      ) ??
      pickByWeight(active.filter((r) => r.pricingModel === pricingModel)) ??
      rules[0]
    );
  }

  return (
    pickByWeight(
      active.filter(
        (r) => r.pricingModel === pricingModel && r.zoneType === zoneType,
      ),
    ) ??
    pickByWeight(
      active.filter(
        (r) => r.pricingModel === pricingModel && r.vehicleType === vehicleType,
      ),
    ) ??
    pickByWeight(active.filter((r) => r.pricingModel === pricingModel)) ??
    rules[0]
  );
}

function resolveDefaultTollFee(rule: PricingRule | undefined): number {
  if (!rule) return 120_000;
  if (rule.zoneType === 'INTRA_PROVINCE') return 0;
  if (rule.zoneType === 'INTRA_REGION' && rule.vehicleType === 'VAN') return 80_000;
  if (rule.zoneType === 'INTER_REGION' && rule.vehicleType === 'TRUCK_2T') return 250_000;
  if (rule.zoneType === 'INTER_REGION' && rule.vehicleType === 'TRUCK_5T') return 350_000;
  if (rule.zoneType === 'INTER_REGION' && rule.vehicleType === 'TRUCK_CONTAINER') return 550_000;
  return 120_000;
}

function computeTruckCharterBaseFreight(
  origin: Province,
  dest: Province,
  zoneType: ZoneType,
  matchingRule: PricingRule | undefined,
  trips: number,
): number {
  const basePrice = matchingRule?.basePrice ?? 14_000_000;
  const reverseDelta = matchingRule?.stepPrice ?? 0;

  const isNorthbound =
    (origin.region === 'SOUTH' &&
      (dest.region === 'NORTH' || dest.region === 'CENTRAL')) ||
    (origin.region === 'CENTRAL' && dest.region === 'NORTH');

  const fullCorridorRate = isNorthbound ? basePrice + reverseDelta : basePrice;

  let singleTripFee: number;
  if (zoneType === 'INTRA_PROVINCE') {
    singleTripFee = Math.round(basePrice * 0.25);
  } else if (zoneType === 'INTRA_REGION') {
    singleTripFee =
      matchingRule?.zoneType === 'INTRA_REGION'
        ? basePrice
        : Math.round(basePrice * 0.35);
  } else {
    const isFullNorthSouth =
      (origin.region === 'NORTH' && dest.region === 'SOUTH') ||
      (origin.region === 'SOUTH' && dest.region === 'NORTH');
    const corridorRatio = isFullNorthSouth ? 1.0 : 0.6;
    const remoteFactor = zoneType === 'REMOTE' ? 1.1 : 1.0;
    singleTripFee = Math.round(fullCorridorRate * corridorRatio * remoteFactor);
  }

  return Math.max(1, trips) * singleTripFee;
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
  const standardDistanceKm =
    zoneType === 'INTRA_PROVINCE' &&
    typeof input.deliveryDistanceKm === 'number' &&
    Number.isFinite(input.deliveryDistanceKm) &&
    input.deliveryDistanceKm > 0
      ? Number(input.deliveryDistanceKm.toFixed(1))
      : computeStandardDistanceKm(origin, dest);

  const safeL = Math.max(1, Number(input.lengthCm) || 1);
  const safeW = Math.max(1, Number(input.widthCm) || 1);
  const safeH = Math.max(1, Number(input.heightCm) || 1);
  const safeActual = Math.max(0.1, Number(input.actualWeightKg) || 0.1);

  const prelimRule = findMatchingRule(
    rules,
    input.pricingModel,
    zoneType,
    input.vehicleType,
  );

  const divisor =
    prelimRule?.volumetricDivisor ||
    (input.pricingModel === 'ZONE_WEIGHT'
      ? GHN_PARCEL_TARIFF.volumetricDivisor
      : 4000);
  const volumetricWeightKg = Number(
    ((safeL * safeW * safeH) / divisor).toFixed(2),
  );
  const chargeableWeightKg = Number(
    Math.max(safeActual, volumetricWeightKg).toFixed(2),
  );

  const matchingRule = findMatchingRule(
    rules,
    input.pricingModel,
    zoneType,
    input.vehicleType,
    chargeableWeightKg,
  );

  let baseFreightFee = 0;
  if (input.pricingModel === 'ZONE_WEIGHT') {
    const includedWeight =
      matchingRule && matchingRule.minUnit > 0
        ? matchingRule.minUnit
        : (matchingRule?.maxUnit ?? GHN_PARCEL_TARIFF.lightThresholdKg);
    const stepUnit = Math.max(0.1, matchingRule?.stepUnit ?? 1);
    const stepPrice = matchingRule?.stepPrice ?? GHN_PARCEL_TARIFF.heavyStepPerKg;
    const basePrice = matchingRule?.basePrice ?? 15_500;
    const extraUnits = Math.ceil(
      Math.max(0, chargeableWeightKg - includedWeight) / stepUnit,
    );
    baseFreightFee = basePrice + extraUnits * stepPrice;
  } else if (input.pricingModel === 'DISTANCE_TIER') {
    const openFee = matchingRule?.basePrice ?? 250_000;
    const perKm = matchingRule?.stepPrice ?? 8_000;
    const extraStops = Math.max(0, input.extraStops ?? 0);
    const stopFee = matchingRule?.stopFee ?? 35_000;
    const tollFee =
      zoneType === 'INTRA_PROVINCE'
        ? 0
        : (matchingRule?.tollFee ?? resolveDefaultTollFee(matchingRule));
    baseFreightFee = Math.round(
      openFee + standardDistanceKm * perKm + extraStops * stopFee + tollFee,
    );
  } else {
    // TRUCK_CHARTER - Fixed Inter-Provincial Corridor Tariff (Vận Tải Lưu Lê)
    baseFreightFee = computeTruckCharterBaseFreight(
      origin,
      dest,
      zoneType,
      matchingRule,
      input.charterTrips ?? 1,
    );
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
    declared > GHN_INSURANCE_FREE_THRESHOLD_VND || input.cargoType === 'HIGH_VALUE'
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
    originProvinceId: origin.id,
    destProvinceId: dest.id,
    distanceKm: standardDistanceKm,
    serviceSpeed: input.serviceSpeed,
    pricingModel: input.pricingModel,
    volumetricDivisor: divisor,
  });

  const parcelTier =
    input.pricingModel === 'ZONE_WEIGHT'
      ? chargeableWeightKg < GHN_PARCEL_TARIFF.lightThresholdKg
        ? 'LIGHT'
        : 'HEAVY'
      : undefined;
  const parcelTierLabel =
    parcelTier === 'LIGHT'
      ? 'Hàng nhẹ (< 20 kg)'
      : parcelTier === 'HEAVY'
        ? 'Hàng nặng (≥ 20 kg)'
        : undefined;

  return {
    zoneType,
    standardDistanceKm,
    chargeableWeightKg,
    volumetricWeightKg,
    volumetricDivisor: divisor,
    parcelTier,
    parcelTierLabel,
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
