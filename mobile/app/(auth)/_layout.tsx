import React from 'react';
import { Stack } from 'expo-router';
import { useAppTheme } from '../../src/context/ThemeContext';

export default function AuthLayout() {
  const { colors } = useAppTheme();
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.background },
      }}
    />
  );
}
