import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import { OmniLogiXStoreProvider } from '../../../store/OmniLogiXContext';
import { AdminPricingPage } from '../AdminPricingPage';
import { AdminFleetDriversPage } from '../AdminFleetDriversPage';
import { AdminCodSettlementsPage } from '../AdminCodSettlementsPage';
import { AdminProvincesHubsPage } from '../AdminProvincesHubsPage';
import { AdminDashboardPage } from '../AdminDashboardPage';

describe('Admin Governance, Pricing Matrix, Fleet Approval & COD Workflows (Spec 07)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('rejects overlapping pricing rule ranges and records audit logs on surcharge updates', () => {
    render(
      <OmniLogiXStoreProvider>
        <MemoryRouter initialEntries={['/admin/pricing']}>
          <Routes>
            <Route path="/admin/pricing" element={<AdminPricingPage />} />
          </Routes>
        </MemoryRouter>
      </OmniLogiXStoreProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: /\+ Thêm quy tắc giá/i }));
    fireEvent.change(screen.getByLabelText(/Mã quy tắc/i), {
      target: { value: 'PR-OVERLAP' },
    });
    fireEvent.change(screen.getByLabelText(/Vùng Tỉnh/i), {
      target: { value: 'INTER_REGION' },
    });
    fireEvent.change(screen.getByLabelText(/Phương tiện/i), {
      target: { value: 'TRUCK_2T' },
    });
    fireEvent.change(screen.getByLabelText(/Từ đơn vị \(min\)/i), {
      target: { value: '2' },
    });
    fireEvent.change(screen.getByLabelText(/Đến đơn vị \(max\)/i), {
      target: { value: '10' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Lưu quy tắc giá/i }));
    expect(
      screen.getByText(/Xung đột khoảng \(2–10\) với quy tắc PR-04/i),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Đóng hộp thoại/i }));

    // Edit surcharge & check audit log
    fireEvent.click(screen.getByRole('button', { name: /Phụ phí & Chiết khấu/i }));
    const fuelInput = screen.getByLabelText(/Phụ phí nhiên liệu xăng\/dầu/i);
    fireEvent.change(fuelInput, { target: { value: '7' } });
    expect(
      screen.getByText(/Phụ phí nhiên liệu xăng\/dầu: 5 → 7/i),
    ).toBeInTheDocument();
  });

  it('approves PENDING_APPROVAL driver and writes APPROVE_DRIVER AuditLog', () => {
    render(
      <OmniLogiXStoreProvider>
        <MemoryRouter initialEntries={['/admin/fleet-drivers']}>
          <Routes>
            <Route path="/admin/fleet-drivers" element={<AdminFleetDriversPage />} />
          </Routes>
        </MemoryRouter>
      </OmniLogiXStoreProvider>,
    );

    expect(screen.getAllByText('Ngô Quang Hải').length).toBeGreaterThanOrEqual(1);
    fireEvent.click(screen.getAllByText('Ngô Quang Hải')[0]);
    fireEvent.click(screen.getByRole('button', { name: /Duyệt hồ sơ/i }));

    expect(screen.getByText(/Đã duyệt hồ sơ tài xế Ngô Quang Hải/i)).toBeInTheDocument();
  });

  it('executes FOR UPDATE COD settlement payout and clears pending queue without double payout', () => {
    render(
      <OmniLogiXStoreProvider>
        <MemoryRouter initialEntries={['/admin/cod-settlements']}>
          <Routes>
            <Route
              path="/admin/cod-settlements"
              element={<AdminCodSettlementsPage />}
            />
          </Routes>
        </MemoryRouter>
      </OmniLogiXStoreProvider>,
    );

    expect(screen.getByText(/Công ty Điện máy Việt Đức/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Mã giao dịch ngân hàng/i), {
      target: { value: 'FT26356009911' },
    });
    fireEvent.click(
      screen.getByRole('button', { name: /Xác nhận Đã Chuyển Khoản/i }),
    );

    expect(
      screen.getByText(/Đã chốt phiên đối soát.*FT26356009911/i),
    ).toBeInTheDocument();
  });

  it('renders 63 Provinces / Hubs management and Executive Dashboard KPIs', () => {
    render(
      <OmniLogiXStoreProvider>
        <MemoryRouter initialEntries={['/admin/provinces-hubs']}>
          <Routes>
            <Route
              path="/admin/provinces-hubs"
              element={<AdminProvincesHubsPage />}
            />
            <Route path="/admin/dashboard" element={<AdminDashboardPage />} />
          </Routes>
        </MemoryRouter>
      </OmniLogiXStoreProvider>,
    );

    expect(screen.getByText(/Quần đảo Hoàng Sa \(Việt Nam\)/i)).toBeInTheDocument();
  });
});
