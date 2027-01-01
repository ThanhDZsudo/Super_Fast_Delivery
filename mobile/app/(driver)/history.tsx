import React, { useMemo } from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuthStore } from '../../src/context/AuthStoreContext';
import { useAppTheme } from '../../src/context/ThemeContext';
import { useB2b2cSync } from '../../src/hooks/useB2b2cSync';
import { AppBadge, AppCard } from '../../src/components/ui/FormLabel';

export default function DriverHistoryScreen() {
  const { currentUser } = useAuthStore();
  const { colors } = useAppTheme();
  const { legs, driverProfiles } = useB2b2cSync();

  const myProfile = useMemo(
    () => driverProfiles.find((p) => p.userId === currentUser?.id),
    [driverProfiles, currentUser?.id],
  );

  const completedLegs = useMemo(
    () =>
      legs.filter(
        (l) =>
          (l.status === 'COMPLETED' || l.status === 'FAILED') &&
          (!myProfile || l.driverId === myProfile.id),
      ),
    [legs, myProfile],
  );

  return (
    <SafeAreaView edges={['top']} style={[styles.safe, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Text style={[styles.title, { color: colors.textPrimary }]}>
          Lịch sử vận chuyển ({completedLegs.length})
        </Text>
        {completedLegs.length === 0 ? (
          <AppCard>
            <Text style={{ color: colors.textMuted, fontSize: 13 }}>
              Chưa có chặng nào hoàn thành trong phiên hiện tại.
            </Text>
          </AppCard>
        ) : (
          completedLegs.map((leg) => (
            <AppCard key={leg.id} style={{ marginBottom: 10 }}>
              <Text style={{ color: colors.textPrimary, fontSize: 15, fontWeight: '800' }}>
                {leg.waybillCode}
              </Text>
              <Text style={{ color: colors.textSecondary, fontSize: 12.5, marginVertical: 4 }}>
                {leg.fromLabel} → {leg.toLabel}
              </Text>
              <AppBadge label={leg.status} tone={leg.status === 'COMPLETED' ? 'green' : 'red'} />
            </AppCard>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { padding: 16, paddingBottom: 32 },
  title: { fontSize: 21, fontWeight: '800', marginBottom: 12 },
});
