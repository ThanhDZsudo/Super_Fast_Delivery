import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import { OmniLogiXStoreProvider } from '../../../store/OmniLogiXContext';
import { HubScanPage } from '../HubScanPage';
import { ManifestsPage } from '../ManifestsPage';
import { DispatchPage } from '../DispatchPage';
import { FailedOrdersPage } from '../FailedOrdersPage';

describe('Operations & Dispatch Workflows (Spec 05)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('focuses barcode input via F2 shortcut and auto-sorts inbound scan to destination province hub', () => {
    render(
      <OmniLogiXStoreProvider>
        <MemoryRouter initialEntries={['/ops/hub-scan']}>
          <Routes>
            <Route path="/ops/hub-scan" element={<HubScanPage />} />
          </Routes>
        </MemoryRouter>
      </OmniLogiXStoreProvider>,
    );

    const scanInput = screen.getByPlaceholderText(/Quét mã vạch|SFD-/i);
    fireEvent.keyDown(window, { key: 'F2' });
    expect(document.activeElement).toBe(scanInput);

    fireEvent.change(scanInput, { target: { value: 'SFD-2612-88501' } });
    fireEvent.click(screen.getByRole('button', { name: /Quét xử lý/i }));

    expect(
      screen.getByText(/Nhập Kho thành công.*SFD-2612-88501.*ĐÀ NẴNG/i),
    ).toBeInTheDocument();
  });

  it('displays kg/m3 load bars and seals packing Manifest into IN_TRANSIT', () => {
    render(
      <OmniLogiXStoreProvider>
        <MemoryRouter initialEntries={['/ops/manifests']}>
          <Routes>
            <Route path="/ops/manifests" element={<ManifestsPage />} />
          </Routes>
        </MemoryRouter>
      </OmniLogiXStoreProvider>,
    );

    expect(screen.getAllByText(/MNF-HN-DN-2112/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/5\.000 kg/i).length).toBeGreaterThanOrEqual(1);

    fireEvent.click(
      screen.getByRole('button', { name: /Niêm phong & Xuất bến Xe tải/i }),
    );
    expect(screen.getAllByText(/Đang vận chuyển|IN_TRANSIT/i).length).toBeGreaterThanOrEqual(1);
  });

  it('blocks overloaded or restricted MOTORBIKE drivers on /ops/dispatch and guards FOR UPDATE', () => {
    render(
      <OmniLogiXStoreProvider>
        <MemoryRouter initialEntries={['/ops/dispatch']}>
          <Routes>
            <Route path="/ops/dispatch" element={<DispatchPage />} />
          </Routes>
        </MemoryRouter>
      </OmniLogiXStoreProvider>,
    );

    // Select pending COLD_CHAIN leg SFD-2612-88419 -> Motorbike MUST be disabled
    const coldCheckbox = screen.getByLabelText(/Chọn chặng SFD-2612-88419/i);
    fireEvent.click(coldCheckbox);

    const bikeAssignBtn = screen.getByRole('button', {
      name: /Gán chuyến cho Phạm Minh Tuấn \(Xe máy\)/i,
    });
    expect(bikeAssignBtn).toBeDisabled();
    expect(
      screen.getAllByText(/Chặn Xe máy: Hàng chuỗi lạnh/i).length,
    ).toBeGreaterThanOrEqual(1);

    // Assign to VAN driver Trần Đức Thắng instead
    const vanAssignBtn = screen.getByRole('button', {
      name: /Gán chuyến cho Trần Đức Thắng/i,
    });
    expect(vanAssignBtn).not.toBeDisabled();
    fireEvent.click(vanAssignBtn);

    expect(
      screen.getByText(/Đã điều phối thành công|Đã gán 1 chặng/i),
    ).toBeInTheDocument();
  });

  it('blocks 3/3 failed order reschedule while allowing RETURNING trigger', () => {
    render(
      <OmniLogiXStoreProvider>
        <MemoryRouter initialEntries={['/ops/failed-orders']}>
          <Routes>
            <Route path="/ops/failed-orders" element={<FailedOrdersPage />} />
          </Routes>
        </MemoryRouter>
      </OmniLogiXStoreProvider>,
    );

    // Select ord-7 (SFD-2612-84905, 3/3 failed attempts)
    fireEvent.click(screen.getByText('SFD-2612-84905'));

    const rescheduleBtn = screen.getByRole('button', {
      name: /Lưu lịch & Mở giao lại/i,
    });
    expect(rescheduleBtn).toBeDisabled();
    expect(screen.getAllByText(/3\/3/).length).toBeGreaterThanOrEqual(1);

    fireEvent.click(
      screen.getByRole('button', {
        name: /Hoàn hàng về Mốc Tỉnh gửi/i,
      }),
    );
    expect(screen.getByText(/Đã kích hoạt hoàn hàng đường bộ/i)).toBeInTheDocument();
  });
});
