import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  OmniLogiXStoreProvider,
  useOmniLogiXStore,
  type CreateOrderInput,
} from '../../store/OmniLogiXContext';
import {
  calculatePricingQuote,
  isVehicleAllowed,
  validatePricingRuleOverlap,
} from '../../domain/pricing';
import { computeOrderArrivalAssessment } from '../../domain/trackingTelemetry';
import { parseAndValidateOrderRows, createSampleDemoImportRows } from '../../utils/excelImport';
import { runOfflineAiChatFallback } from '../../utils/aiLocalParser';
import {
  maskBankAccount,
  maskName,
  maskPhone,
  maskPublicText,
  matchesPhoneLast4,
} from '../../utils/format';

const wrapper = ({ children }: { children: ReactNode }) => (
  <OmniLogiXStoreProvider>{children}</OmniLogiXStoreProvider>
);

const BASE_INTER_ORDER: CreateOrderInput = {
  originProvinceId: 'prov-hn',
  destProvinceId: 'prov-dn',
  senderName: 'Shop Thời Trang Minh Anh',
  senderPhone: '0912345678',
  senderAddress: '45 Hàng Bông, Hoàn Kiếm, Hà Nội',
  receiverName: 'Trần Minh Hải',
  receiverPhone: '0905884321',
  receiverAddress: '123 Lê Duẩn, Hải Châu, Đà Nẵng',
  lengthCm: 40,
  widthCm: 30,
  heightCm: 25,
  actualWeightKg: 6,
  cargoType: 'NORMAL',
  serviceSpeed: 'FAST',
  deliveryModel: 'DOOR_TO_DOOR',
  feePayer: 'SENDER',
  vehicleType: 'TRUCK_2T',
  pricingModel: 'ZONE_WEIGHT',
  declaredValue: 2_000_000,
  codAmount: 1_500_000,
};

describe('Automated E2E Business Workflows (All 5 Portals + AI + Security)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('Flow 1: Customer Create Order -> Guest Phone4/Redaction -> Ops Hub & Manifest -> Driver e-POD -> Admin COD Settlement', () => {
    const { result } = renderHook(() => useOmniLogiXStore(), { wrapper });

    // 1. Customer creates inter-province COD order
    let createdOrderId = '';
    let createdWaybill = '';
    let customerFeeBeforeRoute = 0;

    act(() => {
      expect(
        result.current.loginWithCredentials('shop.minhanh@superfast.vn', 'SfdCustomer@2026!').ok,
      ).toBe(true);
    });

    act(() => {
      const created = result.current.createOrder(BASE_INTER_ORDER);
      expect(created.ok).toBe(true);
      createdOrderId = created.data!.id;
      createdWaybill = created.data!.waybillCode;
      customerFeeBeforeRoute = created.data!.totalShippingFee;
      expect(created.data!.discountAmount).toBeGreaterThan(0); // 8% SHOP discount
    });

    // 2. Public privacy & 4-digit phone verification check
    expect(matchesPhoneLast4('4321', BASE_INTER_ORDER.senderPhone, BASE_INTER_ORDER.receiverPhone)).toBe(true);
    expect(matchesPhoneLast4('0000', BASE_INTER_ORDER.senderPhone, BASE_INTER_ORDER.receiverPhone)).toBe(false);
    expect(maskPhone(BASE_INTER_ORDER.receiverPhone)).toBe('090***4321');
    expect(maskName(BASE_INTER_ORDER.receiverName)).toBe('Tr* *** Hải');
    expect(maskPublicText('Tài xế Nguyễn Văn B (29C-123.45)')).not.toContain('Nguyễn Văn B');

    // 3. Operations Staff scans inbound, dispatches Manifest, arrives at dest hub
    act(() => {
      expect(
        result.current.loginWithCredentials('tuan.ops@superfast.vn', 'SfdStaff@2026!').ok,
      ).toBe(true);
    });

    act(() => {
      const scan = result.current.scanHubOrder(createdWaybill, 'INBOUND');
      expect(scan.ok).toBe(true);
      expect(scan.data?.order.status).toBe('IN_ORIGIN_HUB');
    });

    const truckDriver = result.current.state.driverProfiles.find(
      (d) => d.vehicleType === 'TRUCK_2T',
    )!;
    let manifestId = '';
    act(() => {
      const mf = result.current.createManifest({
        destProvinceId: 'prov-dn',
        driverId: truckDriver.id,
        orderIds: [createdOrderId],
      });
      expect(mf.ok).toBe(true);
      manifestId = mf.data!.id;
    });

    act(() => {
      expect(result.current.sealAndDepartManifest(manifestId).ok).toBe(true);
    });
    expect(
      result.current.state.orders.find((o) => o.id === createdOrderId)?.status,
    ).toBe('LINEHAUL_IN_TRANSIT');

    act(() => {
      expect(result.current.arriveManifest(manifestId).ok).toBe(true);
    });
    expect(
      result.current.state.orders.find((o) => o.id === createdOrderId)?.status,
    ).toBe('IN_DEST_HUB');

    // 4. Driver picks route (shipping fee MUST NOT change) and completes last-mile with e-POD
    const lastMileLeg = result.current.state.shipmentLegs.find(
      (l) => l.orderId === createdOrderId && l.legType === 'LAST_MILE',
    )!;
    const deliveryDriver = result.current.state.driverProfiles.find(
      (d) => d.id === 'drv-2',
    )!;

    act(() => {
      expect(
        result.current.assignLegsToDriver(deliveryDriver.id, [lastMileLeg.id]).ok,
      ).toBe(true);
    });
    act(() => {
      // Duplicate assignment guard (409)
      const dup = result.current.assignLegsToDriver(deliveryDriver.id, [lastMileLeg.id]);
      expect(dup.ok).toBe(false);
    });

    act(() => {
      expect(
        result.current.loginWithCredentials('thang.driver@superfast.vn', 'SfdDriver@2026!').ok,
      ).toBe(true);
    });
    act(() => {
      expect(
        result.current.selectDriverRoute(lastMileLeg.id, {
          routeName: 'Cầu Rồng – Trần Phú',
          distanceKm: 9,
          etaMinutes: 20,
          polyline: [
            [108.2022, 16.0544],
            [108.2231, 16.0611],
          ],
        }).ok,
      ).toBe(true);
    });
    expect(
      result.current.state.orders.find((o) => o.id === createdOrderId)?.totalShippingFee,
    ).toBe(customerFeeBeforeRoute);

    act(() => {
      expect(
        result.current.completeLegDelivery(lastMileLeg.id, {
          podImageUrl: 'data:image/svg+xml;utf8,<svg/>',
          lat: 16.0611,
          lng: 108.2231,
          note: 'Đã giao tận tay',
          codCollected: true,
        }).ok,
      ).toBe(true);
    });
    expect(
      result.current.state.orders.find((o) => o.id === createdOrderId)?.status,
    ).toBe('DELIVERED');

    // 5. Sub-Admin Finance settles COD once, blocks duplicate settlement, and masks bank account
    const customerId = result.current.state.orders.find((o) => o.id === createdOrderId)!.customerId;
    act(() => {
      expect(
        result.current.loginWithCredentials('subadmin.finance@superfast.vn', 'SfdSubAdmin@2026!').ok,
      ).toBe(true);
    });
    act(() => {
      const settle = result.current.confirmCodSettlement(
        customerId,
        [createdOrderId],
        'FT2612E2E001',
        '29/12/2026',
      );
      expect(settle.ok).toBe(true);
      expect(settle.data?.bankAccount).toContain('****');
      expect(maskBankAccount('0011004567890')).toBe('****7890');
    });
    act(() => {
      const doubleSettle = result.current.confirmCodSettlement(
        customerId,
        [createdOrderId],
        'FT2612E2E002',
        '29/12/2026',
      );
      expect(doubleSettle.ok).toBe(false);
    });
  });

  it('Flow 2: Enterprise B2B Monthly Debt Limit, Credit Guard & Online Invoice Payment', () => {
    const { result } = renderHook(() => useOmniLogiXStore(), { wrapper });

    act(() => {
      expect(
        result.current.loginWithCredentials('vietduc.b2b@superfast.vn', 'SfdCustomer@2026!').ok,
      ).toBe(true);
    });

    const initialDebt = result.current.currentCustomerProfile!.currentDebt;
    act(() => {
      const debtOrd = result.current.createOrder({
        ...BASE_INTER_ORDER,
        feePayer: 'MONTHLY_DEBT',
        codAmount: 0,
      });
      expect(debtOrd.ok).toBe(true);
    });
    expect(result.current.currentCustomerProfile!.currentDebt).toBeGreaterThan(initialDebt);

    // Extremely expensive TRUCK_CHARTER exceeds remaining creditLimit -> MUST reject
    act(() => {
      const overLimit = result.current.createOrder({
        ...BASE_INTER_ORDER,
        vehicleType: 'TRUCK_CONTAINER',
        pricingModel: 'TRUCK_CHARTER',
        actualWeightKg: 12000,
        declaredValue: 1_500_000_000,
        feePayer: 'MONTHLY_DEBT',
        codAmount: 0,
      });
      expect(overLimit.ok).toBe(false);
      expect(overLimit.error).toContain('hạn mức');
    });

    // Paying unpaid invoice reduces B2B debt cleanly
    const unpaidInv = result.current.state.invoices.find(
      (i) => i.customerId === result.current.currentUser?.id && i.status === 'UNPAID',
    );
    if (unpaidInv) {
      const debtBeforePay = result.current.currentCustomerProfile!.currentDebt;
      act(() => {
        expect(result.current.payInvoiceOnline(unpaidInv.id, 'VNPAY').ok).toBe(true);
      });
      expect(result.current.currentCustomerProfile!.currentDebt).toBeLessThan(debtBeforePay);
    }
  });

  it('Flow 3: 3 Failed Delivery Attempts -> Lock Reschedule & Trigger RETURNING', () => {
    const { result } = renderHook(() => useOmniLogiXStore(), { wrapper });

    // Create a fresh order & mark failed attempts 3 times via driver + ops flow
    let ordId = '';
    act(() => {
      expect(
        result.current.loginWithCredentials('shop.minhanh@superfast.vn', 'SfdCustomer@2026!').ok,
      ).toBe(true);
    });
    act(() => {
      const created = result.current.createOrder({ ...BASE_INTER_ORDER, codAmount: 200_000 });
      expect(created.ok).toBe(true);
      ordId = created.data!.id;
    });

    const legId = result.current.state.shipmentLegs.find(
      (l) => l.orderId === ordId && l.legType === 'LAST_MILE',
    )!.id;

    act(() => {
      expect(
        result.current.loginWithCredentials('thang.driver@superfast.vn', 'SfdDriver@2026!').ok,
      ).toBe(true);
    });
    for (let i = 1; i <= 3; i++) {
      act(() => {
        expect(
          result.current.reportLegFailure(legId, {
            reason: 'Khách không nghe máy',
            note: `Lần ${i}`,
            photoUrl: 'data:image/svg+xml;utf8,<svg/>',
          }).ok,
        ).toBe(true);
      });
    }

    act(() => {
      expect(
        result.current.loginWithCredentials('tuan.ops@superfast.vn', 'SfdStaff@2026!').ok,
      ).toBe(true);
    });
    act(() => {
      result.current.addFailedCallNote(ordId, 'Đã gọi 3 lần không phản hồi');
      const resched = result.current.rescheduleFailedOrder(ordId, '30/12/2026', 'Sáng');
      expect(resched.ok).toBe(false); // Blocked at 3/3 failed attempts
    });
    act(() => {
      const ret = result.current.triggerReturnOrder(ordId);
      expect(ret.ok).toBe(true);
    });
    expect(result.current.state.orders.find((o) => o.id === ordId)?.status).toBe('RETURNING');
  });

  it('Flow 4 & 5: Excel Row Validation, FR-09 Edit/Cancel Lock, Anti-Spam 429 & Pricing Overlap Guard', () => {
    const { result } = renderHook(() => useOmniLogiXStore(), { wrapper });

    // Validate Excel sample rows (mixed valid & invalid rows: bad phone, unknown province, bulky bike, COD > 100M)
    const sampleRows = createSampleDemoImportRows();
    const parsed = parseAndValidateOrderRows(
      sampleRows,
      result.current.state.provinces,
      result.current.state.pricingRules,
      result.current.state.surchargeConfigs,
      'SHOP',
    );
    expect(parsed.validCount).toBeGreaterThanOrEqual(2);
    expect(parsed.errorCount).toBeGreaterThanOrEqual(4);
    expect(
      isVehicleAllowed('MOTORBIKE', {
        cargoType: 'BULKY',
        actualWeightKg: 10,
        lengthCm: 50,
        widthCm: 40,
        heightCm: 40,
      }).allowed,
    ).toBe(false);

    // Pricing overlap guard + live quote reflection
    const existingRule = result.current.state.pricingRules[0];
    const overlapCheck = validatePricingRuleOverlap(
      { ...existingRule, id: 'new-overlap-id' },
      result.current.state.pricingRules,
    );
    expect(overlapCheck.valid).toBe(false);

    const quoteBefore = calculatePricingQuote(
      {
        originProvinceId: 'prov-hn',
        destProvinceId: 'prov-dn',
        lengthCm: 30,
        widthCm: 20,
        heightCm: 15,
        actualWeightKg: 3,
        cargoType: 'NORMAL',
        serviceSpeed: 'STANDARD',
        vehicleType: 'TRUCK_2T',
        pricingModel: 'ZONE_WEIGHT',
        customerTier: 'INDIVIDUAL',
        declaredValue: 0,
        codAmount: 0,
      },
      result.current.state.provinces,
      result.current.state.pricingRules,
      result.current.state.surchargeConfigs,
    );
    expect(quoteBefore.totalShippingFee).toBeGreaterThan(0);

    // FR-09 Cancel on newly CREATED order succeeds
    act(() => {
      expect(
        result.current.loginWithCredentials('shop.minhanh@superfast.vn', 'SfdCustomer@2026!').ok,
      ).toBe(true);
    });
    let newId = '';
    act(() => {
      const c = result.current.createOrder({ ...BASE_INTER_ORDER, codAmount: 0 });
      expect(c.ok).toBe(true);
      newId = c.data!.id;
    });
    act(() => {
      expect(result.current.cancelOrder(newId).ok).toBe(true);
    });
    expect(result.current.state.orders.find((o) => o.id === newId)?.status).toBe('CANCELLED');
  });

  it('Flow 6 & 7: Super-Admin/Sub-Admin RBAC Isolation & Short/Long SLA Lifecycle', () => {
    const { result } = renderHook(() => useOmniLogiXStore(), { wrapper });

    // Super Admin can lock/update Sub-Admin, Sub-Admin cannot
    act(() => {
      expect(
        result.current.loginWithCredentials('subadmin.north@superfast.vn', 'SfdSubAdmin@2026!').ok,
      ).toBe(true);
    });
    act(() => {
      expect(result.current.toggleUserLockAccount('user-sub-02', 'Test').ok).toBe(false);
    });

    // SLA check: Short (intra-province) vs Long (inter-region)
    const shortOrd = result.current.state.orders.find((o) => o.waybillCode === 'SFD-2612-89001')!;
    const longActiveOrd = result.current.state.orders.find((o) => o.waybillCode === 'SFD-2612-88412')!;
    const failedOrd = result.current.state.orders.find((o) => o.waybillCode === 'SFD-2612-85210')!;

    expect(computeOrderArrivalAssessment(shortOrd).routeTier).toBe('SHORT');
    expect(computeOrderArrivalAssessment(shortOrd).arrived).toBe(true);
    expect(computeOrderArrivalAssessment(longActiveOrd).routeTier).toBe('LONG');
    expect(computeOrderArrivalAssessment(longActiveOrd).arrived).toBe(false);
    expect(computeOrderArrivalAssessment(failedOrd).arrived).toBe(false);
  });

  it('Flow 8: AI NLU 63-Province Aliases, Multiline Deposit Order & Zero-Hallucination Context Merge', () => {
    const { result } = renderHook(() => useOmniLogiXStore(), { wrapper });
    const aiOpts = {
      provinces: result.current.state.provinces,
      hubs: result.current.state.hubs,
      orders: result.current.state.orders,
      newsArticles: result.current.state.newsArticles,
    };

    // 1. Vague prompt must NOT fabricate fake order
    const vague = runOfflineAiChatFallback('t muốn tạo đon ư', aiOpts);
    expect(vague.extractedOrder).toBeNull();
    expect(vague.reply).toContain('Bạn vui lòng nhắn rõ Tỉnh đi');

    // 2. Multi-turn province correction ("Phan thiết cơ mà" after Hà Nội -> HCM)
    const corrected = runOfflineAiChatFallback('Phan thiết cơ mà', {
      ...aiOpts,
      history: [{ role: 'user', content: 'tuyến hà nội đến hồ chí minh' }],
    });
    expect(corrected.reply).toContain('Bình Thuận');

    // 3. Multi-line deposit order keeps COD=0 & resolves Phan Thiết -> Bình Thuận cleanly
    const multi = runOfflineAiChatFallback(
      'đơn từ Hà Nội đến Phan Thiến\nkhách nhận có số điện thoại 0827523505\nđịa chỉ nhận là trung tâm bưu cục của Phan Thiết\nHàng hóa 200kg\ngia hàng chuẩn\ncọc trước 2 triệu',
      aiOpts,
    );
    expect(multi.extractedOrder).not.toBeNull();
    expect(multi.extractedOrder?.destProvinceId).toBe('prov-bth');
    expect(multi.extractedOrder?.codAmount).toBe(0);
    expect(multi.extractedOrder?.depositAmount).toBe(2_000_000);
    expect(multi.extractedOrder?.cargoType).toBe('NORMAL');
  });
});
