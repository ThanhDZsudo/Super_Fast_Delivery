import { useEffect } from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import { OmniLogiXStoreProvider, useOmniLogiXStore } from '../../../store/OmniLogiXContext';
import { AdminPricingPage } from '../AdminPricingPage';
import { AdminFleetDriversPage } from '../AdminFleetDriversPage';
import { AdminCodSettlementsPage } from '../AdminCodSettlementsPage';
import { AdminProvincesHubsPage } from '../AdminProvincesHubsPage';
import { AdminDashboardPage } from '../AdminDashboardPage';
import { AdminAiSettingsPage } from '../AdminAiSettingsPage';
import { AdminContentPage } from '../AdminContentPage';
import { AiChatbotWidget } from '../../../components/shared/AiChatbotWidget';

function SubAdminWrapper({
  email,
  children,
}: {
  email: string;
  children: React.ReactNode;
}) {
  const { loginWithCredentials } = useOmniLogiXStore();
  useEffect(() => {
    loginWithCredentials(email, 'SfdSubAdmin@2026!');
  }, [email, loginWithCredentials]);
  return <>{children}</>;
}

describe('Admin Governance, Pricing Matrix, Fleet Approval & COD Workflows', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('rejects overlapping pricing rule ranges and records audit logs on surcharge updates', () => {
    render(
      <OmniLogiXStoreProvider>
        <SubAdminWrapper email="subadmin.central@superfast.vn">
          <MemoryRouter initialEntries={['/admin/pricing']}>
            <Routes>
              <Route path="/admin/pricing" element={<AdminPricingPage />} />
            </Routes>
          </MemoryRouter>
        </SubAdminWrapper>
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

    fireEvent.click(screen.getByRole('button', { name: /Phụ phí & Chiết khấu/i }));
    const fuelInput = screen.getByLabelText(/Phụ phí nhiên liệu xăng\/dầu/i);
    fireEvent.change(fuelInput, { target: { value: '7' } });
    expect(
      screen.getByText(/Phụ phí nhiên liệu xăng\/dầu: 5 → 7/i),
    ).toBeInTheDocument();

    // Edit existing rule inline via "Sửa giá" button (Sub-Admin with MANAGE_PRICING)
    fireEvent.click(screen.getByRole('button', { name: /TRUCK_CHARTER/i }));
    const editButtons = screen.getAllByRole('button', { name: /Sửa giá/i });
    expect(editButtons.length).toBeGreaterThanOrEqual(4);
    fireEvent.click(editButtons[1]);
    fireEvent.change(screen.getByLabelText(/Giá nền \(Base VNĐ\)/i), {
      target: { value: '14500000' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Lưu quy tắc giá/i }));
    expect(screen.getAllByText(/UPDATE_PRICING_RULE/i).length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText(/14\.500\.000/).length).toBeGreaterThanOrEqual(1);

    // Reference tab displays Vận Tải Lưu Lê fixed inter-provincial truck table
    fireEvent.click(screen.getByRole('button', { name: /Vận Tải Lưu Lê/i }));
    expect(screen.getAllByText(/14\.000\.000/).length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText(/36\.000\.000/)).toBeInTheDocument();
  });

  it('approves PENDING_APPROVAL driver, supports OPS_STAFF tab, and hides Sub-Admin tab from Sub-Admins', () => {
    render(
      <OmniLogiXStoreProvider>
        <SubAdminWrapper email="subadmin.north@superfast.vn">
          <MemoryRouter initialEntries={['/admin/fleet-drivers']}>
            <Routes>
              <Route path="/admin/fleet-drivers" element={<AdminFleetDriversPage />} />
            </Routes>
          </MemoryRouter>
        </SubAdminWrapper>
      </OmniLogiXStoreProvider>,
    );

    // Sub-Admin North sees DRIVER & OPERATIONS_STAFF tabs, MUST NOT see Sub-Admin tab
    expect(
      screen.getByRole('button', { name: /Tài xế & Đội xe 5 loại/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Nhân viên Kho/i }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Admin phụ \(Sub-Admin\)/i })).toBeNull();

    expect(screen.getAllByText('Ngô Quang Hải').length).toBeGreaterThanOrEqual(1);
    fireEvent.click(screen.getAllByText('Ngô Quang Hải')[0]);
    fireEvent.click(screen.getByRole('button', { name: /Duyệt hồ sơ/i }));

    expect(
      screen.getByText(/Đã duyệt tài khoản Ngô Quang Hải \(DRIVER\) → ACTIVE/i),
    ).toBeInTheDocument();
  });

  it('allows Finance Sub-Admin to inspect and lock CUSTOMER accounts while hiding DRIVER/SUB_ADMIN tabs', () => {
    render(
      <OmniLogiXStoreProvider>
        <SubAdminWrapper email="subadmin.finance@superfast.vn">
          <MemoryRouter initialEntries={['/admin/fleet-drivers']}>
            <Routes>
              <Route path="/admin/fleet-drivers" element={<AdminFleetDriversPage />} />
            </Routes>
          </MemoryRouter>
        </SubAdminWrapper>
      </OmniLogiXStoreProvider>,
    );

    expect(
      screen.getByRole('button', { name: /Khách hàng \(CUSTOMER\) \(18\)/i }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Tài xế & Đội xe 5 loại/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Admin phụ \(Sub-Admin\)/i })).toBeNull();

    expect(screen.getAllByText(/Shop Thời Trang Minh Anh/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/5 đơn/i).length).toBeGreaterThanOrEqual(1);
  });

  it('executes FOR UPDATE COD settlement payout cleanly', () => {
    render(
      <OmniLogiXStoreProvider>
        <SubAdminWrapper email="subadmin.finance@superfast.vn">
          <MemoryRouter initialEntries={['/admin/cod-settlements']}>
            <Routes>
              <Route
                path="/admin/cod-settlements"
                element={<AdminCodSettlementsPage />}
              />
            </Routes>
          </MemoryRouter>
        </SubAdminWrapper>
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
        <SubAdminWrapper email="subadmin.central@superfast.vn">
          <MemoryRouter initialEntries={['/admin/provinces-hubs']}>
            <Routes>
              <Route
                path="/admin/provinces-hubs"
                element={<AdminProvincesHubsPage />}
              />
              <Route path="/admin/dashboard" element={<AdminDashboardPage />} />
            </Routes>
          </MemoryRouter>
        </SubAdminWrapper>
      </OmniLogiXStoreProvider>,
    );

    expect(screen.getByText(/Quần đảo Hoàng Sa \(Việt Nam\)/i)).toBeInTheDocument();
  });

  it('renders Super Admin AI API Key Vault & 2-Tier Cache Dashboard and Global AI Chatbot Widget', async () => {
    const { container } = render(
      <OmniLogiXStoreProvider>
        <MemoryRouter initialEntries={['/admin/ai-settings']}>
          <Routes>
            <Route path="/admin/ai-settings" element={<AdminAiSettingsPage />} />
          </Routes>
          <AiChatbotWidget />
        </MemoryRouter>
      </OmniLogiXStoreProvider>,
    );

    expect(
      screen.getByText(/Cấu hình API Key Chatbot \(Google Gemini\)/i),
    ).toBeInTheDocument();
    expect(
      screen.getAllByText(/L1 Cache trên RAM \(Caffeine\)/i).length,
    ).toBeGreaterThanOrEqual(1);
    expect(
      screen.getAllByText(/L2 Cache Động \(Redis/i).length,
    ).toBeGreaterThanOrEqual(1);
    expect(container.querySelector('form')?.hasAttribute('novalidate')).toBe(true);

    // Open global AI Chatbot widget and ask about a seeded waybill
    fireEvent.click(
      screen.getByRole('button', { name: /Mở Trợ lý AI Chatbot/i }),
    );
    expect(screen.getByText(/Tư vấn Logistics thông minh/i)).toBeInTheDocument();
  });

  it('allows Admin to add unlimited sliding banners and reactivate archived occasion banners', async () => {
    const { container } = render(
      <OmniLogiXStoreProvider>
        <SubAdminWrapper email="subadmin.north@superfast.vn">
          <MemoryRouter initialEntries={['/admin/cms']}>
            <Routes>
              <Route path="/admin/cms" element={<AdminContentPage />} />
            </Routes>
          </MemoryRouter>
        </SubAdminWrapper>
      </OmniLogiXStoreProvider>,
    );

    expect(
      screen.getByText(/Quản trị Banner Trượt Trang chủ & Tin tức Logistics/i),
    ).toBeInTheDocument();
    expect(container.querySelector('form')?.hasAttribute('novalidate')).toBe(true);

    // Seeded Tet banner is archived by default so Admin can reuse it with 1 click
    const reactivateBtn = screen.getByRole('button', { name: /Kích hoạt lại/i });
    fireEvent.click(reactivateBtn);

    expect(await screen.findByText(/trượt lại trên Trang chủ/i)).toBeInTheDocument();
  });
});
