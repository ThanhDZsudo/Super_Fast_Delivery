import { describe, expect, it } from 'vitest';
import { createInitialSeedState } from '../../data/seed';
import {
  canEditOrCancelOrder,
  canTransitionOrder,
  decomposeRoadLegs,
} from '../stateMachine';

describe('Order 13-State Machine & Leg Decomposition', () => {
  const { orders, hubs } = createInitialSeedState();

  it('allows edit/cancel strictly when CREATED or PICKUP_REQUESTED (FR-09)', () => {
    expect(canEditOrCancelOrder('CREATED')).toBe(true);
    expect(canEditOrCancelOrder('PICKUP_REQUESTED')).toBe(true);
    expect(canEditOrCancelOrder('PICKED_UP')).toBe(false);
    expect(canEditOrCancelOrder('IN_ORIGIN_HUB')).toBe(false);
    expect(canEditOrCancelOrder('DELIVERED')).toBe(false);
  });

  it('enforces valid 13-state transitions from Sơ đồ 3.3', () => {
    expect(canTransitionOrder('CREATED', 'CANCELLED')).toBe(true);
    expect(canTransitionOrder('PICKUP_REQUESTED', 'CANCELLED')).toBe(true);
    expect(canTransitionOrder('IN_ORIGIN_HUB', 'CANCELLED')).toBe(false);
    expect(canTransitionOrder('DELIVERY_FAILED', 'OUT_FOR_DELIVERY')).toBe(true);
    expect(canTransitionOrder('DELIVERY_FAILED', 'RETURNING')).toBe(true);
    expect(canTransitionOrder('DELIVERED', 'RETURNING')).toBe(false);
  });

  it('decomposes inter-province Door-to-Door orders into 3 road legs', () => {
    const sampleOrder = orders[0];
    const originHub = hubs.find(
      (h) => h.provinceId === sampleOrder.originProvinceId && h.hubType === 'PROVINCIAL_HUB',
    )!;
    const destHub = hubs.find(
      (h) => h.provinceId === sampleOrder.destProvinceId && h.hubType === 'PROVINCIAL_HUB',
    )!;

    const legs = decomposeRoadLegs(sampleOrder, originHub, destHub);
    expect(legs.map((l) => l.legType)).toEqual([
      'FIRST_MILE',
      'INTER_PROVINCE',
      'LAST_MILE',
    ]);
  });
});
