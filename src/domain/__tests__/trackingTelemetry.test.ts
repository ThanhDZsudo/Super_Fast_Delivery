import { describe, expect, it } from 'vitest';
import type { Order, RoutePoint } from '../../types/domain';
import {
  computeLiveTrackingTelemetry,
  computeRealtimeProgress,
  formatLiveClockVi,
  formatRelativeSyncVi,
  formatTodayEtaLabel,
  interpolatePolylinePoint,
  shiftIsoMinutesFromNow,
} from '../trackingTelemetry';

describe('Real-Time Tracking Telemetry Domain Helpers', () => {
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

    // Guards empty / single point cleanly
    expect(interpolatePolylinePoint([[105.8, 21.0]], 0.7)).toEqual([105.8, 21.0]);
    expect(interpolatePolylinePoint([], 0.5)).toEqual([105.8542, 21.0285]);
  });

  it('computes progressing live GPS telemetry for active orders across time ticks', () => {
    const road: RoutePoint[] = [
      [105.8872, 21.0504],
      [105.8452, 21.0412],
      [105.7824, 21.0368],
    ];
    const activeOrder = {
      id: 'ord-test',
      waybillCode: 'SFD-TEST-1',
      status: 'OUT_FOR_DELIVERY',
      vehicleType: 'VAN',
      updatedAt: new Date(1_798_170_000_000).toISOString(),
    } as Order;

    const t0 = 1_798_170_010_000;
    const t1 = 1_798_170_025_000;
    const p0 = computeRealtimeProgress('OUT_FOR_DELIVERY', t0, activeOrder.updatedAt);
    const p1 = computeRealtimeProgress('OUT_FOR_DELIVERY', t1, activeOrder.updatedAt);

    expect(p0).toBeGreaterThan(0.15);
    expect(p0).toBeLessThan(0.95);
    expect(p1).toBeGreaterThan(p0);

    const tel = computeLiveTrackingTelemetry(activeOrder, road, t1);
    expect(tel).not.toBeNull();
    expect(tel!.speedKmh).toBeGreaterThanOrEqual(25);
    expect(tel!.progressPct).toBeGreaterThanOrEqual(15);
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
