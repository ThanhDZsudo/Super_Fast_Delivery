import React, { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { PrivacyConsentProvider } from '../src/context/PrivacyConsentContext';
import { ThemeProvider, useAppTheme } from '../src/context/ThemeContext';
import { AuthStoreProvider, useAuthStore } from '../src/context/AuthStoreContext';
import { PrivacyConsentBanner } from '../src/components/ui/PrivacyConsentBanner';
import {
  isAdminPortalUser,
  resolveExpectedGroupForUser,
  resolvePostAuthRoute,
} from '../src/utils/roleRoute';

export const unstable_settings = {
  initialRouteName: '(public)',
};

function RootNavigationShell() {
  const { ready, currentUser } = useAuthStore();
  const { isDark, colors } = useAppTheme();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (!ready) return;
    const segs = segments as string[];
    const first = segs[0] ?? '(public)';
    const second = segs[1];
    const isSharedUtility = first === 'settings' || second === 'cookie-policy';
    if (isSharedUtility) return;

    if (!currentUser) {
      if (
        first === '(customer)' ||
        first === '(driver)' ||
        first === '(ops)' ||
        first === 'admin-web-only'
      ) {
        router.replace('/(auth)/login' as never);
      }
      return;
    }

    if (isAdminPortalUser(currentUser)) {
      if (first !== 'admin-web-only') {
        router.replace('/admin-web-only' as never);
      }
      return;
    }

    const expected = resolveExpectedGroupForUser(currentUser);
    if (first === '(auth)' || first === '(public)' || first === 'admin-web-only' || first !== expected) {
      router.replace(resolvePostAuthRoute(currentUser) as never);
    }
  }, [ready, currentUser, segments, router]);

  if (!ready) {
    return (
      <View style={[styles.splash, { backgroundColor: colors.background }]}>
        <StatusBar style={isDark ? 'light' : 'dark'} />
        <ActivityIndicator size="large" color={colors.brandOrange} />
        <Text style={[styles.splashText, { color: colors.textSecondary }]}>
          Đang khởi tạo Super Fast Delivery...
        </Text>
      </View>
    );
  }

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.background },
        }}
      >
        <Stack.Screen name="(public)" />
        <Stack.Screen name="(auth)" />
        <Stack.Screen name="(customer)" />
        <Stack.Screen name="(driver)" />
        <Stack.Screen name="(ops)" />
        <Stack.Screen name="admin-web-only" />
        <Stack.Screen name="settings" />
      </Stack>
      <PrivacyConsentBanner />
    </View>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <PrivacyConsentProvider>
        <ThemeProvider>
          <AuthStoreProvider>
            <RootNavigationShell />
          </AuthStoreProvider>
        </ThemeProvider>
      </PrivacyConsentProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  splash: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  splashText: {
    marginTop: 12,
    fontSize: 14,
    fontWeight: '600',
  },
});
