import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import { OmniLogiXStoreProvider } from '../../../store/OmniLogiXContext';
import { AiChatbotWidget } from '../AiChatbotWidget';

describe('AiChatbotWidget (History Persistence, Gemini 3.8 Flash & Dynamic Key)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('persists conversation history across remounts, defaults to gemini-3.8-flash, and allows dynamic BYOK key management', async () => {
    const { unmount } = render(
      <OmniLogiXStoreProvider>
        <MemoryRouter>
          <AiChatbotWidget />
        </MemoryRouter>
      </OmniLogiXStoreProvider>,
    );

    fireEvent.click(
      screen.getByRole('button', { name: /Mở Trợ lý AI Chatbot Super Fast Delivery/i }),
    );
    expect(screen.getByText(/gemini-3\.8-flash/i)).toBeInTheDocument();

    // Send a chat prompt (offline fallback runs in vitest)
    fireEvent.click(screen.getByRole('button', { name: /Tra đơn SFD-2612-80005/i }));
    await waitFor(() => {
      expect(screen.getAllByText(/SFD-2612-80005/).length).toBeGreaterThanOrEqual(2);
    });

    // Save and clear dynamic user API key without fixed key
    fireEvent.click(screen.getByRole('button', { name: /Cài đặt API Key động/i }));
    const keyInput = screen.getByPlaceholderText(/Dán AIza\.\.\. của bạn/i);
    fireEvent.change(keyInput, { target: { value: 'AIzaDynamicUserKey12345' } });
    fireEvent.click(screen.getByRole('button', { name: /Lưu Key/i }));
    expect(screen.getByText(/Đã áp dụng API Key riêng/i)).toBeInTheDocument();
    expect(localStorage.getItem('sfd_ai_dynamic_gemini_key_v1')).toBe('AIzaDynamicUserKey12345');

    unmount();

    // Re-render (simulating browser reload) and verify history survived in localStorage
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
});
