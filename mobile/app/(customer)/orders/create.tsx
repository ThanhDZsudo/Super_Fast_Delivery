import React, { useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AlertTriangle, Sparkles, Truck } from 'lucide-react-native';
import { useAuthStore } from '../../../src/context/AuthStoreContext';
import { useAppTheme } from '../../../src/context/ThemeContext';
import { createOrderSchema } from '../../../src/domain/schemas';
import {
  calculatePricingQuote,
  CARGO_LABELS,
  SPEED_LABELS,
  VEHICLE_LABELS,
} from '../../../src/domain/pricing';
import { apiRequest, applyBackendFieldErrors } from '../../../src/services/apiClient';
import type { CargoType, Order, RoadVehicleType, ServiceSpeed } from '../../../src/domain/types';
import { formatVnd } from '../../../src/utils/format';
import {
  AppBadge,
  AppCard,
  FormLabel,
  PrimaryButton,
  StyledInput,
} from '../../../src/components/ui/FormLabel';
import { ProvinceWardSlashInput } from '../../../src/components/ui/ProvinceWardSlashInput';
import type { z } from 'zod';

type CreateOrderForm = z.infer<typeof createOrderSchema>;
const VEHICLES: RoadVehicleType[] = ['MOTORBIKE', 'VAN', 'TRUCK_2T', 'TRUCK_5T', 'TRUCK_CONTAINER'];
const SPEEDS: ServiceSpeed[] = ['EXPRESS', 'FAST', 'STANDARD', 'ECONOMY'];
const CARGOS: CargoType[] = ['NORMAL', 'FRAGILE', 'HIGH_VALUE', 'COLD_CHAIN', 'BULKY'];

function parseDecimal(raw: string, fallback = 0): number {
  const num = Number(raw.replace(',', '.').trim());
  return Number.isFinite(num) ? num : fallback;
}

export default function CustomerCreateOrderScreen() {
  const router = useRouter();
  const { currentUser, serverBaseUrl, catalog } = useAuthStore();
  const { colors } = useAppTheme();

  const [aiPrompt, setAiPrompt] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [originSlash, setOriginSlash] = useState('');
  const [destSlash, setDestSlash] = useState('');
  const [weightText, setWeightText] = useState('2');
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [createdOrder, setCreatedOrder] = useState<Order | null>(null);

  const {
    control,
    handleSubmit,
    watch,
    setValue,
    setError,
    formState: { errors },
  } = useForm<CreateOrderForm>({
    resolver: zodResolver(createOrderSchema) as never,
    mode: 'onBlur',
    defaultValues: {
      originProvinceId: 'prov-hn',
      destProvinceId: 'prov-dn',
      senderName: currentUser?.fullName ?? 'Shop Đối tác',
      senderPhone: currentUser?.phone ?? '0911000001',
      senderAddress: '',
      receiverName: '',
      receiverPhone: '',
      receiverAddress: '',
      lengthCm: 30,
      widthCm: 20,
      heightCm: 20,
      actualWeightKg: 2,
      cargoType: 'NORMAL',
      serviceSpeed: 'FAST',
      deliveryModel: 'DOOR_TO_DOOR',
      feePayer: 'SENDER',
      vehicleType: 'TRUCK_2T',
      pricingModel: 'ZONE_WEIGHT',
      declaredValue: 0,
      codAmount: 0,
    },
  });

  const vals = watch();
  const quote = useMemo(
    () =>
      calculatePricingQuote(
        {
          originProvinceId: vals.originProvinceId,
          destProvinceId: vals.destProvinceId,
          lengthCm: Number(vals.lengthCm) || 10,
          widthCm: Number(vals.widthCm) || 10,
          heightCm: Number(vals.heightCm) || 10,
          actualWeightKg: Math.max(0.1, Number(vals.actualWeightKg) || 1),
          cargoType: vals.cargoType,
          serviceSpeed: vals.serviceSpeed,
          vehicleType: vals.vehicleType,
          pricingModel: vals.pricingModel,
          customerTier: currentUser?.customerTier ?? 'INDIVIDUAL',
          declaredValue: Number(vals.declaredValue) || 0,
          codAmount: Number(vals.codAmount) || 0,
        },
        catalog.provinces,
        catalog.pricingRules,
        catalog.surchargeConfigs,
      ),
    [vals, currentUser?.customerTier, catalog.provinces, catalog.pricingRules, catalog.surchargeConfigs],
  );

  const handleAiParse = async () => {
    if (!aiPrompt.trim()) return;
    setAiBusy(true);
    setServerError(null);
    try {
      const parsed = await apiRequest<Record<string, unknown>>(serverBaseUrl, '/api/ai/parse-order', {
        method: 'POST',
        body: { text: aiPrompt.trim() },
      });
      if (typeof parsed.originProvinceId === 'string') setValue('originProvinceId', parsed.originProvinceId);
      if (typeof parsed.destProvinceId === 'string') setValue('destProvinceId', parsed.destProvinceId);
      if (typeof parsed.receiverName === 'string') setValue('receiverName', parsed.receiverName);
      if (typeof parsed.receiverPhone === 'string') setValue('receiverPhone', parsed.receiverPhone);
      if (typeof parsed.receiverAddress === 'string') setValue('receiverAddress', parsed.receiverAddress);
      if (typeof parsed.actualWeightKg === 'number') {
        setValue('actualWeightKg', parsed.actualWeightKg);
        setWeightText(String(parsed.actualWeightKg));
      }
      if (typeof parsed.codAmount === 'number') setValue('codAmount', parsed.codAmount);
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'AI bóc tách tạm thời không khả dụng.');
    } finally {
      setAiBusy(false);
    }
  };

  const onSubmit = handleSubmit(async (formValues) => {
    if (!quote.vehicleCheck.allowed) {
      setServerError(quote.vehicleCheck.reason ?? 'Phương tiện không hợp lệ cho kiện hàng này.');
      return;
    }
    setServerError(null);
    setCreatedOrder(null);
    setSubmitting(true);
    try {
      const res = await apiRequest<Order>(serverBaseUrl, '/api/orders', {
        method: 'POST',
        body: formValues,
      });
      setCreatedOrder(res);
    } catch (err) {
      const msg = applyBackendFieldErrors(err, setError, [
        'vehicleType',
        'senderPhone',
        'receiverPhone',
        'senderAddress',
        'receiverAddress',
      ]);
      setServerError(msg ?? 'Tạo đơn thất bại.');
    } finally {
      setSubmitting(false);
    }
  });

  return (
    <SafeAreaView edges={['top']} style={[styles.safe, { backgroundColor: colors.background }]}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <Text style={[styles.title, { color: colors.textPrimary }]}>Tạo vận đơn Đường bộ</Text>

          <AppCard style={{ marginBottom: 12 }}>
            <StyledInput
              testID="create-ai-input"
              label="Bóc tách nhanh bằng AI"
              value={aiPrompt}
              onChangeText={setAiPrompt}
              placeholder="VD: Giao 5kg từ HN vào 123 Lê Duẩn Đà Nẵng cho anh Nam 0987654321 COD 1tr2"
              multiline
            />
            <PrimaryButton
              testID="create-ai-parse-btn"
              title="AI điền tự động vào biểu mẫu"
              variant="navy"
              loading={aiBusy}
              onPress={() => void handleAiParse()}
              icon={<Sparkles size={15} color="#FFFFFF" />}
            />
          </AppCard>

          <AppCard>
            {serverError ? (
              <View style={[styles.errBox, { backgroundColor: colors.dangerSoft, borderColor: colors.danger }]}>
                <Text style={{ color: colors.dangerText, fontSize: 12.5, fontWeight: '700' }}>
                  {serverError}
                </Text>
              </View>
            ) : null}

            {createdOrder ? (
              <View style={[styles.errBox, { backgroundColor: colors.successSoft, borderColor: colors.success }]}>
                <Text style={{ color: colors.successText, fontSize: 13, fontWeight: '800' }}>
                  Đã tạo đơn thành công: {createdOrder.waybillCode} ({formatVnd(createdOrder.totalShippingFee)})
                </Text>
                <PrimaryButton
                  title="Xem danh sách đơn"
                  variant="outline"
                  onPress={() => router.push('/(customer)/orders' as never)}
                  style={{ marginTop: 8 }}
                />
              </View>
            ) : null}

            <ProvinceWardSlashInput
              label="Tìm nhanh Tỉnh/TP gửi / Phường"
              required
              value={originSlash}
              onChangeText={setOriginSlash}
              provinces={catalog.provinces}
              hubs={catalog.hubs}
              onSelectSuggestion={(s) => {
                setOriginSlash(s.formattedValue);
                setValue('originProvinceId', s.provinceId);
              }}
            />
            <Controller
              control={control}
              name="senderName"
              render={({ field: { value, onChange } }) => (
                <StyledInput label="Tên người gửi" required value={value} onChangeText={onChange} error={errors.senderName?.message} />
              )}
            />
            <Controller
              control={control}
              name="senderPhone"
              render={({ field: { value, onChange } }) => (
                <StyledInput label="SĐT người gửi" required value={value} onChangeText={onChange} keyboardType="phone-pad" error={errors.senderPhone?.message} />
              )}
            />
            <Controller
              control={control}
              name="senderAddress"
              render={({ field: { value, onChange } }) => (
                <StyledInput
                  testID="create-sender-addr-input"
                  label="Địa chỉ lấy hàng"
                  required
                  value={value}
                  onChangeText={onChange}
                  placeholder="Số nhà, tên đường..."
                  error={errors.senderAddress?.message}
                />
              )}
            />

            <ProvinceWardSlashInput
              label="Tìm nhanh Tỉnh/TP nhận / Phường"
              required
              value={destSlash}
              onChangeText={setDestSlash}
              provinces={catalog.provinces}
              hubs={catalog.hubs}
              onSelectSuggestion={(s) => {
                setDestSlash(s.formattedValue);
                setValue('destProvinceId', s.provinceId);
              }}
            />
            <Controller
              control={control}
              name="receiverName"
              render={({ field: { value, onChange } }) => (
                <StyledInput
                  label="Tên người nhận"
                  required
                  value={value}
                  onChangeText={onChange}
                  error={errors.receiverName?.message}
                />
              )}
            />
            <Controller
              control={control}
              name="receiverPhone"
              render={({ field: { value, onChange } }) => (
                <StyledInput
                  label="Số điện thoại người nhận"
                  required
                  value={value}
                  onChangeText={onChange}
                  keyboardType="phone-pad"
                  error={errors.receiverPhone?.message}
                />
              )}
            />
            <Controller
              control={control}
              name="receiverAddress"
              render={({ field: { value, onChange } }) => (
                <StyledInput
                  label="Địa chỉ giao hàng"
                  required
                  value={value}
                  onChangeText={onChange}
                  error={errors.receiverAddress?.message}
                />
              )}
            />

            <View style={{ flexDirection: 'row', gap: 8 }}>
              <StyledInput
                testID="create-weight-input"
                label="Khối lượng (kg)"
                required
                value={weightText}
                onChangeText={(raw) => {
                  setWeightText(raw);
                  setValue('actualWeightKg', parseDecimal(raw, 0));
                }}
                keyboardType="decimal-pad"
                containerStyle={{ flex: 1 }}
                error={errors.actualWeightKg?.message}
              />
              <Controller
                control={control}
                name="codAmount"
                render={({ field: { value, onChange } }) => (
                  <StyledInput
                    label="Thu hộ COD (₫)"
                    value={String(value)}
                    onChangeText={(t) => onChange(Number(t.replace(/\D/g, '')) || 0)}
                    keyboardType="number-pad"
                    containerStyle={{ flex: 1 }}
                    error={errors.codAmount?.message}
                  />
                )}
              />
            </View>

            <View style={{ flexDirection: 'row', gap: 6 }}>
              <Controller
                control={control}
                name="lengthCm"
                render={({ field: { value, onChange } }) => (
                  <StyledInput label="Dài (cm)" value={String(value)} onChangeText={(t) => onChange(Number(t.replace(/\D/g, '')) || 1)} keyboardType="number-pad" containerStyle={{ flex: 1 }} />
                )}
              />
              <Controller
                control={control}
                name="widthCm"
                render={({ field: { value, onChange } }) => (
                  <StyledInput label="Rộng (cm)" value={String(value)} onChangeText={(t) => onChange(Number(t.replace(/\D/g, '')) || 1)} keyboardType="number-pad" containerStyle={{ flex: 1 }} />
                )}
              />
              <Controller
                control={control}
                name="heightCm"
                render={({ field: { value, onChange } }) => (
                  <StyledInput label="Cao (cm)" value={String(value)} onChangeText={(t) => onChange(Number(t.replace(/\D/g, '')) || 1)} keyboardType="number-pad" containerStyle={{ flex: 1 }} />
                )}
              />
            </View>

            <FormLabel label="Gói tốc độ & Hàng hóa" required />
            <View style={styles.chipRow}>
              {SPEEDS.map((s) => (
                <Pressable
                  key={s}
                  onPress={() => setValue('serviceSpeed', s)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: vals.serviceSpeed === s ? colors.brandOrangeSoft : colors.elevated,
                      borderColor: vals.serviceSpeed === s ? colors.brandOrange : colors.border,
                    },
                  ]}
                >
                  <Text style={[styles.chipText, { color: vals.serviceSpeed === s ? colors.brandOrangeText : colors.textSecondary }]}>
                    {SPEED_LABELS[s]}
                  </Text>
                </Pressable>
              ))}
            </View>
            <View style={styles.chipRow}>
              {CARGOS.map((c) => (
                <Pressable
                  key={c}
                  onPress={() => setValue('cargoType', c)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: vals.cargoType === c ? colors.brandBlueSoft : colors.elevated,
                      borderColor: vals.cargoType === c ? colors.brandNavy : colors.border,
                    },
                  ]}
                >
                  <Text style={[styles.chipText, { color: vals.cargoType === c ? colors.brandBlueText : colors.textSecondary }]}>
                    {CARGO_LABELS[c]}
                  </Text>
                </Pressable>
              ))}
            </View>

            <FormLabel label="Phương tiện vận chuyển" required />
            <View style={styles.chipRow}>
              {VEHICLES.map((v) => {
                const active = vals.vehicleType === v;
                return (
                  <Pressable
                    key={v}
                    testID={`create-vehicle-${v}`}
                    onPress={() => setValue('vehicleType', v)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? colors.brandNavyDark : colors.elevated,
                        borderColor: active ? colors.brandNavyDark : colors.border,
                      },
                    ]}
                  >
                    <Text style={[styles.chipText, { color: active ? '#FFFFFF' : colors.textSecondary }]}>
                      {VEHICLE_LABELS[v]}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {!quote.vehicleCheck.allowed ? (
              <View
                testID="create-motorbike-blocked"
                style={[styles.warnBox, { backgroundColor: colors.dangerSoft, borderColor: colors.danger }]}
              >
                <AlertTriangle size={16} color={colors.dangerText} />
                <Text style={{ flex: 1, color: colors.dangerText, fontSize: 12.5, fontWeight: '700' }}>
                  {quote.vehicleCheck.reason}
                </Text>
              </View>
            ) : null}

            <View style={styles.quoteSummary}>
              <AppBadge label={`Tổng cước dự kiến: ${formatVnd(quote.totalShippingFee)}`} tone="orange" />
            </View>

            <PrimaryButton
              testID="create-submit-btn"
              title="Tạo vận đơn & Gửi kho gốc"
              variant="orange"
              loading={submitting}
              disabled={!quote.vehicleCheck.allowed}
              onPress={onSubmit}
              icon={<Truck size={16} color="#FFFFFF" />}
            />
          </AppCard>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { padding: 16, paddingBottom: 36 },
  title: { fontSize: 21, fontWeight: '800', marginBottom: 12 },
  errBox: { borderWidth: 1, borderRadius: 12, padding: 10, marginBottom: 12 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginBottom: 12 },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6 },
  chipText: { fontSize: 12, fontWeight: '700' },
  warnBox: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 10, padding: 10, marginBottom: 10 },
  quoteSummary: { marginBottom: 12 },
});
