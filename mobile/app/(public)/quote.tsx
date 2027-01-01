import React, { useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AlertTriangle, Calculator } from 'lucide-react-native';
import { useAuthStore } from '../../src/context/AuthStoreContext';
import { useAppTheme } from '../../src/context/ThemeContext';
import {
  calculatePricingQuote,
  CARGO_LABELS,
  SPEED_LABELS,
  VEHICLE_LABELS,
} from '../../src/domain/pricing';
import type {
  CargoType,
  CustomerTier,
  PricingModel,
  RoadVehicleType,
  ServiceSpeed,
} from '../../src/domain/types';
import { formatVnd } from '../../src/utils/format';
import { AppBadge, AppCard, FormLabel, StyledInput } from '../../src/components/ui/FormLabel';
import { SearchableSelectModal } from '../../src/components/ui/SearchableSelectModal';

const MODELS: Array<{ value: PricingModel; label: string }> = [
  { value: 'ZONE_WEIGHT', label: 'Khu vực & Kg (GHN)' },
  { value: 'DISTANCE_TIER', label: 'Km tuyến tải' },
  { value: 'TRUCK_CHARTER', label: 'Nguyên chuyến (Lưu Lê)' },
];

const VEHICLES: RoadVehicleType[] = ['MOTORBIKE', 'VAN', 'TRUCK_2T', 'TRUCK_5T', 'TRUCK_CONTAINER'];
const SPEEDS: ServiceSpeed[] = ['EXPRESS', 'FAST', 'STANDARD', 'ECONOMY'];
const CARGOS: CargoType[] = ['NORMAL', 'FRAGILE', 'HIGH_VALUE', 'COLD_CHAIN', 'BULKY'];

function parseDecimalInput(raw: string, fallback: number): number {
  const num = Number(raw.replace(',', '.').trim());
  return Number.isFinite(num) && num > 0 ? num : fallback;
}

export default function QuoteScreen() {
  const { catalog, currentUser } = useAuthStore();
  const { colors } = useAppTheme();

  const [pricingModel, setPricingModel] = useState<PricingModel>('ZONE_WEIGHT');
  const [originProvinceId, setOriginProvinceId] = useState(catalog.provinces[0]?.id ?? 'prov-hn');
  const [destProvinceId, setDestProvinceId] = useState(
    catalog.provinces.find((p) => p.id === 'prov-dn')?.id ?? catalog.provinces[0]?.id ?? 'prov-dn',
  );
  const [vehicleType, setVehicleType] = useState<RoadVehicleType>('TRUCK_2T');
  const [serviceSpeed, setServiceSpeed] = useState<ServiceSpeed>('FAST');
  const [cargoType, setCargoType] = useState<CargoType>('NORMAL');
  const [weightStr, setWeightStr] = useState('5');
  const [lengthStr, setLengthStr] = useState('40');
  const [widthStr, setWidthStr] = useState('30');
  const [heightStr, setHeightStr] = useState('20');
  const [declaredStr, setDeclaredStr] = useState('0');
  const [codStr, setCodStr] = useState('0');
  const [customerTier, setCustomerTier] = useState<CustomerTier>(currentUser?.customerTier ?? 'INDIVIDUAL');

  const provinceItems = useMemo(
    () =>
      catalog.provinces.map((p) => ({
        id: p.id,
        label: p.name,
        sublabel: p.region === 'NORTH' ? 'Miền Bắc' : p.region === 'CENTRAL' ? 'Miền Trung' : 'Miền Nam',
      })),
    [catalog.provinces],
  );

  const quote = useMemo(
    () =>
      calculatePricingQuote(
        {
          originProvinceId,
          destProvinceId,
          lengthCm: parseDecimalInput(lengthStr, 10),
          widthCm: parseDecimalInput(widthStr, 10),
          heightCm: parseDecimalInput(heightStr, 10),
          actualWeightKg: parseDecimalInput(weightStr, 1),
          cargoType,
          serviceSpeed,
          vehicleType,
          pricingModel,
          customerTier,
          declaredValue: Number(declaredStr.replace(/\D/g, '')) || 0,
          codAmount: Number(codStr.replace(/\D/g, '')) || 0,
        },
        catalog.provinces,
        catalog.pricingRules,
        catalog.surchargeConfigs,
      ),
    [
      originProvinceId,
      destProvinceId,
      lengthStr,
      widthStr,
      heightStr,
      weightStr,
      cargoType,
      serviceSpeed,
      vehicleType,
      pricingModel,
      customerTier,
      declaredStr,
      codStr,
      catalog.provinces,
      catalog.pricingRules,
      catalog.surchargeConfigs,
    ],
  );

  return (
    <SafeAreaView edges={['top']} style={[styles.safe, { backgroundColor: colors.background }]}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.titleRow}>
            <Calculator size={20} color={colors.brandOrange} />
            <Text style={[styles.title, { color: colors.textPrimary }]}>Ước tính cước Đường bộ</Text>
          </View>
          <Text style={[styles.subtitle, { color: colors.textMuted }]}>
            Đồng bộ 100% công thức GHN & Lưu Lê với Backend :8080 (tự động chặn xe máy quá khổ / &gt;20km).
          </Text>

          <AppCard style={{ marginBottom: 14 }}>
            <FormLabel label="Chiến lược tính cước" required />
            <View style={styles.chipRow}>
              {MODELS.map((m) => {
                const active = pricingModel === m.value;
                return (
                  <Pressable
                    key={m.value}
                    testID={`quote-model-${m.value}`}
                    onPress={() => setPricingModel(m.value)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? colors.brandNavyDark : colors.elevated,
                        borderColor: active ? colors.brandNavyDark : colors.border,
                      },
                    ]}
                  >
                    <Text style={[styles.chipText, { color: active ? '#FFFFFF' : colors.textSecondary }]}>
                      {m.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <SearchableSelectModal
              label="Tỉnh/TP đi (34 Tỉnh/TP)"
              required
              modalTitle="Chọn Tỉnh/TP gửi"
              items={provinceItems}
              selectedId={originProvinceId}
              onSelect={setOriginProvinceId}
            />

            <SearchableSelectModal
              label="Tỉnh/TP đến (34 Tỉnh/TP)"
              required
              modalTitle="Chọn Tỉnh/TP nhận"
              items={provinceItems}
              selectedId={destProvinceId}
              onSelect={setDestProvinceId}
            />

            <FormLabel label="Phương tiện" required />
            <View style={styles.chipRow}>
              {VEHICLES.map((v) => {
                const active = vehicleType === v;
                return (
                  <Pressable
                    key={v}
                    testID={`quote-vehicle-${v}`}
                    onPress={() => setVehicleType(v)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? colors.brandBlueSoft : colors.elevated,
                        borderColor: active ? colors.brandNavy : colors.border,
                      },
                    ]}
                  >
                    <Text style={[styles.chipText, { color: active ? colors.brandBlueText : colors.textSecondary }]}>
                      {VEHICLE_LABELS[v]}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <FormLabel label="Gói tốc độ" required />
            <View style={styles.chipRow}>
              {SPEEDS.map((s) => {
                const active = serviceSpeed === s;
                return (
                  <Pressable
                    key={s}
                    onPress={() => setServiceSpeed(s)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? colors.brandOrangeSoft : colors.elevated,
                        borderColor: active ? colors.brandOrange : colors.border,
                      },
                    ]}
                  >
                    <Text style={[styles.chipText, { color: active ? colors.brandOrangeText : colors.textSecondary }]}>
                      {SPEED_LABELS[s]}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <FormLabel label="Loại hàng hóa" required />
            <View style={styles.chipRow}>
              {CARGOS.map((c) => {
                const active = cargoType === c;
                return (
                  <Pressable
                    key={c}
                    onPress={() => setCargoType(c)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? colors.brandBlueSoft : colors.elevated,
                        borderColor: active ? colors.brandNavy : colors.border,
                      },
                    ]}
                  >
                    <Text style={[styles.chipText, { color: active ? colors.brandBlueText : colors.textSecondary }]}>
                      {CARGO_LABELS[c]}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.row2}>
              <StyledInput
                testID="quote-weight-input"
                label="Cân nặng (kg)"
                required
                value={weightStr}
                onChangeText={setWeightStr}
                keyboardType="decimal-pad"
                containerStyle={{ flex: 1, marginRight: 8 }}
              />
              <StyledInput
                label="Thu hộ COD (₫)"
                value={codStr}
                onChangeText={setCodStr}
                keyboardType="number-pad"
                containerStyle={{ flex: 1 }}
              />
            </View>

            <View style={styles.row3}>
              <StyledInput label="Dài (cm)" value={lengthStr} onChangeText={setLengthStr} keyboardType="number-pad" containerStyle={{ flex: 1, marginRight: 6 }} />
              <StyledInput label="Rộng (cm)" value={widthStr} onChangeText={setWidthStr} keyboardType="number-pad" containerStyle={{ flex: 1, marginRight: 6 }} />
              <StyledInput label="Cao (cm)" value={heightStr} onChangeText={setHeightStr} keyboardType="number-pad" containerStyle={{ flex: 1 }} />
            </View>

            <StyledInput label="Giá trị khai giá (₫)" value={declaredStr} onChangeText={setDeclaredStr} keyboardType="number-pad" />

            <FormLabel label="Hạng khách hàng" />
            <View style={styles.chipRow}>
              {(['INDIVIDUAL', 'SHOP', 'ENTERPRISE'] as CustomerTier[]).map((t) => {
                const active = customerTier === t;
                return (
                  <Pressable
                    key={t}
                    onPress={() => setCustomerTier(t)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? colors.brandNavyDark : colors.elevated,
                        borderColor: active ? colors.brandNavyDark : colors.border,
                      },
                    ]}
                  >
                    <Text style={[styles.chipText, { color: active ? '#FFFFFF' : colors.textSecondary }]}>
                      {t === 'INDIVIDUAL' ? 'Cá nhân (0%)' : t === 'SHOP' ? 'Shop (-8%)' : 'B2B (-15%)'}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </AppCard>

          {!quote.vehicleCheck.allowed ? (
            <View
              testID="quote-vehicle-blocked"
              style={[styles.warnBox, { backgroundColor: colors.dangerSoft, borderColor: colors.danger }]}
            >
              <AlertTriangle size={18} color={colors.dangerText} />
              <Text style={[styles.warnText, { color: colors.dangerText }]}>
                Phương tiện không hợp lệ: {quote.vehicleCheck.reason}
              </Text>
            </View>
          ) : null}

          <AppCard highlighted>
            <View style={styles.totalRow}>
              <View>
                <Text style={[styles.totalLabel, { color: colors.textMuted }]}>Tổng cước ước tính</Text>
                <Text style={[styles.totalValue, { color: colors.brandOrange }]}>
                  {formatVnd(quote.totalShippingFee)}
                </Text>
              </View>
              <AppBadge label={`ETA ${quote.etaLabel}`} tone="blue" />
            </View>
            <Text style={[styles.breakLine, { color: colors.textSecondary }]}>
              • Cước cơ bản: {formatVnd(quote.baseFreightFee)} • Khoảng cách chuẩn: {quote.standardDistanceKm} km
            </Text>
            <Text style={[styles.breakLine, { color: colors.textSecondary }]}>
              • KL tính cước: {quote.chargeableWeightKg} kg • Nhiên liệu: {formatVnd(quote.fuelSurcharge)}
            </Text>
            <Text style={[styles.breakLine, { color: colors.textSecondary }]}>
              • Chiết khấu: -{formatVnd(quote.discountAmount)} • Bảo hiểm + COD: {formatVnd(quote.insuranceFee + quote.codFee)}
            </Text>
          </AppCard>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { padding: 16, paddingBottom: 36 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { fontSize: 21, fontWeight: '800' },
  subtitle: { fontSize: 12.5, marginTop: 4, marginBottom: 14, lineHeight: 18 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginBottom: 12 },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6 },
  chipText: { fontSize: 12, fontWeight: '700' },
  row2: { flexDirection: 'row' },
  row3: { flexDirection: 'row' },
  warnBox: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 12, padding: 12, marginBottom: 12 },
  warnText: { flex: 1, fontSize: 13, fontWeight: '700' },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  totalLabel: { fontSize: 12, fontWeight: '600' },
  totalValue: { fontSize: 22, fontWeight: '900', marginTop: 2 },
  breakLine: { fontSize: 12.5, marginTop: 3 },
});
