import Constants from 'expo-constants';
import { Platform } from 'react-native';

export const TAILSCALE_FUNNEL_URL = 'https://msi.tail49f141.ts.net';

export type ServerConnectionMode = 'AUTO' | 'LAN' | 'TAILSCALE' | 'EMULATOR' | 'CUSTOM';

export interface ResolveApiBaseUrlOptions {
  customUrl?: string | null;
  preferredMode?: ServerConnectionMode | null;
  hostUri?: string | null;
  platformOs?: string;
  isDevice?: boolean;
}

export interface ResolvedApiEndpoint {
  url: string;
  mode: Exclude<ServerConnectionMode, 'AUTO'>;
}

function normalizeUrl(raw: string): string {
  return raw.trim().replace(/\/+$/, '');
}

function extractLanHostFromUri(hostUri: string | null | undefined): string | null {
  if (!hostUri) return null;
  const trimmed = hostUri.trim();
  if (!trimmed) return null;
  // Strip scheme if any, then take host before port
  const withoutScheme = trimmed.replace(/^[a-z]+:\/\//i, '');
  const host = withoutScheme.split(':')[0]?.trim();
  if (!host || host === 'localhost' || host === '127.0.0.1') {
    return null;
  }
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) {
    return host;
  }
  return null;
}

export function getRuntimeHostInfo(): { hostUri: string | null; platformOs: string; isDevice: boolean } {
  const hostUri =
    Constants.expoConfig?.hostUri ??
    (Constants as unknown as { expoGoConfig?: { debuggerHost?: string } }).expoGoConfig?.debuggerHost ??
    null;
  const isDevice = Constants.isDevice ?? true;
  return {
    hostUri,
    platformOs: Platform.OS,
    isDevice,
  };
}

export function resolveApiBaseUrl(options: ResolveApiBaseUrlOptions = {}): ResolvedApiEndpoint {
  const custom = options.customUrl?.trim();
  if (custom && /^https?:\/\//i.test(custom)) {
    return { url: normalizeUrl(custom), mode: 'CUSTOM' };
  }

  const mode = options.preferredMode ?? 'AUTO';
  const runtime = {
    hostUri: options.hostUri !== undefined ? options.hostUri : getRuntimeHostInfo().hostUri,
    platformOs: options.platformOs ?? Platform.OS,
    isDevice: options.isDevice ?? (Constants.isDevice ?? true),
  };

  if (mode === 'TAILSCALE') {
    return { url: TAILSCALE_FUNNEL_URL, mode: 'TAILSCALE' };
  }
  if (mode === 'EMULATOR') {
    return {
      url: runtime.platformOs === 'android' ? 'http://10.0.2.2:8080' : 'http://127.0.0.1:8080',
      mode: 'EMULATOR',
    };
  }

  const lanIp = extractLanHostFromUri(runtime.hostUri);
  if (mode === 'LAN') {
    return {
      url: lanIp ? `http://${lanIp}:8080` : TAILSCALE_FUNNEL_URL,
      mode: lanIp ? 'LAN' : 'TAILSCALE',
    };
  }

  // AUTO priority: Android Emulator 10.0.2.2 -> LAN Metro host -> Tailscale HTTPS Funnel
  if (!runtime.isDevice && runtime.platformOs === 'android') {
    return { url: 'http://10.0.2.2:8080', mode: 'EMULATOR' };
  }
  if (lanIp) {
    return { url: `http://${lanIp}:8080`, mode: 'LAN' };
  }
  if (!runtime.isDevice && runtime.platformOs === 'web') {
    return { url: 'http://127.0.0.1:8080', mode: 'EMULATOR' };
  }
  return { url: TAILSCALE_FUNNEL_URL, mode: 'TAILSCALE' };
}
