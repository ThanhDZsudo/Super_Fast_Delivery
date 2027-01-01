import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CheckCircle2, Moon, RefreshCw, Settings, Sun } from 'lucide-react-native';
import { useAuthStore } from '../../src/context/AuthStoreContext';
import { useAppTheme } from '../../src/context/ThemeContext';
import { useB2b2cSync } from '../../src/hooks/useB2b2cSync';
import { apiRequest } from '../../src/services/apiClient';
import { formatVnd } from '../../src/utils/format';
import { AppBadge, AppCard, PrimaryButton } from '../../src/components/ui/FormLabel';

export default function DriverQueueScreen() {
  const router = useRouter();
  const { currentUser, serverBaseUrl } = useAuthStore();
  const { isDark, colors, toggleTheme } = useAppTheme();
  const { legs, orderSummaries, driverProfiles, loading, reload, setData } = useB2b2cSync();
  const [feedback, setFeedback] = useState<string | null>(null);
  const [busyLegId, setBusyLegId] = useState<string | null>(null);

  const myProfile = useMemo(
    () => driverProfiles.find((p) => p.userId === currentUser?.id),
    [driverProfiles, currentUser?.id],
  );
  const isAvailable = myProfile ? Boolean(myProfile.available ?? myProfile.isAvailable ?? true) : true;

  const openLegs = useMemo(
    () =>
      legs.filter(
        (leg) =>
          !leg.acceptedAt &&
          leg.status !== 'COMPLETED' &&
          leg.status !== 'FAILED' &&
          (!leg.driverId || !myProfile || leg.driverId === myProfile.id),
      ),
    [legs, myProfile],
  );

  const handleToggleAvailability = async () => {
    const nextVal = !isAvailable;
    try {
      await apiRequest(serverBaseUrl, '/api/driver/availability', {
        method: 'PATCH',
        body: { available: nextVal },
      });
      setData((prev) => ({
        ...prev,
        driverProfiles: prev.driverProfiles.map((p) =>
          p.userId === currentUser?.id ? { ...p, available: nextVal, isAvailable: nextVal } : p,
        ),
      }));
      setFeedback(nextVal ? 'Đã bật trạng thái Sẵn sàng nhận đơn.' : 'Đã tạm nghỉ nhận đơn.');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Không cập nhật được trạng thái.');
    }
  };

  const handleAcceptLeg = async (legId: string) => {
    setBusyLegId(legId);
    setFeedback(null);
    try {
      await apiRequest(serverBaseUrl, `/api/b2b2c/legs/${encodeURIComponent(legId)}/accept`, {
        method: 'POST',
      });
      setFeedback('Đã nhận chặng vận chuyển thành công! Chuyển sang tab Đang chạy.');
      await reload();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Không thể nhận chặng này (HTTP 409/403).');
    } finally {
      setBusyLegId(null);
    }
  };

  return (
    <SafeAreaView edges={['top']} style={[styles.safe, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <AppBadge label={`TÀI XẾ ${myProfile?.plateNumber ?? ''}`} tone="blue" />
            <Text style={[styles.title, { color: colors.textPrimary }]}>
              {currentUser?.fullName ?? 'Điều phối Tài xế'}
            </Text>
          </View>
          <View style={styles.headerBtns}>
            <Pressable
              onPress={toggleTheme}
              style={[styles.iconBtn, { backgroundColor: colors.card, borderColor: colors.border }]}
            >
              {isDark ? <Sun size={17} color={colors.brandOrange} /> : <Moon size={17} color={colors.brandNavy} />}
            </Pressable>
            <Pressable
              onPress={() => void reload()}
              style={[styles.iconBtn, { backgroundColor: colors.card, borderColor: colors.border }]}
            >
              <RefreshCw size={17} color={colors.textPrimary} />
            </Pressable>
            <Pressable
              onPress={() => router.push('/settings' as never)}
              style={[styles.iconBtn, { backgroundColor: colors.card, borderColor: colors.border }]}
            >
              <Settings size={17} color={colors.textSecondary} />
            </Pressable>
          </View>
        </View>

        <AppCard style={{ marginBottom: 12 }}>
          <View style={styles.availRow}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.textPrimary, fontSize: 14.5, fontWeight: '800' }}>
                Trạng thái nhận chuyến
              </Text>
              <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 2 }}>
                {isAvailable ? 'Đang trực tuyến • Hệ thống gợi ý chặng mới' : 'Đang tạm nghỉ'}
              </Text>
            </View>
            <Switch
              testID="driver-availability-switch"
              value={isAvailable}
              onValueChange={() => void handleToggleAvailability()}
            />
          </View>
        </AppCard>

        {feedback ? (
          <View style={[styles.banner, { backgroundColor: colors.brandBlueSoft, borderColor: colors.border }]}>
            <Text style={{ color: colors.brandBlueText, fontSize: 12.5, fontWeight: '700' }}>
              {feedback}
            </Text>
          </View>
        ) : null}

        <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
          Chặng chờ nhận ({openLegs.length}) {loading ? '• Đang tải...' : ''}
        </Text>

        {openLegs.map((leg) => {
          const summary = orderSummaries[leg.orderId];
          return (
            <AppCard key={leg.id} style={{ marginBottom: 12 }}>
              <View style={styles.legHead}>
                <Text style={[styles.waybill, { color: colors.textPrimary }]}>{leg.waybillCode}</Text>
                <AppBadge label={`Chặng ${leg.legSequence} • ${leg.legType}`} tone="orange" />
              </View>
              <Text style={{ color: colors.brandNavy, fontSize: 13.5, fontWeight: '700', marginBottom: 4 }}>
                {leg.fromLabel} → {leg.toLabel}
              </Text>

              {summary ? (
                <View style={[styles.sumBox, { backgroundColor: colors.elevated, borderColor: colors.border }]}>
                  <Text style={{ color: colors.textPrimary, fontSize: 12.5, fontWeight: '700' }}>
                    Lấy từ: {summary.senderName} ({summary.senderAddress})
                  </Text>
                  <Text style={{ color: colors.textSecondary, fontSize: 12.5, marginTop: 2 }}>
                    Giao đến: {summary.receiverName} ({summary.receiverAddress})
                  </Text>
                  <Text style={{ color: colors.brandOrangeText, fontSize: 12.5, fontWeight: '700', marginTop: 4 }}>
                    {summary.chargeableWeightKg} kg • COD: {formatVnd(summary.codAmount)}
                  </Text>
                </View>
              ) : null}

              <PrimaryButton
                testID={`driver-accept-${leg.id}`}
                title="Xác nhận Nhận chặng"
                variant="orange"
                loading={busyLegId === leg.id}
                onPress={() => void handleAcceptLeg(leg.id)}
                icon={<CheckCircle2 size={16} color="#FFFFFF" />}
              />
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
  header: { flexDirection: 'row', alignItems: 'center', marginBottom: 14 },
  title: { fontSize: 19, fontWeight: '800', marginTop: 6 },
  headerBtns: { flexDirection: 'row', gap: 6 },
  iconBtn: { width: 36, height: 36, borderRadius: 10, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  availRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  banner: { borderWidth: 1, borderRadius: 10, padding: 10, marginBottom: 12 },
  sectionTitle: { fontSize: 15.5, fontWeight: '800', marginBottom: 10 },
  legHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  waybill: { fontSize: 15.5, fontWeight: '800' },
  sumBox: { borderWidth: 1, borderRadius: 10, padding: 10, marginBottom: 10 },
});
