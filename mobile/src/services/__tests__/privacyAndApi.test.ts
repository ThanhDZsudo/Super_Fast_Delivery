import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { resolveApiBaseUrl, TAILSCALE_FUNNEL_URL } from '../apiBaseUrlResolver';
import { resolvePostAuthRoute } from '../../utils/roleRoute';
import {
  clearPersistedOptimizationData,
  getDefaultConsent,
  isOptimizationAllowed,
  isSessionPersistenceAllowed,
  loadConsentState,
  saveConsentState,
} from '../privacyConsent';
import { ApiRequestError, apiRequest, getAuthToken, setAuthToken, setOnUnauthorizedHandler } from '../apiClient';

jest.mock('expo-secure-store', () => {
  const store: Record<string, string> = {};
  return {
    getItemAsync: jest.fn(async (k: string) => store[k] ?? null),
    setItemAsync: jest.fn(async (k: string, v: string) => {
      store[k] = v;
    }),
    deleteItemAsync: jest.fn(async (k: string) => {
      delete store[k];
    }),
    __resetMock: () => {
      Object.keys(store).forEach((k) => delete store[k]);
    },
  };
});

jest.mock('@react-native-async-storage/async-storage', () => {
  const store: Record<string, string> = {};
  return {
    getItem: jest.fn(async (k: string) => store[k] ?? null),
    setItem: jest.fn(async (k: string, v: string) => {
      store[k] = v;
    }),
    removeItem: jest.fn(async (k: string) => {
      delete store[k];
    }),
    getAllKeys: jest.fn(async () => Object.keys(store)),
    multiRemove: jest.fn(async (keys: string[]) => {
      keys.forEach((k) => delete store[k]);
    }),
    __resetMock: () => {
      Object.keys(store).forEach((k) => delete store[k]);
    },
  };
});

describe('Mobile URL Resolver, Opt-in Privacy Storage & API Client (Task 4)', () => {
  beforeEach(async () => {
    (SecureStore as unknown as { __resetMock: () => void }).__resetMock();
    (AsyncStorage as unknown as { __resetMock: () => void }).__resetMock();
    jest.clearAllMocks();
    await setAuthToken(null, getDefaultConsent());
  });

  it('resolves Backend URL priority cleanly: Custom > LAN Expo host > Emulator 10.0.2.2 > Tailscale', () => {
    expect(resolveApiBaseUrl({ customUrl: 'https://custom.api.vn:8443/' })).toEqual({
      url: 'https://custom.api.vn:8443',
      mode: 'CUSTOM',
    });

    expect(resolveApiBaseUrl({ hostUri: '192.168.10.108:8081', platformOs: 'ios', isDevice: true })).toEqual({
      url: 'http://192.168.10.108:8080',
      mode: 'LAN',
    });

    expect(resolveApiBaseUrl({ platformOs: 'android', isDevice: false })).toEqual({
      url: 'http://10.0.2.2:8080',
      mode: 'EMULATOR',
    });

    // Android Emulator in --lan mode must still prioritize 10.0.2.2 over host LAN IP
    expect(resolveApiBaseUrl({ hostUri: '192.168.10.108:8081', platformOs: 'android', isDevice: false })).toEqual({
      url: 'http://10.0.2.2:8080',
      mode: 'EMULATOR',
    });

    expect(
      resolvePostAuthRoute({
        id: 'u-sa',
        email: 'sa@superfast.vn',
        phone: '0900000000',
        fullName: 'Super Admin',
        role: 'SUPER_ADMIN' as never,
        accountStatus: 'ACTIVE',
        isSuperAdmin: true,
        permissions: [],
        mustChangePassword: false,
      }),
    ).toBe('/admin-web-only');

    expect(resolveApiBaseUrl({ platformOs: 'ios', isDevice: true })).toEqual({
      url: TAILSCALE_FUNNEL_URL,
      mode: 'TAILSCALE',
    });
  });

  it('keeps JWT strictly in RAM under UNDECIDED/ESSENTIAL_ONLY and purges persisted auth & optimizations on withdrawal', async () => {
    const undecided = await loadConsentState();
    expect(undecided.status).toBe('UNDECIDED');
    expect(isSessionPersistenceAllowed(undecided)).toBe(false);
    expect(isOptimizationAllowed(undecided)).toBe(false);

    await setAuthToken('jwt-temp-ram', undecided);
    expect(getAuthToken()).toBe('jwt-temp-ram');
    expect(SecureStore.setItemAsync).not.toHaveBeenCalledWith('sfd_jwt_token_v1', expect.any(String));

    const accepted = await saveConsentState({
      status: 'ACCEPTED_ALL',
      preferences: { essential: true, sessionPersistence: true, experienceOptimization: true },
    });
    expect(isSessionPersistenceAllowed(accepted)).toBe(true);
    await AsyncStorage.setItem('sfd_theme', 'dark');
    await AsyncStorage.setItem('sfd_ai_chat_history_v1_user-cust-01', '[]');
    await setAuthToken('jwt-persisted-123', accepted);
    expect(SecureStore.setItemAsync).toHaveBeenCalledWith('sfd_jwt_token_v1', 'jwt-persisted-123');

    const withdrawn = await saveConsentState({
      status: 'ESSENTIAL_ONLY',
      preferences: { essential: true, sessionPersistence: false, experienceOptimization: false },
    });
    await clearPersistedOptimizationData(withdrawn);
    expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith('sfd_jwt_token_v1');
    expect(await AsyncStorage.getItem('sfd_theme')).toBeNull();
    expect(await AsyncStorage.getItem('sfd_ai_chat_history_v1_user-cust-01')).toBeNull();
  });

  it('parses HTTP 400 fieldErrors cleanly and invokes onUnauthorized on 401', async () => {
    const onUnauth = jest.fn();
    setOnUnauthorizedHandler(onUnauth);
    const originalFetch = global.fetch;

    global.fetch = jest.fn().mockResolvedValueOnce({
      ok: false,
      status: 400,
      json: async () => ({
        message: 'Dữ liệu không hợp lệ',
        fieldErrors: { phone: 'SĐT sai định dạng' },
      }),
    }) as unknown as typeof fetch;

    await expect(apiRequest('http://127.0.0.1:8080', '/api/orders', { method: 'POST' })).rejects.toMatchObject({
      status: 400,
      message: 'Dữ liệu không hợp lệ',
      fieldErrors: { phone: 'SĐT sai định dạng' },
    });

    global.fetch = jest.fn().mockResolvedValueOnce({
      ok: false,
      status: 401,
      json: async () => ({ message: 'Token hết hạn' }),
    }) as unknown as typeof fetch;

    await expect(apiRequest('http://127.0.0.1:8080', '/api/auth/me')).rejects.toBeInstanceOf(ApiRequestError);
    expect(onUnauth).toHaveBeenCalledTimes(1);

    global.fetch = originalFetch;
  });
});
