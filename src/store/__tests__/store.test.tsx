import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it } from 'vitest';
import { OmniLogiXStoreProvider, useOmniLogiXStore } from '../OmniLogiXContext';

const wrapper = ({ children }: { children: ReactNode }) => (
  <OmniLogiXStoreProvider>{children}</OmniLogiXStoreProvider>
);

describe('OmniLogiXStore Cross-Portal Workflows & Concurrency Guards', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('handles FR-09 order edit/cancel locks and customer creation', () => {
    const { result } = renderHook(() => useOmniLogiXStore(), { wrapper });

    act(() => {
      result.current.loginDemoRole('CUSTOMER');
    });

    // Created order can be edited and cancelled
    const editable = result.current.state.orders.find((o) => o.status === 'CREATED')!;
    act(() => {
      const res = result.current.updateOrderReceiver(editable.id, {
        receiverName: 'Phạm Hoàng Long Mới',
        receiverPhone: '0905223399',
        receiverAddress: '99 Trần Phú, Hải Châu, Đà Nẵng',
      });
      expect(res.ok).toBe(true);
    });
    expect(
      result.current.state.orders.find((o) => o.id === editable.id)?.receiverName,
    ).toBe('Phạm Hoàng Long Mới');

    // Order in hub CANNOT be cancelled (FR-09)
    const inHub = result.current.state.orders.find((o) => o.status === 'IN_ORIGIN_HUB')!;
    act(() => {
      const cancelRes = result.current.cancelOrder(inHub.id);
      expect(cancelRes.ok).toBe(false);
    });
  });

  it('enforces FOR UPDATE duplicate assignment guard and preserves shipping fee when driver picks a route', () => {
    const { result } = renderHook(() => useOmniLogiXStore(), { wrapper });

    const pendingLeg = result.current.state.shipmentLegs.find(
      (l) => l.status === 'PENDING',
    )!;
    const vanDriver = result.current.state.driverProfiles.find(
      (d) => d.vehicleType === 'VAN',
    )!;

    act(() => {
      result.current.loginDemoRole('OPERATIONS_STAFF');
      const first = result.current.assignLegsToDriver(vanDriver.id, [pendingLeg.id]);
      expect(first.ok).toBe(true);
    });

    // Concurrent second dispatch attempt fails cleanly (409)
    act(() => {
      const second = result.current.assignLegsToDriver(vanDriver.id, [pendingLeg.id]);
      expect(second.ok).toBe(false);
      expect(second.error).toContain('409');
    });

    // Driver selects custom route -> order totalShippingFee MUST remain unchanged
    const assignedOrderBefore = result.current.state.orders.find(
      (o) => o.id === pendingLeg.orderId,
    )!;
    const originalFee = assignedOrderBefore.totalShippingFee;

    act(() => {
      result.current.loginDemoRole('DRIVER');
      const r = result.current.selectDriverRoute(pendingLeg.id, {
        routeName: 'Quốc lộ 1A (QL1A)',
        distanceKm: 778,
        etaMinutes: 910,
        polyline: [
          [105.8542, 21.0285],
          [108.2022, 16.0544],
        ],
      });
      expect(r.ok).toBe(true);
    });

    const assignedOrderAfter = result.current.state.orders.find(
      (o) => o.id === pendingLeg.orderId,
    )!;
    expect(assignedOrderAfter.totalShippingFee).toBe(originalFee);
  });

  it('requires Admin approval before PENDING_APPROVAL driver can sign in and enforces COD double-payout guard', () => {
    const { result } = renderHook(() => useOmniLogiXStore(), { wrapper });

    const pendingDriverUser = result.current.state.users.find(
      (u) => u.accountStatus === 'PENDING_APPROVAL',
    )!;

    act(() => {
      const loginPending = result.current.loginWithCredentials(
        pendingDriverUser.email,
        'demo123',
      );
      expect(loginPending.ok).toBe(false);
      expect(loginPending.error).toContain('Chờ Admin duyệt');
    });

    const pendingDriverProfile = result.current.state.driverProfiles.find(
      (d) => d.userId === pendingDriverUser.id,
    )!;

    act(() => {
      result.current.loginDemoRole('ADMIN');
      result.current.approveDriver(pendingDriverProfile.id, 'Đủ điều kiện');
    });

    act(() => {
      const loginAfter = result.current.loginWithCredentials(
        pendingDriverUser.email,
        'demo123',
      );
      expect(loginAfter.ok).toBe(true);
    });

    // Admin COD settlement prevents double payout (FOR UPDATE)
    const eligibleOrder = result.current.state.orders.find(
      (o) => o.status === 'DELIVERED' && o.codAmount > 0 && o.codSettlementId === null,
    )!;
    act(() => {
      result.current.loginDemoRole('ADMIN');
      const s1 = result.current.confirmCodSettlement(
        eligibleOrder.customerId,
        [eligibleOrder.id],
        'FT263558901244',
        '21/12/2026',
      );
      expect(s1.ok).toBe(true);

      const s2 = result.current.confirmCodSettlement(
        eligibleOrder.customerId,
        [eligibleOrder.id],
        'FT263558901999',
        '21/12/2026',
      );
      expect(s2.ok).toBe(false);
    });
  });
});
