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
    expect(screen.getByText(/gemini-3\.8-flash/i)).toBeInTheDocument();

    // Non-admin guests CANNOT see or modify Chatbot API keys
    expect(
      screen.queryByRole('button', { name: /Cài đặt API Key Chatbot/i }),
    ).toBeNull();

    // Send a chat prompt (offline fallback runs in vitest)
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

    // Clear conversation history cleanly
    fireEvent.click(screen.getByRole('button', { name: /Xóa lịch sử trò chuyện/i }));
    expect(screen.queryByText(/SMART_NLP_OFFLINE/)).not.toBeInTheDocument();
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
