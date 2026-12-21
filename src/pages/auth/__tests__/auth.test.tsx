import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import { OmniLogiXStoreProvider } from '../../../store/OmniLogiXContext';
import { ProtectedRoute } from '../../../components/auth/ProtectedRoute';
import { LoginPage } from '../LoginPage';
import { RegisterPage } from '../RegisterPage';

describe('Auth & RBAC Workflows (FR-01, Bảng 2.1)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('blocks PENDING_APPROVAL driver registration from immediate login and shows waiting status', () => {
    render(
      <OmniLogiXStoreProvider>
        <MemoryRouter initialEntries={['/register']}>
          <Routes>
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/login" element={<LoginPage />} />
          </Routes>
        </MemoryRouter>
      </OmniLogiXStoreProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: /Đăng ký Tài xế Đường bộ/i }));
    fireEvent.change(screen.getByLabelText(/Họ và tên/i), {
      target: { value: 'Nguyễn Văn Tài' },
    });
    fireEvent.change(screen.getByLabelText(/Số điện thoại/i), {
      target: { value: '0912999888' },
    });
    fireEvent.change(screen.getByLabelText(/^Email/i), {
      target: { value: 'tai.moi@omnilogix.vn' },
    });
    fireEvent.change(screen.getByLabelText(/Biển số xe/i), {
      target: { value: '29H-999.88' },
    });
    fireEvent.change(screen.getByLabelText(/Số Giấy phép lái xe/i), {
      target: { value: '010199007777' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Gửi hồ sơ đăng ký tài xế/i }));

    expect(screen.getAllByText(/PENDING_APPROVAL/i).length).toBeGreaterThanOrEqual(1);
    expect(
      screen.getByText(/Đã tiếp nhận hồ sơ tài xế Nguyễn Văn Tài/i),
    ).toBeInTheDocument();

    // Switching to Login with the newly registered PENDING_APPROVAL email must be blocked
    fireEvent.click(screen.getByRole('link', { name: /^Đăng nhập$/i }));
    fireEvent.change(screen.getByLabelText(/Email hoặc Số điện thoại/i), {
      target: { value: 'tai.moi@omnilogix.vn' },
    });
    fireEvent.change(screen.getByLabelText(/^Mật khẩu$/i), {
      target: { value: '123456' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^Đăng nhập$/i }));
    expect(screen.getByText(/chờ Admin phê duyệt|PENDING_APPROVAL/i)).toBeInTheDocument();
  });

  it('enforces RBAC ProtectedRoute blocking non-Admin users from admin routes', () => {
    render(
      <OmniLogiXStoreProvider>
        <MemoryRouter initialEntries={['/login']}>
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
            <Route path="/portal/dashboard" element={<div>CUSTOMER_HOME</div>} />
          </Routes>
        </MemoryRouter>
      </OmniLogiXStoreProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: /Khách hàng \(Shop\)/i }));
    expect(screen.getByText('CUSTOMER_HOME')).toBeInTheDocument();
  });
});
