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
} from './types';
import { haversineKm } from '../utils/format';

export const MOTORBIKE_MAX_DISTANCE_KM = 20;
export const MOTORBIKE_ALLOWED_SPEEDS: readonly ServiceSpeed[] = ['STANDARD', 'FAST', 'EXPRESS'] as const;
export const GHN_INSURANCE_FREE_THRESHOLD_VND = 1_000_000;

export const GHN_PARCEL_TARIFF = {
  volumetricDivisor: 5000,
  maxParcelWeightKg: 50,
  maxSingleDimensionCm: 200,
  lightThresholdKg: 20,
  heavyFirst20KgPerKg: 4_000,
  heavyFirst20KgTotal: 80_000,
  heavyStepPerKg: 3_500,
  heavyRemoteFirst20KgTotal: 95_000,
  heavyRemoteStepPerKg: 4_000,
  insuranceFreeLimitVnd: 1_000_000,
} as const;

export const DEFAULT_PRICING_RULES: PricingRule[] = [
  { id: 'pr-01', code: 'PR-01', pricingModel: 'ZONE_WEIGHT', zoneType: 'INTRA_PROVINCE', vehicleType: 'MOTORBIKE', minUnit: 0, maxUnit: 20, basePrice: 15500, stepUnit: 1, stepPrice: 0, volumetricDivisor: 5000, active: true },
  { id: 'pr-02', code: 'PR-02', pricingModel: 'ZONE_WEIGHT', zoneType: 'INTRA_PROVINCE', vehicleType: 'VAN', minUnit: 0, maxUnit: 20, basePrice: 15500, stepUnit: 1, stepPrice: 0, volumetricDivisor: 5000, active: true },
  { id: 'pr-03', code: 'PR-03', pricingModel: 'ZONE_WEIGHT', zoneType: 'INTRA_REGION', vehicleType: 'TRUCK_2T', minUnit: 0, maxUnit: 20, basePrice: 22000, stepUnit: 1, stepPrice: 0, volumetricDivisor: 5000, active: true },
  { id: 'pr-04', code: 'PR-04', pricingModel: 'ZONE_WEIGHT', zoneType: 'INTER_REGION', vehicleType: 'TRUCK_2T', minUnit: 0, maxUnit: 20, basePrice: 29000, stepUnit: 1, stepPrice: 0, volumetricDivisor: 5000, active: true },
  { id: 'pr-05', code: 'PR-05', pricingModel: 'ZONE_WEIGHT', zoneType: 'INTER_REGION', vehicleType: 'TRUCK_5T', minUnit: 0, maxUnit: 20, basePrice: 35000, stepUnit: 1, stepPrice: 0, volumetricDivisor: 5000, active: true },
  { id: 'pr-06', code: 'PR-06', pricingModel: 'ZONE_WEIGHT', zoneType: 'REMOTE', vehicleType: 'TRUCK_5T', minUnit: 0, maxUnit: 20, basePrice: 39000, stepUnit: 1, stepPrice: 0, volumetricDivisor: 5000, active: true },
  { id: 'pr-07', code: 'PR-07', pricingModel: 'ZONE_WEIGHT', zoneType: 'INTER_REGION', vehicleType: 'VAN', minUnit: 0, maxUnit: 20, basePrice: 26000, stepUnit: 1, stepPrice: 0, volumetricDivisor: 5000, active: true },
  { id: 'pr-18', code: 'PR-18', pricingModel: 'ZONE_WEIGHT', zoneType: 'INTRA_PROVINCE', vehicleType: 'MOTORBIKE', minUnit: 20, maxUnit: 50, basePrice: 80000, stepUnit: 1, stepPrice: 3500, volumetricDivisor: 5000, active: true },
  { id: 'pr-19', code: 'PR-19', pricingModel: 'ZONE_WEIGHT', zoneType: 'INTRA_PROVINCE', vehicleType: 'VAN', minUnit: 20, maxUnit: 800, basePrice: 80000, stepUnit: 1, stepPrice: 3500, volumetricDivisor: 5000, active: true },
  { id: 'pr-20', code: 'PR-20', pricingModel: 'ZONE_WEIGHT', zoneType: 'INTRA_REGION', vehicleType: 'TRUCK_2T', minUnit: 20, maxUnit: 2000, basePrice: 80000, stepUnit: 1, stepPrice: 3500, volumetricDivisor: 5000, active: true },
  { id: 'pr-21', code: 'PR-21', pricingModel: 'ZONE_WEIGHT', zoneType: 'INTER_REGION', vehicleType: 'VAN', minUnit: 20, maxUnit: 800, basePrice: 80000, stepUnit: 1, stepPrice: 3500, volumetricDivisor: 5000, active: true },
  { id: 'pr-22', code: 'PR-22', pricingModel: 'ZONE_WEIGHT', zoneType: 'INTER_REGION', vehicleType: 'TRUCK_2T', minUnit: 20, maxUnit: 2000, basePrice: 80000, stepUnit: 1, stepPrice: 3500, volumetricDivisor: 5000, active: true },
  { id: 'pr-23', code: 'PR-23', pricingModel: 'ZONE_WEIGHT', zoneType: 'INTER_REGION', vehicleType: 'TRUCK_5T', minUnit: 20, maxUnit: 10000, basePrice: 80000, stepUnit: 1, stepPrice: 3500, volumetricDivisor: 5000, active: true },
  { id: 'pr-24', code: 'PR-24', pricingModel: 'ZONE_WEIGHT', zoneType: 'REMOTE', vehicleType: 'TRUCK_5T', minUnit: 20, maxUnit: 10000, basePrice: 95000, stepUnit: 1, stepPrice: 4000, volumetricDivisor: 5000, active: true },
  { id: 'pr-08', code: 'PR-08', pricingModel: 'DISTANCE_TIER', zoneType: 'INTRA_PROVINCE', vehicleType: 'VAN', minUnit: 0, maxUnit: 100, basePrice: 200000, stepUnit: 1, stepPrice: 17000, volumetricDivisor: 4000, stopFee: 25000, tollFee: 0, active: true },
  { id: 'pr-09', code: 'PR-09', pricingModel: 'DISTANCE_TIER', zoneType: 'INTRA_REGION', vehicleType: 'VAN', minUnit: 0, maxUnit: 400, basePrice: 200000, stepUnit: 1, stepPrice: 11000, volumetricDivisor: 4000, stopFee: 35000, tollFee: 80000, active: true },
  { id: 'pr-10', code: 'PR-10', pricingModel: 'DISTANCE_TIER', zoneType: 'INTER_REGION', vehicleType: 'TRUCK_2T', minUnit: 0, maxUnit: 2000, basePrice: 250000, stepUnit: 1, stepPrice: 8000, volumetricDivisor: 4000, stopFee: 50000, tollFee: 250000, active: true },
  { id: 'pr-14', code: 'PR-14', pricingModel: 'DISTANCE_TIER', zoneType: 'INTER_REGION', vehicleType: 'TRUCK_5T', minUnit: 0, maxUnit: 2000, basePrice: 500000, stepUnit: 1, stepPrice: 9000, volumetricDivisor: 4000, stopFee: 60000, tollFee: 350000, active: true },
  { id: 'pr-15', code: 'PR-15', pricingModel: 'DISTANCE_TIER', zoneType: 'INTER_REGION', vehicleType: 'TRUCK_CONTAINER', minUnit: 0, maxUnit: 2000, basePrice: 1000000, stepUnit: 1, stepPrice: 13500, volumetricDivisor: 4000, stopFee: 100000, tollFee: 550000, active: true },
  { id: 'pr-11', code: 'PR-11', pricingModel: 'TRUCK_CHARTER', zoneType: 'INTRA_REGION', vehicleType: 'TRUCK_2T', minUnit: 0, maxUnit: 500, basePrice: 3500000, stepUnit: 1, stepPrice: 0, volumetricDivisor: 4000, twoEndHandlingFee: 0, active: true },
  { id: 'pr-12', code: 'PR-12', pricingModel: 'TRUCK_CHARTER', zoneType: 'INTER_REGION', vehicleType: 'TRUCK_5T', minUnit: 0, maxUnit: 2000, basePrice: 14000000, stepUnit: 1, stepPrice: 2000000, volumetricDivisor: 4000, twoEndHandlingFee: 0, active: true },
  { id: 'pr-13', code: 'PR-13', pricingModel: 'TRUCK_CHARTER', zoneType: 'INTER_REGION', vehicleType: 'TRUCK_CONTAINER', minUnit: 0, maxUnit: 2000, basePrice: 30000000, stepUnit: 1, stepPrice: 6000000, volumetricDivisor: 4000, twoEndHandlingFee: 0, active: true },
  { id: 'pr-16', code: 'PR-16', pricingModel: 'TRUCK_CHARTER', zoneType: 'INTER_REGION', vehicleType: 'TRUCK_2T', minUnit: 0, maxUnit: 2000, basePrice: 11000000, stepUnit: 1, stepPrice: 4000000, volumetricDivisor: 4000, twoEndHandlingFee: 0, active: true },
  { id: 'pr-17', code: 'PR-17', pricingModel: 'TRUCK_CHARTER', zoneType: 'INTER_REGION', vehicleType: 'VAN', minUnit: 0, maxUnit: 2000, basePrice: 10000000, stepUnit: 1, stepPrice: 4000000, volumetricDivisor: 4000, twoEndHandlingFee: 0, active: true },
];

export const DEFAULT_SURCHARGE_CONFIGS: SurchargeConfig[] = [
  { id: 'sc-1', key: 'SPEED_EXPRESS', label: 'Hệ số Hỏa tốc (Express)', category: 'SPEED', value: 1.8, unit: 'MULTIPLIER' },
  { id: 'sc-2', key: 'SPEED_FAST', label: 'Hệ số Nhanh (Fast)', category: 'SPEED', value: 1.3, unit: 'MULTIPLIER' },
  { id: 'sc-3', key: 'SPEED_STANDARD', label: 'Hệ số Chuẩn (Standard)', category: 'SPEED', value: 1.0, unit: 'MULTIPLIER' },
  { id: 'sc-4', key: 'SPEED_ECONOMY', label: 'Hệ số Tiết kiệm (Economy)', category: 'SPEED', value: 0.8, unit: 'MULTIPLIER' },
  { id: 'sc-5', key: 'CARGO_FRAGILE', label: 'Phụ phí Hàng dễ vỡ', category: 'CARGO', value: 20000, unit: 'VND' },
  { id: 'sc-6', key: 'CARGO_COLD_CHAIN', label: 'Phụ phí Chuỗi lạnh', category: 'CARGO', value: 65000, unit: 'VND' },
  { id: 'sc-7', key: 'CARGO_BULKY', label: 'Phụ phí Hàng cồng kềnh', category: 'CARGO', value: 80000, unit: 'VND' },
  { id: 'sc-8', key: 'FUEL_PCT', label: 'Phụ phí nhiên liệu xăng/dầu', category: 'FUEL', value: 5, unit: 'PERCENT' },
  { id: 'sc-9', key: 'DISCOUNT_SHOP', label: 'Chiết khấu Hạng Chủ Shop', category: 'DISCOUNT', value: 8, unit: 'PERCENT' },
  { id: 'sc-10', key: 'DISCOUNT_ENTERPRISE', label: 'Chiết khấu Doanh nghiệp B2B', category: 'DISCOUNT', value: 15, unit: 'PERCENT' },
  { id: 'sc-11', key: 'INSURANCE_PCT', label: 'Tỷ lệ Bảo hiểm khai giá (>1tr)', category: 'INSURANCE', value: 0.5, minFee: 15000, unit: 'PERCENT' },
  { id: 'sc-12', key: 'COD_PCT', label: 'Tỷ lệ Phí thu hộ COD', category: 'COD', value: 1.0, minFee: 10000, unit: 'PERCENT' },
];

export const VEHICLE_LABELS: Record<RoadVehicleType, string> = {
  MOTORBIKE: 'Xe máy',
  VAN: 'Xe van',
  TRUCK_2T: 'Xe tải 2T',
  TRUCK_5T: 'Xe tải 5–10T',
  TRUCK_CONTAINER: 'Container',
};

export const SPEED_LABELS: Record<ServiceSpeed, string> = {
  EXPRESS: 'Hỏa tốc',
  FAST: 'Nhanh',
  STANDARD: 'Chuẩn',
  ECONOMY: 'Tiết kiệm',
};

export const CARGO_LABELS: Record<CargoType, string> = {
  NORMAL: 'Hàng thường',
  FRAGILE: 'Hàng dễ vỡ',
  HIGH_VALUE: 'Giá trị cao',
  COLD_CHAIN: 'Chuỗi lạnh',
  BULKY: 'Cồng kềnh / Quá khổ',
  SPECIAL: 'Chất lỏng / Đặc thù',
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

export function computeStandardDistanceKm(origin: Province, dest: Province): number {
  if (origin.id === dest.id) return 18;
  const straight = haversineKm(origin.centerLat, origin.centerLng, dest.centerLat, dest.centerLng);
  return Math.max(25, Math.round(straight * 1.28));
}

export function isSpeedAllowedForVehicle(vehicle: RoadVehicleType, speed: ServiceSpeed): { allowed: boolean; reason?: string } {
  if (vehicle === 'MOTORBIKE' && speed === 'ECONOMY') {
    return { allowed: false, reason: 'Xe máy chỉ áp dụng 3 gói: Chuẩn, Nhanh và Hỏa tốc.' };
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
      : spec.pricingModel === 'DISTANCE_TIER' || spec.pricingModel === 'TRUCK_CHARTER'
        ? 4000
        : GHN_PARCEL_TARIFF.volumetricDivisor;
  const volumetric = (spec.lengthCm * spec.widthCm * spec.heightCm) / divisor;
  const effWeight = Math.max(spec.actualWeightKg, volumetric);

  if (vehicle === 'MOTORBIKE') {
    if (spec.pricingModel === 'TRUCK_CHARTER') {
      return { allowed: false, reason: 'Xe máy không hỗ trợ thuê xe tải nguyên chuyến' };
    }
    if (spec.cargoType === 'BULKY') return { allowed: false, reason: 'Chặn xe máy với hàng cồng kềnh' };
    if (spec.cargoType === 'COLD_CHAIN') return { allowed: false, reason: 'Chuỗi lạnh yêu cầu xe van/tải lạnh' };
    if (effWeight > 50 || maxDim > 80) return { allowed: false, reason: 'Vượt tải/kích thước xe máy (>50kg hoặc >80cm)' };
    if (spec.originProvinceId && spec.destProvinceId && spec.originProvinceId !== spec.destProvinceId) {
      return { allowed: false, reason: `Xe máy chỉ áp dụng nội tỉnh trong bán kính ≤ ${MOTORBIKE_MAX_DISTANCE_KM} km` };
    }
    if (typeof spec.distanceKm === 'number' && Number.isFinite(spec.distanceKm) && spec.distanceKm > MOTORBIKE_MAX_DISTANCE_KM) {
      return { allowed: false, reason: `Xe máy chỉ áp dụng trong bán kính ≤ ${MOTORBIKE_MAX_DISTANCE_KM} km` };
    }
    if (spec.serviceSpeed) {
      const speedCheck = isSpeedAllowedForVehicle('MOTORBIKE', spec.serviceSpeed);
      if (!speedCheck.allowed) return speedCheck;
    }
  }
  if (vehicle === 'VAN' && effWeight > 800) return { allowed: false, reason: 'Vượt tải trọng xe van (>800kg)' };
  if (vehicle === 'TRUCK_2T' && effWeight > 2000) return { allowed: false, reason: 'Vượt tải trọng xe tải 2T (>2.000kg)' };
  if (vehicle === 'TRUCK_5T' && effWeight > 10000) return { allowed: false, reason: 'Vượt tải trọng xe tải 5–10T (>10.000kg)' };
  return { allowed: true };
}

function getSurchargeValue(configs: SurchargeConfig[], key: string, fallback: number): number {
  return configs.find((c) => c.key === key)?.value ?? fallback;
}

function getEtaLabel(zone: ZoneType, speed: ServiceSpeed): string {
  const table: Record<ZoneType, Record<ServiceSpeed, string>> = {
    INTRA_PROVINCE: { EXPRESS: '2–4 giờ', FAST: '4–8 giờ', STANDARD: '1 ngày', ECONOMY: '1–2 ngày' },
    INTRA_REGION: { EXPRESS: '12–18 giờ', FAST: '18–24 giờ', STANDARD: '1–2 ngày', ECONOMY: '2–3 ngày' },
    INTER_REGION: { EXPRESS: '18–28 giờ', FAST: '24–36 giờ', STANDARD: '2–3 ngày', ECONOMY: '3–5 ngày' },
    REMOTE: { EXPRESS: '36–48 giờ', FAST: '2–3 ngày', STANDARD: '3–4 ngày', ECONOMY: '4–6 ngày' },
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
    if (typeof chargeableWeightKg !== 'number' || pricingModel !== 'ZONE_WEIGHT') return candidates[0];
    const inBracket = candidates.find((r) => chargeableWeightKg >= r.minUnit && chargeableWeightKg < r.maxUnit);
    if (inBracket) return inBracket;
    const sorted = [...candidates].sort((a, b) => b.maxUnit - a.maxUnit);
    if (chargeableWeightKg >= sorted[0].maxUnit) return sorted[0];
    return [...candidates].sort((a, b) => a.minUnit - b.minUnit)[0];
  };

  const exact = pickByWeight(active.filter((r) => r.pricingModel === pricingModel && r.zoneType === zoneType && r.vehicleType === vehicleType));
  if (exact) return exact;

  if (pricingModel === 'TRUCK_CHARTER' || pricingModel === 'DISTANCE_TIER') {
    return (
      pickByWeight(active.filter((r) => r.pricingModel === pricingModel && r.zoneType === 'INTER_REGION' && r.vehicleType === vehicleType)) ??
      pickByWeight(active.filter((r) => r.pricingModel === pricingModel && r.vehicleType === vehicleType)) ??
      pickByWeight(active.filter((r) => r.pricingModel === pricingModel && r.zoneType === zoneType)) ??
      pickByWeight(active.filter((r) => r.pricingModel === pricingModel)) ??
      rules[0]
    );
  }
  return (
    pickByWeight(active.filter((r) => r.pricingModel === pricingModel && r.zoneType === zoneType)) ??
    pickByWeight(active.filter((r) => r.pricingModel === pricingModel && r.vehicleType === vehicleType)) ??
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

function computeTruckCharterBaseFreight(origin: Province, dest: Province, zoneType: ZoneType, matchingRule: PricingRule | undefined, trips: number): number {
  const basePrice = matchingRule?.basePrice ?? 14_000_000;
  const reverseDelta = matchingRule?.stepPrice ?? 0;
  const isNorthbound = (origin.region === 'SOUTH' && (dest.region === 'NORTH' || dest.region === 'CENTRAL')) || (origin.region === 'CENTRAL' && dest.region === 'NORTH');
  const fullCorridorRate = isNorthbound ? basePrice + reverseDelta : basePrice;

  let singleTripFee: number;
  if (zoneType === 'INTRA_PROVINCE') singleTripFee = Math.round(basePrice * 0.25);
  else if (zoneType === 'INTRA_REGION') singleTripFee = matchingRule?.zoneType === 'INTRA_REGION' ? basePrice : Math.round(basePrice * 0.35);
  else {
    const isFullNorthSouth = (origin.region === 'NORTH' && dest.region === 'SOUTH') || (origin.region === 'SOUTH' && dest.region === 'NORTH');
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
  const origin = provinces.find((p) => p.id === input.originProvinceId) ?? provinces[0];
  const dest = provinces.find((p) => p.id === input.destProvinceId) ?? provinces[0];
  const zoneType = resolveZoneType(origin, dest);
  const standardDistanceKm =
    zoneType === 'INTRA_PROVINCE' && typeof input.deliveryDistanceKm === 'number' && Number.isFinite(input.deliveryDistanceKm) && input.deliveryDistanceKm > 0
      ? Number(input.deliveryDistanceKm.toFixed(1))
      : computeStandardDistanceKm(origin, dest);

  const safeL = Math.max(1, Number(input.lengthCm) || 1);
  const safeW = Math.max(1, Number(input.widthCm) || 1);
  const safeH = Math.max(1, Number(input.heightCm) || 1);
  const safeActual = Math.max(0.1, Number(input.actualWeightKg) || 0.1);

  const prelimRule = findMatchingRule(rules, input.pricingModel, zoneType, input.vehicleType);
  const divisor = prelimRule?.volumetricDivisor || (input.pricingModel === 'ZONE_WEIGHT' ? GHN_PARCEL_TARIFF.volumetricDivisor : 4000);
  const volumetricWeightKg = Number(((safeL * safeW * safeH) / divisor).toFixed(2));
  const chargeableWeightKg = Number(Math.max(safeActual, volumetricWeightKg).toFixed(2));
  const matchingRule = findMatchingRule(rules, input.pricingModel, zoneType, input.vehicleType, chargeableWeightKg);

  let baseFreightFee = 0;
  if (input.pricingModel === 'ZONE_WEIGHT') {
    const includedWeight = matchingRule && matchingRule.minUnit > 0 ? matchingRule.minUnit : (matchingRule?.maxUnit ?? GHN_PARCEL_TARIFF.lightThresholdKg);
    const stepUnit = Math.max(0.1, matchingRule?.stepUnit ?? 1);
    const stepPrice = matchingRule?.stepPrice ?? GHN_PARCEL_TARIFF.heavyStepPerKg;
    const basePrice = matchingRule?.basePrice ?? 15_500;
    const extraUnits = Math.ceil(Math.max(0, chargeableWeightKg - includedWeight) / stepUnit);
    baseFreightFee = basePrice + extraUnits * stepPrice;
  } else if (input.pricingModel === 'DISTANCE_TIER') {
    const openFee = matchingRule?.basePrice ?? 250_000;
    const perKm = matchingRule?.stepPrice ?? 8_000;
    const extraStops = Math.max(0, input.extraStops ?? 0);
    const stopFee = matchingRule?.stopFee ?? 35_000;
    const tollFee = zoneType === 'INTRA_PROVINCE' ? 0 : (matchingRule?.tollFee ?? resolveDefaultTollFee(matchingRule));
    baseFreightFee = Math.round(openFee + standardDistanceKm * perKm + extraStops * stopFee + tollFee);
  } else {
    baseFreightFee = computeTruckCharterBaseFreight(origin, dest, zoneType, matchingRule, input.charterTrips ?? 1);
  }

  const speedMultiplier = getSurchargeValue(
    surcharges,
    `SPEED_${input.serviceSpeed}`,
    { EXPRESS: 1.8, FAST: 1.3, STANDARD: 1.0, ECONOMY: 0.8 }[input.serviceSpeed],
  );
  const speedAdjusted = Math.round(baseFreightFee * speedMultiplier);
  const speedSurcharge = speedAdjusted - baseFreightFee;
  const cargoSurcharge = getSurchargeValue(
    surcharges,
    `CARGO_${input.cargoType}`,
    { NORMAL: 0, FRAGILE: 20000, HIGH_VALUE: 35000, COLD_CHAIN: 65000, BULKY: 80000, SPECIAL: 50000 }[input.cargoType],
  );
  const fuelPct = getSurchargeValue(surcharges, 'FUEL_PCT', 5);
  const fuelSurcharge = Math.round((baseFreightFee * fuelPct) / 100);
  const discountRate = getSurchargeValue(
    surcharges,
    `DISCOUNT_${input.customerTier}`,
    { INDIVIDUAL: 0, SHOP: 8, ENTERPRISE: 15 }[input.customerTier],
  );
  const subtotalBeforeDiscount = speedAdjusted + cargoSurcharge + fuelSurcharge;
  const discountAmount = Math.round((subtotalBeforeDiscount * discountRate) / 100);

  const declared = Math.max(0, Number(input.declaredValue) || 0);
  const insPct = getSurchargeValue(surcharges, 'INSURANCE_PCT', 0.5);
  const insuranceFee = declared > GHN_INSURANCE_FREE_THRESHOLD_VND || input.cargoType === 'HIGH_VALUE'
    ? Math.max(15000, Math.round((declared * insPct) / 100))
    : 0;

  const cod = Math.max(0, Number(input.codAmount) || 0);
  const codPct = getSurchargeValue(surcharges, 'COD_PCT', 1.0);
  const codFee = cod > 0 ? Math.max(10000, Math.round((cod * codPct) / 100)) : 0;
  const totalShippingFee = Math.max(12000, subtotalBeforeDiscount - discountAmount + insuranceFee + codFee);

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

  const parcelTier = input.pricingModel === 'ZONE_WEIGHT' ? (chargeableWeightKg < 20 ? 'LIGHT' : 'HEAVY') : undefined;
  return {
    zoneType,
    standardDistanceKm,
    chargeableWeightKg,
    volumetricWeightKg,
    volumetricDivisor: divisor,
    parcelTier,
    parcelTierLabel: parcelTier === 'LIGHT' ? 'Hàng nhẹ (< 20 kg)' : parcelTier === 'HEAVY' ? 'Hàng nặng (≥ 20 kg)' : undefined,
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
