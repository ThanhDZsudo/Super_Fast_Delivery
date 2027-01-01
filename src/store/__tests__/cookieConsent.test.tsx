import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  COOKIE_CONSENT_STORAGE_KEY,
  disableStrictOptInForTests,
  enableStrictOptInForTests,
  isOptimizationCookieAllowed,
  isSessionPersistenceAllowed,
  readCookieConsent,
} from '../../utils/cookieConsentStorage';
import { CookieConsentProvider } from '../CookieConsentContext';
import { CookieConsentBanner } from '../../components/shared/CookieConsentBanner';
import { CookiePolicyPage } from '../../pages/public/CookiePolicyPage';
import { getAuthToken, setAuthToken } from '../../services/apiClient';
import { OmniLogiXStoreProvider, useOmniLogiXStore } from '../OmniLogiXContext';
import { ThemeProvider, THEME_STORAGE_KEY } from '../ThemeContext';

function SessionProbe() {
  const { currentUser, loginWithCredentials } = useOmniLogiXStore();
  return (
    <div>
      <span data-testid="probe-user">{currentUser ? currentUser.email : 'GUEST'}</span>
      <button
        type="button"
        onClick={() => loginWithCredentials('shop.minhanh@superfast.vn', 'SfdCustomer@2026!')}
      >
        LoginSample
      </button>
    </div>
  );
}

describe('Vietnam Cookie Compliance (PDPL 91/2025) & Session Persistence (Spec 29)', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    enableStrictOptInForTests();
  });

  afterEach(() => {
    disableStrictOptInForTests();
  });

  it('starts UNDECIDED with non-essential persistence disabled (zero implied consent)', () => {
    const consent = readCookieConsent();
    expect(consent.status).toBe('UNDECIDED');
    expect(consent.preferences.essential).toBe(true);
    expect(consent.preferences.sessionPersistence).toBe(false);
    expect(consent.preferences.experienceOptimization).toBe(false);
    expect(isSessionPersistenceAllowed()).toBe(false);
    expect(isOptimizationCookieAllowed()).toBe(false);
  });

  it('allows normal tab login when user declines cookies, but clears session when browser/tab closes', () => {
    render(
      <CookieConsentProvider>
        <ThemeProvider>
          <OmniLogiXStoreProvider>
            <MemoryRouter>
              <SessionProbe />
              <CookieConsentBanner />
            </MemoryRouter>
          </OmniLogiXStoreProvider>
        </ThemeProvider>
      </CookieConsentProvider>,
    );

    // Decline optional cookies ("Chỉ dùng cookie thiết yếu")
    fireEvent.click(screen.getByRole('button', { name: /Chỉ dùng Cookie thiết yếu/i }));

    expect(isSessionPersistenceAllowed()).toBe(false);
    expect(localStorage.getItem(COOKIE_CONSENT_STORAGE_KEY)).toContain('ESSENTIAL_ONLY');

    // User can still log in and operate normally within current tab
    fireEvent.click(screen.getByRole('button', { name: 'LoginSample' }));
    setAuthToken('jwt-temp-session', true);

    expect(screen.getByTestId('probe-user')).toHaveTextContent('shop.minhanh@superfast.vn');
    expect(getAuthToken()).toBe('jwt-temp-session');
    // MUST NOT persist token or active user into localStorage
    expect(localStorage.getItem('sfd_jwt_token_v1')).toBeNull();
    const persistedStore = JSON.parse(localStorage.getItem('sfd_state_v4') || '{}');
    expect(persistedStore.currentUserId ?? null).toBeNull();

    // Simulate closing tab/browser -> sessionStorage wiped while localStorage remains
    sessionStorage.clear();
    expect(getAuthToken()).toBeNull();

    // Reopening site requires re-login (falls back to GUEST)
    render(
      <CookieConsentProvider>
        <ThemeProvider>
          <OmniLogiXStoreProvider>
            <MemoryRouter>
              <SessionProbe />
            </MemoryRouter>
          </OmniLogiXStoreProvider>
        </ThemeProvider>
      </CookieConsentProvider>,
    );
    const probes = screen.getAllByTestId('probe-user');
    expect(probes[probes.length - 1]).toHaveTextContent('GUEST');
  });

  it('persists JWT & optimization storage when user accepts all cookies, and purges them upon withdrawal on CookiePolicyPage', () => {
    render(
      <CookieConsentProvider>
        <ThemeProvider>
          <OmniLogiXStoreProvider>
            <MemoryRouter>
              <CookieConsentBanner />
              <CookiePolicyPage />
            </MemoryRouter>
          </OmniLogiXStoreProvider>
        </ThemeProvider>
      </CookieConsentProvider>,
    );

    // Clicking "Tùy chỉnh" renders unchecked non-essential boxes when UNDECIDED
    fireEvent.click(screen.getAllByRole('button', { name: /Tùy chỉnh/i })[0]);
    const modalCheckboxes = screen.getAllByRole('checkbox');
    expect(modalCheckboxes[0]).toBeChecked(); // Essential always on
    expect(modalCheckboxes[0]).toBeDisabled();
    expect(modalCheckboxes[1]).not.toBeChecked(); // Session persistence NOT pre-checked
    expect(modalCheckboxes[2]).not.toBeChecked(); // Optimization NOT pre-checked
    fireEvent.click(screen.getByRole('button', { name: /Đóng/i }));

    fireEvent.click(screen.getAllByRole('button', { name: /Chấp nhận tất cả/i })[0]);
    expect(isSessionPersistenceAllowed()).toBe(true);
    expect(isOptimizationCookieAllowed()).toBe(true);

    setAuthToken('jwt-persisted-123', true);
    localStorage.setItem(THEME_STORAGE_KEY, 'dark');
    expect(localStorage.getItem('sfd_jwt_token_v1')).toBe('jwt-persisted-123');

    // User withdraws consent to Essential-only from /chinh-sach-cookie
    fireEvent.click(screen.getByRole('button', { name: /Rút lại đồng ý & chỉ dùng thiết yếu/i }));
    expect(isSessionPersistenceAllowed()).toBe(false);
    expect(isOptimizationCookieAllowed()).toBe(false);
    expect(localStorage.getItem('sfd_jwt_token_v1')).toBeNull();
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBeNull();
  });
});
