import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as Clipboard from 'expo-clipboard';
import LoginScreen from '../(auth)/login';
import RegisterScreen from '../(auth)/register';
import ForgotPasswordScreen from '../(auth)/forgot-password';
import AdminWebOnlyScreen from '../admin-web-only';
import { PrivacyConsentProvider } from '../../src/context/PrivacyConsentContext';
import { ThemeProvider } from '../../src/context/ThemeContext';
import { AuthStoreProvider } from '../../src/context/AuthStoreContext';
import { CONSENT_STORAGE_KEY } from '../../src/services/privacyConsent';

const mockReplace = jest.fn();
const mockPush = jest.fn();
const mockBack = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({ replace: mockReplace, push: mockPush, back: mockBack }),
  Link: ({ children }: { children: React.ReactNode }) => children,
  Redirect: () => null,
}));

const mockSecureMap = new Map<string, string>();
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async (k: string) => mockSecureMap.get(k) ?? null),
  setItemAsync: jest.fn(async (k: string, v: string) => {
    mockSecureMap.set(k, v);
  }),
  deleteItemAsync: jest.fn(async (k: string) => {
    mockSecureMap.delete(k);
  }),
}));

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async () => null),
  setItem: jest.fn(async () => {}),
  removeItem: jest.fn(async () => {}),
  getAllKeys: jest.fn(async () => []),
  multiRemove: jest.fn(async () => {}),
}));

const mockFetch = jest.fn();
global.fetch = mockFetch as unknown as typeof fetch;

function WrapProviders({ children }: { children: React.ReactNode }) {
  return (
    <PrivacyConsentProvider>
      <ThemeProvider>
        <AuthStoreProvider>{children}</AuthStoreProvider>
      </ThemeProvider>
    </PrivacyConsentProvider>
  );
}

describe('Auth & Routing Flows (Task 5)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSecureMap.clear();
    mockFetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ provinces: [], hubs: [], pricingRules: [], surchargeConfigs: [], banners: [], news: [] }),
    });
  });

  it('LoginScreen has zero Quick Demo buttons, validates inputs, and locks rememberMe under ESSENTIAL_ONLY', async () => {
    mockSecureMap.set(
      CONSENT_STORAGE_KEY,
      JSON.stringify({
        status: 'ESSENTIAL_ONLY',
        preferences: { essential: true, sessionPersistence: false, experienceOptimization: false },
        updatedAt: '2027-01-01T00:00:00Z',
        policyVersion: '2027-01-01',
      }),
    );

    await render(
      <WrapProviders>
        <LoginScreen />
      </WrapProviders>,
    );

    await waitFor(() => expect(screen.getByTestId('login-submit-btn')).toBeTruthy());

    expect(screen.queryByText(/Đăng nhập nhanh|Demo nhanh|Tài khoản mẫu/i)).toBeNull();
    expect(screen.getByText(/đóng app sẽ đăng xuất|không lưu phiên/i)).toBeTruthy();

    const rememberSwitch = screen.getByTestId('login-remember-switch');
    expect(rememberSwitch.props.disabled).toBe(true);

    await fireEvent.changeText(screen.getByTestId('login-identifier-input'), 'email-khong-hop-le');
    await fireEvent.changeText(screen.getByTestId('login-password-input'), '');
    await fireEvent.press(screen.getByTestId('login-submit-btn'));

    await waitFor(() => {
      expect(screen.getByText(/Email hợp lệ hoặc Số điện thoại 10 chữ số/i)).toBeTruthy();
      expect(screen.getByText(/Vui lòng nhập mật khẩu/i)).toBeTruthy();
    });
  });

  it('RegisterScreen exposes only 3 roles, validates DRIVER plate + whitespace password, and shows PENDING_APPROVAL', async () => {
    await render(
      <WrapProviders>
        <RegisterScreen />
      </WrapProviders>,
    );

    await waitFor(() => expect(screen.getByTestId('register-role-CUSTOMER')).toBeTruthy());
    expect(screen.getByTestId('register-role-DRIVER')).toBeTruthy();
    expect(screen.getByTestId('register-role-OPERATIONS_STAFF')).toBeTruthy();
    expect(screen.queryByTestId('register-role-ADMIN')).toBeNull();

    await fireEvent.press(screen.getByTestId('register-role-DRIVER'));
    await fireEvent.changeText(screen.getByTestId('register-fullname-input'), 'Nguyễn Văn Tài');
    await fireEvent.changeText(screen.getByTestId('register-email-input'), 'taixedemo@superfast.vn');
    await fireEvent.changeText(screen.getByTestId('register-phone-input'), '0912345678');
    await fireEvent.changeText(screen.getByTestId('register-password-input'), 'Abc 123@');
    await fireEvent.changeText(screen.getByTestId('register-confirm-input'), 'Abc 123@');
    await fireEvent.changeText(screen.getByTestId('register-plate-input'), 'SAI-BIEN');
    await fireEvent.press(screen.getByTestId('register-submit-btn'));

    await waitFor(() => {
      expect(screen.getByText(/không chứa khoảng trắng/i)).toBeTruthy();
      expect(screen.getByText(/Biển số xe không hợp lệ/i)).toBeTruthy();
    });

    mockFetch.mockResolvedValueOnce({
      ok: true,
      status: 201,
      json: async () => ({
        token: null,
        message: 'Tài khoản Tài xế đã tạo, chờ Admin thẩm định và kích hoạt.',
        user: {
          id: 'u-drv-new',
          email: 'taixedemo@superfast.vn',
          phone: '0912345678',
          fullName: 'Nguyễn Văn Tài',
          role: 'DRIVER',
          accountStatus: 'PENDING_APPROVAL',
          isSuperAdmin: false,
          permissions: [],
          mustChangePassword: false,
        },
      }),
    });

    await fireEvent.changeText(screen.getByTestId('register-password-input'), 'Driver@2026!');
    await fireEvent.changeText(screen.getByTestId('register-confirm-input'), 'Driver@2026!');
    await fireEvent.changeText(screen.getByTestId('register-plate-input'), '29H-123.45');
    await fireEvent.changeText(screen.getByTestId('register-license-input'), 'GPLX-998877');
    await fireEvent.press(screen.getByTestId('register-submit-btn'));

    await waitFor(() => {
      expect(screen.getByTestId('register-pending-banner')).toBeTruthy();
      expect(screen.getByText(/chờ Admin thẩm định và kích hoạt/i)).toBeTruthy();
    });
  });

  it('ForgotPasswordScreen runs 2-step OTP flow with PASSWORD_REGEX validation', async () => {
    await render(
      <WrapProviders>
        <ForgotPasswordScreen />
      </WrapProviders>,
    );

    await waitFor(() => expect(screen.getByTestId('forgot-email-input')).toBeTruthy());

    mockFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ message: 'Mã OTP đã được gửi qua Gmail.' }),
    });

    await fireEvent.changeText(screen.getByTestId('forgot-email-input'), 'khachhang01@superfast.vn');
    await fireEvent.press(screen.getByTestId('forgot-send-otp-btn'));

    await waitFor(() => expect(screen.getByTestId('forgot-otp-input')).toBeTruthy());

    mockFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ message: 'Đặt lại mật khẩu thành công.' }),
    });

    await fireEvent.changeText(screen.getByTestId('forgot-otp-input'), '123456');
    await fireEvent.changeText(screen.getByTestId('forgot-newpw-input'), 'NewPass@2026!');
    await fireEvent.changeText(screen.getByTestId('forgot-confirmpw-input'), 'NewPass@2026!');
    await fireEvent.press(screen.getByTestId('forgot-reset-btn'));

    await waitFor(() => {
      expect(screen.getByText(/Đặt lại mật khẩu thành công/i)).toBeTruthy();
    });
  });

  it('AdminWebOnlyScreen informs ADMIN users to use Web portal and allows copying URL', async () => {
    await render(
      <WrapProviders>
        <AdminWebOnlyScreen />
      </WrapProviders>,
    );

    expect(screen.getByText(/Tài khoản Quản trị \(Admin \/ Sub-Admin\) sử dụng cổng Web/i)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('copy-web-url-btn'));
    expect(Clipboard.setStringAsync).toHaveBeenCalled();
    expect(screen.getByTestId('admin-logout-btn')).toBeTruthy();
  });
});
