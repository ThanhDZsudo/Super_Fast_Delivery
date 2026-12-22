import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import { OmniLogiXStoreProvider } from '../../../store/OmniLogiXContext';
import { HubNetworkPage } from '../HubNetworkPage';
import { WaybillTrackingPage } from '../WaybillTrackingPage';
import { QuoteEstimatorPage } from '../QuoteEstimatorPage';

describe('Public Portal & GHN-Style Vietnam Map Pages', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('renders GHN-style Vietnam map with Hoang Sa / Truong Sa labels and working filter reset', () => {
    render(
      <OmniLogiXStoreProvider>
        <MemoryRouter initialEntries={['/mang-luoi-buu-cuc']}>
          <Routes>
            <Route path="/mang-luoi-buu-cuc" element={<HubNetworkPage />} />
          </Routes>
        </MemoryRouter>
      </OmniLogiXStoreProvider>,
    );

    expect(screen.getByText('Tra cứu bưu cục')).toBeInTheDocument();
    expect(screen.getByText('Quần đảo Hoàng Sa (Việt Nam)')).toBeInTheDocument();
    expect(screen.getByText('Quần đảo Trường Sa (Việt Nam)')).toBeInTheDocument();

    const searchInput = screen.getByPlaceholderText(/Tìm theo tên, địa chỉ bưu cục/i);
    fireEvent.change(searchInput, { target: { value: 'cầu giấy' } });
    expect(screen.getAllByText(/Bưu cục Cầu Giấy/i).length).toBeGreaterThanOrEqual(1);

    fireEvent.click(screen.getByRole('button', { name: /Xoá bộ lọc/i }));
    expect((searchInput as HTMLInputElement).value).toBe('');
  });

  it('masks unauthenticated receiver phone on /tra-cuu/:waybillCode per Section 7.2', () => {
    render(
      <OmniLogiXStoreProvider>
        <MemoryRouter initialEntries={['/tra-cuu/SFD-2612-88412']}>
          <Routes>
            <Route path="/tra-cuu/:waybillCode" element={<WaybillTrackingPage />} />
          </Routes>
        </MemoryRouter>
      </OmniLogiXStoreProvider>,
    );

    expect(
      screen.getByRole('heading', { name: /SFD-2612-88412/ }),
    ).toBeInTheDocument();
    expect(screen.getByText(/098\*\*\*4321/)).toBeInTheDocument();
    expect(screen.getAllByText(/Cao tốc Bắc – Nam/i).length).toBeGreaterThanOrEqual(1);

    // Clicking local waybill SFD-2612-90124 shows populated timeline & distinct start/end pins
    fireEvent.click(screen.getByRole('button', { name: 'SFD-2612-90124' }));
    expect(screen.getByText(/Đang giao hàng chặng cuối/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Kho tổng Long Biên/i).length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText(/Quận Cầu Giấy/i).length).toBeGreaterThanOrEqual(1);
  });

  it('switches all 3 road pricing strategies on /uoc-tinh-cuoc and blocks MOTORBIKE for BULKY', () => {
    render(
      <OmniLogiXStoreProvider>
        <MemoryRouter initialEntries={['/uoc-tinh-cuoc']}>
          <Routes>
            <Route path="/uoc-tinh-cuoc" element={<QuoteEstimatorPage />} />
          </Routes>
        </MemoryRouter>
      </OmniLogiXStoreProvider>,
    );

    // Default cargoType is BULKY, so Xe máy must be disabled/blocked
    const motorbikeBtn = screen.getByRole('button', { name: /Xe máy/i });
    expect(motorbikeBtn).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: /DISTANCE_TIER/i }));
    expect(screen.getByText(/Số điểm dừng trả hàng thêm/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /TRUCK_CHARTER/i }));
    expect(screen.getByText(/Thuê nguyên chuyến/i)).toBeInTheDocument();
  });
});
