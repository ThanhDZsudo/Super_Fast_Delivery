import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  clearPersistedOptimizationData,
  getDefaultConsent,
  isOptimizationAllowed as checkOpt,
  isSessionPersistenceAllowed as checkSession,
  loadConsentState,
  saveConsentState,
  type PrivacyConsentState,
  type PrivacyPreferences,
} from '../services/privacyConsent';

interface PrivacyConsentContextValue {
  consent: PrivacyConsentState;
  loaded: boolean;
  preferencesModalOpen: boolean;
  openPreferencesModal: () => void;
  closePreferencesModal: () => void;
  acceptAll: () => Promise<void>;
  declineToEssentialOnly: () => Promise<void>;
  saveCustomPreferences: (prefs: { sessionPersistence: boolean; experienceOptimization: boolean }) => Promise<void>;
  isSessionPersistenceAllowed: boolean;
  isOptimizationAllowed: boolean;
}

const PrivacyConsentContext = createContext<PrivacyConsentContextValue | null>(null);

export function PrivacyConsentProvider({ children }: { children: React.ReactNode }) {
  const [consent, setConsent] = useState<PrivacyConsentState>(() => getDefaultConsent());
  const [loaded, setLoaded] = useState(false);
  const [preferencesModalOpen, setPreferencesModalOpen] = useState(false);

  useEffect(() => {
    let active = true;
    loadConsentState().then((s) => {
      if (active) {
        setConsent(s);
        setLoaded(true);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const acceptAll = useCallback(async () => {
    const next = await saveConsentState({
      status: 'ACCEPTED_ALL',
      preferences: { essential: true, sessionPersistence: true, experienceOptimization: true },
    });
    setConsent(next);
    setPreferencesModalOpen(false);
  }, []);

  const declineToEssentialOnly = useCallback(async () => {
    const next = await saveConsentState({
      status: 'ESSENTIAL_ONLY',
      preferences: { essential: true, sessionPersistence: false, experienceOptimization: false },
    });
    await clearPersistedOptimizationData(next);
    setConsent(next);
    setPreferencesModalOpen(false);
  }, []);

  const saveCustomPreferences = useCallback(
    async (prefs: { sessionPersistence: boolean; experienceOptimization: boolean }) => {
      const all = prefs.sessionPersistence && prefs.experienceOptimization;
      const none = !prefs.sessionPersistence && !prefs.experienceOptimization;
      const nextPrefs: PrivacyPreferences = {
        essential: true,
        sessionPersistence: prefs.sessionPersistence,
        experienceOptimization: prefs.experienceOptimization,
      };
      const next = await saveConsentState({
        status: all ? 'ACCEPTED_ALL' : none ? 'ESSENTIAL_ONLY' : 'CUSTOM',
        preferences: nextPrefs,
      });
      await clearPersistedOptimizationData(next);
      setConsent(next);
      setPreferencesModalOpen(false);
    },
    [],
  );

  return (
    <PrivacyConsentContext.Provider
      value={{
        consent,
        loaded,
        preferencesModalOpen,
        openPreferencesModal: () => setPreferencesModalOpen(true),
        closePreferencesModal: () => setPreferencesModalOpen(false),
        acceptAll,
        declineToEssentialOnly,
        saveCustomPreferences,
        isSessionPersistenceAllowed: checkSession(consent),
        isOptimizationAllowed: checkOpt(consent),
      }}
    >
      {children}
    </PrivacyConsentContext.Provider>
  );
}

export function usePrivacyConsent(): PrivacyConsentContextValue {
  const ctx = useContext(PrivacyConsentContext);
  if (!ctx) {
    throw new Error('usePrivacyConsent must be used inside PrivacyConsentProvider');
  }
  return ctx;
}
