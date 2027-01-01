import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import { OmniLogiXStoreProvider } from '../../../store/OmniLogiXContext';
import { HomePage } from '../HomePage';
import { HubNetworkPage } from '../HubNetworkPage';
import { WaybillTrackingPage } from '../WaybillTrackingPage';
import { QuoteEstimatorPage } from '../QuoteEstimatorPage';
import { NewsListPage } from '../NewsListPage';
import { extractTestCaptchaCodeFromSvg } from '../../../hooks/useCaptchaChallenge';

async function solveVisibleCaptchaAndVerify(
  phoneLast4: string,
  waybillCode?: string,
) {
  await waitFor(() => {
    const img = screen.getByAltText('Mã xác thực CAPTCHA') as HTMLImageElement;
    expect(img.getAttribute('src')).toContain('data:image/svg+xml');
  });
  const capImg = screen.getByAltText('Mã xác thực CAPTCHA') as HTMLImageElement;
  const decoded = decodeURIComponent(
    (capImg.getAttribute('src') ?? '').replace('data:image/svg+xml;utf8,', ''),
  );
  const capCode = extractTestCaptchaCodeFromSvg(decoded);
  expect(capCode).toHaveLength(5);

  if (waybillCode) {
    fireEvent.change(
      screen.getByPlaceholderText(/Nhập mã vận đơn để tra cứu/i),
      { target: { value: waybillCode } },
    );
  }
  fireEvent.change(screen.getByPlaceholderText(/Nhập 4 số cuối/i), {
    target: { value: phoneLast4 },
  });
  fireEvent.change(screen.getByPlaceholderText(/Nhập 5 ký tự/i), {
    target: { value: capCode },
  });
  fireEvent.click(screen.getByRole('button', { name: /^Tra cứu$/i }));
}

describe('Public Portal & GHN-Style Vietnam Map Pages', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('renders GHN-style Vietnam map with Hoang Sa / Truong Sa labels and working filter reset', () => {
    render(
      <OmniLogiXStoreProvider>
        <MemoryRouter initialEntries={['/mang-luoi-buu-cuc']}>
          <Routes>
            <Route path="/mang-luoi-buu-cuc" element={<HubNetworkPage />} />
          </Routes>
        </MemoryRouter>
      </OmniLogiXStoreProvider>,
    );

    expect(screen.getByText('Tra cứu bưu cục')).toBeInTheDocument();
    expect(screen.getByText('Quần đảo Hoàng Sa (Việt Nam)')).toBeInTheDocument();
    expect(screen.getByText('Quần đảo Trường Sa (Việt Nam)')).toBeInTheDocument();

    const searchInput = screen.getByPlaceholderText(/Tìm theo tên, địa chỉ bưu cục/i);
    fireEvent.change(searchInput, { target: { value: 'cầu giấy' } });
    expect(screen.getAllByText(/Bưu cục Cầu Giấy/i).length).toBeGreaterThanOrEqual(1);

    fireEvent.click(screen.getByRole('button', { name: /Xoá bộ lọc/i }));
    expect((searchInput as HTMLInputElement).value).toBe('');
  });

  it('requires 4-digit phone + CAPTCHA on /tra-cuu/:waybillCode and hides sensitive PII/COD when unauthenticated', async () => {
    render(
      <OmniLogiXStoreProvider>
        <MemoryRouter initialEntries={['/tra-cuu/SFD-2612-88412']}>
          <Routes>
            <Route path="/tra-cuu/:waybillCode" element={<WaybillTrackingPage />} />
          </Routes>
        </MemoryRouter>
      </OmniLogiXStoreProvider>,
    );

    // Unverified access MUST block order details behind the security gate
    expect(screen.getByTestId('tracking-security-gate')).toBeInTheDocument();
    expect(screen.queryByText(/098\*\*\*4321/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Thu hộ COD:/i)).not.toBeInTheDocument();

    // Wrong phoneLast4 rejects and refreshes CAPTCHA
    await solveVisibleCaptchaAndVerify('0000');
    expect(
      await screen.findByText(/4 số cuối SĐT người gửi\/nhận không khớp/i),
    ).toBeInTheDocument();
    expect(screen.getByTestId('tracking-security-gate')).toBeInTheDocument();

    // Valid phoneLast4 + CAPTCHA unlocks masked view without exposing COD/shipping fee
    await solveVisibleCaptchaAndVerify('4321');
    expect(
      await screen.findByRole('heading', { name: /Mã vận đơn:\s*SFD-2612-88412/i }),
    ).toBeInTheDocument();
    expect(screen.getByTestId('tracking-live-badge')).toHaveTextContent(/LIVE/i);
    expect(screen.getByTestId('tracking-arrival-summary')).toBeInTheDocument();
    expect(screen.getByText(/Đơn dài/i)).toBeInTheDocument();
    expect(screen.getByText(/Hàng chưa đến — Đang trên đường vận chuyển/i)).toBeInTheDocument();
    expect(screen.getByText(/098\*\*\*4321/)).toBeInTheDocument();
    expect(screen.getByText(/Cước phí: Đã ẩn để bảo mật/i)).toBeInTheDocument();
    expect(screen.getByText(/COD & Giá trị đơn: Đã ẩn bảo mật/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Cao tốc Bắc – Nam/i).length).toBeGreaterThanOrEqual(1);

    // Switching to SFD-2612-90124 re-locks until re-verified
    fireEvent.click(screen.getByRole('button', { name: 'SFD-2612-90124' }));
    expect(screen.getByTestId('tracking-security-gate')).toBeInTheDocument();

    await solveVisibleCaptchaAndVerify('4321', 'SFD-2612-90124');
    expect(
      await screen.findByText(/Đang giao hàng chặng cuối/i),
    ).toBeInTheDocument();
    expect(screen.getAllByText(/Đơn ngắn/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/Kho tổng Long Biên/i).length).toBeGreaterThanOrEqual(2);
    expect((await screen.findAllByText(/Phường Dịch Vọng Hậu/i)).length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText(/Trần Đức Thắng/)).not.toBeInTheDocument();
    expect(screen.queryByText(/29D-412\.09/)).not.toBeInTheDocument();
  });

  it('switches all 3 road pricing strategies on /uoc-tinh-cuoc and blocks MOTORBIKE for BULKY', () => {
    render(
      <OmniLogiXStoreProvider>
        <MemoryRouter initialEntries={['/uoc-tinh-cuoc']}>
          <Routes>
            <Route path="/uoc-tinh-cuoc" element={<QuoteEstimatorPage />} />
          </Routes>
        </MemoryRouter>
      </OmniLogiXStoreProvider>,
    );

    // Default cargoType is BULKY, so Xe máy must be disabled/blocked
    const motorbikeBtn = screen.getByRole('button', { name: /Xe máy/i });
    expect(motorbikeBtn).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: /DISTANCE_TIER/i }));
    expect(screen.getByText(/Số điểm dừng trả hàng thêm/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /TRUCK_CHARTER/i }));
    expect(screen.getByText(/Thuê nguyên chuyến/i)).toBeInTheDocument();
  });

  it('renders HomePage hero slider, quick hub lookup, logistics news, and Super Fast Delivery footer without forbidden items', () => {
    render(
      <OmniLogiXStoreProvider>
        <MemoryRouter initialEntries={['/']}>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/tin-tuc" element={<NewsListPage />} />
          </Routes>
        </MemoryRouter>
      </OmniLogiXStoreProvider>,
    );

    expect(
      screen.getByRole('heading', { name: /Vận tải Đường bộ Toàn quốc/i }),
    ).toBeInTheDocument();
    const heroSearch = screen.getByPlaceholderText(/Nhập mã vận đơn để tra cứu hành trình/i) as HTMLInputElement;
    expect(heroSearch.value).toBe('');
    const trackLinks = screen.getAllByRole('link', { name: 'Tra cứu vận đơn' });
    expect(trackLinks.length).toBeGreaterThanOrEqual(1);
    for (const link of trackLinks) {
      expect(link).toHaveAttribute('href', '/tra-cuu');
    }
    expect(screen.getByRole('button', { name: /Banner tiếp theo/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Tra cứu nhanh/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Tìm bưu cục/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Ước tính cước phí/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Tin tức mới/i })).toBeInTheDocument();

    // Verify footer contact details and removed items
    expect(screen.getAllByText(/0368318206/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/cskhsfdk6@gmail\.com/).length).toBeGreaterThanOrEqual(1);
    const fbLink = screen.getByRole('link', { name: /Facebook Super Fast Delivery/i });
    expect(fbLink).toHaveAttribute('href', 'https://www.facebook.com/thanhankeo.2906');
    const ytLink = screen.getByRole('link', { name: /YouTube Super Fast Delivery/i });
    expect(ytLink).toHaveAttribute('href', 'https://www.youtube.com/@thanhbithongminh');

    expect(screen.queryByText(/Tải App/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Bộ Công Thương/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/405\/15 Xô Viết Nghệ Tĩnh/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/LinkedIn/i)).not.toBeInTheDocument();
  });

  it('displays 14 curated articles each from logistics.gov.vn and vlr.vn on /tin-tuc with source filters and pagination', () => {
    render(
      <OmniLogiXStoreProvider>
        <MemoryRouter initialEntries={['/tin-tuc']}>
          <Routes>
            <Route path="/tin-tuc" element={<NewsListPage />} />
          </Routes>
        </MemoryRouter>
      </OmniLogiXStoreProvider>,
    );

    expect(screen.getByText(/32 bài viết phù hợp/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /logistics\.gov\.vn \(14\)/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /vlr\.vn \(14\)/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /vlr\.vn \(14\)/i }));
    expect(screen.getByText(/14 bài viết phù hợp/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /logistics\.gov\.vn \(14\)/i }));
    expect(screen.getByText(/14 bài viết phù hợp/i)).toBeInTheDocument();
  });
});
