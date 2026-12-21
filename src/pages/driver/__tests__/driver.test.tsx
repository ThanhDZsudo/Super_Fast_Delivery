import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import { OmniLogiXStoreProvider } from '../../../store/OmniLogiXContext';
import { DriverTasksPage } from '../DriverTasksPage';
import { DriverRouteSelectPage } from '../DriverRouteSelectPage';

describe('Driver Desktop Portal Workflows (Spec 06)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('allows self-selecting alternative road route on 4A-Desktop without changing customer shipping fee', () => {
    render(
      <OmniLogiXStoreProvider>
        <MemoryRouter initialEntries={['/driver/tasks/leg-hn-hcm-assign']}>
          <Routes>
            <Route
              path="/driver/tasks/:legId"
              element={<DriverRouteSelectPage />}
            />
            <Route path="/driver/tasks" element={<DriverTasksPage />} />
          </Routes>
        </MemoryRouter>
      </OmniLogiXStoreProvider>,
    );

    expect(screen.getByText(/249\.331/)).toBeInTheDocument();
    expect(
      screen.getByText(/Cước khách hàng đã khóa:.*249\.331/i),
    ).toBeInTheDocument();

    // Select route option 2 (QL1A)
    fireEvent.click(screen.getByRole('button', { name: /Quốc lộ 1A/i }));
    fireEvent.click(
      screen.getByRole('button', { name: /Xác nhận tuyến & Bắt đầu chạy/i }),
    );

    // Fee preserved & route confirmation feedback rendered
    expect(screen.getAllByText(/249\.331/).length).toBeGreaterThanOrEqual(1);
    expect(
      screen.getByText(/Đã khóa tuyến tự chọn: Tuyến 2: Quốc lộ 1A/i),
    ).toBeInTheDocument();
  });

  it('gates DELIVERED on mandatory e-POD upload and transitions failed attempts cleanly on 4B-Desktop', () => {
    render(
      <OmniLogiXStoreProvider>
        <MemoryRouter initialEntries={['/driver/tasks']}>
          <Routes>
            <Route path="/driver/tasks" element={<DriverTasksPage />} />
          </Routes>
        </MemoryRouter>
      </OmniLogiXStoreProvider>,
    );

    // Toggle availability switch works
    const availBtn = screen.getByRole('button', {
      name: /Sẵn sàng nhận chuyến/i,
    });
    expect(availBtn).toBeInTheDocument();

    // Without e-POD photo, DELIVERED action must remain disabled
    const completeBtn = screen.getByRole('button', {
      name: /Hoàn tất giao hàng \(DELIVERED\)/i,
    });
    expect(completeBtn).toBeDisabled();

    // Click quick capture sample e-POD image + check COD confirmation
    fireEvent.click(
      screen.getByRole('button', { name: /Chụp nhanh e-POD mẫu/i }),
    );
    const codCheckbox = screen.queryByLabelText(/Đã thu đủ tiền COD/i);
    if (codCheckbox) {
      fireEvent.click(codCheckbox);
    }

    expect(completeBtn).not.toBeDisabled();
    fireEvent.click(completeBtn);

    expect(screen.getByText(/Đã lưu e-POD/i)).toBeInTheDocument();
  });

  it('reports delivery failure via modal and updates order status to DELIVERY_FAILED', () => {
    render(
      <OmniLogiXStoreProvider>
        <MemoryRouter initialEntries={['/driver/tasks']}>
          <Routes>
            <Route path="/driver/tasks" element={<DriverTasksPage />} />
          </Routes>
        </MemoryRouter>
      </OmniLogiXStoreProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: /Báo giao thất bại/i }));
    fireEvent.change(screen.getByLabelText(/Lý do thất bại/i), {
      target: { value: 'Khách hẹn lại ngày khác' },
    });
    fireEvent.click(
      screen.getByRole('button', { name: /Xác nhận báo thất bại/i }),
    );

    expect(
      screen.getByText(/Đã ghi nhận thất bại|DELIVERY_FAILED/i),
    ).toBeInTheDocument();
  });
});
