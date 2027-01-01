import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Moon, QrCode, RefreshCw, Settings, Sun, Warehouse } from 'lucide-react-native';
import { useAuthStore } from '../../src/context/AuthStoreContext';
import { useAppTheme } from '../../src/context/ThemeContext';
import { useB2b2cSync } from '../../src/hooks/useB2b2cSync';
import { apiRequest } from '../../src/services/apiClient';
import { AppBadge, AppCard, PrimaryButton, StyledInput } from '../../src/components/ui/FormLabel';
import { QrScannerModal } from '../../src/components/scanner/QrScannerModal';

export default function OpsHubScanScreen() {
  const router = useRouter();
  const { currentUser, serverBaseUrl } = useAuthStore();
  const { isDark, colors, toggleTheme } = useAppTheme();
  const { orderSummaries, hubStocks, setData, reload } = useB2b2cSync();

  const [scanMode, setScanMode] = useState<'INBOUND' | 'OUTBOUND'>('INBOUND');
  const [scanCode, setScanCode] = useState('');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scanResult, setScanResult] = useState<string | null>(null);

  const hubId = currentUser?.assignedHubId ?? Object.keys(hubStocks)[0] ?? 'hub-hn-01';
  const currentStock = hubStocks[hubId] ?? 0;

  const relayOrders = useMemo(() => Object.values(orderSummaries), [orderSummaries]);

  const handleGenericScan = async (explicitCode?: string) => {
    const code = (explicitCode ?? scanCode).trim().toUpperCase();
    if (code.length < 4) return;
    try {
      const res = await apiRequest<{ order?: { waybillCode: string; status: string } }>(
        serverBaseUrl,
        '/api/ops/scan',
        {
          method: 'POST',
          body: { waybillCode: code, mode: scanMode },
        },
      );
      setScanResult(
        `Đã quét ${scanMode}: ${res.order?.waybillCode ?? code} → ${res.order?.status ?? 'OK'}`,
      );
      await reload();
    } catch (err) {
      setScanResult(err instanceof Error ? err.message : 'Quét mã thất bại.');
    }
  };

  const handleB2b2cOriginInspect = async (orderId: string, waybill: string) => {
    try {
      const stamp = `TEM-${waybill.slice(-4)}`;
      const res = await apiRequest<{ originHubStockCount?: number; hubStock?: number; stampCode?: string }>(
        serverBaseUrl,
        `/api/b2b2c/orders/${encodeURIComponent(orderId)}/origin-inspect-stock`,
        {
          method: 'POST',
          body: { passed: true, stampCode: stamp, note: 'Kiểm định & dán tem Mobile' },
        },
      );
      const nextStock = res.originHubStockCount ?? res.hubStock;
      if (typeof nextStock === 'number') {
        setData((prev) => ({
          ...prev,
          hubStocks: { ...prev.hubStocks, [hubId]: nextStock },
        }));
      }
      setScanResult(`Nhập kho & dán tem ${res.stampCode ?? stamp} (+1 Tồn kho)`);
      await reload();
    } catch (err) {
      setScanResult(err instanceof Error ? err.message : 'Kiểm định nhập kho thất bại.');
    }
  };

  const handleB2b2cAction = async (orderId: string, path: string, body: unknown, label: string) => {
    try {
      await apiRequest(serverBaseUrl, `/api/b2b2c/orders/${encodeURIComponent(orderId)}/${path}`, {
        method: 'POST',
        body,
      });
      setScanResult(label);
      await reload();
    } catch (err) {
      setScanResult(err instanceof Error ? err.message : 'Thao tác B2B2C thất bại.');
    }
  };

  return (
    <SafeAreaView edges={['top']} style={[styles.safe, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <AppBadge label={`KHO ${hubId} • Tồn kho: ${currentStock}`} tone="orange" />
            <Text style={[styles.title, { color: colors.textPrimary }]}>
              {currentUser?.fullName ?? 'Nhân viên Kho'}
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

        <AppCard style={{ marginBottom: 14 }}>
          <View style={styles.modeRow}>
            {(['INBOUND', 'OUTBOUND'] as const).map((m) => (
              <Pressable
                key={m}
                onPress={() => setScanMode(m)}
                style={[
                  styles.modePill,
                  {
                    backgroundColor: scanMode === m ? colors.brandNavyDark : colors.elevated,
                    borderColor: scanMode === m ? colors.brandNavyDark : colors.border,
                  },
                ]}
              >
                <Text style={{ color: scanMode === m ? '#FFFFFF' : colors.textSecondary, fontWeight: '700', fontSize: 12.5 }}>
                  {m === 'INBOUND' ? 'Quét Nhập kho' : 'Quét Xuất kho'}
                </Text>
              </Pressable>
            ))}
          </View>

          <StyledInput
            testID="ops-scan-code-input"
            label="Mã vận đơn / QR Tem kho"
            required
            value={scanCode}
            onChangeText={setScanCode}
            autoCapitalize="characters"
            placeholder="SFD-2612-88412"
          />

          <View style={{ flexDirection: 'row', gap: 8 }}>
            <PrimaryButton
              testID="ops-open-qr-btn"
              title="Camera QR"
              variant="navy"
              onPress={() => setScannerOpen(true)}
              icon={<QrCode size={16} color="#FFFFFF" />}
              style={{ flex: 1 }}
            />
            <PrimaryButton
              testID="ops-scan-submit-btn"
              title="Xác nhận Quét"
              variant="orange"
              onPress={() => void handleGenericScan()}
              style={{ flex: 1 }}
            />
          </View>

          {scanResult ? (
            <View style={[styles.resultBox, { backgroundColor: colors.successSoft, borderColor: colors.success }]}>
              <Text style={{ color: colors.successText, fontSize: 12.5, fontWeight: '700' }}>
                {scanResult}
              </Text>
            </View>
          ) : null}
        </AppCard>

        <View style={styles.sectionHead}>
          <Warehouse size={17} color={colors.brandNavy} />
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
            Kiểm định B2B2C & Dán tem ({relayOrders.length})
          </Text>
        </View>

        {relayOrders.map((o) => (
          <AppCard key={o.id} style={{ marginBottom: 10 }}>
            <View style={styles.orderHead}>
              <Text style={{ color: colors.textPrimary, fontSize: 15, fontWeight: '800' }}>
                {o.waybillCode}
              </Text>
              <AppBadge label={o.b2b2cStage ?? o.status} tone="blue" />
            </View>
            <Text style={{ color: colors.textSecondary, fontSize: 12.5, marginVertical: 4 }}>
              {o.senderName} → {o.receiverName} ({o.chargeableWeightKg} kg)
            </Text>
            {o.stampCode ? (
              <Text style={{ color: colors.brandOrangeText, fontSize: 12, fontWeight: '700', marginBottom: 6 }}>
                Tem: {o.stampCode}
              </Text>
            ) : null}

            <View style={{ gap: 8 }}>
              {o.b2b2cStage === 'SUBMITTED_TO_ORIGIN_HUB' ? (
                <PrimaryButton
                  title="Duyệt đơn & phát chặng 1"
                  variant="navy"
                  onPress={() => void handleB2b2cAction(o.id, 'origin-approve', {}, `Đã duyệt ${o.waybillCode}`)}
                />
              ) : null}
              {o.b2b2cStage === 'LEG1_PICKED_UP_FROM_SHOP' ? (
                <PrimaryButton
                  testID={`ops-b2b2c-inspect-${o.id}`}
                  title="Kiểm định & Dán tem (+1 Kho)"
                  variant="orange"
                  onPress={() => void handleB2b2cOriginInspect(o.id, o.waybillCode)}
                />
              ) : null}
              {o.b2b2cStage === 'ORIGIN_HUB_INSPECTED_STAMPED' ? (
                <PrimaryButton
                  title="Xuất kho liên tỉnh (-1 Kho)"
                  variant="navy"
                  onPress={() =>
                    void handleB2b2cAction(
                      o.id,
                      'origin-dispatch-dest',
                      { destHubId: o.destHubId ?? 'hub-dn-01' },
                      `Đã trừ kho & điều phối liên tỉnh ${o.waybillCode}`,
                    )
                  }
                />
              ) : null}
              {o.b2b2cStage === 'LEG2_DELIVERED_TO_DEST_HUB' ? (
                <PrimaryButton
                  title="Đối chiếu tem Kho đích (+1 Kho)"
                  variant="orange"
                  onPress={() =>
                    void handleB2b2cAction(
                      o.id,
                      'dest-inspect-stock',
                      { scannedStampCode: o.stampCode ?? `TEM-${o.waybillCode}`, conditionOk: true },
                      `Kho đích đã nhập kho ${o.waybillCode}`,
                    )
                  }
                />
              ) : null}
              {o.b2b2cStage === 'DEST_HUB_INSPECTED_STOCKED' ? (
                <PrimaryButton
                  title="Phát chặng cuối (Tài xế giao)"
                  variant="navy"
                  onPress={() =>
                    void handleB2b2cAction(o.id, 'dest-publish-lastmile', {}, `Đã phát chặng cuối ${o.waybillCode}`)
                  }
                />
              ) : null}
            </View>
          </AppCard>
        ))}
      </ScrollView>

      <QrScannerModal
        visible={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onScanned={(code) => {
          setScanCode(code);
          void handleGenericScan(code);
        }}
      />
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
  modeRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  modePill: { flex: 1, borderWidth: 1, borderRadius: 10, paddingVertical: 8, alignItems: 'center' },
  resultBox: { borderWidth: 1, borderRadius: 10, padding: 10, marginTop: 10 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 10 },
  sectionTitle: { fontSize: 15.5, fontWeight: '800' },
  orderHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
});
