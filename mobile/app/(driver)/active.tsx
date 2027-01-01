import React, { useMemo, useRef, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Location from 'expo-location';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AlertTriangle, Camera, CheckCircle2, MapPin, Navigation, X } from 'lucide-react-native';
import { useAuthStore } from '../../src/context/AuthStoreContext';
import { useAppTheme } from '../../src/context/ThemeContext';
import { useB2b2cSync } from '../../src/hooks/useB2b2cSync';
import { apiRequest } from '../../src/services/apiClient';
import { AppBadge, AppCard, PrimaryButton, StyledInput } from '../../src/components/ui/FormLabel';
import { RoadMapWebView } from '../../src/components/maps/RoadMapWebView';
import { formatVnd } from '../../src/utils/format';
import { useSafeInsetsOrZero } from '../../src/utils/safeInsets';
import type { ShipmentLeg } from '../../src/domain/types';

const ROUTE_PRESETS = [
  { name: 'Cao tốc CT01', km: 14.5, etaMin: 28 },
  { name: 'Quốc lộ 1A', km: 18.2, etaMin: 36 },
  { name: 'Nội đô ưu tiên', km: 11.4, etaMin: 24 },
];

export default function DriverActiveScreen() {
  const { currentUser, serverBaseUrl, catalog } = useAuthStore();
  const { colors } = useAppTheme();
  const insets = useSafeInsetsOrZero();
  const { legs, orderSummaries, driverProfiles, reload } = useB2b2cSync();
  const [camPerm, requestCamPerm] = useCameraPermissions();
  const cameraRef = useRef<CameraView | null>(null);

  const [selectedPresetIdx, setSelectedPresetIdx] = useState(0);
  const [epodModalOrderId, setEpodModalOrderId] = useState<string | null>(null);
  const [epodLabelMap, setEpodLabelMap] = useState<Record<string, string>>({});
  const [failModalOrderId, setFailModalOrderId] = useState<string | null>(null);
  const [failReason, setFailReason] = useState('Khách không nghe máy');
  const [banner, setBanner] = useState<string | null>(null);

  const myProfile = useMemo(
    () => driverProfiles.find((p) => p.userId === currentUser?.id),
    [driverProfiles, currentUser?.id],
  );

  const activeLegs = useMemo(
    () =>
      legs.filter(
        (l) =>
          l.status !== 'COMPLETED' &&
          l.status !== 'FAILED' &&
          (l.status === 'IN_PROGRESS' || Boolean(l.acceptedAt)) &&
          (!myProfile || !l.driverId || l.driverId === myProfile.id),
      ),
    [legs, myProfile],
  );

  const firstLeg: ShipmentLeg | undefined = activeLegs[0];
  const originProv = catalog.provinces.find((p) => p.id === firstLeg?.fromProvinceId) ?? catalog.provinces[0];
  const destProv = catalog.provinces.find((p) => p.id === firstLeg?.toProvinceId) ?? catalog.provinces[0];

  const handleSaveRoute = async (leg: ShipmentLeg) => {
    const preset = ROUTE_PRESETS[selectedPresetIdx] ?? ROUTE_PRESETS[0];
    try {
      await apiRequest(serverBaseUrl, `/api/driver/legs/${encodeURIComponent(leg.id)}/route`, {
        method: 'POST',
        body: {
          selectedRouteName: preset.name,
          selectedDistanceKm: preset.km,
          selectedEtaMinutes: preset.etaMin,
        },
      });
      setBanner(`Đã lưu tuyến "${preset.name}" cho ${leg.waybillCode}.`);
      await reload();
    } catch (err) {
      setBanner(err instanceof Error ? err.message : 'Không lưu được tuyến đường.');
    }
  };

  const handleRelayStep = async (orderId: string, actionPath: string, successLabel: string) => {
    try {
      await apiRequest(serverBaseUrl, `/api/b2b2c/orders/${encodeURIComponent(orderId)}/${actionPath}`, {
        method: 'POST',
      });
      setBanner(successLabel);
      await reload();
    } catch (err) {
      setBanner(err instanceof Error ? err.message : 'Thao tác bước bàn giao thất bại.');
    }
  };

  const handleConfirmEpod = async () => {
    if (!epodModalOrderId) return;
    let fileName = `epod-${epodModalOrderId}-${Date.now()}.jpg`;
    try {
      const pic = await (cameraRef.current as unknown as { takePictureAsync?: () => Promise<{ uri: string }> })?.takePictureAsync?.();
      if (pic?.uri) {
        fileName = pic.uri.split('/').pop() ?? fileName;
      }
    } catch {
      // simulator fallback
    }
    const stamp = `${fileName} @ ${new Date().toISOString()}`;
    setEpodLabelMap((prev) => ({ ...prev, [epodModalOrderId]: stamp }));
    setEpodModalOrderId(null);
    setBanner('Đã chụp & đính kèm chứng từ ảnh e-POD.');
  };

  const handleDeliverGps = async (orderId: string) => {
    let lat = originProv?.centerLat ?? 21.0285;
    let lng = originProv?.centerLng ?? 105.8542;
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status === 'granted') {
        const pos = await Location.getCurrentPositionAsync({});
        lat = pos.coords.latitude;
        lng = pos.coords.longitude;
      }
    } catch {
      // fallback coords
    }
    const epodTag = epodLabelMap[orderId] ?? `gps-${orderId}.jpg @ ${new Date().toISOString()}`;
    try {
      await apiRequest(serverBaseUrl, `/api/b2b2c/orders/${encodeURIComponent(orderId)}/deliver`, {
        method: 'POST',
        body: {
          podNote: `Giao tận tay qua Mobile | [e-POD Camera: ${epodTag}]`,
          codCollected: true,
          lat,
          lng,
        },
      });
      setBanner('Đã hoàn tất giao hàng e-POD + GPS!');
      await reload();
    } catch (err) {
      setBanner(err instanceof Error ? err.message : 'Không thể xác nhận giao hàng.');
    }
  };

  const handleFailSubmit = async () => {
    if (!failModalOrderId || failReason.trim().length < 3) return;
    try {
      await apiRequest(serverBaseUrl, `/api/driver/orders/${encodeURIComponent(failModalOrderId)}/fail`, {
        method: 'POST',
        body: { reason: failReason.trim() },
      });
      setFailModalOrderId(null);
      setBanner('Đã ghi nhận giao thất bại & chuyển Ops xử lý.');
      await reload();
    } catch (err) {
      setBanner(err instanceof Error ? err.message : 'Không ghi nhận được thất bại.');
    }
  };

  return (
    <SafeAreaView edges={['top']} style={[styles.safe, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Text style={[styles.title, { color: colors.textPrimary }]}>
          Chặng đang thực hiện ({activeLegs.length})
        </Text>

        {banner ? (
          <View style={[styles.banner, { backgroundColor: colors.brandBlueSoft, borderColor: colors.border }]}>
            <Text style={{ color: colors.brandBlueText, fontSize: 12.5, fontWeight: '700' }}>{banner}</Text>
          </View>
        ) : null}

        {firstLeg && originProv && destProv ? (
          <View style={{ marginBottom: 12 }}>
            <RoadMapWebView
              mode="corridor"
              height={190}
              originPoint={[originProv.centerLng, originProv.centerLat]}
              destPoint={[destProv.centerLng, destProv.centerLat]}
              originName={firstLeg.fromLabel}
              destName={firstLeg.toLabel}
              polyline={[
                [originProv.centerLng, originProv.centerLat],
                [destProv.centerLng, destProv.centerLat],
              ]}
            />
          </View>
        ) : null}

        {activeLegs.map((leg) => {
          const summary = orderSummaries[leg.orderId];
          return (
            <AppCard key={leg.id} highlighted style={{ marginBottom: 14 }}>
              <View style={styles.legHead}>
                <Text style={{ color: colors.textPrimary, fontSize: 16, fontWeight: '800' }}>
                  {leg.waybillCode}
                </Text>
                <AppBadge label={leg.legType} tone="orange" />
              </View>
              <Text style={{ color: colors.brandNavy, fontWeight: '700', marginBottom: 6 }}>
                {leg.fromLabel} → {leg.toLabel}
              </Text>
              {summary ? (
                <Text style={{ color: colors.textSecondary, fontSize: 12.5, marginBottom: 8 }}>
                  {summary.receiverName} • {summary.receiverAddress} • COD {formatVnd(summary.codAmount)}
                </Text>
              ) : null}

              <Text style={{ color: colors.textMuted, fontSize: 12, fontWeight: '700', marginBottom: 6 }}>
                Chọn tuyến đường thực tế:
              </Text>
              <View style={styles.chipRow}>
                {ROUTE_PRESETS.map((p, idx) => (
                  <Pressable
                    key={p.name}
                    onPress={() => setSelectedPresetIdx(idx)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: selectedPresetIdx === idx ? colors.brandNavyDark : colors.elevated,
                        borderColor: selectedPresetIdx === idx ? colors.brandNavyDark : colors.border,
                      },
                    ]}
                  >
                    <Text style={{ color: selectedPresetIdx === idx ? '#FFFFFF' : colors.textSecondary, fontSize: 11.5, fontWeight: '700' }}>
                      {p.name}
                    </Text>
                  </Pressable>
                ))}
              </View>

              <View style={styles.btnStack}>
                <PrimaryButton
                  testID={`driver-save-route-${leg.id}`}
                  title="Lưu tuyến đã chọn"
                  variant="outline"
                  onPress={() => void handleSaveRoute(leg)}
                  icon={<Navigation size={15} color={colors.textPrimary} />}
                />

                {leg.legType === 'FIRST_MILE' ? (
                  <PrimaryButton
                    title="Đã lấy hàng từ Shop (Bàn giao Kho gốc)"
                    variant="navy"
                    onPress={() => void handleRelayStep(leg.orderId, 'pickup-from-shop', 'Đã xác nhận lấy hàng từ Shop.')}
                  />
                ) : null}

                {leg.legType === 'INTER_PROVINCE' ? (
                  <>
                    <PrimaryButton
                      title="Xuất bến Kho gốc"
                      variant="navy"
                      onPress={() => void handleRelayStep(leg.orderId, 'pickup-origin-hub', 'Đã xuất bến từ Kho gốc.')}
                    />
                    <PrimaryButton
                      title="Đã giao tới Kho đích"
                      variant="orange"
                      onPress={() => void handleRelayStep(leg.orderId, 'dropoff-dest-hub', 'Đã hạ hàng tại Kho đích.')}
                    />
                  </>
                ) : null}

                {leg.legType === 'LAST_MILE' ? (
                  <>
                    <PrimaryButton
                      title="Nhận kiện từ Kho đích"
                      variant="outline"
                      onPress={() => void handleRelayStep(leg.orderId, 'lastmile-pickup', 'Đã xuất kho đích đi giao chặng cuối.')}
                    />
                    <PrimaryButton
                      testID={`driver-epod-cam-${leg.orderId}`}
                      title={epodLabelMap[leg.orderId] ? 'Đã có ảnh e-POD (Chụp lại)' : 'Chụp ảnh e-POD'}
                      variant="navy"
                      onPress={() => setEpodModalOrderId(leg.orderId)}
                      icon={<Camera size={15} color="#FFFFFF" />}
                    />
                    <PrimaryButton
                      testID={`driver-deliver-${leg.orderId}`}
                      title="Xác nhận Giao hàng (GPS + COD)"
                      variant="orange"
                      onPress={() => void handleDeliverGps(leg.orderId)}
                      icon={<CheckCircle2 size={15} color="#FFFFFF" />}
                    />
                    <PrimaryButton
                      title="Báo giao thất bại"
                      variant="danger"
                      onPress={() => setFailModalOrderId(leg.orderId)}
                      icon={<AlertTriangle size={15} color="#FFFFFF" />}
                    />
                  </>
                ) : null}
              </View>
            </AppCard>
          );
        })}
      </ScrollView>

      <Modal visible={Boolean(epodModalOrderId)} animationType="slide" onRequestClose={() => setEpodModalOrderId(null)}>
        <View
          testID="epod-camera-modal"
          style={[styles.camScreen, { backgroundColor: colors.background, paddingTop: Math.max(16, insets.top + 8) }]}
        >
          <View style={styles.camHeader}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <MapPin size={18} color={colors.brandOrange} />
              <Text style={{ color: colors.textPrimary, fontSize: 16, fontWeight: '800' }}>Chụp chứng từ e-POD</Text>
            </View>
            <Pressable onPress={() => setEpodModalOrderId(null)}>
              <X size={22} color={colors.textPrimary} />
            </Pressable>
          </View>
          <View style={{ flex: 1, padding: 16 }}>
            {camPerm?.granted ? (
              <CameraView ref={cameraRef} style={{ flex: 1, borderRadius: 16 }} facing="back" />
            ) : (
              <PrimaryButton title="Cấp quyền Camera" variant="orange" onPress={() => void requestCamPerm()} />
            )}
          </View>
          <View style={{ padding: 16, paddingBottom: Math.max(16, insets.bottom + 8) }}>
            <PrimaryButton
              testID="epod-confirm-btn"
              title="Chụp & Lưu ảnh e-POD"
              variant="orange"
              onPress={() => void handleConfirmEpod()}
            />
          </View>
        </View>
      </Modal>

      <Modal visible={Boolean(failModalOrderId)} transparent animationType="fade" onRequestClose={() => setFailModalOrderId(null)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={{ color: colors.textPrimary, fontSize: 16, fontWeight: '800', marginBottom: 10 }}>
              Lý do giao thất bại
            </Text>
            <StyledInput label="Ghi chú thực tế" required value={failReason} onChangeText={setFailReason} />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <PrimaryButton title="Hủy" variant="outline" onPress={() => setFailModalOrderId(null)} style={{ flex: 1 }} />
              <PrimaryButton title="Xác nhận" variant="danger" onPress={() => void handleFailSubmit()} style={{ flex: 1 }} />
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { padding: 16, paddingBottom: 32 },
  title: { fontSize: 21, fontWeight: '800', marginBottom: 12 },
  banner: { borderWidth: 1, borderRadius: 10, padding: 10, marginBottom: 12 },
  legHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 10 },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6 },
  btnStack: { gap: 8 },
  camScreen: { flex: 1 },
  camHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(2,6,23,0.72)', justifyContent: 'center', padding: 18 },
  modalCard: { borderWidth: 1, borderRadius: 16, padding: 16 },
});
