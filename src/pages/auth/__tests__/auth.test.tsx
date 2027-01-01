import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OmniLogiXStoreProvider } from '../../../store/OmniLogiXContext';
import { ProtectedRoute } from '../../../components/auth/ProtectedRoute';
import { LoginPage } from '../LoginPage';
import { RegisterPage } from '../RegisterPage';

describe('Auth, No-Demo Login, Zod Validation & RBAC Workflows', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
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

  it('supports Email OTP Forgot Password 2-step flow with noValidate + Zod validation', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async (input) => {
        const url =
          typeof input === 'string'
            ? input
            : input instanceof URL
              ? input.toString()
              : input.url;
        if (url.endsWith('/api/auth/forgot-password')) {
          return new Response(
            JSON.stringify({
              message: 'Đã gửi mã xác thực OTP gồm 6 chữ số tới cust01@superfast.vn.',
              email: 'cust01@superfast.vn',
              expiresInMinutes: 10,
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }
        if (url.endsWith('/api/auth/reset-password')) {
          return new Response(
            JSON.stringify({
              message: 'Đặt lại mật khẩu thành công. Bạn có thể đăng nhập bằng mật khẩu mới ngay bây giờ.',
              email: 'cust01@superfast.vn',
              expiresInMinutes: 0,
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }
        return new Response(JSON.stringify({ message: 'Not found' }), { status: 404 });
      });

    render(
      <OmniLogiXStoreProvider>
        <MemoryRouter initialEntries={['/login']}>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
          </Routes>
        </MemoryRouter>
      </OmniLogiXStoreProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: /Quên mật khẩu\?/i }));
    await waitFor(() => {
      expect(
        screen.getByText(/Quên mật khẩu — Xác thực OTP Gmail/i),
      ).toBeInTheDocument();
    });

    const dialog = screen.getByRole('dialog');
    const step1Form = dialog.querySelector('form');
    expect(step1Form?.hasAttribute('novalidate')).toBe(true);

    // Step 1 empty email validation
    fireEvent.click(screen.getByRole('button', { name: /^Gửi mã OTP$/i }));
    await waitFor(() => {
      expect(
        screen.getByText(/Vui lòng nhập Email đã đăng ký/i),
      ).toBeInTheDocument();
    });

    // Submit valid email -> transitions to Step 2
    fireEvent.change(screen.getByLabelText(/Email tài khoản/i), {
      target: { value: 'cust01@superfast.vn' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^Gửi mã OTP$/i }));

    await waitFor(() => {
      expect(
        screen.getByLabelText(/Mã xác thực OTP \(6 chữ số\)/i),
      ).toBeInTheDocument();
    });

    const step2Form = dialog.querySelector('form');
    expect(step2Form?.hasAttribute('novalidate')).toBe(true);

    // Step 2 invalid OTP & mismatched passwords caught by Zod
    fireEvent.change(screen.getByLabelText(/Mã xác thực OTP \(6 chữ số\)/i), {
      target: { value: '1234' },
    });
    fireEvent.change(screen.getByLabelText(/^Mật khẩu mới$/i), {
      target: { value: 'weak' },
    });
    fireEvent.change(screen.getByLabelText(/^Xác nhận mật khẩu mới$/i), {
      target: { value: 'different' },
    });
    fireEvent.click(
      screen.getByRole('button', { name: /Xác nhận đặt lại mật khẩu/i }),
    );

    await waitFor(() => {
      expect(screen.getByText(/Mã OTP phải gồm đúng 6 chữ số/i)).toBeInTheDocument();
      expect(
        screen.getByText(/Mật khẩu phải dài 8–72 ký tự/i),
      ).toBeInTheDocument();
      expect(
        screen.getByText(/Mật khẩu xác nhận không khớp/i),
      ).toBeInTheDocument();
    });

    // Submit valid OTP + strong matching password
    fireEvent.change(screen.getByLabelText(/Mã xác thực OTP \(6 chữ số\)/i), {
      target: { value: '482910' },
    });
    fireEvent.change(screen.getByLabelText(/^Mật khẩu mới$/i), {
      target: { value: 'NewStrongPwd@2026!' },
    });
    fireEvent.change(screen.getByLabelText(/^Xác nhận mật khẩu mới$/i), {
      target: { value: 'NewStrongPwd@2026!' },
    });
    fireEvent.click(
      screen.getByRole('button', { name: /Xác nhận đặt lại mật khẩu/i }),
    );

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(
        screen.getByText(/Đặt lại mật khẩu thành công/i),
      ).toBeInTheDocument();
    });
    expect(
      (screen.getByLabelText(/Email hoặc Số điện thoại/i) as HTMLInputElement).value,
    ).toBe('cust01@superfast.vn');
  });

  it('ignores incompatible cross-role ?redirect query param on login and routes OPERATIONS_STAFF to /ops/hub-scan', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('offline test'));

    render(
      <OmniLogiXStoreProvider>
        <MemoryRouter initialEntries={['/login?redirect=%2Fportal%2Faddresses']}>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/ops/hub-scan" element={<div>OPS_HUB_LANDED</div>} />
            <Route path="/portal/addresses" element={<div>CUSTOMER_ADDRESSES</div>} />
          </Routes>
        </MemoryRouter>
      </OmniLogiXStoreProvider>,
    );

    fireEvent.change(screen.getByLabelText(/Email hoặc Số điện thoại/i), {
      target: { value: 'tuan.ops@superfast.vn' },
    });
    fireEvent.change(screen.getByLabelText(/^Mật khẩu$/i), {
      target: { value: 'SfdStaff@2026!' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^Đăng nhập$/i }));

    await waitFor(() => {
      expect(screen.getByText('OPS_HUB_LANDED')).toBeInTheDocument();
    });
    expect(screen.queryByText('CUSTOMER_ADDRESSES')).toBeNull();
  });
});
