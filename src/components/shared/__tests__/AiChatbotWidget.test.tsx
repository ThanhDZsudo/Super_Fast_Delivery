import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as OmniCtx from '../../../store/OmniLogiXContext';
import { OmniLogiXStoreProvider } from '../../../store/OmniLogiXContext';
import { AiChatbotWidget } from '../AiChatbotWidget';

describe('AiChatbotWidget (Admin-Only API Key, Image-Only Launcher & History)', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('renders image-only mascot launcher (no text), persists history, and hides API key controls from guests', async () => {
    const { unmount } = render(
      <OmniLogiXStoreProvider>
        <MemoryRouter>
          <AiChatbotWidget />
        </MemoryRouter>
      </OmniLogiXStoreProvider>,
    );

    const launcher = screen.getByRole('button', {
      name: /Mở Trợ lý AI Chatbot Super Fast Delivery/i,
    });
    expect(screen.queryByText(/Trợ lý AI Super Fast/i)).toBeNull();
    const img = launcher.querySelector('img');
    expect(img).not.toBeNull();
    expect(img?.getAttribute('src')).toBe('/images/ai-chatbot-avatar.jpg');

    fireEvent.click(launcher);
    expect(screen.getByText(/Tư vấn Logistics thông minh/i)).toBeInTheDocument();
    // Model name MUST NOT leak on public chatbot UI
    expect(screen.queryByText(/gemini-3\.8-flash|fast 3\.8|NLP nội bộ/i)).toBeNull();

    // Non-admin guests CANNOT see or modify Chatbot API keys
    expect(
      screen.queryByRole('button', { name: /Cài đặt API Key Chatbot/i }),
    ).toBeNull();

    // Vague "tạo đơn nhanh" asks user for details rather than hallucinating fake Đà Nẵng order
    const inputBox = screen.getByPlaceholderText(/Hỏi mã đơn, cước/i);
    expect(inputBox.tagName).toBe('TEXTAREA');
    fireEvent.change(inputBox, { target: { value: 'tạo đơn nhanh t tao' } });
    fireEvent.keyDown(inputBox, { key: 'Enter', shiftKey: false });
    await waitFor(() => {
      expect(
        screen.getByText(/Bạn vui lòng nhắn rõ Tỉnh đi → Tỉnh đến/i),
      ).toBeInTheDocument();
    });
    expect(screen.queryByRole('button', { name: /Điền vào form Tạo đơn ngay/i })).toBeNull();

    // Route query "tuyến hà nội đến hồ chí minh" resolves Hà Nội -> TP. Hồ Chí Minh accurately
    fireEvent.change(inputBox, { target: { value: 'tuyến hà nội đến hồ chí minh' } });
    fireEvent.submit(inputBox.closest('form')!);
    await waitFor(() => {
      expect(screen.getByText(/Hà Nội → TP\. Hồ Chí Minh/i)).toBeInTheDocument();
    });

    // Bare "t muốn tạo đon ư" immediately after a route still asks for details cleanly without fake 2kg order
    fireEvent.change(inputBox, { target: { value: 't muốn tạo đon ư' } });
    fireEvent.submit(inputBox.closest('form')!);
    await waitFor(() => {
      expect(screen.getAllByText(/Bạn vui lòng nhắn rõ Tỉnh đi → Tỉnh đến/i).length).toBeGreaterThanOrEqual(2);
    });
    expect(screen.queryByRole('button', { name: /Điền vào form Tạo đơn ngay/i })).toBeNull();

    // Multi-line Phan Thiến/Phan Thiết 200kg order extracts Binh Thuan (not HCM) and renders prefill button
    fireEvent.change(inputBox, {
      target: {
        value:
          'đơn từ Hà Nội đến Phan Thiến\nkhách nhạn có số điện thoại 0827523505\nđịa chỉ nhận là trung tâm bưu cục của Phan Thiết\nHàng hóa 200kg\ngia hàng chuẩn\ncọc trước 2 triệu',
      },
    });
    fireEvent.submit(inputBox.closest('form')!);
    await waitFor(() => {
      expect(screen.getByText(/Hà Nội → Bình Thuận/i)).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: /Điền vào form Tạo đơn ngay/i })).toBeInTheDocument();

    // Clear conversation history cleanly
    fireEvent.click(screen.getByRole('button', { name: /Xóa lịch sử trò chuyện/i }));
    expect(screen.queryByText(/Hà Nội → TP\. Hồ Chí Minh/i)).not.toBeInTheDocument();

    // Send a track prompt & test persistence across remount
    fireEvent.click(screen.getByRole('button', { name: /Tra đơn SFD-2612-80005/i }));
    await waitFor(() => {
      expect(screen.getAllByText(/SFD-2612-80005/).length).toBeGreaterThanOrEqual(2);
    });

    unmount();

    // Re-render and verify history survived in localStorage
    render(
      <OmniLogiXStoreProvider>
        <MemoryRouter>
          <AiChatbotWidget />
        </MemoryRouter>
      </OmniLogiXStoreProvider>,
    );
    fireEvent.click(
      screen.getByRole('button', { name: /Mở Trợ lý AI Chatbot Super Fast Delivery/i }),
    );
    expect(screen.getAllByText(/SFD-2612-80005/).length).toBeGreaterThanOrEqual(2);
  });

  it('allows ONLY Super Admin to open, save, and clear the Gemini API Key in Chatbot', () => {
    const spy = vi.spyOn(OmniCtx, 'useOmniLogiXStore').mockReturnValue({
      state: {
        provinces: [],
        hubs: [],
        heroBanners: [],
        newsArticles: [],
        users: [],
        customerProfiles: [],
        driverProfiles: [],
        savedAddresses: [],
        orders: [],
        shipmentLegs: [],
        statusHistories: [],
        manifests: [],
        pricingRules: [],
        surchargeConfigs: [],
        codSettlements: [],
        invoices: [],
        auditLogs: [],
        failedCallLogs: [],
        notifications: [],
        currentUserId: 'admin-super',
        activeOpsHubId: '',
      },
      currentUser: {
        id: 'admin-super',
        email: 'admin@superfast.vn',
        phone: '0900000001',
        fullName: 'Super Admin',
        passwordHash: '',
        role: 'ADMIN',
        accountStatus: 'ACTIVE',
        isSuperAdmin: true,
        permissions: [],
        mustChangePassword: false,
        createdAt: '',
      },
    } as unknown as ReturnType<typeof OmniCtx.useOmniLogiXStore>);

    render(
      <MemoryRouter>
        <AiChatbotWidget />
      </MemoryRouter>,
    );

    fireEvent.click(
      screen.getByRole('button', { name: /Mở Trợ lý AI Chatbot Super Fast Delivery/i }),
    );
    fireEvent.click(
      screen.getByRole('button', { name: /Cài đặt API Key Chatbot/i }),
    );

    const keyInput = screen.getByPlaceholderText(/Dán AIza\.\.\. của hệ thống/i);
    fireEvent.change(keyInput, { target: { value: 'AIzaAdminOnlyKey12345' } });
    fireEvent.click(screen.getByRole('button', { name: /Lưu Key/i }));
    expect(screen.getByText(/Admin đã cập nhật Gemini API Key/i)).toBeInTheDocument();
    expect(localStorage.getItem('sfd_ai_dynamic_gemini_key_v1')).toBe('AIzaAdminOnlyKey12345');

    fireEvent.click(screen.getByRole('button', { name: /Xóa key Chatbot/i }));
    expect(localStorage.getItem('sfd_ai_dynamic_gemini_key_v1')).toBeNull();
    spy.mockRestore();
  });
});
