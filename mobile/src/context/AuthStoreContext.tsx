import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import * as SecureStore from 'expo-secure-store';
import type { AuthUser, HeroBanner, Hub, NewsArticle, PricingRule, Province, SurchargeConfig } from '../domain/types';
import { PROVINCES_34 } from '../domain/provinces';
import { INITIAL_HUBS } from '../domain/hubs';
import { DEFAULT_PRICING_RULES, DEFAULT_SURCHARGE_CONFIGS } from '../domain/pricing';
import {
  resolveApiBaseUrl,
  type ServerConnectionMode,
} from '../services/apiBaseUrlResolver';
import {
  ApiRequestError,
  apiRequest,
  getAuthToken,
  hydrateAuthToken,
  setAuthToken,
  setOnUnauthorizedHandler,
} from '../services/apiClient';
import { usePrivacyConsent } from './PrivacyConsentContext';

const SERVER_MODE_KEY = 'sfd_server_mode_v1';
const SERVER_CUSTOM_URL_KEY = 'sfd_server_custom_url_v1';

interface BootstrapCatalog {
  provinces: Province[];
  hubs: Hub[];
  pricingRules: PricingRule[];
  surchargeConfigs: SurchargeConfig[];
  banners: HeroBanner[];
  news: NewsArticle[];
}

export interface AuthResponseDto {
  token: string | null;
  user: AuthUser;
  message?: string | null;
}

interface AuthStoreContextValue {
  ready: boolean;
  currentUser: AuthUser | null;
  token: string | null;
  serverBaseUrl: string;
  serverMode: ServerConnectionMode;
  resolvedMode: Exclude<ServerConnectionMode, 'AUTO'>;
  customServerUrl: string;
  backendReachable: boolean;
  catalog: BootstrapCatalog;
  setServerConnection: (mode: ServerConnectionMode, customUrl?: string) => Promise<void>;
  checkBackendHealth: (overrideUrl?: string) => Promise<{ ok: boolean; message: string }>;
  refreshBootstrap: () => Promise<void>;
  login: (identifier: string, password: string, rememberMe?: boolean) => Promise<AuthUser>;
  register: (payload: Record<string, unknown>) => Promise<AuthResponseDto>;
  logout: () => Promise<void>;
  refreshMe: () => Promise<void>;
}

const AuthStoreContext = createContext<AuthStoreContextValue | null>(null);

export function AuthStoreProvider({ children }: { children: React.ReactNode }) {
  const { consent, loaded: consentLoaded } = usePrivacyConsent();

  const [ready, setReady] = useState(false);
  const [serverMode, setServerMode] = useState<ServerConnectionMode>('AUTO');
  const [customServerUrl, setCustomServerUrl] = useState('');
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [token, setTokenState] = useState<string | null>(null);
  const [backendReachable, setBackendReachable] = useState(false);
  const [catalog, setCatalog] = useState<BootstrapCatalog>({
    provinces: PROVINCES_34,
    hubs: INITIAL_HUBS,
    pricingRules: DEFAULT_PRICING_RULES,
    surchargeConfigs: DEFAULT_SURCHARGE_CONFIGS,
    banners: [],
    news: [],
  });

  const resolved = resolveApiBaseUrl({
    preferredMode: serverMode,
    customUrl: serverMode === 'CUSTOM' ? customServerUrl : undefined,
  });

  const logout = useCallback(async () => {
    await setAuthToken(null, consent);
    setTokenState(null);
    setCurrentUser(null);
  }, [consent]);

  useEffect(() => {
    setOnUnauthorizedHandler(() => {
      void logout();
    });
    return () => setOnUnauthorizedHandler(null);
  }, [logout]);

  const refreshBootstrap = useCallback(async (overrideUrl?: string) => {
    const targetUrl = overrideUrl ?? resolved.url;
    try {
      const data = await apiRequest<{
        provinces?: Province[];
        hubs?: Hub[];
        pricingRules?: PricingRule[];
        surchargeConfigs?: Array<{
          id: string;
          configKey?: string;
          key?: string;
          label: string;
          category: SurchargeConfig['category'];
          configValue?: number;
          value?: number;
          minFee?: number | null;
          unit: SurchargeConfig['unit'];
        }>;
        banners?: HeroBanner[];
        news?: NewsArticle[];
      }>(targetUrl, '/api/public/bootstrap', { skipAuth: true, timeoutMs: 8000 });

      setCatalog((prev) => ({
        provinces: data.provinces?.length ? data.provinces : prev.provinces,
        hubs: data.hubs?.length ? data.hubs : prev.hubs,
        pricingRules: data.pricingRules?.length ? data.pricingRules : prev.pricingRules,
        surchargeConfigs: data.surchargeConfigs?.length
          ? data.surchargeConfigs.map((s) => ({
              id: s.id,
              key: s.key ?? s.configKey ?? s.id,
              label: s.label,
              category: s.category,
              value: s.value ?? s.configValue ?? 0,
              minFee: s.minFee ?? undefined,
              unit: s.unit,
            }))
          : prev.surchargeConfigs,
        banners: data.banners ?? [],
        news: data.news ?? [],
      }));
      setBackendReachable(true);
    } catch {
      setBackendReachable(false);
    }
  }, [resolved.url]);

  useEffect(() => {
    if (!consentLoaded) return;
    let active = true;
    (async () => {
      let savedMode: ServerConnectionMode = 'AUTO';
      let savedCustom = '';
      try {
        const m = await SecureStore.getItemAsync(SERVER_MODE_KEY);
        const c = await SecureStore.getItemAsync(SERVER_CUSTOM_URL_KEY);
        if (m === 'AUTO' || m === 'LAN' || m === 'TAILSCALE' || m === 'EMULATOR' || m === 'CUSTOM') {
          savedMode = m;
        }
        if (c) savedCustom = c;
      } catch {
        // ignore
      }
      if (!active) return;
      setServerMode(savedMode);
      setCustomServerUrl(savedCustom);
      const initialEp = resolveApiBaseUrl({
        preferredMode: savedMode,
        customUrl: savedMode === 'CUSTOM' ? savedCustom : undefined,
      });

      const restoredToken = await hydrateAuthToken(consent);
      if (restoredToken) {
        try {
          const me = await apiRequest<AuthUser>(initialEp.url, '/api/auth/me', { timeoutMs: 8000 });
          if (active) {
            setTokenState(restoredToken);
            setCurrentUser(me);
            setBackendReachable(true);
          }
        } catch (err) {
          if (err instanceof ApiRequestError && (err.status === 401 || err.status === 403)) {
            await setAuthToken(null, consent);
            if (active) {
              setTokenState(null);
              setCurrentUser(null);
            }
          } else if (active) {
            setBackendReachable(false);
          }
        }
      }
      await refreshBootstrap(initialEp.url);
      if (active) setReady(true);
    })();
    return () => {
      active = false;
    };
  }, [consentLoaded]); // intentionally run once on consent hydration

  const setServerConnection = useCallback(
    async (mode: ServerConnectionMode, customUrl?: string) => {
      const cleanCustom = customUrl?.trim() ?? customServerUrl;
      setServerMode(mode);
      if (customUrl !== undefined) setCustomServerUrl(cleanCustom);
      try {
        await SecureStore.setItemAsync(SERVER_MODE_KEY, mode);
        if (cleanCustom) await SecureStore.setItemAsync(SERVER_CUSTOM_URL_KEY, cleanCustom);
      } catch {
        // ignore
      }
      const nextEp = resolveApiBaseUrl({
        preferredMode: mode,
        customUrl: mode === 'CUSTOM' ? cleanCustom : undefined,
      });
      await refreshBootstrap(nextEp.url);
    },
    [customServerUrl, refreshBootstrap],
  );

  const checkBackendHealth = useCallback(
    async (overrideUrl?: string): Promise<{ ok: boolean; message: string }> => {
      const targetUrl = overrideUrl?.trim() ? overrideUrl.trim().replace(/\/+$/, '') : resolved.url;
      try {
        await apiRequest(targetUrl, '/api/public/ai-status', { skipAuth: true, timeoutMs: 6000 });
        setBackendReachable(true);
        return { ok: true, message: `Đã kết nối thành công (${targetUrl})` };
      } catch (err) {
        setBackendReachable(false);
        return {
          ok: false,
          message: err instanceof Error ? err.message : `Không kết nối được ${targetUrl}`,
        };
      }
    },
    [resolved.url],
  );

  const login = useCallback(
    async (identifier: string, password: string, rememberMe = true): Promise<AuthUser> => {
      const res = await apiRequest<AuthResponseDto>(resolved.url, '/api/auth/login', {
        method: 'POST',
        body: { identifier: identifier.trim(), password },
        skipAuth: true,
      });
      if (!res.token) {
        throw new Error(res.message ?? 'Không nhận được phiên đăng nhập từ máy chủ.');
      }
      await setAuthToken(res.token, consent, rememberMe);
      setTokenState(getAuthToken());
      setCurrentUser(res.user);
      setBackendReachable(true);
      return res.user;
    },
    [consent, resolved.url],
  );

  const register = useCallback(
    async (payload: Record<string, unknown>): Promise<AuthResponseDto> => {
      const res = await apiRequest<AuthResponseDto>(resolved.url, '/api/auth/register', {
        method: 'POST',
        body: payload,
        skipAuth: true,
      });
      if (res.token && res.user?.accountStatus === 'ACTIVE') {
        await setAuthToken(res.token, consent, true);
        setTokenState(getAuthToken());
        setCurrentUser(res.user);
      }
      return res;
    },
    [consent, resolved.url],
  );

  const refreshMe = useCallback(async () => {
    if (!getAuthToken()) return;
    const me = await apiRequest<AuthUser>(resolved.url, '/api/auth/me');
    setCurrentUser(me);
  }, [resolved.url]);

  return (
    <AuthStoreContext.Provider
      value={{
        ready,
        currentUser,
        token,
        serverBaseUrl: resolved.url,
        serverMode,
        resolvedMode: resolved.mode,
        customServerUrl,
        backendReachable,
        catalog,
        setServerConnection,
        checkBackendHealth,
        refreshBootstrap,
        login,
        register,
        logout,
        refreshMe,
      }}
    >
      {children}
    </AuthStoreContext.Provider>
  );
}

export function useAuthStore(): AuthStoreContextValue {
  const ctx = useContext(AuthStoreContext);
  if (!ctx) {
    throw new Error('useAuthStore must be used inside AuthStoreProvider');
  }
  return ctx;
}
