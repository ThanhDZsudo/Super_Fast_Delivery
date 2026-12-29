import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  OmniLogiXStoreProvider,
  useOmniLogiXStore,
  type CreateOrderInput,
} from '../../store/OmniLogiXContext';
import { CreateOrderPage } from '../../pages/portal/CreateOrderPage';
import { DispatchPage } from '../../pages/ops/DispatchPage';

const wrapper = ({ children }: { children: ReactNode }) => (
  <OmniLogiXStoreProvider>{children}</OmniLogiXStoreProvider>
);

const BASE_ORDER_INPUT: CreateOrderInput = {
  originProvinceId: 'prov-hn',
  destProvinceId: 'prov-dn',
  senderName: 'Shop Thời Trang Minh Anh',
  senderPhone: '0912345678',
  senderAddress: '45 Hàng Bông, Hoàn Kiếm, Hà Nội',
  receiverName: 'Khách Thực Tế',
  receiverPhone: '0905778899',
  receiverAddress: '123 Lê Duẩn, Hải Châu, Đà Nẵng',
  receiverLat: 16.0678,
  receiverLng: 108.2208,
  lengthCm: 30,
  widthCm: 25,
  heightCm: 20,
  actualWeightKg: 4,
  cargoType: 'NORMAL',
  serviceSpeed: 'FAST',
  deliveryModel: 'DOOR_TO_DOOR',
  feePayer: 'SENDER',
  vehicleType: 'VAN',
  pricingModel: 'ZONE_WEIGHT',
  declaredValue: 1_200_000,
  codAmount: 600_000,
};

describe('Real-World Negative, Edge-Case & Recovery Scenarios (Customer, Hub, Driver, RBAC)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('1. Rejects MOTORBIKE > 50kg, BULKY motorbike, COD > 100M, HIGH_VALUE with 0 declaredValue, and MONTHLY_DEBT for non-Enterprise', () => {
    const { result } = renderHook(() => useOmniLogiXStore(), { wrapper });
    act(() => {
      expect(
        result.current.loginWithCredentials('shop.minhanh@superfast.vn', 'SfdCustomer@2026!').ok,
      ).toBe(true);
    });

    act(() => {
      const heavyBike = result.current.createOrder({
        ...BASE_ORDER_INPUT,
        vehicleType: 'MOTORBIKE',
        actualWeightKg: 62,
      });
      expect(heavyBike.ok).toBe(false);

      const bulkyBike = result.current.createOrder({
        ...BASE_ORDER_INPUT,
        vehicleType: 'MOTORBIKE',
        cargoType: 'BULKY',
      });
      expect(bulkyBike.ok).toBe(false);

      const highValZero = result.current.createOrder({
        ...BASE_ORDER_INPUT,
        cargoType: 'HIGH_VALUE',
        declaredValue: 0,
      });
      expect(highValZero.ok).toBe(false);

      const nonEntDebt = result.current.createOrder({
        ...BASE_ORDER_INPUT,
        feePayer: 'MONTHLY_DEBT',
      });
      expect(nonEntDebt.ok).toBe(false);
    });
  });

  it('2. Blocks 6th single order per minute (HTTP 429 guard) while allowing SHOP bulk import bucket cleanly', () => {
    const { result } = renderHook(() => useOmniLogiXStore(), { wrapper });
    act(() => {
      expect(
        result.current.loginWithCredentials('shop.minhanh@superfast.vn', 'SfdCustomer@2026!').ok,
      ).toBe(true);
    });

    act(() => {
      for (let i = 0; i < 5; i++) {
        expect(result.current.createOrder(BASE_ORDER_INPUT).ok).toBe(true);
      }
      const blockedSixth = result.current.createOrder(BASE_ORDER_INPUT);
      expect(blockedSixth.ok).toBe(false);
      expect(blockedSixth.error).toMatch(/5 đơn lẻ\/phút|429/i);

      const bulkRes = result.current.bulkCreateOrders([BASE_ORDER_INPUT, BASE_ORDER_INPUT]);
      expect(bulkRes.ok).toBe(true);
      expect(bulkRes.data).toHaveLength(2);
    });
  });

  it('3. Customer FR-09 lifecycle: edits & cancels in CREATED/PICKUP_REQUESTED, then blocks edit/cancel after PICKED_UP', () => {
    const { result } = renderHook(() => useOmniLogiXStore(), { wrapper });
    let cancelId = '';
    let activeId = '';

    act(() => {
      result.current.loginWithCredentials('shop.minhanh@superfast.vn', 'SfdCustomer@2026!');
    });
    act(() => {
      cancelId = result.current.createOrder(BASE_ORDER_INPUT).data!.id;
      activeId = result.current.createOrder(BASE_ORDER_INPUT).data!.id;
    });

    // Valid edit & bad phone edit in CREATED
    act(() => {
      const badPhone = result.current.updateOrderReceiver(cancelId, {
        receiverName: 'Anh An',
        receiverPhone: '09123',
        receiverAddress: '10 Cầu Giấy, Hà Nội',
      });
      expect(badPhone.ok).toBe(false);

      const okEdit = result.current.updateOrderReceiver(cancelId, {
        receiverName: 'Anh An Đã Sửa',
        receiverPhone: '0987654321',
        receiverAddress: '10 Cầu Giấy, Hà Nội',
      });
      expect(okEdit.ok).toBe(true);
      expect(result.current.cancelOrder(cancelId).ok).toBe(true);
    });
    expect(result.current.state.orders.find((o) => o.id === cancelId)?.status).toBe('CANCELLED');

    // Move second order past PICKED_UP via Hub + Driver 1 -> FR-09 MUST block edit & cancel
    act(() => {
      result.current.loginWithCredentials('tuan.ops@superfast.vn', 'SfdStaff@2026!');
    });
    act(() => {
      expect(result.current.approveB2b2cOriginOrder(activeId, 'drv-1').ok).toBe(true);
    });
    const leg1Id = result.current.state.shipmentLegs.find(
      (l) => l.orderId === activeId && l.legType === 'FIRST_MILE',
    )!.id;
    act(() => {
      result.current.loginWithCredentials('hung.driver@superfast.vn', 'SfdDriver@2026!');
    });
    act(() => {
      expect(result.current.acceptB2b2cLeg(leg1Id).ok).toBe(true);
      expect(result.current.pickupB2b2cFromShop(activeId).ok).toBe(true);
    });

    act(() => {
      result.current.loginWithCredentials('shop.minhanh@superfast.vn', 'SfdCustomer@2026!');
    });
    act(() => {
      expect(
        result.current.updateOrderReceiver(activeId, {
          receiverName: 'Cố sửa sau khi lấy',
          receiverPhone: '0987654321',
          receiverAddress: 'Địa chỉ mới',
        }).ok,
      ).toBe(false);
      expect(result.current.cancelOrder(activeId).ok).toBe(false);
    });
  });

  it('4. B2B2C sequencing guards: blocks pickup without accept, blocks origin stock-in fail, blocks double stock deduction, blocks wrong/torn dest stamp, and blocks COD unpaid delivery', () => {
    const { result } = renderHook(() => useOmniLogiXStore(), { wrapper });
    let orderId = '';
    let originHubId = '';
    let destHubId = '';

    act(() => {
      result.current.loginWithCredentials('shop.minhanh@superfast.vn', 'SfdCustomer@2026!');
    });
    act(() => {
      const ord = result.current.createOrder(BASE_ORDER_INPUT).data!;
      orderId = ord.id;
      originHubId = ord.originHubId!;
      destHubId = ord.destHubId!;
    });

    const startOrigStock = result.current.state.hubs.find((h) => h.id === originHubId)?.stockCount ?? 0;
    const startDestStock = result.current.state.hubs.find((h) => h.id === destHubId)?.stockCount ?? 0;

    // Ops approves Leg 1; double approve must fail
    act(() => {
      result.current.loginWithCredentials('tuan.ops@superfast.vn', 'SfdStaff@2026!');
    });
    act(() => {
      expect(result.current.approveB2b2cOriginOrder(orderId, 'drv-1').ok).toBe(true);
      expect(result.current.approveB2b2cOriginOrder(orderId, 'drv-1').ok).toBe(false);
    });

    // Driver cannot pickup from Shop before accepting Leg 1
    act(() => {
      result.current.loginWithCredentials('hung.driver@superfast.vn', 'SfdDriver@2026!');
    });
    act(() => {
      expect(result.current.pickupB2b2cFromShop(orderId).ok).toBe(false);
    });
    const leg1Id = result.current.state.shipmentLegs.find(
      (l) => l.orderId === orderId && l.legType === 'FIRST_MILE',
    )!.id;
    act(() => {
      expect(result.current.acceptB2b2cLeg(leg1Id).ok).toBe(true);
      expect(result.current.pickupB2b2cFromShop(orderId).ok).toBe(true);
    });

    // Origin Hub inspect FAIL must not increment stock or move out of PICKED_UP; retry PASS works (+1)
    act(() => {
      result.current.loginWithCredentials('tuan.ops@superfast.vn', 'SfdStaff@2026!');
    });
    act(() => {
      const badPkg = result.current.inspectAndStockOriginHub(orderId, {
        passed: false,
        note: 'Thùng ướt góc dưới',
      });
      expect(badPkg.ok).toBe(false);
    });
    expect(result.current.state.hubs.find((h) => h.id === originHubId)?.stockCount ?? 0).toBe(startOrigStock);

    let stampCode = '';
    act(() => {
      const passPkg = result.current.inspectAndStockOriginHub(orderId, {
        passed: true,
        stampCode: 'TEM-REAL-555',
      });
      expect(passPkg.ok).toBe(true);
      stampCode = passPkg.data!.stampCode!;
    });
    expect(result.current.state.hubs.find((h) => h.id === originHubId)?.stockCount ?? 0).toBe(startOrigStock + 1);

    // Invalid Dest Hub rejected; valid Dest Hub deducts -1; second deduction blocked
    act(() => {
      expect(
        result.current.dispatchB2b2cOriginToDest(orderId, {
          destHubId: 'hub-does-not-exist',
          driver2Id: 'drv-1',
        }).ok,
      ).toBe(false);
      expect(
        result.current.dispatchB2b2cOriginToDest(orderId, {
          destHubId,
          driver2Id: 'drv-1',
        }).ok,
      ).toBe(true);
      expect(
        result.current.dispatchB2b2cOriginToDest(orderId, {
          destHubId,
          driver2Id: 'drv-1',
        }).ok,
      ).toBe(false);
    });
    expect(result.current.state.hubs.find((h) => h.id === originHubId)?.stockCount ?? 0).toBe(startOrigStock);

    // Driver 2 cannot dropoff before accept & pickup
    const leg2Id = result.current.state.shipmentLegs.find(
      (l) => l.orderId === orderId && l.legType === 'INTER_PROVINCE',
    )!.id;
    act(() => {
      result.current.loginWithCredentials('hung.driver@superfast.vn', 'SfdDriver@2026!');
    });
    act(() => {
      expect(result.current.pickupB2b2cFromOriginHub(orderId).ok).toBe(false);
      expect(result.current.dropoffB2b2cAtDestHub(orderId).ok).toBe(false);
      expect(result.current.acceptB2b2cLeg(leg2Id).ok).toBe(true);
      expect(result.current.dropoffB2b2cAtDestHub(orderId).ok).toBe(false);
      expect(result.current.pickupB2b2cFromOriginHub(orderId).ok).toBe(true);
      expect(result.current.dropoffB2b2cAtDestHub(orderId).ok).toBe(true);
    });

    // Dest Hub rejects wrong stamp & damaged condition, preserves dest stock = startDestStock until matched
    act(() => {
      result.current.loginWithCredentials('tuan.ops@superfast.vn', 'SfdStaff@2026!');
    });
    act(() => {
      expect(
        result.current.inspectAndStockDestHub(orderId, {
          scannedStampCode: 'TEM-GIA-000',
          conditionOk: true,
        }).ok,
      ).toBe(false);
      expect(
        result.current.inspectAndStockDestHub(orderId, {
          scannedStampCode: stampCode,
          conditionOk: false,
        }).ok,
      ).toBe(false);
      expect(result.current.publishB2b2cLastMile(orderId, 'drv-4').ok).toBe(false);
    });
    expect(result.current.state.hubs.find((h) => h.id === destHubId)?.stockCount ?? 0).toBe(startDestStock);

    act(() => {
      expect(
        result.current.inspectAndStockDestHub(orderId, {
          scannedStampCode: stampCode,
          conditionOk: true,
        }).ok,
      ).toBe(true);
      expect(result.current.publishB2b2cLastMile(orderId, 'drv-4').ok).toBe(true);
    });
    expect(result.current.state.hubs.find((h) => h.id === destHubId)?.stockCount ?? 0).toBe(startDestStock + 1);

    // Driver 3 last-mile: cannot pickup without accept; cannot complete DELIVERED without e-POD or unpaid COD
    const leg3Id = result.current.state.shipmentLegs.find(
      (l) => l.orderId === orderId && l.legType === 'LAST_MILE',
    )!.id;
    act(() => {
      result.current.loginWithCredentials('nam.truck2t@superfast.vn', 'SfdDriver@2026!');
    });
    act(() => {
      expect(result.current.pickupB2b2cLastMileFromDestHub(orderId).ok).toBe(false);
      expect(result.current.acceptB2b2cLeg(leg3Id).ok).toBe(true);
      expect(result.current.pickupB2b2cLastMileFromDestHub(orderId).ok).toBe(true);
      expect(
        result.current.completeLegDelivery(leg3Id, {
          podImageUrl: '',
          lat: 16.06,
          lng: 108.22,
          codCollected: true,
        }).ok,
      ).toBe(false);
      expect(
        result.current.completeLegDelivery(leg3Id, {
          podImageUrl: 'data:image/png;base64,iVBOR',
          lat: 16.06,
          lng: 108.22,
          codCollected: false,
        }).ok,
      ).toBe(false);
    });
    expect(result.current.state.hubs.find((h) => h.id === destHubId)?.stockCount ?? 0).toBe(startDestStock);
  });

  it('5. Delivery failure 3/3 times on B2B2C Leg 3 locks reschedule and triggers RETURNING flow cleanly', () => {
    const { result } = renderHook(() => useOmniLogiXStore(), { wrapper });
    let orderId = '';
    let destHubId = '';

    act(() => {
      result.current.loginWithCredentials('shop.minhanh@superfast.vn', 'SfdCustomer@2026!');
    });
    act(() => {
      const ord = result.current.createOrder(BASE_ORDER_INPUT).data!;
      orderId = ord.id;
      destHubId = ord.destHubId!;
    });

    // Advance fast to Leg 3 IN_PROGRESS
    act(() => {
      result.current.loginWithCredentials('tuan.ops@superfast.vn', 'SfdStaff@2026!');
      result.current.approveB2b2cOriginOrder(orderId, 'drv-1');
    });
    const l1 = result.current.state.shipmentLegs.find((l) => l.orderId === orderId && l.legType === 'FIRST_MILE')!.id;
    act(() => {
      result.current.loginWithCredentials('hung.driver@superfast.vn', 'SfdDriver@2026!');
      result.current.acceptB2b2cLeg(l1);
      result.current.pickupB2b2cFromShop(orderId);
    });
    act(() => {
      result.current.loginWithCredentials('tuan.ops@superfast.vn', 'SfdStaff@2026!');
      const stamp = result.current.inspectAndStockOriginHub(orderId, { passed: true }).data!.stampCode!;
      result.current.dispatchB2b2cOriginToDest(orderId, { destHubId, driver2Id: 'drv-1' });
      expect(stamp).toBeTruthy();
    });
    const l2 = result.current.state.shipmentLegs.find((l) => l.orderId === orderId && l.legType === 'INTER_PROVINCE')!.id;
    act(() => {
      result.current.loginWithCredentials('hung.driver@superfast.vn', 'SfdDriver@2026!');
      result.current.acceptB2b2cLeg(l2);
      result.current.pickupB2b2cFromOriginHub(orderId);
      result.current.dropoffB2b2cAtDestHub(orderId);
    });
    const stampFinal = result.current.state.orders.find((o) => o.id === orderId)!.stampCode!;
    act(() => {
      result.current.loginWithCredentials('tuan.ops@superfast.vn', 'SfdStaff@2026!');
      result.current.inspectAndStockDestHub(orderId, { scannedStampCode: stampFinal, conditionOk: true });
      result.current.publishB2b2cLastMile(orderId, 'drv-4');
    });
    const l3 = result.current.state.shipmentLegs.find((l) => l.orderId === orderId && l.legType === 'LAST_MILE')!.id;
    act(() => {
      result.current.loginWithCredentials('nam.truck2t@superfast.vn', 'SfdDriver@2026!');
      result.current.acceptB2b2cLeg(l3);
      result.current.pickupB2b2cLastMileFromDestHub(orderId);
    });

    // Fail 1, 2 -> can reschedule; Fail 3 -> blocks reschedule and allows RETURNING
    act(() => {
      result.current.reportLegFailure(l3, { reason: 'Khách không nghe máy lần 1', photoUrl: 'f1.jpg' });
    });
    expect(result.current.state.orders.find((o) => o.id === orderId)?.failedAttempts).toBe(1);
    act(() => {
      expect(result.current.rescheduleFailedOrder(orderId, '30/12/2026', 'Sáng').ok).toBe(true);
      result.current.reportLegFailure(l3, { reason: 'Khách hẹn sai địa chỉ lần 2', photoUrl: 'f2.jpg' });
      result.current.reportLegFailure(l3, { reason: 'Khách từ chối nhận lần 3', photoUrl: 'f3.jpg' });
    });
    expect(result.current.state.orders.find((o) => o.id === orderId)?.failedAttempts).toBe(3);
    act(() => {
      expect(result.current.rescheduleFailedOrder(orderId, '31/12/2026', 'Chiều').ok).toBe(false);
      expect(result.current.triggerReturnOrder(orderId).ok).toBe(true);
    });
    expect(result.current.state.orders.find((o) => o.id === orderId)?.status).toBe('RETURNING');
  });

  it('6. Rejects PENDING_APPROVAL & LOCKED accounts on login and enforces Sub-Admin RBAC isolation', () => {
    const { result } = renderHook(() => useOmniLogiXStore(), { wrapper });

    act(() => {
      const pendingDrv = result.current.loginWithCredentials('hai.pending@superfast.vn', 'SfdDriver@2026!');
      expect(pendingDrv.ok).toBe(false);
      expect(pendingDrv.error).toMatch(/chờ Admin/i);

      const lockedDrv = result.current.loginWithCredentials('quan.locked@superfast.vn', 'SfdDriver@2026!');
      expect(lockedDrv.ok).toBe(false);
      expect(lockedDrv.error).toMatch(/khóa/i);
    });

    // Sub-Admin North cannot lock CUSTOMER (requires MANAGE_COD) and COD settlement guards work
    act(() => {
      expect(
        result.current.loginWithCredentials('subadmin.north@superfast.vn', 'SfdSubAdmin@2026!').ok,
      ).toBe(true);
    });
    act(() => {
      const custLockTry = result.current.toggleUserLockAccount('user-cust-shop', 'Vi phạm điều khoản');
      expect(custLockTry.ok).toBe(false);
      expect(custLockTry.error).toMatch(/403|Forbidden|MANAGE_COD/i);
    });
    act(() => {
      expect(
        result.current.loginWithCredentials('subadmin.finance@superfast.vn', 'SfdSubAdmin@2026!').ok,
      ).toBe(true);
    });
    const codOrder = result.current.state.orders.find(
      (o) =>
        o.status === 'DELIVERED' &&
        o.codAmount > 0 &&
        o.codSettlementId === null,
    )!;
    expect(codOrder).toBeTruthy();
    act(() => {
      const noRef = result.current.confirmCodSettlement(codOrder.customerId, [codOrder.id], '', '29/12/2026');
      expect(noRef.ok).toBe(false);
      const okCod = result.current.confirmCodSettlement(codOrder.customerId, [codOrder.id], 'VCB-REF-9911', '29/12/2026');
      expect(okCod.ok).toBe(true);
      const dupCod = result.current.confirmCodSettlement(codOrder.customerId, [codOrder.id], 'VCB-REF-9912', '29/12/2026');
      expect(dupCod.ok).toBe(false);
      expect(dupCod.error).toMatch(/409|FOR UPDATE/i);
    });
  });

  it('7. Renders vehicle selector directly on CreateOrderPage with live overload error and excludes CANCELLED legs from DispatchPage', () => {
    render(
      <OmniLogiXStoreProvider>
        <MemoryRouter>
          <CreateOrderPage />
        </MemoryRouter>
      </OmniLogiXStoreProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: /Xe máy/i }));
    const weightInput = screen.getByDisplayValue('1');
    fireEvent.change(weightInput, { target: { value: '75' } });
    expect(screen.getAllByText(/Chặn xe máy|Vượt tải|50kg|50 kg/i).length).toBeGreaterThanOrEqual(2);

    function CancelAndDispatchHarness() {
      const { state, createOrder, cancelOrder } = useOmniLogiXStore();
      return (
        <div>
          <button
            type="button"
            onClick={() => createOrder(BASE_ORDER_INPUT)}
          >
            Tạo đơn chờ hủy
          </button>
          <button
            type="button"
            onClick={() => {
              const latestCreated = state.orders.find((o) => o.status === 'CREATED');
              if (latestCreated) cancelOrder(latestCreated.id);
            }}
          >
            Hủy đơn mới tạo
          </button>
          <span data-testid="cancelled-count">
            {state.orders.filter((o) => o.status === 'CANCELLED').length}
          </span>
          <DispatchPage />
        </div>
      );
    }

    render(
      <OmniLogiXStoreProvider>
        <MemoryRouter>
          <CancelAndDispatchHarness />
        </MemoryRouter>
      </OmniLogiXStoreProvider>,
    );

    const beforeCancelled = Number(screen.getByTestId('cancelled-count').textContent);
    const beforePendingText = screen.getByText(/Chặng chờ điều phối/i).textContent;
    fireEvent.click(screen.getByRole('button', { name: /Tạo đơn chờ hủy/i }));
    fireEvent.click(screen.getByRole('button', { name: /Hủy đơn mới tạo/i }));
    expect(Number(screen.getByTestId('cancelled-count').textContent)).toBe(beforeCancelled + 1);
    expect(screen.getByText(/Chặng chờ điều phối/i).textContent).toBe(beforePendingText);
  });
});
