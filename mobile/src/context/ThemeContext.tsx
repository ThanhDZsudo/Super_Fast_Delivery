import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { THEME_ASYNC_KEY } from '../services/privacyConsent';
import { usePrivacyConsent } from './PrivacyConsentContext';

export interface MobileThemePalette {
  background: string;
  card: string;
  elevated: string;
  mutedSurface: string;
  border: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  brandNavy: string;
  brandNavyDark: string;
  brandOrange: string;
  brandOrangeSoft: string;
  brandOrangeText: string;
  brandBlueSoft: string;
  brandBlueText: string;
  danger: string;
  dangerSoft: string;
  dangerText: string;
  success: string;
  successSoft: string;
  successText: string;
  warning: string;
  warningSoft: string;
  warningText: string;
  inputBg: string;
}

export const LIGHT_PALETTE: MobileThemePalette = {
  background: '#F8FAFC',
  card: '#FFFFFF',
  elevated: '#F1F5F9',
  mutedSurface: '#E2E8F0',
  border: '#E2E8F0',
  textPrimary: '#0F172A',
  textSecondary: '#334155',
  textMuted: '#64748B',
  brandNavy: '#0F4C81',
  brandNavyDark: '#0B3A63',
  brandOrange: '#F97316',
  brandOrangeSoft: '#FFF7ED',
  brandOrangeText: '#C2410C',
  brandBlueSoft: '#EFF6FF',
  brandBlueText: '#0F4C81',
  danger: '#DC2626',
  dangerSoft: '#FEF2F2',
  dangerText: '#B91C1C',
  success: '#059669',
  successSoft: '#ECFDF5',
  successText: '#065F46',
  warning: '#D97706',
  warningSoft: '#FFFBEB',
  warningText: '#92400E',
  inputBg: '#FFFFFF',
};

export const DARK_PALETTE: MobileThemePalette = {
  background: '#0B1120',
  card: '#111827',
  elevated: '#0F172A',
  mutedSurface: '#1E293B',
  border: '#334155',
  textPrimary: '#F8FAFC',
  textSecondary: '#E2E8F0',
  textMuted: '#94A3B8',
  brandNavy: '#60A5FA',
  brandNavyDark: '#0F4C81',
  brandOrange: '#F97316',
  brandOrangeSoft: 'rgba(154, 52, 18, 0.32)',
  brandOrangeText: '#FDBA74',
  brandBlueSoft: 'rgba(30, 58, 138, 0.34)',
  brandBlueText: '#93C5FD',
  danger: '#F87171',
  dangerSoft: 'rgba(127, 29, 29, 0.38)',
  dangerText: '#FCA5A5',
  success: '#34D399',
  successSoft: 'rgba(6, 78, 59, 0.38)',
  successText: '#6EE7B7',
  warning: '#FBBF24',
  warningSoft: 'rgba(120, 53, 15, 0.38)',
  warningText: '#FCD34D',
  inputBg: '#0F172A',
};

interface ThemeContextValue {
  isDark: boolean;
  colors: MobileThemePalette;
  toggleTheme: () => void;
  setDarkTheme: (dark: boolean) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const { isOptimizationAllowed, loaded: consentLoaded } = usePrivacyConsent();
  const [isDark, setIsDark] = useState(false);

  useEffect(() => {
    if (!consentLoaded || !isOptimizationAllowed) return;
    AsyncStorage.getItem(THEME_ASYNC_KEY)
      .then((val) => {
        if (val === 'dark') setIsDark(true);
        if (val === 'light') setIsDark(false);
      })
      .catch(() => {});
  }, [consentLoaded, isOptimizationAllowed]);

  const setDarkTheme = useCallback(
    (nextDark: boolean) => {
      setIsDark(nextDark);
      if (isOptimizationAllowed) {
        AsyncStorage.setItem(THEME_ASYNC_KEY, nextDark ? 'dark' : 'light').catch(() => {});
      }
    },
    [isOptimizationAllowed],
  );

  const toggleTheme = useCallback(() => {
    setDarkTheme(!isDark);
  }, [isDark, setDarkTheme]);

  return (
    <ThemeContext.Provider
      value={{
        isDark,
        colors: isDark ? DARK_PALETTE : LIGHT_PALETTE,
        toggleTheme,
        setDarkTheme,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useAppTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useAppTheme must be used inside ThemeProvider');
  }
  return ctx;
}
