import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it } from 'vitest';
import { OmniLogiXStoreProvider, useOmniLogiXStore } from '../OmniLogiXContext';

const wrapper = ({ children }: { children: ReactNode }) => (
  <OmniLogiXStoreProvider>{children}</OmniLogiXStoreProvider>
);

describe('Super Fast Delivery Store Cross-Portal Workflows & Security Guards', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('handles FR-09 order edit/cancel locks and enforces 5 single orders/min separate from bulk import', () => {
    const { result } = renderHook(() => useOmniLogiXStore(), { wrapper });

    act(() => {
      const login = result.current.loginWithCredentials(
        'shop.minhanh@superfast.vn',
        'SfdCustomer@2026!',
      );
      expect(login.ok).toBe(true);
    });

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

    const inHub = result.current.state.orders.find((o) => o.status === 'IN_ORIGIN_HUB')!;
    act(() => {
      const cancelRes = result.current.cancelOrder(inHub.id);
      expect(cancelRes.ok).toBe(false);
    });

    // Rate limit: 5 single orders/min allowed, 6th returns 429 error; bulk import still succeeds
    const baseInput = {
      originProvinceId: 'prov-hn',
      destProvinceId: 'prov-dn',
      senderName: 'Shop Thời Trang Minh Anh',
      senderPhone: '0912345678',
      senderAddress: '144 Xuân Thủy, Cầu Giấy, Hà Nội',
      receiverName: 'Nguyễn Văn Nhận',
      receiverPhone: '0987654321',
      receiverAddress: '123 Lê Duẩn, Hải Châu, Đà Nẵng',
      lengthCm: 30,
      widthCm: 20,
      heightCm: 15,
      actualWeightKg: 2.5,
      cargoType: 'NORMAL' as const,
      serviceSpeed: 'STANDARD' as const,
      deliveryModel: 'DOOR_TO_DOOR' as const,
      feePayer: 'SENDER' as const,
      vehicleType: 'TRUCK_2T' as const,
      pricingModel: 'ZONE_WEIGHT' as const,
      declaredValue: 1_000_000,
      codAmount: 500_000,
    };

    for (let i = 0; i < 5; i++) {
      act(() => {
        expect(result.current.createOrder(baseInput).ok).toBe(true);
      });
    }
    act(() => {
      const sixth = result.current.createOrder(baseInput);
      expect(sixth.ok).toBe(false);
      expect(sixth.error).toContain('429');
    });

    // Separate bucket for bulkCreateOrders still works
    act(() => {
      const bulkRes = result.current.bulkCreateOrders([baseInput, baseInput]);
      expect(bulkRes.ok).toBe(true);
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
      expect(
        result.current.loginWithCredentials('tuan.ops@superfast.vn', 'SfdStaff@2026!').ok,
      ).toBe(true);
      const first = result.current.assignLegsToDriver(vanDriver.id, [pendingLeg.id]);
      expect(first.ok).toBe(true);
    });

    act(() => {
      const second = result.current.assignLegsToDriver(vanDriver.id, [pendingLeg.id]);
      expect(second.ok).toBe(false);
      expect(second.error).toContain('409');
    });

    const assignedOrderBefore = result.current.state.orders.find(
      (o) => o.id === pendingLeg.orderId,
    )!;
    const originalFee = assignedOrderBefore.totalShippingFee;

    act(() => {
      expect(
        result.current.loginWithCredentials('thang.driver@superfast.vn', 'SfdDriver@2026!').ok,
      ).toBe(true);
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

  it('requires Admin approval before PENDING_APPROVAL driver can sign in and enforces Sub-Admin RBAC + COD guard', () => {
    const { result } = renderHook(() => useOmniLogiXStore(), { wrapper });

    const pendingDriverUser = result.current.state.users.find(
      (u) => u.role === 'DRIVER' && u.accountStatus === 'PENDING_APPROVAL',
    )!;

    act(() => {
      const loginPending = result.current.loginWithCredentials(
        pendingDriverUser.email,
        'SfdDriver@2026!',
      );
      expect(loginPending.ok).toBe(false);
      expect(loginPending.error).toContain('chờ Admin');
    });

    // Sub-Admin Finance (lacks MANAGE_DRIVERS) CANNOT approve drivers
    act(() => {
      expect(
        result.current.loginWithCredentials('subadmin.finance@superfast.vn', 'SfdSubAdmin@2026!').ok,
      ).toBe(true);
      const forbidden = result.current.approveUserAccount(pendingDriverUser.id);
      expect(forbidden.ok).toBe(false);
      expect(forbidden.error).toContain('403');
    });

    // Sub-Admin North (has MANAGE_DRIVERS) CAN approve driver
    act(() => {
      expect(
        result.current.loginWithCredentials('subadmin.north@superfast.vn', 'SfdSubAdmin@2026!').ok,
      ).toBe(true);
      const approved = result.current.approveUserAccount(pendingDriverUser.id, 'Đủ GPLX');
      expect(approved.ok).toBe(true);
      // Anti-escalation: Sub-Admin CANNOT lock another Sub-Admin
      const lockOtherAdmin = result.current.toggleUserLockAccount('user-sub-02', 'Lý do thử');
      expect(lockOtherAdmin.ok).toBe(false);
      expect(lockOtherAdmin.error).toContain('403');
    });

    act(() => {
      const loginAfter = result.current.loginWithCredentials(
        pendingDriverUser.email,
        'SfdDriver@2026!',
      );
      expect(loginAfter.ok).toBe(true);
    });

    // Admin COD settlement prevents double payout (FOR UPDATE)
    const eligibleOrder = result.current.state.orders.find(
      (o) => o.status === 'DELIVERED' && o.codAmount > 0 && o.codSettlementId === null,
    )!;
    act(() => {
      expect(
        result.current.loginWithCredentials('subadmin.finance@superfast.vn', 'SfdSubAdmin@2026!').ok,
      ).toBe(true);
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
