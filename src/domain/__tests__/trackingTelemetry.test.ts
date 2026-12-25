import { describe, expect, it } from 'vitest';
import type {
  Order,
  OrderStatusHistory,
  Province,
  RoutePoint,
  ShipmentLeg,
} from '../../types/domain';
import {
  computeLiveTrackingTelemetry,
  computeOrderArrivalAssessment,
  computeOrderSlaSpec,
  computeRealtimeProgress,
  formatLiveClockVi,
  formatRelativeSyncVi,
  formatTodayEtaLabel,
  interpolatePolylinePoint,
  reconcileSingleOrderLifecycle,
  shiftIsoMinutesFromNow,
} from '../trackingTelemetry';

describe('Real-Time SLA & Arrival Lifecycle Helpers', () => {
  it('interpolates coordinates accurately along a multi-waypoint road polyline', () => {
    const road: RoutePoint[] = [
      [105.8, 21.0],
      [105.85, 21.0],
      [105.9, 21.0],
    ];

    expect(interpolatePolylinePoint(road, 0)).toEqual([105.8, 21.0]);
    expect(interpolatePolylinePoint(road, 1)).toEqual([105.9, 21.0]);

    const mid = interpolatePolylinePoint(road, 0.5);
    expect(mid[0]).toBeCloseTo(105.85, 3);
    expect(mid[1]).toBeCloseTo(21.0, 3);

    expect(interpolatePolylinePoint([[105.8, 21.0]], 0.7)).toEqual([105.8, 21.0]);
    expect(interpolatePolylinePoint([], 0.5)).toEqual([105.8542, 21.0285]);
  });

  it('distinguishes Short vs Long routes and auto-advances active orders across elapsed SLA time', () => {
    const baseMs = new Date('2026-12-21T08:00:00+07:00').getTime();
    const checkNowMs = new Date('2026-12-25T12:00:00+07:00').getTime(); // 4+ days later

    const shortSpec = computeOrderSlaSpec({
      zoneType: 'INTRA_PROVINCE',
      serviceSpeed: 'FAST',
      standardDistanceKm: 18,
      createdAt: '2026-12-21T08:00:00+07:00',
    });
    expect(shortSpec.routeTier).toBe('SHORT');
    expect(shortSpec.totalSlaHours).toBe(6);

    const longSpec = computeOrderSlaSpec({
      zoneType: 'INTER_REGION',
      serviceSpeed: 'FAST',
      standardDistanceKm: 1652,
      createdAt: '2026-12-21T08:00:00+07:00',
    });
    expect(longSpec.routeTier).toBe('LONG');
    expect(longSpec.totalSlaHours).toBe(47);

    const provinces: Province[] = [
      { id: 'prov-hn', code: 'HN', name: 'Hà Nội', region: 'NORTH', centerLat: 21.0285, centerLng: 105.8542, isRemote: false, active: true },
      { id: 'prov-hcm', code: 'HCM', name: 'TP. Hồ Chí Minh', region: 'SOUTH', centerLat: 10.7769, centerLng: 106.7009, isRemote: false, active: true },
    ];

    const overdueLongOrder = {
      id: 'ord-long-overdue',
      waybillCode: 'SFD-2612-88390',
      originProvinceId: 'prov-hn',
      destProvinceId: 'prov-hcm',
      zoneType: 'INTER_REGION',
      serviceSpeed: 'FAST',
      standardDistanceKm: 1652,
      vehicleType: 'TRUCK_5T',
      status: 'LINEHAUL_IN_TRANSIT',
      etaLabel: '23/12/2026',
      createdAt: new Date(baseMs).toISOString(),
      updatedAt: new Date(baseMs + 12 * 3_600_000).toISOString(),
    } as Order;

    const legs: ShipmentLeg[] = [
      {
        id: 'leg-1',
        orderId: 'ord-long-overdue',
        waybillCode: 'SFD-2612-88390',
        legSequence: 1,
        legType: 'INTER_PROVINCE',
        fromProvinceId: 'prov-hn',
        toProvinceId: 'prov-hcm',
        fromLabel: 'Hà Nội',
        toLabel: 'TP. Hồ Chí Minh',
        status: 'IN_PROGRESS',
      },
    ];
    const histories: OrderStatusHistory[] = [];

    const reconciled = reconcileSingleOrderLifecycle(
      overdueLongOrder,
      legs,
      histories,
      provinces,
      checkNowMs,
    );
    expect(reconciled.changed).toBe(true);
    expect(reconciled.order.status).toBe('DELIVERED');
    expect(reconciled.legs[0].status).toBe('COMPLETED');
    expect(reconciled.addedHistories.some((h) => h.status === 'DELIVERED')).toBe(true);

    // Re-running reconciliation is idempotent (no duplicate histories or status flips)
    const again = reconcileSingleOrderLifecycle(
      reconciled.order,
      reconciled.legs,
      reconciled.addedHistories,
      provinces,
      checkNowMs,
    );
    expect(again.changed).toBe(false);
    expect(again.addedHistories).toHaveLength(0);

    // Arrival assessment confirms delivered status & route tier
    const arrival = computeOrderArrivalAssessment(reconciled.order, checkNowMs);
    expect(arrival.arrived).toBe(true);
    expect(arrival.progressPct).toBe(100);
    expect(arrival.routeTierLabel).toBe('Đơn dài');

    // Exception orders (DELIVERY_FAILED) MUST NOT auto-promote to DELIVERED even after days
    const failedOrder = {
      ...overdueLongOrder,
      id: 'ord-failed',
      status: 'DELIVERY_FAILED' as const,
    };
    const failedRes = reconcileSingleOrderLifecycle(failedOrder, legs, histories, provinces, checkNowMs);
    expect(failedRes.order.status).toBe('DELIVERY_FAILED');
  });

  it('computes monotonic real-schedule telemetry without fake loops', () => {
    const road: RoutePoint[] = [
      [105.8872, 21.0504],
      [105.8452, 21.0412],
      [105.7824, 21.0368],
    ];
    const activeOrder = {
      id: 'ord-test',
      waybillCode: 'SFD-TEST-1',
      status: 'OUT_FOR_DELIVERY',
      zoneType: 'INTRA_PROVINCE',
      serviceSpeed: 'FAST',
      standardDistanceKm: 18,
      vehicleType: 'VAN',
      createdAt: new Date(1_798_150_000_000).toISOString(),
      updatedAt: new Date(1_798_162_000_000).toISOString(),
    } as Order;

    const t0 = 1_798_164_000_000;
    const t1 = 1_798_167_600_000; // 1 hour later
    const p0 = computeRealtimeProgress('OUT_FOR_DELIVERY', t0, activeOrder.updatedAt, activeOrder);
    const p1 = computeRealtimeProgress('OUT_FOR_DELIVERY', t1, activeOrder.updatedAt, activeOrder);

    expect(p0).toBeGreaterThan(0.5);
    expect(p1).toBeGreaterThan(p0);

    const tel = computeLiveTrackingTelemetry(activeOrder, road, t1);
    expect(tel).not.toBeNull();
    expect(tel!.progressPct).toBeGreaterThanOrEqual(50);
    expect(tel!.etaRemainingMin).toBeGreaterThanOrEqual(1);
  });

  it('formats live clock, relative sync strings, and current-day relative seed timestamps', () => {
    const base = new Date(2026, 11, 25, 11, 39, 8).getTime();
    expect(formatLiveClockVi(base)).toBe('11:39:08 • 25/12/2026');
    expect(formatRelativeSyncVi(base, base + 1000)).toBe('Vừa đồng bộ xong');
    expect(formatRelativeSyncVi(base, base + 12000)).toBe('Cách đây 12 giây');
    expect(formatRelativeSyncVi(base, base + 125000)).toBe('Cách đây 2 phút');
    expect(formatTodayEtaLabel(0, 'Trong ngày', base)).toBe('Trong ngày 25/12/2026');
    expect(shiftIsoMinutesFromNow(-30, base)).toMatch(/^2026-12-25T11:09:08/);
  });
});
