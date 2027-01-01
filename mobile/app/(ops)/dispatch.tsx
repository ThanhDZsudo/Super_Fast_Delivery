import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Layers } from 'lucide-react-native';
import { useAuthStore } from '../../src/context/AuthStoreContext';
import { useAppTheme } from '../../src/context/ThemeContext';
import { useB2b2cSync } from '../../src/hooks/useB2b2cSync';
import { apiRequest } from '../../src/services/apiClient';
import type { ManifestDto } from '../../src/domain/types';
import { AppBadge, AppCard, FormLabel, PrimaryButton } from '../../src/components/ui/FormLabel';
import { SearchableSelectModal } from '../../src/components/ui/SearchableSelectModal';

export default function OpsDispatchScreen() {
  const { serverBaseUrl, currentUser, catalog } = useAuthStore();
  const { colors } = useAppTheme();
  const { orderSummaries, driverProfiles, driverUsers, hubStocks } = useB2b2cSync();

  const [manifests, setManifests] = useState<ManifestDto[]>([]);
  const [banner, setBanner] = useState<string | null>(null);
  const [destHubId, setDestHubId] = useState('hub-dn-01');
  const [selectedDriverId, setSelectedDriverId] = useState('');
  const [selectedOrderIds, setSelectedOrderIds] = useState<string[]>([]);

  const loadManifests = useCallback(async () => {
    try {
      const list = await apiRequest<ManifestDto[]>(serverBaseUrl, '/api/ops/manifests');
      setManifests(list);
    } catch {
      // ignore
    }
  }, [serverBaseUrl]);

  useEffect(() => {
    void loadManifests();
  }, [loadManifests]);

  const eligibleOrders = useMemo(
    () =>
      Object.values(orderSummaries).filter(
        (o) =>
          o.status === 'IN_ORIGIN_HUB' ||
          o.status === 'CREATED' ||
          o.status === 'PICKUP_REQUESTED' ||
          o.status === 'PICKED_UP',
      ),
    [orderSummaries],
  );

  const truckDrivers = useMemo(
    () => driverProfiles.filter((d) => d.vehicleType !== 'MOTORBIKE'),
    [driverProfiles],
  );

  const activeDriverId = selectedDriverId || truckDrivers[0]?.id || '';
  const originHubId = currentUser?.assignedHubId ?? Object.keys(hubStocks)[0] ?? catalog.hubs[0]?.id ?? 'hub-hn-01';

  const destHubOptions = useMemo(
    () =>
      catalog.hubs
        .filter((h) => h.id !== originHubId)
        .map((h) => ({
          id: h.id,
          label: h.name,
          sublabel: `${h.district} • ${h.provinceName}`,
        })),
    [catalog.hubs, originHubId],
  );

  const driverOptions = useMemo(
    () =>
      truckDrivers.map((d) => {
        const user = driverUsers.find((u) => u.id === d.userId);
        return {
          id: d.id,
          label: `${user?.fullName ?? d.plateNumber} (${d.vehicleType})`,
          sublabel: `${d.plateNumber} • Tải tối đa ${d.maxWeightKg} kg`,
        };
      }),
    [truckDrivers, driverUsers],
  );

  const handleToggleOrder = (id: string) => {
    setSelectedOrderIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const handleCreateManifest = async () => {
    const orderIdsToUse =
      selectedOrderIds.length > 0
        ? selectedOrderIds
        : eligibleOrders.slice(0, 5).map((o) => o.id);
    if (!activeDriverId || orderIdsToUse.length === 0) {
      setBanner('Cần chọn Tài xế xe tải/van và ít nhất 1 vận đơn tại kho.');
      return;
    }
    try {
      await apiRequest(serverBaseUrl, '/api/ops/manifests', {
        method: 'POST',
        body: {
          originHubId,
          destHubId,
          driverId: activeDriverId,
          orderIds: orderIdsToUse,
        },
      });
      setSelectedOrderIds([]);
      setBanner('Đã đóng gói Bảng kê mới.');
      await loadManifests();
    } catch (err) {
      setBanner(err instanceof Error ? err.message : 'Không thể tạo Bảng kê.');
    }
  };

  const handleManifestAction = async (id: string, action: 'seal' | 'arrive') => {
    try {
      const res = await apiRequest<{ manifest?: ManifestDto }>(
        serverBaseUrl,
        `/api/ops/manifests/${encodeURIComponent(id)}/${action}`,
        { method: 'POST' },
      );
      if (res.manifest) {
        setManifests((prev) => prev.map((m) => (m.id === id ? res.manifest! : m)));
      } else {
        await loadManifests();
      }
      setBanner(action === 'seal' ? 'Đã niêm phong & xuất bến.' : 'Đã xác nhận Bảng kê cập bến.');
    } catch (err) {
      setBanner(err instanceof Error ? err.message : 'Cập nhật Bảng kê thất bại.');
    }
  };

  return (
    <SafeAreaView edges={['top']} style={[styles.safe, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.titleRow}>
          <Layers size={20} color={colors.brandNavy} />
          <Text style={[styles.title, { color: colors.textPrimary }]}>Điều phối Bảng kê Liên tỉnh</Text>
        </View>

        {banner ? (
          <View style={[styles.banner, { backgroundColor: colors.brandBlueSoft, borderColor: colors.border }]}>
            <Text style={{ color: colors.brandBlueText, fontSize: 12.5, fontWeight: '700' }}>{banner}</Text>
          </View>
        ) : null}

        <AppCard style={{ marginBottom: 14 }}>
          <SearchableSelectModal
            label="Kho đích nhận hàng"
            required
            modalTitle="Chọn Kho / Bưu cục đích"
            items={destHubOptions}
            selectedId={destHubId}
            onSelect={setDestHubId}
          />
          <SearchableSelectModal
            label="Tài xế xe tải / Van"
            required
            modalTitle="Chọn Tài xế chạy tuyến"
            items={driverOptions}
            selectedId={activeDriverId}
            onSelect={setSelectedDriverId}
          />

          <FormLabel label={`Vận đơn sẵn sàng đóng gói (${eligibleOrders.length})`} />
          <View style={styles.chipRow}>
            {eligibleOrders.slice(0, 12).map((o) => {
              const checked = selectedOrderIds.includes(o.id);
              return (
                <Pressable
                  key={o.id}
                  onPress={() => handleToggleOrder(o.id)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: checked ? colors.brandOrangeSoft : colors.elevated,
                      borderColor: checked ? colors.brandOrange : colors.border,
                    },
                  ]}
                >
                  <Text style={{ color: checked ? colors.brandOrangeText : colors.textSecondary, fontSize: 11.5, fontWeight: '700' }}>
                    {o.waybillCode} ({o.chargeableWeightKg}kg)
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <PrimaryButton
            title={`Tạo Bảng kê (${selectedOrderIds.length || Math.min(5, eligibleOrders.length)} đơn)`}
            variant="navy"
            onPress={() => void handleCreateManifest()}
          />
        </AppCard>

        {manifests.map((m) => (
          <AppCard key={m.id} style={{ marginBottom: 12 }}>
            <View style={styles.cardHead}>
              <Text style={{ color: colors.textPrimary, fontSize: 15.5, fontWeight: '800' }}>
                {m.manifestCode}
              </Text>
              <AppBadge
                label={m.status}
                tone={m.status === 'ARRIVED' ? 'green' : m.status === 'IN_TRANSIT' ? 'orange' : 'blue'}
              />
            </View>
            <Text style={{ color: colors.textSecondary, fontSize: 12.5, marginVertical: 4 }}>
              Tài xế: {m.driverName} • {m.vehiclePlate} ({m.vehicleType})
            </Text>

            <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
              {m.status === 'PACKING' ? (
                <PrimaryButton
                  testID={`ops-seal-${m.id}`}
                  title="Niêm phong & Xuất bến"
                  variant="orange"
                  onPress={() => void handleManifestAction(m.id, 'seal')}
                  style={{ flex: 1 }}
                />
              ) : null}
              {m.status === 'IN_TRANSIT' ? (
                <PrimaryButton
                  testID={`ops-arrive-${m.id}`}
                  title="Xác nhận Cập bến"
                  variant="navy"
                  onPress={() => void handleManifestAction(m.id, 'arrive')}
                  style={{ flex: 1 }}
                />
              ) : null}
            </View>
          </AppCard>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { padding: 16, paddingBottom: 32 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  title: { fontSize: 20, fontWeight: '800' },
  banner: { borderWidth: 1, borderRadius: 10, padding: 10, marginBottom: 12 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 12 },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6 },
  cardHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
});
