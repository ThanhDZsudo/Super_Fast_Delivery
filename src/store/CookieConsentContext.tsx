import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  COOKIE_POLICY_VERSION,
  readCookieConsent,
  writeCookieConsent,
  type CookieConsentRecord,
  type CookiePreferences,
} from '../utils/cookieConsentStorage';

interface CookieConsentContextValue {
  consent: CookieConsentRecord;
  sessionPersistenceAllowed: boolean;
  optimizationAllowed: boolean;
  preferencesModalOpen: boolean;
  openPreferencesModal: () => void;
  closePreferencesModal: () => void;
  acceptAll: () => void;
  declineToEssentialOnly: () => void;
  saveCustomPreferences: (prefs: {
    sessionPersistence: boolean;
    experienceOptimization: boolean;
  }) => void;
}

const CookieConsentContext = createContext<CookieConsentContextValue>({
  consent: readCookieConsent(),
  sessionPersistenceAllowed: false,
  optimizationAllowed: false,
  preferencesModalOpen: false,
  openPreferencesModal: () => {},
  closePreferencesModal: () => {},
  acceptAll: () => {},
  declineToEssentialOnly: () => {},
  saveCustomPreferences: () => {},
});

export function CookieConsentProvider({ children }: { children: ReactNode }) {
  const [consent, setConsent] = useState<CookieConsentRecord>(() => readCookieConsent());
  const [preferencesModalOpen, setPreferencesModalOpen] = useState(false);

  useEffect(() => {
    const sync = () => setConsent(readCookieConsent());
    window.addEventListener('sfd-cookie-consent-change', sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener('sfd-cookie-consent-change', sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const persist = useCallback((next: CookieConsentRecord) => {
    writeCookieConsent(next);
    setConsent(next);
    setPreferencesModalOpen(false);
  }, []);

  const acceptAll = useCallback(() => {
    persist({
      status: 'ACCEPTED_ALL',
      preferences: {
        essential: true,
        sessionPersistence: true,
        experienceOptimization: true,
      },
      updatedAt: new Date().toISOString(),
      policyVersion: COOKIE_POLICY_VERSION,
    });
  }, [persist]);

  const declineToEssentialOnly = useCallback(() => {
    persist({
      status: 'ESSENTIAL_ONLY',
      preferences: {
        essential: true,
        sessionPersistence: false,
        experienceOptimization: false,
      },
      updatedAt: new Date().toISOString(),
      policyVersion: COOKIE_POLICY_VERSION,
    });
  }, [persist]);

  const saveCustomPreferences = useCallback(
    (prefs: { sessionPersistence: boolean; experienceOptimization: boolean }) => {
      const normalized: CookiePreferences = {
        essential: true,
        sessionPersistence: prefs.sessionPersistence,
        experienceOptimization: prefs.experienceOptimization,
      };
      const allOn = normalized.sessionPersistence && normalized.experienceOptimization;
      const allOff = !normalized.sessionPersistence && !normalized.experienceOptimization;
      persist({
        status: allOn ? 'ACCEPTED_ALL' : allOff ? 'ESSENTIAL_ONLY' : 'CUSTOM',
        preferences: normalized,
        updatedAt: new Date().toISOString(),
        policyVersion: COOKIE_POLICY_VERSION,
      });
    },
    [persist],
  );

  const sessionPersistenceAllowed =
    consent.status === 'ACCEPTED_ALL' ||
    (consent.status === 'CUSTOM' && consent.preferences.sessionPersistence);

  const optimizationAllowed =
    consent.status === 'ACCEPTED_ALL' ||
    (consent.status === 'CUSTOM' && consent.preferences.experienceOptimization);

  const value = useMemo<CookieConsentContextValue>(
    () => ({
      consent,
      sessionPersistenceAllowed,
      optimizationAllowed,
      preferencesModalOpen,
      openPreferencesModal: () => setPreferencesModalOpen(true),
      closePreferencesModal: () => setPreferencesModalOpen(false),
      acceptAll,
      declineToEssentialOnly,
      saveCustomPreferences,
    }),
    [
      consent,
      sessionPersistenceAllowed,
      optimizationAllowed,
      preferencesModalOpen,
      acceptAll,
      declineToEssentialOnly,
      saveCustomPreferences,
    ],
  );

  return (
    <CookieConsentContext.Provider value={value}>
      {children}
    </CookieConsentContext.Provider>
  );
}

export function useCookieConsent(): CookieConsentContextValue {
  return useContext(CookieConsentContext);
}
