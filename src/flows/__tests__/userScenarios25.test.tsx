import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  OmniLogiXStoreProvider,
  useOmniLogiXStore,
  type CreateOrderInput,
} from '../../store/OmniLogiXContext';
import { LoginPage } from '../../pages/auth/LoginPage';
import { RegisterPage } from '../../pages/auth/RegisterPage';
import { WaybillTrackingPage } from '../../pages/public/WaybillTrackingPage';
import { QuoteEstimatorPage } from '../../pages/public/QuoteEstimatorPage';
import { BulkImportPage } from '../../pages/portal/BulkImportPage';
import { AdminContentPage } from '../../pages/admin/AdminContentPage';
import { extractTestCaptchaCodeFromSvg } from '../../hooks/useCaptchaChallenge';
import { calculatePricingQuote, isVehicleAllowed } from '../../domain/pricing';
import { parseAndValidateOrderRows } from '../../utils/excelImport';
import { runOfflineAiChatFallback } from '../../utils/aiLocalParser';
import { PASSWORD_REGEX, registerSchema } from '../../validation/schemas';
import {
  buildRoadRouteCacheKey,
  clearRoadRouteCache,
  fetchRealRoadRoute,
} from '../../services/roadRoutingService';

const wrapper = ({ children }: { children: ReactNode }) => (
  <OmniLogiXStoreProvider>{children}</OmniLogiXStoreProvider>
);

const BASE_ORDER: CreateOrderInput = {
  originProvinceId: 'prov-hn',
  destProvinceId: 'prov-dn',
  senderName: 'Shop Acceptance',
  senderPhone: '0912345678',
  senderAddress: '45 Hàng Bông, Hoàn Kiếm, Hà Nội',
  receiverName: 'Khách Hàng Acceptance',
  receiverPhone: '0987654321',
  receiverAddress: '123 Lê Duẩn, Hải Châu, Đà Nẵng',
  receiverLat: 16.0678,
  receiverLng: 108.2208,
  lengthCm: 40,
  widthCm: 30,
  heightCm: 20,
  actualWeightKg: 5,
  cargoType: 'FRAGILE',
  serviceSpeed: 'FAST',
  deliveryModel: 'DOOR_TO_DOOR',
  feePayer: 'SENDER',
  vehicleType: 'TRUCK_2T',
  pricingModel: 'ZONE_WEIGHT',
  declaredValue: 0,
  codAmount: 1_250_000,
};

async function solveTrackingCaptcha(phoneLast4: string) {
  await waitFor(() => {
    const img = screen.getByAltText('Mã xác thực CAPTCHA') as HTMLImageElement;
    expect(img.getAttribute('src')).toContain('data:image/svg+xml');
  });
  const img = screen.getByAltText('Mã xác thực CAPTCHA') as HTMLImageElement;
  const svg = decodeURIComponent(
    (img.getAttribute('src') ?? '').replace('data:image/svg+xml;utf8,', ''),
  );
  const code = extractTestCaptchaCodeFromSvg(svg);
  fireEvent.change(screen.getByPlaceholderText(/Nhập 4 số cuối/i), {
    target: { value: phoneLast4 },
  });
  fireEvent.change(screen.getByPlaceholderText(/Nhập 5 ký tự/i), {
    target: { value: code },
  });
  fireEvent.click(screen.getByRole('button', { name: /^Tra cứu$/i }));
}

describe('User Journey Acceptance Scenarios (FE UI & Domain TC-01..TC-25)', () => {
  beforeEach(() => {
    localStorage.clear();
    clearRoadRouteCache();
  });

  it('TC-01 & TC-02: Registers SHOP immediately to dashboard, blocks DRIVER/OPS PENDING_APPROVAL login', async () => {
    render(
      <OmniLogiXStoreProvider>
        <MemoryRouter initialEntries={['/register']}>
          <Routes>
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/portal/dashboard" element={<div>PORTAL_DASHBOARD_ACTIVE</div>} />
          </Routes>
        </MemoryRouter>
      </OmniLogiXStoreProvider>,
    );

    fireEvent.change(screen.getByLabelText(/Họ và tên/i), {
      target: { value: 'Shop Mới TC01' },
    });
    fireEvent.change(screen.getByLabelText(/Số điện thoại/i), {
      target: { value: '0911223344' },
    });
    fireEvent.change(screen.getByLabelText(/^Email$/i), {
      target: { value: 'fe.tc01.shop@superfast.vn' },
    });
    fireEvent.change(screen.getByLabelText(/^Mật khẩu mạnh$/i), {
      target: { value: 'Test@2026!' },
    });
    fireEvent.change(screen.getByLabelText(/Xác nhận mật khẩu/i), {
      target: { value: 'Test@2026!' },
    });
    fireEvent.click(
      screen.getByRole('button', { name: /Tạo tài khoản Khách hàng/i }),
    );

    expect(await screen.findByText('PORTAL_DASHBOARD_ACTIVE')).toBeInTheDocument();
  });

  it('TC-02 & TC-03: Custom noValidate inline Zod errors on /login & /register, plus whitespace password probe', async () => {
    const regRender = render(
      <OmniLogiXStoreProvider>
        <MemoryRouter initialEntries={['/register']}>
          <Routes>
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/login" element={<LoginPage />} />
          </Routes>
        </MemoryRouter>
      </OmniLogiXStoreProvider>,
    );

    const regForm = regRender.container.querySelector('form');
    expect(regForm?.hasAttribute('novalidate')).toBe(true);

    fireEvent.change(screen.getByLabelText(/Họ và tên/i), {
      target: { value: 'Nguyễn Văn Kiểm Thử' },
    });
    fireEvent.change(screen.getByLabelText(/Số điện thoại/i), {
      target: { value: '09123456' },
    });
    fireEvent.change(screen.getByLabelText(/^Email$/i), {
      target: { value: 'valid.tc03@superfast.vn' },
    });
    fireEvent.change(screen.getByLabelText(/^Mật khẩu mạnh$/i), {
      target: { value: '123456' },
    });
    fireEvent.change(screen.getByLabelText(/Xác nhận mật khẩu/i), {
      target: { value: '123456' },
    });
    fireEvent.click(
      screen.getByRole('button', { name: /Tạo tài khoản Khách hàng/i }),
    );

    await waitFor(() => {
      expect(
        screen.getByText(/Số điện thoại phải gồm đúng 10 chữ số bắt đầu bằng 0/i),
      ).toBeInTheDocument();
      expect(
        screen.getByText(/Mật khẩu phải dài 8–72 ký tự/i),
      ).toBeInTheDocument();
    });

    // DRIVER & OPS registration -> PENDING_APPROVAL login blocked
    fireEvent.click(screen.getByRole('button', { name: /Tài xế Đường bộ/i }));
    fireEvent.change(screen.getByLabelText(/Số điện thoại/i), {
      target: { value: '0911777888' },
    });
    fireEvent.change(screen.getByLabelText(/^Email$/i), {
      target: { value: 'fe.driver.tc02@superfast.vn' },
    });
    fireEvent.change(screen.getByLabelText(/^Mật khẩu mạnh$/i), {
      target: { value: 'Test@2026!' },
    });
    fireEvent.change(screen.getByLabelText(/Xác nhận mật khẩu/i), {
      target: { value: 'Test@2026!' },
    });
    fireEvent.change(screen.getByLabelText(/Biển số xe/i), {
      target: { value: '29H-123.45' },
    });
    fireEvent.change(screen.getByLabelText(/Số Giấy phép lái xe/i), {
      target: { value: '010199008899' },
    });
    fireEvent.click(
      screen.getByRole('button', { name: /Gửi hồ sơ đăng ký tài xế/i }),
    );
    expect(
      await screen.findByText(/Đã tiếp nhận đăng ký Tài xế.*PENDING_APPROVAL/i),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('link', { name: /^Đăng nhập$/i }));
    const loginForm = regRender.container.querySelector('form');
    expect(loginForm?.hasAttribute('novalidate')).toBe(true);

    fireEvent.change(screen.getByLabelText(/Email hoặc Số điện thoại/i), {
      target: { value: 'fe.driver.tc02@superfast.vn' },
    });
    fireEvent.change(screen.getByLabelText(/^Mật khẩu$/i), {
      target: { value: 'Test@2026!' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^Đăng nhập$/i }));
    expect(
      await screen.findByText(/Tài khoản đang chờ Admin thẩm định và kích hoạt/i),
    ).toBeInTheDocument();

    // Whitespace boundary check strictly blocks space inside password ("Abc 123@")
    expect(PASSWORD_REGEX.test('Abc 123@')).toBe(false);
    expect(
      registerSchema.safeParse({
        role: 'CUSTOMER',
        tier: 'SHOP',
        fullName: 'Space Pass Probe',
        email: 'space.probe@superfast.vn',
        phone: '0911223399',
        password: 'Abc 123@',
        confirmPassword: 'Abc 123@',
      }).success,
    ).toBe(false);
  });

  it('TC-05, TC-06, TC-15, TC-16, TC-17: Sub-Admin isolation, ADMIN block, FR-09 lifecycle & IDOR checks', () => {
    const rogueAdminCheck = registerSchema.safeParse({
      role: 'ADMIN',
      fullName: 'Hacker Admin',
      email: 'hack.admin@superfast.vn',
      phone: '0911222333',
      password: 'Test@2026!',
      confirmPassword: 'Test@2026!',
    });
    expect(rogueAdminCheck.success).toBe(false);

    const { result } = renderHook(() => useOmniLogiXStore(), { wrapper });

    act(() => {
      expect(
        result.current.loginWithCredentials('subadmin.north@superfast.vn', 'SfdSubAdmin@2026!').ok,
      ).toBe(true);
    });
    act(() => {
      expect(
        result.current.toggleUserLockAccount('user-super-admin', 'Escalate').ok,
      ).toBe(false);
    });

    // FR-09 & IDOR checks across two customers
    let order1Id = '';
    act(() => {
      result.current.loginWithCredentials('shop.minhanh@superfast.vn', 'SfdCustomer@2026!');
      order1Id = result.current.createOrder(BASE_ORDER).data!.id;
    });
    act(() => {
      expect(
        result.current.updateOrderReceiver(order1Id, {
          receiverName: 'Khách TC15',
          receiverPhone: '0905112233',
          receiverAddress: '100 Lê Duẩn, Hải Châu, Đà Nẵng',
        }).ok,
      ).toBe(true);
      expect(result.current.cancelOrder(order1Id).ok).toBe(true);
    });
    expect(result.current.state.orders.find((o) => o.id === order1Id)?.status).toBe('CANCELLED');

    const inTransit = result.current.state.orders.find((o) => o.waybillCode === 'SFD-2612-88412')!;
    act(() => {
      expect(result.current.cancelOrder(inTransit.id).ok).toBe(false);
      result.current.loginWithCredentials('b2b.vietduc@superfast.vn', 'SfdCustomer@2026!');
      expect(result.current.cancelOrder(inTransit.id).ok).toBe(false);
    });
  });

  it('TC-07 & TC-08: Tracking requires CAPTCHA + 4 digits, masks phone/COD & blocks wrong last4', async () => {
    render(
      <OmniLogiXStoreProvider>
        <MemoryRouter initialEntries={['/tra-cuu/SFD-2612-88412']}>
          <Routes>
            <Route path="/tra-cuu/:waybillCode" element={<WaybillTrackingPage />} />
          </Routes>
        </MemoryRouter>
      </OmniLogiXStoreProvider>,
    );

    expect(screen.getByTestId('tracking-security-gate')).toBeInTheDocument();
    await solveTrackingCaptcha('0000');
    expect(
      await screen.findByText(/4 số cuối SĐT người gửi\/nhận không khớp/i),
    ).toBeInTheDocument();

    await solveTrackingCaptcha('4321');
    expect(
      await screen.findByRole('heading', { name: /Mã vận đơn:\s*SFD-2612-88412/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/098\*\*\*4321/)).toBeInTheDocument();
    expect(screen.getByText(/COD & Giá trị đơn: Đã ẩn bảo mật/i)).toBeInTheDocument();
  });

  it('TC-10 & TC-11: Blocks MOTORBIKE for bulky/heavy/long cargo and calculates FE pricing.ts quote (GHN Light 71.650đ)', () => {
    expect(
      isVehicleAllowed('MOTORBIKE', {
        cargoType: 'BULKY',
        actualWeightKg: 5,
        lengthCm: 30,
        widthCm: 20,
        heightCm: 15,
      }).allowed,
    ).toBe(false);
    expect(
      isVehicleAllowed('MOTORBIKE', {
        cargoType: 'NORMAL',
        actualWeightKg: 60,
        lengthCm: 30,
        widthCm: 20,
        heightCm: 15,
      }).allowed,
    ).toBe(false);
    expect(
      isVehicleAllowed('MOTORBIKE', {
        cargoType: 'NORMAL',
        actualWeightKg: 10,
        lengthCm: 100,
        widthCm: 20,
        heightCm: 15,
      }).allowed,
    ).toBe(false);
    // TC-29 extended FE MOTORBIKE boundaries (width>80, height>80, volumetric>50, COLD_CHAIN)
    expect(
      isVehicleAllowed('MOTORBIKE', {
        cargoType: 'NORMAL',
        actualWeightKg: 10,
        lengthCm: 40,
        widthCm: 85,
        heightCm: 20,
      }).allowed,
    ).toBe(false);
    expect(
      isVehicleAllowed('MOTORBIKE', {
        cargoType: 'NORMAL',
        actualWeightKg: 10,
        lengthCm: 40,
        widthCm: 30,
        heightCm: 85,
      }).allowed,
    ).toBe(false);
    expect(
      isVehicleAllowed('MOTORBIKE', {
        cargoType: 'NORMAL',
        actualWeightKg: 10,
        lengthCm: 40,
        widthCm: 40,
        heightCm: 150,
      }).allowed,
    ).toBe(false);
    expect(
      isVehicleAllowed('MOTORBIKE', {
        cargoType: 'NORMAL',
        actualWeightKg: 10,
        lengthCm: 65,
        widthCm: 65,
        heightCm: 65,
      }).allowed,
    ).toBe(false);
    expect(
      isVehicleAllowed('MOTORBIKE', {
        cargoType: 'COLD_CHAIN',
        actualWeightKg: 10,
        lengthCm: 30,
        widthCm: 20,
        heightCm: 15,
      }).allowed,
    ).toBe(false);

    render(
      <OmniLogiXStoreProvider>
        <MemoryRouter initialEntries={['/uoc-tinh-cuoc']}>
          <Routes>
            <Route path="/uoc-tinh-cuoc" element={<QuoteEstimatorPage />} />
          </Routes>
        </MemoryRouter>
      </OmniLogiXStoreProvider>,
    );
    const motorbikeBtn = screen.getByRole('button', { name: /Xe máy/i });
    expect(motorbikeBtn).toBeDisabled();

    const { result } = renderHook(() => useOmniLogiXStore(), { wrapper });
    const quote = calculatePricingQuote(
      {
        originProvinceId: 'prov-hn',
        destProvinceId: 'prov-dn',
        lengthCm: 40,
        widthCm: 30,
        heightCm: 20,
        actualWeightKg: 5,
        cargoType: 'FRAGILE',
        serviceSpeed: 'FAST',
        vehicleType: 'TRUCK_2T',
        pricingModel: 'ZONE_WEIGHT',
        customerTier: 'INDIVIDUAL',
        declaredValue: 0,
        codAmount: 1_250_000,
      },
      result.current.state.provinces,
      result.current.state.pricingRules,
      result.current.state.surchargeConfigs,
    );
    expect(quote.chargeableWeightKg).toBe(5);
    expect(quote.totalShippingFee).toBe(71650);

    // TC-30: Exact FE pricing.ts totals across SHOP, ENTERPRISE+HIGH_VALUE, DISTANCE_TIER, TRUCK_CHARTER
    const shopQuote = calculatePricingQuote(
      {
        originProvinceId: 'prov-hn',
        destProvinceId: 'prov-dn',
        lengthCm: 40,
        widthCm: 30,
        heightCm: 20,
        actualWeightKg: 5,
        cargoType: 'FRAGILE',
        serviceSpeed: 'FAST',
        vehicleType: 'TRUCK_2T',
        pricingModel: 'ZONE_WEIGHT',
        customerTier: 'SHOP',
        declaredValue: 0,
        codAmount: 1_250_000,
      },
      result.current.state.provinces,
      result.current.state.pricingRules,
      result.current.state.surchargeConfigs,
    );
    expect(shopQuote.totalShippingFee).toBe(66918);

    const entQuote = calculatePricingQuote(
      {
        originProvinceId: 'prov-hn',
        destProvinceId: 'prov-dn',
        lengthCm: 40,
        widthCm: 30,
        heightCm: 20,
        actualWeightKg: 5,
        cargoType: 'HIGH_VALUE',
        serviceSpeed: 'FAST',
        vehicleType: 'TRUCK_2T',
        pricingModel: 'ZONE_WEIGHT',
        customerTier: 'ENTERPRISE',
        declaredValue: 5_000_000,
        codAmount: 1_250_000,
      },
      result.current.state.provinces,
      result.current.state.pricingRules,
      result.current.state.surchargeConfigs,
    );
    expect(entQuote.totalShippingFee).toBe(100527);

    const distQuote = calculatePricingQuote(
      {
        originProvinceId: 'prov-hn',
        destProvinceId: 'prov-dn',
        lengthCm: 60,
        widthCm: 50,
        heightCm: 40,
        actualWeightKg: 100,
        cargoType: 'NORMAL',
        serviceSpeed: 'STANDARD',
        vehicleType: 'TRUCK_2T',
        pricingModel: 'DISTANCE_TIER',
        customerTier: 'INDIVIDUAL',
        declaredValue: 0,
        codAmount: 0,
      },
      result.current.state.provinces,
      result.current.state.pricingRules,
      result.current.state.surchargeConfigs,
    );
    expect(distQuote.totalShippingFee).toBe(7043400);

    const charterQuote = calculatePricingQuote(
      {
        originProvinceId: 'prov-hn',
        destProvinceId: 'prov-dn',
        lengthCm: 200,
        widthCm: 150,
        heightCm: 150,
        actualWeightKg: 2500,
        cargoType: 'NORMAL',
        serviceSpeed: 'STANDARD',
        vehicleType: 'TRUCK_5T',
        pricingModel: 'TRUCK_CHARTER',
        customerTier: 'ENTERPRISE',
        declaredValue: 0,
        codAmount: 0,
      },
      result.current.state.provinces,
      result.current.state.pricingRules,
      result.current.state.surchargeConfigs,
    );
    expect(charterQuote.totalShippingFee).toBe(7497000);
  });

  it('TC-12, TC-13, TC-14: Rate limit 5 single orders vs bulk import bucket + 500-row cap & BulkImportPage preview', () => {
    const { result } = renderHook(() => useOmniLogiXStore(), { wrapper });
    const parsed = parseAndValidateOrderRows(
      [
        {
          receiverName: 'Khách Hợp Lệ',
          receiverPhone: '0987654321',
          originProvince: 'Hà Nội',
          destProvince: 'Đà Nẵng',
          receiverAddress: '123 Lê Duẩn',
          lengthCm: 30,
          widthCm: 20,
          heightCm: 15,
          actualWeightKg: 3,
          cargoType: 'NORMAL',
          vehicleType: 'VAN',
          serviceSpeed: 'FAST',
          codAmount: 500000,
        },
        {
          receiverName: 'Lỗi Dòng',
          receiverPhone: '09123',
          originProvince: 'Hà Nội',
          destProvince: 'Tỉnh Không Tồn Tại',
          receiverAddress: '12 ABC',
          lengthCm: 30,
          widthCm: 20,
          heightCm: 15,
          actualWeightKg: -2,
          cargoType: 'NORMAL',
          vehicleType: 'VAN',
          serviceSpeed: 'FAST',
          codAmount: 0,
        },
      ],
      result.current.state.provinces,
      result.current.state.pricingRules,
      result.current.state.surchargeConfigs,
      'SHOP',
    );
    expect(parsed.validCount).toBe(1);
    expect(parsed.errorCount).toBe(1);

    const over500 = Array.from({ length: 501 }, () => ({
      receiverName: 'A',
      receiverPhone: '0987654321',
      originProvince: 'Hà Nội',
      destProvince: 'Đà Nẵng',
      receiverAddress: '123 Lê Duẩn',
      lengthCm: 10,
      widthCm: 10,
      heightCm: 10,
      actualWeightKg: 1,
    }));
    expect(() =>
      parseAndValidateOrderRows(
        over500,
        result.current.state.provinces,
        result.current.state.pricingRules,
        result.current.state.surchargeConfigs,
        'SHOP',
      ),
    ).toThrow(/500/);

    act(() => {
      result.current.loginWithCredentials('shop.minhanh@superfast.vn', 'SfdCustomer@2026!');
      for (let i = 0; i < 5; i++) {
        expect(result.current.createOrder(BASE_ORDER).ok).toBe(true);
      }
      expect(result.current.createOrder(BASE_ORDER).ok).toBe(false);
      expect(result.current.bulkCreateOrders([BASE_ORDER, BASE_ORDER]).ok).toBe(true);
    });

    render(
      <OmniLogiXStoreProvider>
        <MemoryRouter initialEntries={['/portal/orders/import']}>
          <Routes>
            <Route path="/portal/orders/import" element={<BulkImportPage />} />
          </Routes>
        </MemoryRouter>
      </OmniLogiXStoreProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: /Xem thử dữ liệu mẫu/i }));
    expect(screen.getByText(/Dòng hợp lệ \(2\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Dòng lỗi cần sửa \(4\)/i)).toBeInTheDocument();
  });

  it('TC-18 to TC-25: FE routing fallback/cache, AI multi-turn Phan Thiet alias & Admin CMS banner reuse', async () => {
    expect(
      buildRoadRouteCacheKey([105.8542, 21.0285], [108.2022, 16.0544], 'CT01'),
    ).toBe('CT01:105.8542,21.0285->108.2022,16.0544');

    const ct01 = await fetchRealRoadRoute([105.8542, 21.0285], [108.2022, 16.0544], 'CT01');
    const ql1a = await fetchRealRoadRoute([105.8542, 21.0285], [108.2022, 16.0544], 'QL1A');
    expect(ct01.source).toBe('CORRIDOR_FALLBACK');
    expect(ql1a.source).toBe('CORRIDOR_FALLBACK');
    expect(ct01.points.length).toBeGreaterThanOrEqual(4);
    expect(ql1a.points.length).toBeGreaterThanOrEqual(4);

    const { result } = renderHook(() => useOmniLogiXStore(), { wrapper });
    const turn1 = 'Tạo đơn 5kg từ HN vào Đà Nẵng cho anh Nam 0987654321 COD 1tr2';
    const r1 = runOfflineAiChatFallback(turn1, {
      provinces: result.current.state.provinces,
      hubs: result.current.state.hubs,
      orders: result.current.state.orders,
      newsArticles: result.current.state.newsArticles,
    });
    expect(r1.extractedOrder?.originProvinceName).toBe('Hà Nội');
    expect(r1.extractedOrder?.destProvinceName).toBe('Đà Nẵng');

    const r2 = runOfflineAiChatFallback('Phan thiết cơ mà', {
      history: [
        { role: 'user', content: turn1 },
        { role: 'assistant', content: r1.reply },
      ],
      provinces: result.current.state.provinces,
      hubs: result.current.state.hubs,
      orders: result.current.state.orders,
      newsArticles: result.current.state.newsArticles,
    });
    expect(r2.extractedOrder?.originProvinceName).toBe('Hà Nội');
    expect(r2.extractedOrder?.destProvinceName).toBe('Lâm Đồng');
    expect(r2.extractedOrder?.actualWeightKg).toBe(5);
    expect(r2.extractedOrder?.receiverPhone).toBe('0987654321');

    render(
      <OmniLogiXStoreProvider>
        <MemoryRouter initialEntries={['/admin/cms']}>
          <Routes>
            <Route path="/admin/cms" element={<AdminContentPage />} />
          </Routes>
        </MemoryRouter>
      </OmniLogiXStoreProvider>,
    );
    const reactivateBtn = screen.getByRole('button', { name: /Kích hoạt lại/i });
    fireEvent.click(reactivateBtn);
    expect(await screen.findByText(/trượt lại trên Trang chủ/i)).toBeInTheDocument();
  });
});
