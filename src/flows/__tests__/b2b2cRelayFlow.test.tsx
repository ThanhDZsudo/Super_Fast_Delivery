import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  OmniLogiXStoreProvider,
  useOmniLogiXStore,
  type CreateOrderInput,
} from '../../store/OmniLogiXContext';
import { recommendDestHubCandidates, recommendNearestOriginHub } from '../../domain/b2b2c';

const wrapper = ({ children }: { children: ReactNode }) => (
  <OmniLogiXStoreProvider>{children}</OmniLogiXStoreProvider>
);

const B2B2C_ORDER_INPUT: CreateOrderInput = {
  originProvinceId: 'prov-hn',
  destProvinceId: 'prov-dn',
  senderName: 'Shop Thời Trang Minh Anh',
  senderPhone: '0912345678',
  senderAddress: '45 Hàng Bông, Hoàn Kiếm, Hà Nội',
  receiverName: 'Lê Minh Khang',
  receiverPhone: '0905778899',
  receiverAddress: '123 Lê Duẩn, Hải Châu, Đà Nẵng',
  receiverLat: 16.0678,
  receiverLng: 108.2208,
  lengthCm: 35,
  widthCm: 25,
  heightCm: 20,
  actualWeightKg: 5,
  cargoType: 'NORMAL',
  serviceSpeed: 'FAST',
  deliveryModel: 'DOOR_TO_DOOR',
  feePayer: 'SENDER',
  vehicleType: 'VAN',
  pricingModel: 'ZONE_WEIGHT',
  declaredValue: 1_500_000,
  codAmount: 950_000,
};

describe('TDD B2B2C Relay Lifecycle (Shop -> Origin Hub -> Drivers -> Dest Hub -> Customer)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('completes all 8 B2B2C relay steps with nearest hub suggestions, stamp check, and +1/-1 hub stock invariants', () => {
    const { result } = renderHook(() => useOmniLogiXStore(), { wrapper });

    // 1. Shop submits order -> system automatically matches nearest Origin Hub & suggested Dest Hub
    let orderId = '';
    let originHubId = '';
    let suggestedDestHubId = '';

    act(() => {
      expect(
        result.current.loginWithCredentials('shop.minhanh@superfast.vn', 'SfdCustomer@2026!').ok,
      ).toBe(true);
    });

    const nearestOrig = recommendNearestOriginHub(
      'prov-hn',
      result.current.state.hubs,
      result.current.state.provinces,
    );
    const destCandidates = recommendDestHubCandidates(
      'prov-dn',
      result.current.state.hubs,
      result.current.state.provinces,
      16.0678,
      108.2208,
      3,
    );
    expect(nearestOrig?.hub.provinceId).toBe('prov-hn');
    expect(destCandidates.length).toBeGreaterThanOrEqual(1);
    expect(destCandidates[0].hub.provinceId).toBe('prov-dn');

    act(() => {
      const res = result.current.createOrder(B2B2C_ORDER_INPUT);
      expect(res.ok).toBe(true);
      orderId = res.data!.id;
      expect(res.data!.originHubId).toBeTruthy();
      expect(res.data!.destHubId).toBeTruthy();
      expect(res.data!.b2b2cStage).toBe('SUBMITTED_TO_ORIGIN_HUB');
      originHubId = res.data!.originHubId!;
      suggestedDestHubId = res.data!.destHubId!;
    });

    const initialOriginStock =
      result.current.state.hubs.find((h) => h.id === originHubId)?.stockCount ?? 0;
    const initialDestStock =
      result.current.state.hubs.find((h) => h.id === suggestedDestHubId)?.stockCount ?? 0;

    // Guard: cannot inspect & stock at origin hub BEFORE origin hub approves and Driver 1 picks up
    act(() => {
      expect(
        result.current.loginWithCredentials('tuan.ops@superfast.vn', 'SfdStaff@2026!').ok,
      ).toBe(true);
    });
    act(() => {
      const prematureStock = result.current.inspectAndStockOriginHub(orderId, {
        passed: true,
        stampCode: 'TEM-PREMATURE',
      });
      expect(prematureStock.ok).toBe(false);
    });

    // 2. Origin Hub approves order and dispatches Leg 1 to system for Driver 1
    act(() => {
      const approved = result.current.approveB2b2cOriginOrder(orderId, 'drv-2');
      expect(approved.ok).toBe(true);
      expect(approved.data!.b2b2cStage).toBe('ORIGIN_HUB_APPROVED');
      expect(approved.data!.status).toBe('PICKUP_REQUESTED');
    });

    const leg1 = result.current.state.shipmentLegs.find(
      (l) => l.orderId === orderId && l.legType === 'FIRST_MILE',
    )!;
    expect(leg1).toBeTruthy();

    // 3. Driver 1 accepts Leg 1, goes to Shop and picks up order -> carries to Origin Hub
    act(() => {
      expect(
        result.current.loginWithCredentials('thang.driver@superfast.vn', 'SfdDriver@2026!').ok,
      ).toBe(true);
    });
    act(() => {
      expect(result.current.acceptB2b2cLeg(leg1.id).ok).toBe(true);
    });
    expect(
      result.current.state.orders.find((o) => o.id === orderId)?.b2b2cStage,
    ).toBe('LEG1_DRIVER_ACCEPTED');
    expect(
      result.current.state.shipmentLegs.find((l) => l.id === leg1.id)?.acceptedAt,
    ).toBeTruthy();

    act(() => {
      const picked = result.current.pickupB2b2cFromShop(orderId);
      expect(picked.ok).toBe(true);
      expect(picked.data!.status).toBe('PICKED_UP');
      expect(picked.data!.b2b2cStage).toBe('LEG1_PICKED_UP_FROM_SHOP');
    });

    // 4. Origin Hub receives from Driver 1, inspects (failed rejected, passed succeeds), stamps label & adds +1 stock
    act(() => {
      expect(
        result.current.loginWithCredentials('tuan.ops@superfast.vn', 'SfdStaff@2026!').ok,
      ).toBe(true);
    });
    act(() => {
      const failedInspect = result.current.inspectAndStockOriginHub(orderId, {
        passed: false,
        note: 'Thùng móp nhẹ chưa đóng lại',
      });
      expect(failedInspect.ok).toBe(false);
    });

    let stampCode = '';
    act(() => {
      const okInspect = result.current.inspectAndStockOriginHub(orderId, {
        passed: true,
        stampCode: 'TEM-HN-88412',
      });
      expect(okInspect.ok).toBe(true);
      expect(okInspect.data!.b2b2cStage).toBe('ORIGIN_HUB_INSPECTED_STAMPED');
      expect(okInspect.data!.status).toBe('IN_ORIGIN_HUB');
      expect(okInspect.data!.originStocked).toBe(true);
      stampCode = okInspect.data!.stampCode!;
      expect(stampCode).toBe('TEM-HN-88412');
    });
    expect(
      result.current.state.hubs.find((h) => h.id === originHubId)?.stockCount,
    ).toBe(initialOriginStock + 1);

    // 5. Origin Hub selects nearest suggested Dest Hub, system re-checks stamp & deducts Origin Hub stock (-1), publishes Leg 2
    act(() => {
      const dispatched = result.current.dispatchB2b2cOriginToDest(orderId, {
        destHubId: suggestedDestHubId,
        driver2Id: 'drv-1',
      });
      expect(dispatched.ok).toBe(true);
      expect(dispatched.data!.b2b2cStage).toBe('ORIGIN_DISPATCHED_DEDUCTED');
      expect(dispatched.data!.originStocked).toBe(false);
    });
    expect(
      result.current.state.hubs.find((h) => h.id === originHubId)?.stockCount,
    ).toBe(initialOriginStock);

    // Guard: cannot deduct Origin Hub stock twice
    act(() => {
      const doubleDeduct = result.current.dispatchB2b2cOriginToDest(orderId, {
        destHubId: suggestedDestHubId,
        driver2Id: 'drv-1',
      });
      expect(doubleDeduct.ok).toBe(false);
    });

    // 6. Driver 2 accepts Leg 2, arrives at Origin Hub to pick up & delivers to designated Dest Hub
    const leg2 = result.current.state.shipmentLegs.find(
      (l) => l.orderId === orderId && l.legType === 'INTER_PROVINCE',
    )!;
    act(() => {
      expect(
        result.current.loginWithCredentials('hung.driver@superfast.vn', 'SfdDriver@2026!').ok,
      ).toBe(true);
    });
    act(() => {
      expect(result.current.acceptB2b2cLeg(leg2.id).ok).toBe(true);
    });
    act(() => {
      const transit = result.current.pickupB2b2cFromOriginHub(orderId);
      expect(transit.ok).toBe(true);
      expect(transit.data!.status).toBe('LINEHAUL_IN_TRANSIT');
      expect(transit.data!.b2b2cStage).toBe('LEG2_DRIVER_ACCEPTED');
    });
    act(() => {
      const dropped = result.current.dropoffB2b2cAtDestHub(orderId);
      expect(dropped.ok).toBe(true);
      expect(dropped.data!.b2b2cStage).toBe('LEG2_DELIVERED_TO_DEST_HUB');
    });

    // 7. Dest Hub inspects stamp (mismatch blocked!) & stocks package (+1 Dest Hub stock)
    act(() => {
      expect(
        result.current.loginWithCredentials('tuan.ops@superfast.vn', 'SfdStaff@2026!').ok,
      ).toBe(true);
    });
    act(() => {
      const wrongStamp = result.current.inspectAndStockDestHub(orderId, {
        scannedStampCode: 'TEM-SAI-000',
        conditionOk: true,
      });
      expect(wrongStamp.ok).toBe(false);
    });
    act(() => {
      const stockedDest = result.current.inspectAndStockDestHub(orderId, {
        scannedStampCode: stampCode,
        conditionOk: true,
      });
      expect(stockedDest.ok).toBe(true);
      expect(stockedDest.data!.status).toBe('IN_DEST_HUB');
      expect(stockedDest.data!.b2b2cStage).toBe('DEST_HUB_INSPECTED_STOCKED');
      expect(stockedDest.data!.destStocked).toBe(true);
    });
    expect(
      result.current.state.hubs.find((h) => h.id === suggestedDestHubId)?.stockCount,
    ).toBe(initialDestStock + 1);

    // 8. Dest Hub publishes Leg 3 -> Driver 3 accepts & picks up (deducts Dest Hub stock -1) -> delivers to Customer (DELIVERED)
    act(() => {
      const pub3 = result.current.publishB2b2cLastMile(orderId, 'drv-4');
      expect(pub3.ok).toBe(true);
      expect(pub3.data!.b2b2cStage).toBe('DEST_DISPATCHED_TO_LAST_MILE');
    });
    const leg3 = result.current.state.shipmentLegs.find(
      (l) => l.orderId === orderId && l.legType === 'LAST_MILE',
    )!;
    act(() => {
      expect(
        result.current.loginWithCredentials('nam.truck2t@superfast.vn', 'SfdDriver@2026!').ok,
      ).toBe(true);
    });
    act(() => {
      expect(result.current.acceptB2b2cLeg(leg3.id).ok).toBe(true);
    });
    act(() => {
      const outForDelivery = result.current.pickupB2b2cLastMileFromDestHub(orderId);
      expect(outForDelivery.ok).toBe(true);
      expect(outForDelivery.data!.status).toBe('OUT_FOR_DELIVERY');
      expect(outForDelivery.data!.b2b2cStage).toBe('LEG3_DRIVER_ACCEPTED_DELIVERING');
      expect(outForDelivery.data!.destStocked).toBe(false);
    });
    expect(
      result.current.state.hubs.find((h) => h.id === suggestedDestHubId)?.stockCount,
    ).toBe(initialDestStock);

    act(() => {
      expect(
        result.current.completeLegDelivery(leg3.id, {
          podImageUrl: 'data:image/svg+xml;utf8,<svg/>',
          lat: 16.0678,
          lng: 108.2208,
          note: 'Khách nhận hàng nguyên vẹn tem',
          codCollected: true,
        }).ok,
      ).toBe(true);
    });
    const finalOrd = result.current.state.orders.find((o) => o.id === orderId)!;
    expect(finalOrd.status).toBe('DELIVERED');
    expect(finalOrd.b2b2cStage).toBe('DELIVERED_TO_CUSTOMER');
  });
});
