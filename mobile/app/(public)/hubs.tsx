import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Location from 'expo-location';
import { LocateFixed, MapPin } from 'lucide-react-native';
import { useAuthStore } from '../../src/context/AuthStoreContext';
import { useAppTheme } from '../../src/context/ThemeContext';
import { filterHubs } from '../../src/domain/hubFilter';
import { haversineKm } from '../../src/utils/format';
import { AppBadge, AppCard, PrimaryButton } from '../../src/components/ui/FormLabel';
import { ProvinceWardSlashInput } from '../../src/components/ui/ProvinceWardSlashInput';
import { RoadMapWebView } from '../../src/components/maps/RoadMapWebView';

export default function HubsScreen() {
  const { catalog } = useAuthStore();
  const { colors } = useAppTheme();

  const [query, setQuery] = useState('');
  const [selectedProvinceId, setSelectedProvinceId] = useState('ALL');
  const [selectedHubId, setSelectedHubId] = useState<string | null>(null);
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);

  const handleUseMyLocation = async () => {
    setGpsStatus('Đang xác định vị trí GPS...');
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status !== 'granted') {
        setGpsStatus('Chưa được cấp quyền vị trí.');
        return;
      }
      const pos = await Location.getCurrentPositionAsync({});
      setUserCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
      setGpsStatus(
        `Đã định vị (${pos.coords.latitude.toFixed(3)}, ${pos.coords.longitude.toFixed(3)})`,
      );
    } catch {
      setGpsStatus('Không đọc được tọa độ GPS.');
    }
  };

  const filteredWithDistance = useMemo(() => {
    const base = filterHubs(
      catalog.hubs,
      { query, provinceId: selectedProvinceId, district: 'ALL' },
      catalog.provinces,
    );
    const mapped = base.map((h) => ({
      hub: h,
      distanceKm: userCoords ? haversineKm(userCoords.lat, userCoords.lng, h.lat, h.lng) : null,
    }));
    if (userCoords) {
      mapped.sort((a, b) => (a.distanceKm ?? 99999) - (b.distanceKm ?? 99999));
    }
    return mapped;
  }, [catalog.hubs, catalog.provinces, query, selectedProvinceId, userCoords]);

  return (
    <SafeAreaView edges={['top']} style={[styles.safe, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <Text style={[styles.title, { color: colors.textPrimary }]}>
          Mạng lưới {catalog.hubs.length} Bưu cục 34 Tỉnh/TP
        </Text>
        <Text style={[styles.subtitle, { color: colors.textMuted }]}>
          Hỗ trợ tìm theo tên tỉnh cũ/mới và dấu "/" (VD: Bình Thuận / Phan Thiết hoặc Hà Nội / Gia Thụy).
        </Text>

        <ProvinceWardSlashInput
          testID="hubs-slash-input"
          label="Tìm kiếm Tỉnh/TP / Phường/Xã"
          value={query}
          onChangeText={(txt) => {
            setQuery(txt);
            if (!txt.trim()) setSelectedProvinceId('ALL');
          }}
          provinces={catalog.provinces}
          hubs={catalog.hubs}
          onSelectSuggestion={(s) => {
            setQuery(s.formattedValue);
            setSelectedProvinceId(s.provinceId);
          }}
          onClear={() => setSelectedProvinceId('ALL')}
        />

        <View style={styles.gpsRow}>
          <PrimaryButton
            testID="hubs-gps-btn"
            title="Vị trí của tôi (Gần nhất)"
            variant="navy"
            onPress={() => void handleUseMyLocation()}
            icon={<LocateFixed size={16} color="#FFFFFF" />}
            style={{ flex: 1 }}
          />
        </View>
        {gpsStatus ? (
          <Text style={[styles.gpsStatus, { color: colors.brandBlueText }]}>{gpsStatus}</Text>
        ) : null}

        <View style={{ marginVertical: 12 }}>
          <RoadMapWebView
            mode="hubs"
            height={250}
            hubs={filteredWithDistance.map((x) => x.hub)}
            selectedHubId={selectedHubId}
            onSelectHub={setSelectedHubId}
            userLat={userCoords?.lat}
            userLng={userCoords?.lng}
          />
        </View>

        <Text style={[styles.countText, { color: colors.textSecondary }]}>
          Hiển thị {Math.min(filteredWithDistance.length, 40)} / {filteredWithDistance.length} điểm bưu cục
        </Text>

        {filteredWithDistance.slice(0, 40).map(({ hub, distanceKm }) => {
          const active = hub.id === selectedHubId;
          return (
            <Pressable key={hub.id} onPress={() => setSelectedHubId(hub.id)} style={{ marginTop: 10 }}>
              <AppCard highlighted={active}>
                <View style={styles.hubHead}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                    <MapPin size={15} color={hub.hubType === 'PROVINCIAL_HUB' ? colors.brandNavy : colors.brandOrange} />
                    <Text style={[styles.hubName, { color: colors.textPrimary }]} numberOfLines={1}>
                      {hub.name}
                    </Text>
                  </View>
                  {distanceKm != null ? (
                    <AppBadge label={`${distanceKm.toFixed(1)} km`} tone="green" />
                  ) : (
                    <AppBadge label={hub.hubType === 'PROVINCIAL_HUB' ? 'Kho tỉnh' : 'Bưu cục'} tone="blue" />
                  )}
                </View>
                <Text style={[styles.hubMeta, { color: colors.textSecondary }]}>
                  {hub.district} • {hub.provinceName}
                </Text>
                <Text style={[styles.hubAddr, { color: colors.textMuted }]}>{hub.address}</Text>
              </AppCard>
            </Pressable>
          );
        })}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { padding: 16, paddingBottom: 36 },
  title: { fontSize: 21, fontWeight: '800' },
  subtitle: { fontSize: 12.5, marginTop: 4, marginBottom: 12, lineHeight: 18 },
  gpsRow: { flexDirection: 'row', alignItems: 'center' },
  gpsStatus: { fontSize: 12, fontWeight: '600', marginTop: 6 },
  countText: { fontSize: 12.5, fontWeight: '700', marginBottom: 4 },
  hubHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  hubName: { fontSize: 14, fontWeight: '800', flex: 1 },
  hubMeta: { fontSize: 12, fontWeight: '600', marginTop: 4 },
  hubAddr: { fontSize: 12, marginTop: 2 },
});
