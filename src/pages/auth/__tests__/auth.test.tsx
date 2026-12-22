import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import { OmniLogiXStoreProvider } from '../../../store/OmniLogiXContext';
import { ProtectedRoute } from '../../../components/auth/ProtectedRoute';
import { LoginPage } from '../LoginPage';
import { RegisterPage } from '../RegisterPage';

describe('Auth, No-Demo Login, Zod Validation & RBAC Workflows', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('removes all Quick Demo Login buttons on /login and enforces noValidate + Zod validation', async () => {
    const { container } = render(
      <OmniLogiXStoreProvider>
        <MemoryRouter initialEntries={['/login']}>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
          </Routes>
        </MemoryRouter>
      </OmniLogiXStoreProvider>,
    );

    // Zero Quick Demo Login UI elements
    expect(screen.queryByText(/CHUYỂN NHANH TÀI KHOẢN/i)).toBeNull();
    expect(screen.queryByRole('button', { name: /Khách hàng \(Shop\)/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Quản trị viên \(Admin\)/i })).toBeNull();

    // Form must have noValidate attribute (HTML5 tooltips disabled)
    const form = container.querySelector('form');
    expect(form).not.toBeNull();
    expect(form?.hasAttribute('novalidate')).toBe(true);

    // Submitting empty form triggers Zod Vietnamese error messages
    fireEvent.click(screen.getByRole('button', { name: /^Đăng nhập$/i }));
    await waitFor(() => {
      expect(
        screen.getByText(/Vui lòng nhập Email hoặc Số điện thoại/i),
      ).toBeInTheDocument();
      expect(screen.getByText(/Vui lòng nhập mật khẩu/i)).toBeInTheDocument();
    });
  });

  it('registers DRIVER & OPERATIONS_STAFF into PENDING_APPROVAL and blocks immediate login', async () => {
    const { container } = render(
      <OmniLogiXStoreProvider>
        <MemoryRouter initialEntries={['/register']}>
          <Routes>
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/login" element={<LoginPage />} />
          </Routes>
        </MemoryRouter>
      </OmniLogiXStoreProvider>,
    );

    expect(container.querySelector('form')?.hasAttribute('novalidate')).toBe(true);

    // Register Driver
    fireEvent.click(screen.getByRole('button', { name: /Tài xế Đường bộ/i }));
    fireEvent.change(screen.getByLabelText(/Họ và tên/i), {
      target: { value: 'Nguyễn Văn Tài' },
    });
    fireEvent.change(screen.getByLabelText(/Số điện thoại/i), {
      target: { value: '0912999888' },
    });
    fireEvent.change(screen.getByLabelText(/^Email$/i), {
      target: { value: 'tai.moi@superfast.vn' },
    });
    fireEvent.change(screen.getByLabelText(/^Mật khẩu mạnh$/i), {
      target: { value: 'DriverTest@2026!' },
    });
    fireEvent.change(screen.getByLabelText(/Xác nhận mật khẩu/i), {
      target: { value: 'DriverTest@2026!' },
    });
    fireEvent.change(screen.getByLabelText(/Biển số xe/i), {
      target: { value: '29H-999.88' },
    });
    fireEvent.change(screen.getByLabelText(/Số Giấy phép lái xe/i), {
      target: { value: '010199007777' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Gửi hồ sơ đăng ký tài xế/i }));

    await waitFor(() => {
      expect(
        screen.getByText(/Đã tiếp nhận đăng ký Tài xế.*PENDING_APPROVAL/i),
      ).toBeInTheDocument();
    });

    // Register Operations Staff (3rd tab)
    fireEvent.click(screen.getByRole('button', { name: /Nhân viên Kho/i }));
    fireEvent.change(screen.getByLabelText(/^Email$/i), {
      target: { value: 'staff.moi@superfast.vn' },
    });
    fireEvent.change(screen.getByLabelText(/Số điện thoại/i), {
      target: { value: '0912888777' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Gửi đăng ký Nhân viên Kho/i }));

    await waitFor(() => {
      expect(
        screen.getByText(/OPERATIONS_STAFF.*PENDING_APPROVAL/i),
      ).toBeInTheDocument();
    });

    // Try logging in with PENDING_APPROVAL email -> blocked!
    fireEvent.click(screen.getByRole('link', { name: /^Đăng nhập$/i }));
    fireEvent.change(screen.getByLabelText(/Email hoặc Số điện thoại/i), {
      target: { value: 'tai.moi@superfast.vn' },
    });
    fireEvent.change(screen.getByLabelText(/^Mật khẩu$/i), {
      target: { value: 'DriverTest@2026!' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^Đăng nhập$/i }));

    await waitFor(() => {
      expect(
        screen.getByText(/Tài khoản đang chờ Admin thẩm định và kích hoạt/i),
      ).toBeInTheDocument();
    });
  });

  it('redirects unauthenticated visitors from ProtectedRoute to /login without Quick Switcher', () => {
    render(
      <OmniLogiXStoreProvider>
        <MemoryRouter initialEntries={['/admin/pricing']}>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route
              path="/admin/pricing"
              element={
                <ProtectedRoute allowedRoles={['ADMIN']}>
                  <div>ADMIN_PRICING_OK</div>
                </ProtectedRoute>
              }
            />
          </Routes>
        </MemoryRouter>
      </OmniLogiXStoreProvider>,
    );

    expect(screen.getByText(/Đăng nhập hệ thống/i)).toBeInTheDocument();
    expect(screen.queryByText(/Chuyển sang vai trò/i)).toBeNull();
  });
});
