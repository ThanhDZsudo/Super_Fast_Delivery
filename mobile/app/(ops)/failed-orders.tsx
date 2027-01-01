import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AlertCircle } from 'lucide-react-native';
import { useAuthStore } from '../../src/context/AuthStoreContext';
import { useAppTheme } from '../../src/context/ThemeContext';
import { useB2b2cSync } from '../../src/hooks/useB2b2cSync';
import { apiRequest } from '../../src/services/apiClient';
import { AppBadge, AppCard, PrimaryButton } from '../../src/components/ui/FormLabel';

export default function OpsFailedOrdersScreen() {
  const { serverBaseUrl } = useAuthStore();
  const { colors } = useAppTheme();
  const { orderSummaries, setData, reload } = useB2b2cSync();
  const [banner, setBanner] = useState<string | null>(null);

  const failedList = useMemo(
    () =>
      Object.values(orderSummaries).filter(
        (o) => o.status === 'DELIVERY_FAILED' || o.status === 'RETURNING' || o.status === 'RETURNED',
      ),
    [orderSummaries],
  );

  const handleReschedule = async (orderId: string) => {
    try {
      await apiRequest(serverBaseUrl, `/api/ops/orders/${encodeURIComponent(orderId)}/reschedule`, {
        method: 'POST',
      });
      setBanner('Đã chuyển đơn sang trạng thái Giao lại.');
      await reload();
    } catch (err) {
      setBanner(err instanceof Error ? err.message : 'Không thể hẹn giao lại.');
    }
  };

  const handleReturn = async (orderId: string) => {
    try {
      const updated = await apiRequest<{ status?: string }>(
        serverBaseUrl,
        `/api/ops/orders/${encodeURIComponent(orderId)}/return`,
        { method: 'POST' },
      );
      setData((prev) => ({
        ...prev,
        orderSummaries: {
          ...prev.orderSummaries,
          [orderId]: {
            ...prev.orderSummaries[orderId],
            status: (updated.status as 'RETURNING') ?? 'RETURNING',
          },
        },
      }));
      setBanner('Đã chuyển đơn sang quy trình Hoàn hàng (RETURNING).');
    } catch (err) {
      setBanner(err instanceof Error ? err.message : 'Không thể hoàn đơn.');
    }
  };

  return (
    <SafeAreaView edges={['top']} style={[styles.safe, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.titleRow}>
          <AlertCircle size={20} color={colors.danger} />
          <Text style={[styles.title, { color: colors.textPrimary }]}>
            Đơn giao thất bại & Hoàn hàng ({failedList.length})
          </Text>
        </View>

        {banner ? (
          <View style={[styles.banner, { backgroundColor: colors.brandBlueSoft, borderColor: colors.border }]}>
            <Text style={{ color: colors.brandBlueText, fontSize: 12.5, fontWeight: '700' }}>{banner}</Text>
          </View>
        ) : null}

        {failedList.map((o) => {
          const canReschedule = o.status === 'DELIVERY_FAILED' && o.failedAttempts < 3;
          return (
            <AppCard key={o.id} style={{ marginBottom: 12 }}>
              <View style={styles.cardHead}>
                <Text style={{ color: colors.textPrimary, fontSize: 15.5, fontWeight: '800' }}>
                  {o.waybillCode}
                </Text>
                <AppBadge label={`${o.status} (${o.failedAttempts}/3)`} tone="red" />
              </View>
              <Text style={{ color: colors.textSecondary, fontSize: 12.5, marginVertical: 4 }}>
                {o.receiverName} • {o.receiverAddress}
              </Text>
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                <PrimaryButton
                  testID={`ops-reschedule-${o.id}`}
                  title={o.failedAttempts >= 3 ? 'Khóa giao lại (≥3 lần)' : 'Hẹn giao lại'}
                  variant="navy"
                  disabled={!canReschedule}
                  onPress={() => void handleReschedule(o.id)}
                  style={{ flex: 1 }}
                />
                <PrimaryButton
                  testID={`ops-return-${o.id}`}
                  title="Chuyển Hoàn hàng"
                  variant="danger"
                  disabled={o.status !== 'DELIVERY_FAILED'}
                  onPress={() => void handleReturn(o.id)}
                  style={{ flex: 1 }}
                />
              </View>
            </AppCard>
          );
        })}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { padding: 16, paddingBottom: 32 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  title: { fontSize: 19, fontWeight: '800', flex: 1 },
  banner: { borderWidth: 1, borderRadius: 10, padding: 10, marginBottom: 12 },
  cardHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
});
