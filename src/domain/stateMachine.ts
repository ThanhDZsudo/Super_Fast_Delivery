import type { Hub, Order, OrderStatus, ShipmentLeg } from '../types/domain';

export const ORDER_STATUS_META: Record<
  OrderStatus,
  { label: string; shortLabel: string; tone: 'slate' | 'navy' | 'orange' | 'amber' | 'green' | 'red' }
> = {
  CREATED: { label: 'Mới tạo (CREATED)', shortLabel: 'Mới tạo', tone: 'navy' },
  PICKUP_REQUESTED: { label: 'Chờ lấy hàng (PICKUP_REQUESTED)', shortLabel: 'Chờ lấy hàng', tone: 'amber' },
  PICKED_UP: { label: 'Đã lấy hàng (PICKED_UP)', shortLabel: 'Đã lấy hàng', tone: 'navy' },
  IN_ORIGIN_HUB: { label: 'Tại Kho đi (IN_ORIGIN_HUB)', shortLabel: 'Tại Kho đi', tone: 'navy' },
  LINEHAUL_IN_TRANSIT: { label: 'Xe tải liên tỉnh (LINEHAUL)', shortLabel: 'Xe tải liên tỉnh', tone: 'orange' },
  IN_TRANSIT_HUB: { label: 'Kho trung chuyển (IN_TRANSIT_HUB)', shortLabel: 'Kho trung chuyển', tone: 'navy' },
  IN_DEST_HUB: { label: 'Tại Kho đích (IN_DEST_HUB)', shortLabel: 'Tại Kho đích', tone: 'navy' },
  OUT_FOR_DELIVERY: { label: 'Đang giao (OUT_FOR_DELIVERY)', shortLabel: 'Đang giao', tone: 'orange' },
  DELIVERED: { label: 'Giao thành công (DELIVERED)', shortLabel: 'Đã giao', tone: 'green' },
  DELIVERY_FAILED: { label: 'Giao thất bại (DELIVERY_FAILED)', shortLabel: 'Giao thất bại', tone: 'red' },
  RETURNING: { label: 'Đang hoàn hàng (RETURNING)', shortLabel: 'Đang hoàn hàng', tone: 'amber' },
  RETURNED: { label: 'Đã hoàn hàng (RETURNED)', shortLabel: 'Đã hoàn hàng', tone: 'slate' },
  CANCELLED: { label: 'Đã hủy (CANCELLED)', shortLabel: 'Đã hủy', tone: 'slate' },
};

const VALID_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  CREATED: ['PICKUP_REQUESTED', 'IN_ORIGIN_HUB', 'CANCELLED'],
  PICKUP_REQUESTED: ['PICKED_UP', 'CREATED', 'CANCELLED'],
  PICKED_UP: ['IN_ORIGIN_HUB'],
  IN_ORIGIN_HUB: ['LINEHAUL_IN_TRANSIT', 'OUT_FOR_DELIVERY'],
  LINEHAUL_IN_TRANSIT: ['IN_TRANSIT_HUB', 'IN_DEST_HUB'],
  IN_TRANSIT_HUB: ['LINEHAUL_IN_TRANSIT'],
  IN_DEST_HUB: ['OUT_FOR_DELIVERY', 'DELIVERED'],
  OUT_FOR_DELIVERY: ['DELIVERED', 'DELIVERY_FAILED'],
  DELIVERED: [],
  DELIVERY_FAILED: ['OUT_FOR_DELIVERY', 'RETURNING'],
  RETURNING: ['RETURNED'],
  RETURNED: [],
  CANCELLED: [],
};

export function canTransitionOrder(
  from: OrderStatus,
  to: OrderStatus,
): boolean {
  return VALID_TRANSITIONS[from]?.includes(to) ?? false;
}

export function canEditOrCancelOrder(status: OrderStatus): boolean {
  return status === 'CREATED' || status === 'PICKUP_REQUESTED';
}

export function canRescheduleFailedOrder(order: Order): boolean {
  return order.status === 'DELIVERY_FAILED' && order.failedAttempts < 3;
}

export function decomposeRoadLegs(
  order: Order,
  originHub: Hub,
  destHub: Hub,
): ShipmentLeg[] {
  const isSameProvince = order.originProvinceId === order.destProvinceId;

  if (order.deliveryModel === 'HUB_TO_HUB' && isSameProvince) {
    return [
      {
        id: `leg-${order.id}-1`,
        orderId: order.id,
        waybillCode: order.waybillCode,
        legSequence: 1,
        legType: 'LAST_MILE',
        fromProvinceId: order.originProvinceId,
        toProvinceId: order.destProvinceId,
        fromLabel: originHub.name,
        toLabel: order.receiverAddress,
        district: destHub.district,
        hubId: destHub.id,
        status: 'PENDING',
      },
    ];
  }

  if (isSameProvince) {
    const legs: ShipmentLeg[] = [];
    if (order.deliveryModel === 'DOOR_TO_DOOR') {
      legs.push({
        id: `leg-${order.id}-1`,
        orderId: order.id,
        waybillCode: order.waybillCode,
        legSequence: 1,
        legType: 'FIRST_MILE',
        fromProvinceId: order.originProvinceId,
        toProvinceId: order.originProvinceId,
        fromLabel: order.senderAddress,
        toLabel: originHub.name,
        district: originHub.district,
        hubId: originHub.id,
        status: 'PENDING',
      });
    }
    legs.push({
      id: `leg-${order.id}-${legs.length + 1}`,
      orderId: order.id,
      waybillCode: order.waybillCode,
      legSequence: legs.length + 1,
      legType: 'LAST_MILE',
      fromProvinceId: order.originProvinceId,
      toProvinceId: order.destProvinceId,
      fromLabel: originHub.name,
      toLabel: order.receiverAddress,
      district: destHub.district,
      hubId: destHub.id,
      status: 'PENDING',
    });
    return legs;
  }

  // Inter-province chain: FIRST_MILE -> INTER_PROVINCE -> LAST_MILE
  const legs: ShipmentLeg[] = [];
  if (order.deliveryModel === 'DOOR_TO_DOOR') {
    legs.push({
      id: `leg-${order.id}-1`,
      orderId: order.id,
      waybillCode: order.waybillCode,
      legSequence: 1,
      legType: 'FIRST_MILE',
      fromProvinceId: order.originProvinceId,
      toProvinceId: order.originProvinceId,
      fromLabel: order.senderAddress,
      toLabel: originHub.name,
      district: originHub.district,
      hubId: originHub.id,
      status: 'PENDING',
    });
  }

  legs.push({
    id: `leg-${order.id}-${legs.length + 1}`,
    orderId: order.id,
    waybillCode: order.waybillCode,
    legSequence: legs.length + 1,
    legType: 'INTER_PROVINCE',
    fromProvinceId: order.originProvinceId,
    toProvinceId: order.destProvinceId,
    fromLabel: originHub.name,
    toLabel: destHub.name,
    district: `${originHub.provinceName} → ${destHub.provinceName}`,
    hubId: originHub.id,
    status: 'PENDING',
  });

  if (order.deliveryModel !== 'HUB_TO_HUB') {
    legs.push({
      id: `leg-${order.id}-${legs.length + 1}`,
      orderId: order.id,
      waybillCode: order.waybillCode,
      legSequence: legs.length + 1,
      legType: 'LAST_MILE',
      fromProvinceId: order.destProvinceId,
      toProvinceId: order.destProvinceId,
      fromLabel: destHub.name,
      toLabel: order.receiverAddress,
      district: destHub.district,
      hubId: destHub.id,
      status: 'PENDING',
    });
  }

  return legs;
}
