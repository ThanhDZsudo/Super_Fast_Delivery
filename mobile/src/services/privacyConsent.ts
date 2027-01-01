import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';

export type PrivacyConsentStatus = 'UNDECIDED' | 'ESSENTIAL_ONLY' | 'CUSTOM' | 'ACCEPTED_ALL';

export interface PrivacyPreferences {
  essential: true;
  sessionPersistence: boolean;
  experienceOptimization: boolean;
}

export interface PrivacyConsentState {
  status: PrivacyConsentStatus;
  preferences: PrivacyPreferences;
  updatedAt: string | null;
  policyVersion: string;
}

export const CONSENT_STORAGE_KEY = 'sfd_mobile_consent_v1';
export const JWT_SECURESTORE_KEY = 'sfd_jwt_token_v1';
export const THEME_ASYNC_KEY = 'sfd_theme';
export const AI_CHAT_ASYNC_PREFIX = 'sfd_ai_chat_history_v1_';
export const BOOTSTRAP_CACHE_KEY = 'sfd_bootstrap_cache_v1';

export function getDefaultConsent(): PrivacyConsentState {
  return {
    status: 'UNDECIDED',
    preferences: {
      essential: true,
      sessionPersistence: false,
      experienceOptimization: false,
    },
    updatedAt: null,
    policyVersion: '2027-01-01',
  };
}

export function isSessionPersistenceAllowed(state: PrivacyConsentState): boolean {
  return state.status !== 'UNDECIDED' && state.preferences.sessionPersistence;
}

export function isOptimizationAllowed(state: PrivacyConsentState): boolean {
  return state.status !== 'UNDECIDED' && state.preferences.experienceOptimization;
}

export async function loadConsentState(): Promise<PrivacyConsentState> {
  try {
    const raw = await SecureStore.getItemAsync(CONSENT_STORAGE_KEY);
    if (!raw) return getDefaultConsent();
    const parsed = JSON.parse(raw) as Partial<PrivacyConsentState>;
    if (
      parsed.status === 'ESSENTIAL_ONLY' ||
      parsed.status === 'ACCEPTED_ALL' ||
      parsed.status === 'CUSTOM'
    ) {
      return {
        status: parsed.status,
        preferences: {
          essential: true,
          sessionPersistence: Boolean(parsed.preferences?.sessionPersistence),
          experienceOptimization: Boolean(parsed.preferences?.experienceOptimization),
        },
        updatedAt: parsed.updatedAt ?? null,
        policyVersion: parsed.policyVersion ?? '2027-01-01',
      };
    }
    return getDefaultConsent();
  } catch {
    return getDefaultConsent();
  }
}

export async function saveConsentState(input: {
  status: Exclude<PrivacyConsentStatus, 'UNDECIDED'>;
  preferences: PrivacyPreferences;
}): Promise<PrivacyConsentState> {
  const next: PrivacyConsentState = {
    status: input.status,
    preferences: {
      essential: true,
      sessionPersistence: input.preferences.sessionPersistence,
      experienceOptimization: input.preferences.experienceOptimization,
    },
    updatedAt: new Date().toISOString(),
    policyVersion: '2027-01-01',
  };
  try {
    await SecureStore.setItemAsync(CONSENT_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  await clearPersistedOptimizationData(next);
  return next;
}

export async function clearPersistedOptimizationData(state: PrivacyConsentState): Promise<void> {
  try {
    if (!isSessionPersistenceAllowed(state)) {
      await SecureStore.deleteItemAsync(JWT_SECURESTORE_KEY);
    }
    if (!isOptimizationAllowed(state)) {
      await AsyncStorage.removeItem(THEME_ASYNC_KEY);
      await AsyncStorage.removeItem(BOOTSTRAP_CACHE_KEY);
      const allKeys = await AsyncStorage.getAllKeys();
      const aiKeys = allKeys.filter((k) => k.startsWith(AI_CHAT_ASYNC_PREFIX));
      if (aiKeys.length > 0) {
        await AsyncStorage.multiRemove(aiKeys);
      }
    }
  } catch {
    // ignore cleanup errors
  }
}
