import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { OmniLogiXStoreProvider } from '../../../store/OmniLogiXContext';
import { ThemeProvider } from '../../../store/ThemeContext';
import { FormLabel, RequiredMark } from '../FormLabel';
import { LoginPage } from '../../../pages/auth/LoginPage';
import { RegisterPage } from '../../../pages/auth/RegisterPage';
import { CreateOrderPage } from '../../../pages/portal/CreateOrderPage';

describe('Mandatory Field Red Asterisk Standardization (Spec 28)', () => {
  it('renders a red asterisk on required FormLabel while preserving accessible label association', () => {
    render(
      <div>
        <FormLabel htmlFor="addr-detail" required>
          Địa chỉ chi tiết (Google Places)
        </FormLabel>
        <input id="addr-detail" type="text" />
        <FormLabel htmlFor="opt-note">Ghi chú tùy chọn</FormLabel>
        <input id="opt-note" type="text" />
        <RequiredMark />
      </div>,
    );

    expect(screen.getByLabelText(/^Địa chỉ chi tiết \(Google Places\)$/i)).toBeInTheDocument();
    const reqLabel = screen.getByText(/Địa chỉ chi tiết \(Google Places\)/i).closest('label');
    expect(reqLabel).not.toBeNull();
    const asterisk = reqLabel?.querySelector('[data-required-mark="true"]');
    expect(asterisk).not.toBeNull();
    expect(asterisk?.className).toContain("before:content-['*']");
    expect(asterisk?.className).toContain('text-[#DC2626]');

    const optLabel = screen.getByText(/Ghi chú tùy chọn/i).closest('label');
    expect(optLabel?.querySelector('[data-required-mark="true"]')).toBeNull();
  });

  it('shows red required asterisks on LoginPage, RegisterPage, and CreateOrderPage while leaving COD optional', () => {
    const { unmount } = render(
      <ThemeProvider>
        <OmniLogiXStoreProvider>
          <MemoryRouter>
            <LoginPage />
          </MemoryRouter>
        </OmniLogiXStoreProvider>
      </ThemeProvider>,
    );

    const loginEmailLbl = screen
      .getByText(/^Email hoặc Số điện thoại$/i, { selector: 'label' })
      .closest('label');
    const loginStar = loginEmailLbl?.querySelector('[data-required-mark="true"]');
    expect(loginStar).not.toBeNull();
    expect(loginStar?.className).toContain('text-[#DC2626]');
    unmount();

    const reg = render(
      <ThemeProvider>
        <OmniLogiXStoreProvider>
          <MemoryRouter>
            <RegisterPage />
          </MemoryRouter>
        </OmniLogiXStoreProvider>
      </ThemeProvider>,
    );
    const fullNameLbl = screen
      .getByText(/^Họ và tên$/i, { selector: 'label' })
      .closest('label');
    const regStar = fullNameLbl?.querySelector('[data-required-mark="true"]');
    expect(regStar).not.toBeNull();
    expect(regStar?.className).toContain('text-[#DC2626]');
    reg.unmount();

    render(
      <ThemeProvider>
        <OmniLogiXStoreProvider>
          <MemoryRouter>
            <CreateOrderPage />
          </MemoryRouter>
        </OmniLogiXStoreProvider>
      </ThemeProvider>,
    );
    const detailLabels = screen.getAllByText(/Địa chỉ chi tiết \(Google Places\)/i);
    expect(detailLabels.length).toBeGreaterThanOrEqual(2);
    for (const node of detailLabels) {
      const container = node.closest('label') ?? node.parentElement;
      const star = container?.querySelector('[data-required-mark="true"]');
      expect(star).not.toBeNull();
      expect(star?.className).toContain('text-[#DC2626]');
    }

    const codLbl = screen.getByText(/Tiền thu hộ COD/i).closest('label');
    expect(codLbl?.querySelector('[data-required-mark="true"]')).toBeNull();
  });
});
