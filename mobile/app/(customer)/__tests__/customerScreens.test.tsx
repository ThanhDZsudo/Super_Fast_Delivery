import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import CustomerOrdersScreen from '../orders/index';
import CustomerCreateOrderScreen from '../orders/create';
import CustomerAddressesScreen from '../addresses';
import CustomerCodScreen from '../cod';
import CustomerAiChatScreen from '../ai-chat';
import { PrivacyConsentProvider } from '../../../src/context/PrivacyConsentContext';
import { ThemeProvider } from '../../../src/context/ThemeContext';
import { AuthStoreProvider } from '../../../src/context/AuthStoreContext';
import { JWT_SECURESTORE_KEY, CONSENT_STORAGE_KEY } from '../../../src/services/privacyConsent';

jest.mock('expo-router', () => ({
  useRouter: () => ({ replace: jest.fn(), push: jest.fn(), back: jest.fn() }),
  Link: ({ children }: { children: React.ReactNode }) => children,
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

function Wrap({ children }: { children: React.ReactNode }) {
  return (
    <PrivacyConsentProvider>
      <ThemeProvider>
        <AuthStoreProvider>{children}</AuthStoreProvider>
      </ThemeProvider>
    </PrivacyConsentProvider>
  );
}

function seedLoggedInCustomerMock() {
  mockSecureMap.set(
    CONSENT_STORAGE_KEY,
    JSON.stringify({
      status: 'ACCEPTED_ALL',
      preferences: { essential: true, sessionPersistence: true, experienceOptimization: true },
      updatedAt: '2027-01-01T00:00:00Z',
      policyVersion: '2027-01-01',
    }),
  );
  mockSecureMap.set(JWT_SECURESTORE_KEY, 'jwt-cust-01');
}

describe('Customer Portal Screens (Task 7)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSecureMap.clear();
    seedLoggedInCustomerMock();
  });

  it('CustomerOrdersScreen filters by last-4 phone digits, renders SvgQrBarcode, and enforces FR-09 Edit/Cancel lock', async () => {
    mockFetch.mockImplementation(async (url: string, opts?: RequestInit) => {
      if (url.includes('/api/auth/me')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            id: 'cust-01',
            email: 'khachhang01@superfast.vn',
            phone: '0911000001',
            fullName: 'Shop Thời Trang Minh Anh',
            role: 'CUSTOMER',
            accountStatus: 'ACTIVE',
            isSuperAdmin: false,
            permissions: [],
            mustChangePassword: false,
            customerTier: 'SHOP',
          }),
        };
      }
      if (url.includes('/api/orders/ord-1/cancel') && opts?.method === 'POST') {
        return {
          ok: true,
          status: 200,
          json: async () => ({ id: 'ord-1', waybillCode: 'SFD-CUST-1001', status: 'CANCELLED' }),
        };
      }
      if (url.includes('/api/orders')) {
        return {
          ok: true,
          status: 200,
          json: async () => [
            {
              id: 'ord-1',
              waybillCode: 'SFD-CUST-1001',
              customerId: 'cust-01',
              originProvinceId: 'prov-hn',
              destProvinceId: 'prov-dn',
              senderName: 'Shop Minh Anh',
              senderPhone: '0911000001',
              senderAddress: '12 Phố Huế',
              receiverName: 'Anh Nam',
              receiverPhone: '0987654321',
              receiverAddress: '45 Lê Duẩn',
              chargeableWeightKg: 5,
              codAmount: 500000,
              totalShippingFee: 85000,
              status: 'CREATED',
              failedAttempts: 0,
              createdAt: '2027-01-01T01:00:00Z',
              updatedAt: '2027-01-01T01:00:00Z',
            },
            {
              id: 'ord-2',
              waybillCode: 'SFD-CUST-2002',
              customerId: 'cust-01',
              originProvinceId: 'prov-hn',
              destProvinceId: 'prov-hcm',
              senderName: 'Shop Minh Anh',
              senderPhone: '0911000001',
              senderAddress: '12 Phố Huế',
              receiverName: 'Chị Hoa',
              receiverPhone: '0909998888',
              receiverAddress: '99 Nguyễn Huệ',
              chargeableWeightKg: 2,
              codAmount: 0,
              totalShippingFee: 50000,
              status: 'IN_ORIGIN_HUB',
              failedAttempts: 0,
              createdAt: '2027-01-01T01:00:00Z',
              updatedAt: '2027-01-01T02:00:00Z',
            },
          ],
        };
      }
      return { ok: true, status: 200, json: async () => ({}) };
    });

    await render(
      <Wrap>
        <CustomerOrdersScreen />
      </Wrap>,
    );

    await waitFor(() => expect(screen.getByText('SFD-CUST-1001')).toBeTruthy());
    expect(screen.getByText('SFD-CUST-2002')).toBeTruthy();

    // Created order allows Edit & Cancel; IN_ORIGIN_HUB hides/disables
    expect(screen.getByTestId('order-edit-ord-1')).toBeTruthy();
    expect(screen.getByTestId('order-cancel-ord-1')).toBeTruthy();
    expect(screen.queryByTestId('order-edit-ord-2')).toBeNull();
    expect(screen.queryByTestId('order-cancel-ord-2')).toBeNull();

    // Open QR label then close modal
    await fireEvent.press(screen.getByTestId('order-qr-ord-1'));
    await waitFor(() => expect(screen.getByTestId('svg-qr-code')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('qr-modal-close-btn'));

    // Filter by 4 last digits "4321"
    await fireEvent.changeText(screen.getByTestId('orders-search-input'), '4321');
    expect(screen.getByText('SFD-CUST-1001')).toBeTruthy();
    expect(screen.queryByText('SFD-CUST-2002')).toBeNull();
  });

  it('CustomerCreateOrderScreen supports AI parse, blocks oversized MOTORBIKE, and displays 429 rate-limit message', async () => {
    mockFetch.mockImplementation(async (url: string, opts?: RequestInit) => {
      if (url.includes('/api/auth/me')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            id: 'cust-01',
            email: 'khachhang01@superfast.vn',
            phone: '0911000001',
            fullName: 'Shop Thời Trang Minh Anh',
            role: 'CUSTOMER',
            accountStatus: 'ACTIVE',
            isSuperAdmin: false,
            permissions: [],
            mustChangePassword: false,
            customerTier: 'SHOP',
          }),
        };
      }
      if (url.includes('/api/ai/parse-order')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            originProvinceId: 'prov-hn',
            destProvinceId: 'prov-dn',
            receiverName: 'Anh Nam AI',
            receiverPhone: '0987654321',
            receiverAddress: '123 Lê Duẩn, Hải Châu',
            actualWeightKg: 5,
            codAmount: 1200000,
          }),
        };
      }
      if (url.includes('/api/orders') && opts?.method === 'POST') {
        return {
          ok: false,
          status: 429,
          json: async () => ({ message: 'Bạn đã tạo tối đa 5 đơn/phút. Vui lòng đợi 1 phút.' }),
        };
      }
      return { ok: true, status: 200, json: async () => ({}) };
    });

    await render(
      <Wrap>
        <CustomerCreateOrderScreen />
      </Wrap>,
    );

    await waitFor(() => expect(screen.getByTestId('create-ai-input')).toBeTruthy());

    await fireEvent.changeText(
      screen.getByTestId('create-ai-input'),
      'Giao 5kg HN vào 123 Lê Duẩn Đà Nẵng cho anh Nam 0987654321 COD 1tr2',
    );
    await fireEvent.press(screen.getByTestId('create-ai-parse-btn'));

    await waitFor(() => {
      expect(screen.getByDisplayValue('Anh Nam AI')).toBeTruthy();
      expect(screen.getByDisplayValue('0987654321')).toBeTruthy();
    });

    await fireEvent.press(screen.getByTestId('create-vehicle-MOTORBIKE'));
    await waitFor(() => expect(screen.getByTestId('create-motorbike-blocked')).toBeTruthy());

    await fireEvent.press(screen.getByTestId('create-vehicle-TRUCK_2T'));
    await fireEvent.changeText(screen.getByTestId('create-sender-addr-input'), '12 Phố Huế, Hai Bà Trưng');
    await fireEvent.press(screen.getByTestId('create-submit-btn'));

    await waitFor(() => {
      expect(screen.getByText(/5 đơn\/phút|Quá nhiều yêu cầu/i)).toBeTruthy();
    });
  });

  it('CustomerAddressesScreen, CustomerCodScreen, and CustomerAiChatScreen integrate with extended backend endpoints', async () => {
    mockFetch.mockImplementation(async (url: string, opts?: RequestInit) => {
      if (url.includes('/api/auth/me')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            id: 'cust-01',
            email: 'khachhang01@superfast.vn',
            phone: '0911000001',
            fullName: 'Shop Thời Trang Minh Anh',
            role: 'CUSTOMER',
            accountStatus: 'ACTIVE',
            isSuperAdmin: false,
            permissions: [],
            mustChangePassword: false,
            customerTier: 'ENTERPRISE',
          }),
        };
      }
      if (url.includes('/api/customer/addresses')) {
        if (opts?.method === 'POST') {
          return {
            ok: true,
            status: 201,
            json: async () => ({
              id: 'addr-new',
              customerId: 'cust-01',
              label: 'Kho Mới HCM',
              contactName: 'Anh Kiệt',
              phone: '0901234567',
              provinceId: 'prov-hcm',
              ward: 'Phường Bến Nghé',
              streetAddress: '88 Đồng Khởi',
              lat: 10.77,
              lng: 106.7,
              defaultAddress: false,
            }),
          };
        }
        return {
          ok: true,
          status: 200,
          json: async () => [
            {
              id: 'addr-1',
              customerId: 'cust-01',
              label: 'Kho Chính HN',
              contactName: 'Minh Anh',
              phone: '0911000001',
              provinceId: 'prov-hn',
              ward: 'Phường Gia Thụy',
              streetAddress: '551 Nguyễn Văn Cừ',
              lat: 21.04,
              lng: 105.88,
              defaultAddress: true,
            },
          ],
        };
      }
      if (url.includes('/api/customer/wallet')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            profile: {
              tier: 'ENTERPRISE',
              discountRate: 15,
              creditLimit: 50000000,
              currentDebt: 1500000,
              bankName: 'Vietcombank',
              maskedBankAccount: '****7890',
            },
            settlements: [
              {
                id: 'set-01',
                settlementCode: 'COD-2026-88',
                grossCodAmount: 1200000,
                totalFeeDeducted: 50000,
                netPayoutAmount: 1150000,
                bankAccount: 'Vietcombank • ****7890',
                status: 'TRANSFERRED',
              },
            ],
            invoices: [
              {
                id: 'inv-01',
                invoiceCode: 'INV-2026-12',
                periodLabel: '2026-12',
                amount: 1500000,
                status: 'UNPAID',
              },
            ],
          }),
        };
      }
      if (url.includes('/api/customer/invoices/inv-01/pay-mock')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            invoice: { id: 'inv-01', invoiceCode: 'INV-2026-12', status: 'PAID', paymentGateway: 'VNPAY' },
            currentDebt: 0,
          }),
        };
      }
      if (url.includes('/api/ai/history')) {
        if (opts?.method === 'DELETE') {
          return { ok: true, status: 200, json: async () => ({ ok: true }) };
        }
        return { ok: true, status: 200, json: async () => [] };
      }
      if (url.includes('/api/ai/chat')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            reply: 'Đơn từ Hà Nội đi Phan Thiết 5kg đã sẵn sàng hỗ trợ.',
            engineUsed: 'AI_GROUNDED',
            toolsInvoked: ['estimate_shipping_quote'],
          }),
        };
      }
      return { ok: true, status: 200, json: async () => ({}) };
    });

    await render(
      <Wrap>
        <CustomerAddressesScreen />
      </Wrap>,
    );
    await waitFor(() => expect(screen.getByText('Kho Chính HN')).toBeTruthy());

    await render(
      <Wrap>
        <CustomerCodScreen />
      </Wrap>,
    );
    await waitFor(() => expect(screen.getAllByText(/\*\*\*\*7890/).length).toBeGreaterThan(0));
    expect(screen.getByText(/COD-2026-88/)).toBeTruthy();
    expect(screen.getByText(/1\.150\.000/)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('pay-invoice-inv-01'));
    await waitFor(() => {
      expect(screen.getByText(/PAID/i)).toBeTruthy();
      expect(screen.getByText(/Dư nợ kỳ hiện tại:\s*0 ₫/i)).toBeTruthy();
    });

    await render(
      <Wrap>
        <CustomerAiChatScreen />
      </Wrap>,
    );
    await waitFor(() => expect(screen.getByTestId('ai-chat-input')).toBeTruthy());
    await fireEvent.changeText(screen.getByTestId('ai-chat-input'), 'Phan Thiết cơ mà');
    await fireEvent.press(screen.getByTestId('ai-chat-send-btn'));
    await waitFor(() => expect(screen.getByText(/Phan Thiết 5kg/i)).toBeTruthy());
    await fireEvent.press(screen.getByTestId('ai-chat-clear-btn'));
    await waitFor(() => expect(screen.queryByText(/Phan Thiết 5kg/i)).toBeNull());
  });
});
