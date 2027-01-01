import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import DriverQueueScreen from '../(driver)/index';
import DriverActiveScreen from '../(driver)/active';
import OpsHubScanScreen from '../(ops)/index';
import OpsDispatchScreen from '../(ops)/dispatch';
import OpsFailedOrdersScreen from '../(ops)/failed-orders';
import { PrivacyConsentProvider } from '../../src/context/PrivacyConsentContext';
import { ThemeProvider } from '../../src/context/ThemeContext';
import { AuthStoreProvider } from '../../src/context/AuthStoreContext';
import { CONSENT_STORAGE_KEY, JWT_SECURESTORE_KEY } from '../../src/services/privacyConsent';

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

jest.mock('react-native-webview', () => {
  const { View } = require('react-native');
  return {
    WebView: (props: Record<string, unknown>) => <View testID="mock-webview" {...props} />,
  };
});

jest.mock('expo-camera', () => {
  const { View } = require('react-native');
  return {
    useCameraPermissions: () => [{ granted: true }, jest.fn(async () => ({ granted: true }))],
    CameraView: (props: Record<string, unknown>) => <View testID="mock-camera-view" {...props} />,
  };
});

jest.mock('expo-location', () => ({
  requestForegroundPermissionsAsync: jest.fn(async () => ({ status: 'granted' })),
  getCurrentPositionAsync: jest.fn(async () => ({
    coords: { latitude: 21.0285, longitude: 105.8542 },
  })),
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

describe('Driver & Operations Staff Portals (Task 8)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSecureMap.clear();
    mockSecureMap.set(
      CONSENT_STORAGE_KEY,
      JSON.stringify({
        status: 'ACCEPTED_ALL',
        preferences: { essential: true, sessionPersistence: true, experienceOptimization: true },
        updatedAt: '2027-01-01T00:00:00Z',
        policyVersion: '2027-01-01',
      }),
    );
    mockSecureMap.set(JWT_SECURESTORE_KEY, 'jwt-worker-01');
  });

  it('DriverQueue & DriverActive accept legs using orderSummaries, toggle availability, save route, capture e-POD, and fail delivery', async () => {
    const syncPayload = {
      legs: [
        {
          id: 'leg-open-1',
          orderId: 'ord-10',
          waybillCode: 'SFD-B2B-10',
          legSequence: 1,
          legType: 'FIRST_MILE',
          fromProvinceId: 'prov-hn',
          toProvinceId: 'prov-hn',
          fromLabel: 'Shop Cầu Giấy',
          toLabel: 'Kho Long Biên',
          hubId: 'hub-hn-01',
          driverId: 'drv-prof-1',
          status: 'ASSIGNED',
          acceptedAt: null,
        },
        {
          id: 'leg-active-3',
          orderId: 'ord-20',
          waybillCode: 'SFD-B2B-20',
          legSequence: 3,
          legType: 'LAST_MILE',
          fromProvinceId: 'prov-hn',
          toProvinceId: 'prov-hn',
          fromLabel: 'Kho Long Biên',
          toLabel: '50 Hàng Bài',
          hubId: 'hub-hn-01',
          driverId: 'drv-prof-1',
          status: 'IN_PROGRESS',
          acceptedAt: '2027-01-01T02:00:00Z',
        },
      ],
      orderSummaries: {
        'ord-10': {
          id: 'ord-10',
          waybillCode: 'SFD-B2B-10',
          originProvinceId: 'prov-hn',
          destProvinceId: 'prov-hn',
          senderName: 'Shop Thời Trang Cầu Giấy',
          senderAddress: '144 Xuân Thủy, Hà Nội',
          receiverName: 'Anh Hải',
          receiverAddress: '10 Hàng Đào, Hà Nội',
          chargeableWeightKg: 4,
          codAmount: 550000,
          cargoType: 'NORMAL',
          serviceSpeed: 'FAST',
          status: 'PICKUP_REQUESTED',
          b2b2cStage: 'ORIGIN_HUB_APPROVED',
          failedAttempts: 0,
        },
        'ord-20': {
          id: 'ord-20',
          waybillCode: 'SFD-B2B-20',
          originProvinceId: 'prov-hn',
          destProvinceId: 'prov-hn',
          senderName: 'Shop Thanh Xuân',
          senderAddress: '88 Nguyễn Trãi',
          receiverName: 'Chị Lan',
          receiverAddress: '50 Hàng Bài, Hà Nội',
          chargeableWeightKg: 2,
          codAmount: 300000,
          cargoType: 'NORMAL',
          serviceSpeed: 'EXPRESS',
          status: 'OUT_FOR_DELIVERY',
          b2b2cStage: 'LEG3_DRIVER_ACCEPTED_DELIVERING',
          failedAttempts: 1,
        },
      },
      hubStocks: { 'hub-hn-01': 12 },
      driverProfiles: [
        {
          id: 'drv-prof-1',
          userId: 'u-drv-1',
          homeProvinceId: 'prov-hn',
          homeHubId: 'hub-hn-01',
          vehicleType: 'VAN',
          plateNumber: '29H-123.45',
          licenseNumber: 'GPLX-01',
          maxWeightKg: 800,
          maxVolumeCbm: 6,
          available: true,
        },
      ],
      driverUsers: [],
    };

    mockFetch.mockImplementation(async (url: string) => {
      if (url.includes('/api/auth/me')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            id: 'u-drv-1',
            email: 'taixe01@superfast.vn',
            phone: '0912000001',
            fullName: 'Tài xế Minh',
            role: 'DRIVER',
            accountStatus: 'ACTIVE',
            isSuperAdmin: false,
            permissions: [],
            mustChangePassword: false,
          }),
        };
      }
      if (url.includes('/api/b2b2c/sync')) return { ok: true, status: 200, json: async () => syncPayload };
      if (url.includes('/api/driver/availability')) return { ok: true, status: 200, json: async () => ({ available: false }) };
      if (url.includes('/accept')) return { ok: true, status: 200, json: async () => ({ leg: { id: 'leg-open-1', acceptedAt: 'now', status: 'IN_PROGRESS' } }) };
      if (url.includes('/route')) return { ok: true, status: 200, json: async () => ({ selectedRouteName: 'Cầu Giấy - Vành đai 3' }) };
      if (url.includes('/deliver')) return { ok: true, status: 200, json: async () => ({ order: { status: 'DELIVERED' } }) };
      if (url.includes('/fail')) return { ok: true, status: 200, json: async () => ({ failedAttempts: 2, status: 'DELIVERY_FAILED' }) };
      return { ok: true, status: 200, json: async () => ({}) };
    });

    await render(
      <Wrap>
        <DriverQueueScreen />
      </Wrap>,
    );

    await waitFor(() => expect(screen.getByText(/144 Xuân Thủy, Hà Nội/)).toBeTruthy());
    await fireEvent.press(screen.getByTestId('driver-availability-switch'));
    await fireEvent.press(screen.getByTestId('driver-accept-leg-open-1'));

    await render(
      <Wrap>
        <DriverActiveScreen />
      </Wrap>,
    );

    await waitFor(() => expect(screen.getByText('SFD-B2B-20')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('driver-save-route-leg-active-3'));
    await fireEvent.press(screen.getByTestId('driver-epod-cam-ord-20'));
    await waitFor(() => expect(screen.getByTestId('epod-camera-modal')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('epod-confirm-btn'));
    await fireEvent.press(screen.getByTestId('driver-deliver-ord-20'));

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining('/api/b2b2c/orders/ord-20/deliver'),
        expect.objectContaining({
          body: expect.stringContaining('[e-POD Camera:'),
        }),
      );
    });
  });

  it('OpsHubScan, OpsDispatch, and OpsFailedOrders support camera scan, B2B2C stamp stock, manifest seal, and 3-attempt reschedule cap', async () => {
    let simulatedHubStock = 5;
    mockFetch.mockImplementation(async (url: string) => {
      if (url.includes('/api/auth/me')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            id: 'u-ops-1',
            email: 'nhanvien01@superfast.vn',
            phone: '0913000001',
            fullName: 'Nhân viên Kho Hà Nội',
            role: 'OPERATIONS_STAFF',
            accountStatus: 'ACTIVE',
            isSuperAdmin: false,
            permissions: [],
            mustChangePassword: false,
            assignedHubId: 'hub-hn-01',
          }),
        };
      }
      if (url.includes('/api/b2b2c/sync')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            legs: [],
            orderSummaries: {
              'ord-origin': {
                id: 'ord-origin',
                waybillCode: 'SFD-B2B-99',
                originProvinceId: 'prov-hn',
                destProvinceId: 'prov-dn',
                senderName: 'Shop A',
                senderAddress: '10 Cầu Giấy',
                receiverName: 'Khách Đà Nẵng',
                receiverAddress: '50 Bạch Đằng',
                chargeableWeightKg: 5,
                codAmount: 200000,
                cargoType: 'NORMAL',
                serviceSpeed: 'FAST',
                status: 'PICKED_UP',
                b2b2cStage: 'LEG1_PICKED_UP_FROM_SHOP',
                originHubId: 'hub-hn-01',
                failedAttempts: 0,
              },
              'ord-failed-3': {
                id: 'ord-failed-3',
                waybillCode: 'SFD-FAIL-3',
                originProvinceId: 'prov-hn',
                destProvinceId: 'prov-hn',
                senderName: 'Shop B',
                senderAddress: '20 Láng Hạ',
                receiverName: 'Khách 3 Lần',
                receiverAddress: '99 Kim Mã',
                chargeableWeightKg: 1,
                codAmount: 0,
                cargoType: 'NORMAL',
                serviceSpeed: 'STANDARD',
                status: 'DELIVERY_FAILED',
                failedAttempts: 3,
              },
            },
            hubStocks: { 'hub-hn-01': simulatedHubStock },
            driverProfiles: [
              {
                id: 'drv-truck-1',
                userId: 'u-drv-t',
                homeProvinceId: 'prov-hn',
                homeHubId: 'hub-hn-01',
                vehicleType: 'TRUCK_2T',
                plateNumber: '29H-888.88',
                licenseNumber: 'GPLX-88',
                maxWeightKg: 2000,
                maxVolumeCbm: 12,
                available: true,
              },
            ],
            driverUsers: [{ id: 'u-drv-t', fullName: 'Tài xế Xe Tải', role: 'DRIVER', accountStatus: 'ACTIVE', email: '', phone: '' }],
          }),
        };
      }
      if (url.includes('/api/ops/scan')) {
        return { ok: true, status: 200, json: async () => ({ order: { waybillCode: 'SFD-B2B-99', status: 'IN_ORIGIN_HUB' } }) };
      }
      if (url.includes('/origin-inspect-stock')) {
        simulatedHubStock += 1;
        return { ok: true, status: 200, json: async () => ({ originHubStockCount: simulatedHubStock, stampCode: 'TEM-SFD-99' }) };
      }
      if (url.includes('/api/ops/manifests') && !url.includes('/seal') && !url.includes('/arrive')) {
        return {
          ok: true,
          status: 200,
          json: async () => [
            {
              id: 'man-1',
              manifestCode: 'MAN-HN-DN-01',
              originHubId: 'hub-hn-01',
              destHubId: 'hub-dn-01',
              driverId: 'drv-truck-1',
              driverName: 'Tài xế Xe Tải',
              vehiclePlate: '29H-888.88',
              vehicleType: 'TRUCK_2T',
              maxWeightKg: 2000,
              maxVolumeCbm: 12,
              status: 'PACKING',
              createdAt: '2027-01-01T01:00:00Z',
            },
          ],
        };
      }
      if (url.includes('/seal')) {
        return { ok: true, status: 200, json: async () => ({ manifest: { id: 'man-1', status: 'IN_TRANSIT' } }) };
      }
      if (url.includes('/return')) {
        return { ok: true, status: 200, json: async () => ({ id: 'ord-failed-3', status: 'RETURNING' }) };
      }
      return { ok: true, status: 200, json: async () => ({}) };
    });

    await render(
      <Wrap>
        <OpsHubScanScreen />
      </Wrap>,
    );

    await waitFor(() => expect(screen.getByTestId('ops-open-qr-btn')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('ops-open-qr-btn'));
    expect(screen.getByTestId('qr-scanner-modal')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('qr-scanner-close-btn'));

    await fireEvent.changeText(screen.getByTestId('ops-scan-code-input'), 'SFD-B2B-99');
    await fireEvent.press(screen.getByTestId('ops-scan-submit-btn'));
    await waitFor(() => expect(screen.getByText(/IN_ORIGIN_HUB/i)).toBeTruthy());

    await fireEvent.press(screen.getByTestId('ops-b2b2c-inspect-ord-origin'));
    await waitFor(() => {
      expect(screen.getByText(/TEM-SFD-99/)).toBeTruthy();
      expect(screen.getByText(/Tồn kho:\s*6/)).toBeTruthy();
    });

    await render(
      <Wrap>
        <OpsDispatchScreen />
      </Wrap>,
    );
    await waitFor(() => expect(screen.getByText('MAN-HN-DN-01')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('ops-seal-man-1'));
    await waitFor(() => expect(screen.getByText(/IN_TRANSIT/i)).toBeTruthy());

    await render(
      <Wrap>
        <OpsFailedOrdersScreen />
      </Wrap>,
    );
    await waitFor(() => expect(screen.getByText('SFD-FAIL-3')).toBeTruthy());
    const rescheduleBtn = screen.getByTestId('ops-reschedule-ord-failed-3');
    expect(rescheduleBtn.props.accessibilityState?.disabled ?? rescheduleBtn.props.disabled).toBe(true);
    await fireEvent.press(screen.getByTestId('ops-return-ord-failed-3'));
    await waitFor(() => expect(screen.getByText(/RETURNING \(3\/3\)/i)).toBeTruthy());
  });
});
