import type { CargoType, DriverProfile, Order, ShipmentLeg } from '../types/domain';
import { VEHICLE_LABELS } from './pricing';

export interface DriverEligibilityResult {
  eligible: boolean;
  projectedWeightKg: number;
  projectedVolumeCbm: number;
  activeAssignedCount: number;
  reason?: string;
}

export function estimateOrderVolumeCbm(order: Order): number {
  const cbm = (order.lengthCm * order.widthCm * order.heightCm) / 1_000_000;
  return Number(Math.max(0.01, cbm).toFixed(3));
}

export function scoreAndCheckDriverForLegs(
  driver: DriverProfile,
  selectedLegs: ShipmentLeg[],
  orders: Order[],
  allLegs: ShipmentLeg[],
): DriverEligibilityResult {
  const existingDriverLegs = allLegs.filter(
    (l) =>
      l.driverId === driver.id &&
      (l.status === 'ASSIGNED' || l.status === 'IN_PROGRESS'),
  );

  const sumWeightAndVol = (legs: ShipmentLeg[]) => {
    let w = 0;
    let v = 0;
    const cargos = new Set<CargoType>();
    for (const leg of legs) {
      const ord = orders.find((o) => o.id === leg.orderId);
      if (ord) {
        w += ord.actualWeightKg;
        v += estimateOrderVolumeCbm(ord);
        cargos.add(ord.cargoType);
      }
    }
    return { w, v, cargos };
  };

  const current = sumWeightAndVol(existingDriverLegs);
  const incoming = sumWeightAndVol(selectedLegs);

  const projectedWeightKg = Number((current.w + incoming.w).toFixed(1));
  const projectedVolumeCbm = Number((current.v + incoming.v).toFixed(2));

  if (!driver.isAvailable) {
    return {
      eligible: false,
      projectedWeightKg,
      projectedVolumeCbm,
      activeAssignedCount: existingDriverLegs.length,
      reason: 'Tài xế đang ngoại tuyến / tạm nghỉ',
    };
  }

  if (driver.vehicleType === 'MOTORBIKE' && incoming.cargos.has('BULKY')) {
    return {
      eligible: false,
      projectedWeightKg,
      projectedVolumeCbm,
      activeAssignedCount: existingDriverLegs.length,
      reason: 'Chặn Xe máy: Hàng cồng kềnh / quá khổ',
    };
  }

  if (driver.vehicleType === 'MOTORBIKE' && incoming.cargos.has('COLD_CHAIN')) {
    return {
      eligible: false,
      projectedWeightKg,
      projectedVolumeCbm,
      activeAssignedCount: existingDriverLegs.length,
      reason: 'Chặn Xe máy: Hàng chuỗi lạnh cần xe van/tải',
    };
  }

  if (projectedWeightKg > driver.maxWeightKg) {
    return {
      eligible: false,
      projectedWeightKg,
      projectedVolumeCbm,
      activeAssignedCount: existingDriverLegs.length,
      reason: `Vượt tải trọng ${VEHICLE_LABELS[driver.vehicleType].toLowerCase()} (${projectedWeightKg} / ${driver.maxWeightKg} kg)`,
    };
  }

  if (projectedVolumeCbm > driver.maxVolumeCbm) {
    return {
      eligible: false,
      projectedWeightKg,
      projectedVolumeCbm,
      activeAssignedCount: existingDriverLegs.length,
      reason: `Vượt thể tích thùng xe (${projectedVolumeCbm} / ${driver.maxVolumeCbm} m³)`,
    };
  }

  return {
    eligible: true,
    projectedWeightKg,
    projectedVolumeCbm,
    activeAssignedCount: existingDriverLegs.length,
  };
}
