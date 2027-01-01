export type CookieConsentStatus =
  | 'UNDECIDED'
  | 'ESSENTIAL_ONLY'
  | 'CUSTOM'
  | 'ACCEPTED_ALL';

export interface CookiePreferences {
  essential: true;
  sessionPersistence: boolean;
  experienceOptimization: boolean;
}

export interface CookieConsentRecord {
  status: CookieConsentStatus;
  preferences: CookiePreferences;
  updatedAt: string;
  policyVersion: string;
}

export const COOKIE_CONSENT_STORAGE_KEY = 'sfd_cookie_consent_v1';
export const COOKIE_POLICY_VERSION = '2026-12-31';
export const TAB_SESSION_USER_KEY = 'sfd_tab_session_user_v1';

let strictOptInInTests = false;

export function enableStrictOptInForTests(): void {
  strictOptInInTests = true;
}

export function disableStrictOptInForTests(): void {
  strictOptInInTests = false;
}

function isTestModeWithoutStrict(): boolean {
  const mode = (import.meta as unknown as { env?: { MODE?: string } }).env?.MODE;
  return mode === 'test' && !strictOptInInTests;
}

export function defaultUndecidedConsent(): CookieConsentRecord {
  return {
    status: 'UNDECIDED',
    preferences: {
      essential: true,
      sessionPersistence: false,
      experienceOptimization: false,
    },
    updatedAt: '',
    policyVersion: COOKIE_POLICY_VERSION,
  };
}

export function defaultTestAcceptedConsent(): CookieConsentRecord {
  return {
    status: 'ACCEPTED_ALL',
    preferences: {
      essential: true,
      sessionPersistence: true,
      experienceOptimization: true,
    },
    updatedAt: new Date().toISOString(),
    policyVersion: COOKIE_POLICY_VERSION,
  };
}

export function readCookieConsent(): CookieConsentRecord {
  if (typeof window === 'undefined') {
    return defaultUndecidedConsent();
  }
  try {
    const raw = window.localStorage.getItem(COOKIE_CONSENT_STORAGE_KEY);
    if (!raw) {
      return isTestModeWithoutStrict()
        ? defaultTestAcceptedConsent()
        : defaultUndecidedConsent();
    }
    const parsed = JSON.parse(raw) as Partial<CookieConsentRecord>;
    if (!parsed || !parsed.status) {
      return defaultUndecidedConsent();
    }
    return {
      status: parsed.status,
      preferences: {
        essential: true,
        sessionPersistence: Boolean(parsed.preferences?.sessionPersistence),
        experienceOptimization: Boolean(parsed.preferences?.experienceOptimization),
      },
      updatedAt: parsed.updatedAt ?? '',
      policyVersion: parsed.policyVersion ?? COOKIE_POLICY_VERSION,
    };
  } catch {
    return defaultUndecidedConsent();
  }
}

export function isSessionPersistenceAllowed(): boolean {
  const consent = readCookieConsent();
  if (consent.status === 'ACCEPTED_ALL') return true;
  if (consent.status === 'CUSTOM') return consent.preferences.sessionPersistence;
  return false;
}

export function isOptimizationCookieAllowed(): boolean {
  const consent = readCookieConsent();
  if (consent.status === 'ACCEPTED_ALL') return true;
  if (consent.status === 'CUSTOM') return consent.preferences.experienceOptimization;
  return false;
}

export function purgeDisallowedPersistentData(consent: CookieConsentRecord): void {
  if (typeof window === 'undefined') return;
  try {
    const allowSession =
      consent.status === 'ACCEPTED_ALL' ||
      (consent.status === 'CUSTOM' && consent.preferences.sessionPersistence);
    const allowOpt =
      consent.status === 'ACCEPTED_ALL' ||
      (consent.status === 'CUSTOM' && consent.preferences.experienceOptimization);

    if (!allowSession) {
      const existingToken = window.localStorage.getItem('sfd_jwt_token_v1');
      if (existingToken && !window.sessionStorage.getItem('sfd_jwt_token_v1')) {
        window.sessionStorage.setItem('sfd_jwt_token_v1', existingToken);
      }
      window.localStorage.removeItem('sfd_jwt_token_v1');

      const rawStore = window.localStorage.getItem('sfd_state_v4');
      if (rawStore) {
        try {
          const parsed = JSON.parse(rawStore) as Record<string, unknown>;
          if (parsed && parsed.currentUserId != null) {
            if (typeof parsed.currentUserId === 'string' && !window.sessionStorage.getItem(TAB_SESSION_USER_KEY)) {
              window.sessionStorage.setItem(TAB_SESSION_USER_KEY, parsed.currentUserId);
            }
            window.localStorage.setItem(
              'sfd_state_v4',
              JSON.stringify({ ...parsed, currentUserId: null }),
            );
          }
        } catch {
          // ignore malformed snapshot
        }
      }
    }

    if (!allowOpt) {
      window.localStorage.removeItem('sfd_theme');
      window.localStorage.removeItem('sfd_ai_guest_session_v1');
      const keysToRemove: string[] = [];
      for (let i = 0; i < window.localStorage.length; i++) {
        const k = window.localStorage.key(i);
        if (k && k.startsWith('sfd_ai_chat_history_v1_')) {
          keysToRemove.push(k);
        }
      }
      for (const k of keysToRemove) {
        window.localStorage.removeItem(k);
      }
    }
  } catch {
    // ignore storage errors
  }
}

export function writeCookieConsent(record: CookieConsentRecord): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(COOKIE_CONSENT_STORAGE_KEY, JSON.stringify(record));
    purgeDisallowedPersistentData(record);
    window.dispatchEvent(new CustomEvent('sfd-cookie-consent-change', { detail: record }));
  } catch {
    // ignore storage errors
  }
}
