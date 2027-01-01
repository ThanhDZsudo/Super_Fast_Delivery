import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import { OmniLogiXStoreProvider, useOmniLogiXStore } from '../../../store/OmniLogiXContext';
import { HubScanPage } from '../../../pages/ops/HubScanPage';
import { DriverTasksPage } from '../../../pages/driver/DriverTasksPage';

function SeededB2b2cHarness({ view }: { view: 'hub' | 'driver' }) {
  const { state, createOrder, loginWithCredentials } = useOmniLogiXStore();

  const handleSeed = () => {
    loginWithCredentials('shop.minhanh@superfast.vn', 'SfdCustomer@2026!');
    createOrder({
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
    });
    loginWithCredentials('tuan.ops@superfast.vn', 'SfdStaff@2026!');
  };

  return (
    <div>
      <button type="button" onClick={handleSeed}>
        Khởi tạo đơn B2B2C test ({state.orders.filter((o) => o.b2b2cStage).length})
      </button>
      <button
        type="button"
        onClick={() => loginWithCredentials('hung.driver@superfast.vn', 'SfdDriver@2026!')}
      >
        Đăng nhập Tài xế 1
      </button>
      <button
        type="button"
        onClick={() => loginWithCredentials('nam.truck2t@superfast.vn', 'SfdDriver@2026!')}
      >
        Đăng nhập Tài xế 3
      </button>
      <button
        type="button"
        onClick={() => loginWithCredentials('tuan.ops@superfast.vn', 'SfdStaff@2026!')}
      >
        Đăng nhập Nhân viên Kho
      </button>
      {view === 'hub' ? <HubScanPage /> : <DriverTasksPage />}
    </div>
  );
}

describe('B2B2C Hub & Driver UI Components (TDD)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('walks through all 8 B2B2C Hub & Driver UI transitions with +1/-1 stock counters', () => {
    const { rerender } = render(
      <OmniLogiXStoreProvider>
        <MemoryRouter>
          <SeededB2b2cHarness view="hub" />
        </MemoryRouter>
      </OmniLogiXStoreProvider>,
    );

    expect(
      screen.getByText(/Điều phối Trung chuyển B2B2C & Tồn kho Bưu cục/i),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Khởi tạo đơn B2B2C test/i }));

    // Step 2: Origin Hub approves order & dispatches Leg 1
    fireEvent.click(
      screen.getByRole('button', { name: /Duyệt & Mở Chặng 1/i }),
    );
    expect(
      screen.getByText(/2\. Kho gốc đã duyệt & phát Tài xế Chặng 1/i),
    ).toBeInTheDocument();

    // Step 3: Driver 1 accepts Leg 1 & picks up from Shop
    rerender(
      <OmniLogiXStoreProvider>
        <MemoryRouter>
          <SeededB2b2cHarness view="driver" />
        </MemoryRouter>
      </OmniLogiXStoreProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: /Đăng nhập Tài xế 1/i }));
    fireEvent.click(screen.getByText(/FIRST_MILE/i));
    fireEvent.click(
      screen.getByRole('button', { name: /Xác nhận nhận đơn chặng này/i }),
    );
    fireEvent.click(
      screen.getByRole('button', { name: /Đã lấy hàng từ Shop/i }),
    );

    // Step 4 & 5: Origin Hub inspects/stamps/+1 stock, then chooses Dest Hub & deducts -1
    rerender(
      <OmniLogiXStoreProvider>
        <MemoryRouter>
          <SeededB2b2cHarness view="hub" />
        </MemoryRouter>
      </OmniLogiXStoreProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: /Đăng nhập Nhân viên Kho/i }));
    fireEvent.click(
      screen.getByRole('button', { name: /Kiểm tra, Dán tem & Nhập Kho gốc \(\+1\)/i }),
    );
    expect(screen.getByText(/Tồn kho Kho gốc: 1 kiện/i)).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole('button', {
        name: /Chọn Kho đích, Trừ Kho gốc \(-1\) & Phát Chặng 2/i,
      }),
    );
    expect(screen.getByText(/Tồn kho Kho gốc: 0 kiện/i)).toBeInTheDocument();

    // Step 6: Driver 2 picks up from Origin Hub & drops off at Dest Hub
    rerender(
      <OmniLogiXStoreProvider>
        <MemoryRouter>
          <SeededB2b2cHarness view="driver" />
        </MemoryRouter>
      </OmniLogiXStoreProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: /Đăng nhập Tài xế 1/i }));
    fireEvent.click(screen.getByText(/INTER_PROVINCE • 5 kg/i));
    fireEvent.click(
      screen.getByRole('button', { name: /Xác nhận nhận đơn chặng này/i }),
    );
    fireEvent.click(
      screen.getByRole('button', { name: /Nhận hàng tại Kho gốc đi giao Kho đích/i }),
    );
    fireEvent.click(
      screen.getByRole('button', { name: /Đã giao hàng tới Kho đích chỉ định/i }),
    );

    // Step 7 & 8a: Dest Hub validates matching stamp (+1) and publishes Leg 3
    rerender(
      <OmniLogiXStoreProvider>
        <MemoryRouter>
          <SeededB2b2cHarness view="hub" />
        </MemoryRouter>
      </OmniLogiXStoreProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: /Đăng nhập Nhân viên Kho/i }));
    fireEvent.click(
      screen.getByRole('button', { name: /Kiểm tra tem & Nhập Kho đích \(\+1\)/i }),
    );
    expect(screen.getByText(/Tồn kho Kho đích: 1 kiện/i)).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole('button', { name: /Đẩy Chặng 3 cho Tài xế giao Khách/i }),
    );

    // Step 8b: Driver 3 accepts Leg 3, picks up from Dest Hub (-1 stock), and delivers with e-POD
    rerender(
      <OmniLogiXStoreProvider>
        <MemoryRouter>
          <SeededB2b2cHarness view="driver" />
        </MemoryRouter>
      </OmniLogiXStoreProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: /Đăng nhập Tài xế 3/i }));
    fireEvent.click(screen.getByText(/LAST_MILE • 5 kg/i));
    fireEvent.click(
      screen.getByRole('button', { name: /Xác nhận nhận đơn chặng này/i }),
    );
    fireEvent.click(
      screen.getByRole('button', {
        name: /Lấy hàng tại Kho đích \(-1 tồn kho\) đi giao Khách/i,
      }),
    );
    fireEvent.click(
      screen.getByRole('button', { name: /Chụp nhanh e-POD mẫu/i }),
    );
    const codCheckbox = screen.queryByLabelText(/Đã thu đủ tiền COD/i);
    if (codCheckbox) {
      fireEvent.click(codCheckbox);
    }
    fireEvent.click(
      screen.getByRole('button', { name: /Hoàn tất giao hàng \(DELIVERED\)/i }),
    );
    expect(
      screen.getByText(/Hoàn tất B2B2C — Khách đã nhận hàng \(e-POD\)/i),
    ).toBeInTheDocument();
  }, 30_000);
});
