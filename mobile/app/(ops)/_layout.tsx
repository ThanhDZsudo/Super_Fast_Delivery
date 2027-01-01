import React from 'react';
import { Tabs } from 'expo-router';
import { AlertCircle, Layers, QrCode } from 'lucide-react-native';
import { useAppTheme } from '../../src/context/ThemeContext';
import { useSafeInsetsOrZero } from '../../src/utils/safeInsets';

export default function OpsTabsLayout() {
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
          title: 'Quét & Tem Kho',
          tabBarIcon: ({ color, size }) => <QrCode size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="dispatch"
        options={{
          title: 'Bảng kê',
          tabBarIcon: ({ color, size }) => <Layers size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="failed-orders"
        options={{
          title: 'Đơn hoàn / Hẹn',
          tabBarIcon: ({ color, size }) => <AlertCircle size={size} color={color} />,
        }}
      />
    </Tabs>
  );
}
