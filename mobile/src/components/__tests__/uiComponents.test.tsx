import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { FormLabel } from '../ui/FormLabel';
import { ProvinceWardSlashInput } from '../ui/ProvinceWardSlashInput';
import { ThemeProvider } from '../../context/ThemeContext';
import { PrivacyConsentProvider } from '../../context/PrivacyConsentContext';
import { PROVINCES_34 } from '../../domain/provinces';
import { INITIAL_HUBS } from '../../domain/hubs';
import { buildCorridorMapHtml, buildHubMapHtml } from '../maps/mapHtmlBuilder';
import { SvgQrBarcode } from '../ui/SvgQrBarcode';

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => {}),
  deleteItemAsync: jest.fn(async () => {}),
}));

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async () => null),
  setItem: jest.fn(async () => {}),
  removeItem: jest.fn(async () => {}),
  getAllKeys: jest.fn(async () => []),
  multiRemove: jest.fn(async () => {}),
}));

describe('Mobile UI Kit: FormLabel *, Slash Input & Map Theme HTML (Task 4)', () => {
  it('renders red asterisk only on required labels', async () => {
    await render(
      <PrivacyConsentProvider>
        <ThemeProvider>
          <FormLabel label="Mật khẩu" required />
          <FormLabel label="Tiền thu hộ COD" />
        </ThemeProvider>
      </PrivacyConsentProvider>,
    );
    expect(screen.getByText('Mật khẩu')).toBeTruthy();
    expect(screen.getAllByTestId('required-asterisk')).toHaveLength(1);
    expect(screen.getByText('Tiền thu hộ COD')).toBeTruthy();
  });

  it('shows ward suggestions on slash "/" and notifies caller on press', async () => {
    const onSelect = jest.fn();
    await render(
      <PrivacyConsentProvider>
        <ThemeProvider>
          <ProvinceWardSlashInput
            label="Tìm nhanh Tỉnh/TP / Phường/Xã"
            value="Hà Nội / "
            onChangeText={() => {}}
            provinces={PROVINCES_34}
            hubs={INITIAL_HUBS}
            onSelectSuggestion={onSelect}
          />
        </ThemeProvider>
      </PrivacyConsentProvider>,
    );
    const giaThuy = screen.getByText(/Hà Nội \/ Phường Gia Thụy/i);
    await fireEvent.press(giaThuy);
    expect(onSelect).toHaveBeenCalledWith(
      expect.objectContaining({
        provinceId: 'prov-hn',
        ward: 'Phường Gia Thụy',
      }),
    );
  });

  it('switches MapLibre WebView HTML cleanly between Light Google Maps and Dark Midnight apistyle', async () => {
    const lightHtml = buildHubMapHtml({ isDark: false, hubs: INITIAL_HUBS.slice(0, 4) });
    const darkHtml = buildHubMapHtml({ isDark: true, hubs: INITIAL_HUBS.slice(0, 4) });
    const corridorDark = buildCorridorMapHtml({
      isDark: true,
      originPoint: [105.8542, 21.0285],
      destPoint: [108.2022, 16.0544],
      originName: 'Hà Nội',
      destName: 'Đà Nẵng',
      polyline: [
        [105.8542, 21.0285],
        [108.2022, 16.0544],
      ],
    });

    expect(lightHtml).toContain('mt0.google.com/vt/lyrs=m&hl=vi&gl=VN');
    expect(lightHtml).not.toContain('apistyle=');
    expect(lightHtml).toContain('MAP_LOAD_ERROR');
    expect(darkHtml).toContain('apistyle=');
    expect(darkHtml).toContain('#0b1526');
    expect(corridorDark).toContain('apistyle=');
    expect(corridorDark).toContain('#0F172A');

    await render(
      <PrivacyConsentProvider>
        <ThemeProvider>
          <SvgQrBarcode code="SFD-2612-88412" />
        </ThemeProvider>
      </PrivacyConsentProvider>,
    );
    const qrSvg = screen.getByTestId('svg-qr-code');
    expect(qrSvg.props.minX).toBe(-4);
    expect(qrSvg.props.minY).toBe(-4);
    expect(qrSvg.props.vbWidth).toBeGreaterThanOrEqual(29);
  });
});
