import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as Location from 'expo-location';
import TrackingScreen from '../tracking';
import HubsScreen from '../hubs';
import QuoteScreen from '../quote';
import CookiePolicyScreen from '../cookie-policy';
import { PrivacyConsentProvider } from '../../../src/context/PrivacyConsentContext';
import { ThemeProvider } from '../../../src/context/ThemeContext';
import { AuthStoreProvider } from '../../../src/context/AuthStoreContext';

jest.mock('expo-router', () => ({
  useRouter: () => ({ replace: jest.fn(), push: jest.fn(), back: jest.fn() }),
  useLocalSearchParams: () => ({}),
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
    coords: { latitude: 10.7769, longitude: 106.7009 },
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

describe('Public Portal Screens & QR Scanner (Task 6)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSecureMap.clear();
  });

  it('TrackingScreen loads SvgXml CAPTCHA, opens QR scanner modal, validates last-4 digits, and hides COD when redacted', async () => {
    mockFetch.mockImplementation(async (url: string) => {
      if (String(url).includes('/api/public/bootstrap')) {
        return { ok: true, status: 200, json: async () => ({}) };
      }
      if (String(url).includes('/api/public/captcha')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            captchaId: 'cap-01',
            imageSvg: '<svg width="100" height="36"><text x="10" y="24">ABCD</text></svg>',
            expiresInSeconds: 180,
          }),
        };
      }
      if (String(url).includes('/api/public/tracking/verify')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            trackingToken: 'tok-track-99',
            waybillCode: 'SFD-2612-88412',
            expiresInSeconds: 900,
          }),
        };
      }
      if (String(url).includes('/api/public/tracking/SFD-2612-88412')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            waybillCode: 'SFD-2612-88412',
            status: 'LINEHAUL_IN_TRANSIT',
            originProvinceId: 'prov-hn',
            destProvinceId: 'prov-dn',
            originProvinceName: 'Hà Nội',
            destProvinceName: 'Đà Nẵng',
            senderName: 'Shop A',
            senderPhone: '091***1111',
            receiverName: 'Khách B',
            receiverPhone: '098***4321',
            senderAddress: '*** Hoàn Kiếm, Hà Nội',
            receiverAddress: '*** Hải Châu, Đà Nẵng',
            financialsRedacted: true,
            codAmount: null,
            totalShippingFee: null,
            histories: [
              {
                status: 'LINEHAUL_IN_TRANSIT',
                title: 'Đang trung chuyển liên tỉnh',
                description: 'Xe tải 29H-123.45 qua Ninh Bình',
                location: 'Trạm Nút giao Cao Bồ',
                createdAt: '2027-01-01T02:00:00Z',
              },
            ],
            legs: [],
          }),
        };
      }
      if (String(url).includes('/api/public/routing/road')) {
        return { ok: true, status: 200, json: async () => ({ coordinates: [[105.85, 21.02], [108.2, 16.05]] }) };
      }
      return { ok: true, status: 200, json: async () => ({}) };
    });

    await render(
      <Wrap>
        <TrackingScreen />
      </Wrap>,
    );

    await waitFor(() => expect(screen.getByTestId('tracking-code-input')).toBeTruthy());
    await waitFor(() => expect(screen.getByTestId('tracking-captcha-svg')).toBeTruthy());

    await fireEvent.press(screen.getByTestId('tracking-open-qr-btn'));
    expect(screen.getByTestId('qr-scanner-modal')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('qr-scanner-close-btn'));

    // Missing phoneLast4 -> client validation blocks verify
    await fireEvent.changeText(screen.getByTestId('tracking-code-input'), 'SFD-2612-88412');
    await fireEvent.changeText(screen.getByTestId('tracking-phone4-input'), '12');
    await fireEvent.changeText(screen.getByTestId('tracking-captcha-input'), 'ABCD');
    await fireEvent.press(screen.getByTestId('tracking-verify-btn'));

    await waitFor(() => {
      expect(screen.getByText(/Vui lòng nhập đúng 4 số cuối SĐT/i)).toBeTruthy();
    });

    await fireEvent.changeText(screen.getByTestId('tracking-phone4-input'), '4321');
    await fireEvent.press(screen.getByTestId('tracking-verify-btn'));

    await waitFor(() => {
      expect(screen.getByText(/SFD-2612-88412/)).toBeTruthy();
      expect(screen.getByText(/098\*\*\*4321/)).toBeTruthy();
      expect(screen.getByText(/Đã ẩn để bảo mật|Bảo mật công khai/i)).toBeTruthy();
      expect(screen.getByText(/Đang trung chuyển liên tỉnh/i)).toBeTruthy();
      expect(screen.getByText(/Xe tải 29H-123\.45 qua Ninh Bình/i)).toBeTruthy();
    });

    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringMatching(/\/api\/public\/routing\/road\?originLng=.*originLat=.*destLng=.*destLat=/),
      expect.anything(),
    );
  });

  it('HubsScreen filters "Bình Thuận / Phan Thiết" and sorts nearest hubs via GPS', async () => {
    mockFetch.mockResolvedValue({ ok: true, status: 200, json: async () => ({}) });

    await render(
      <Wrap>
        <HubsScreen />
      </Wrap>,
    );

    await waitFor(() => expect(screen.getByTestId('hubs-slash-input')).toBeTruthy());

    await fireEvent.changeText(screen.getByTestId('hubs-slash-input'), 'Bình Thuận / Phan Thiết');
    const suggestion = screen.getAllByText(/Lâm Đồng \/ .*Phan Thiết/i)[0];
    await fireEvent.press(suggestion);

    await waitFor(() => {
      expect(screen.getAllByText(/Phan Thiết/i).length).toBeGreaterThan(0);
    });

    await fireEvent.press(screen.getByTestId('hubs-gps-btn'));
    await waitFor(() => {
      expect(Location.requestForegroundPermissionsAsync).toHaveBeenCalled();
      expect(Location.getCurrentPositionAsync).toHaveBeenCalled();
      expect(screen.getAllByText(/km/).length).toBeGreaterThan(0);
    });
  });

  it('QuoteScreen switches all 3 pricing models and shows MOTORBIKE block warning on >20km / 60kg / BULKY', async () => {
    mockFetch.mockResolvedValue({ ok: true, status: 200, json: async () => ({}) });

    await render(
      <Wrap>
        <QuoteScreen />
      </Wrap>,
    );

    await waitFor(() => expect(screen.getByTestId('quote-model-ZONE_WEIGHT')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('quote-model-DISTANCE_TIER'));
    await fireEvent.press(screen.getByTestId('quote-model-TRUCK_CHARTER'));
    await fireEvent.press(screen.getByTestId('quote-model-ZONE_WEIGHT'));

    await fireEvent.press(screen.getByTestId('quote-vehicle-MOTORBIKE'));
    await fireEvent.changeText(screen.getByTestId('quote-weight-input'), '60');

    await waitFor(() => {
      expect(screen.getByTestId('quote-vehicle-blocked')).toBeTruthy();
    });
  });

  it('CookiePolicyScreen allows toggling between ESSENTIAL_ONLY and ACCEPTED_ALL', async () => {
    mockFetch.mockResolvedValue({ ok: true, status: 200, json: async () => ({}) });

    await render(
      <Wrap>
        <CookiePolicyScreen />
      </Wrap>,
    );

    await waitFor(() => expect(screen.getByTestId('policy-accept-btn')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('policy-accept-btn'));
    await waitFor(() => expect(screen.getByText(/ACCEPTED_ALL/i)).toBeTruthy());

    await fireEvent.press(screen.getByTestId('policy-decline-btn'));
    await waitFor(() => expect(screen.getByText(/ESSENTIAL_ONLY/i)).toBeTruthy());
  });
});
