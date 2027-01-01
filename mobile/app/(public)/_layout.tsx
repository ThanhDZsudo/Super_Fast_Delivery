import React from 'react';
import { Tabs } from 'expo-router';
import { Calculator, Home, MapPin, Search } from 'lucide-react-native';
import { useAppTheme } from '../../src/context/ThemeContext';
import { useSafeInsetsOrZero } from '../../src/utils/safeInsets';

export default function PublicTabsLayout() {
  const { colors } = useAppTheme();
  const insets = useSafeInsetsOrZero();
  const bottomPad = Math.max(8, insets.bottom);

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.brandOrange,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: {
          backgroundColor: colors.card,
          borderTopColor: colors.border,
          height: 54 + bottomPad,
          paddingBottom: bottomPad,
          paddingTop: 6,
        },
        tabBarLabelStyle: { fontSize: 11, fontWeight: '700' },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Trang chủ',
          tabBarIcon: ({ color, size }) => <Home size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="tracking"
        options={{
          title: 'Tra cứu',
          tabBarIcon: ({ color, size }) => <Search size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="hubs"
        options={{
          title: 'Bưu cục',
          tabBarIcon: ({ color, size }) => <MapPin size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="quote"
        options={{
          title: 'Báo giá',
          tabBarIcon: ({ color, size }) => <Calculator size={size} color={color} />,
        }}
      />
      <Tabs.Screen name="news/[slug]" options={{ href: null }} />
      <Tabs.Screen name="cookie-policy" options={{ href: null }} />
    </Tabs>
  );
}
