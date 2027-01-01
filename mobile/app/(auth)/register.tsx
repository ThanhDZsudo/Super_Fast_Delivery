import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowLeft, CheckCircle2, ShieldAlert, UserPlus } from 'lucide-react-native';
import { useAuthStore } from '../../src/context/AuthStoreContext';
import { useAppTheme } from '../../src/context/ThemeContext';
import { registerSchema, type RegisterFormValues } from '../../src/domain/schemas';
import { applyBackendFieldErrors } from '../../src/services/apiClient';
import { AppCard, FormLabel, PrimaryButton, StyledInput } from '../../src/components/ui/FormLabel';
import { SearchableSelectModal } from '../../src/components/ui/SearchableSelectModal';
import { resolvePostAuthRoute } from '../../src/utils/roleRoute';
import type { CustomerTier, RoadVehicleType } from '../../src/domain/types';

const ROLE_TABS: Array<{ value: 'CUSTOMER' | 'DRIVER' | 'OPERATIONS_STAFF'; label: string }> = [
  { value: 'CUSTOMER', label: 'Khách hàng' },
  { value: 'DRIVER', label: 'Tài xế' },
  { value: 'OPERATIONS_STAFF', label: 'Nhân viên Kho' },
];

const TIER_OPTIONS: Array<{ value: CustomerTier; label: string }> = [
  { value: 'INDIVIDUAL', label: 'Cá nhân' },
  { value: 'SHOP', label: 'Shop TMĐT (8%)' },
  { value: 'ENTERPRISE', label: 'Doanh nghiệp (15%)' },
];

const VEHICLE_OPTIONS: Array<{ value: RoadVehicleType; label: string }> = [
  { value: 'MOTORBIKE', label: 'Xe máy' },
  { value: 'VAN', label: 'Xe Van' },
  { value: 'TRUCK_2T', label: 'Tải 2 Tấn' },
  { value: 'TRUCK_5T', label: 'Tải 5 Tấn' },
  { value: 'TRUCK_CONTAINER', label: 'Container' },
];

export default function RegisterScreen() {
  const router = useRouter();
  const { register, catalog } = useAuthStore();
  const { colors } = useAppTheme();

  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [pendingMessage, setPendingMessage] = useState<string | null>(null);

  const defaultProvinceId = catalog.provinces[0]?.id ?? 'prov-hn';
  const defaultHubId = catalog.hubs[0]?.id ?? 'hub-hn-01';

  const {
    control,
    handleSubmit,
    watch,
    setValue,
    setError,
    formState: { errors },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      role: 'CUSTOMER',
      tier: 'INDIVIDUAL',
      fullName: '',
      email: '',
      phone: '',
      password: '',
      confirmPassword: '',
      companyName: '',
      taxCode: '',
      homeProvinceId: defaultProvinceId,
      assignedHubId: defaultHubId,
      vehicleType: 'VAN',
      plateNumber: '',
      licenseNumber: '',
    },
  });

  const selectedRole = watch('role');
  const selectedTier = watch('tier');
  const selectedProvinceId = watch('homeProvinceId');
  const selectedHubId = watch('assignedHubId');
  const selectedVehicleType = watch('vehicleType');

  const handleSelectRole = (role: 'CUSTOMER' | 'DRIVER' | 'OPERATIONS_STAFF') => {
    setValue('role', role);
    if (role === 'DRIVER' && !selectedProvinceId) {
      setValue('homeProvinceId', defaultProvinceId);
    }
    if (role === 'OPERATIONS_STAFF' && !selectedHubId) {
      setValue('assignedHubId', defaultHubId);
    }
  };

  const onSubmit = handleSubmit(async (values) => {
    setServerError(null);
    setPendingMessage(null);
    setSubmitting(true);
    try {
      const payload: Record<string, unknown> = {
        role: values.role,
        fullName: values.fullName.trim(),
        email: values.email.trim(),
        phone: values.phone.trim(),
        password: values.password,
      };
      if (values.role === 'CUSTOMER') {
        payload.tier = values.tier ?? 'INDIVIDUAL';
        if (values.companyName?.trim()) payload.companyName = values.companyName.trim();
        if (values.taxCode?.trim()) payload.taxCode = values.taxCode.trim();
      } else if (values.role === 'DRIVER') {
        payload.homeProvinceId = values.homeProvinceId || defaultProvinceId;
        payload.vehicleType = values.vehicleType || 'VAN';
        payload.plateNumber = values.plateNumber?.trim().toUpperCase();
        payload.licenseNumber = values.licenseNumber?.trim();
      } else if (values.role === 'OPERATIONS_STAFF') {
        payload.assignedHubId = values.assignedHubId || defaultHubId;
      }

      const res = await register(payload);
      if (!res.token || res.user?.accountStatus === 'PENDING_APPROVAL') {
        setPendingMessage(
          res.message ??
            'Đăng ký thành công! Tài khoản đang chờ Admin thẩm định và kích hoạt trước khi đăng nhập.',
        );
        return;
      }
      router.replace(resolvePostAuthRoute(res.user) as never);
    } catch (err) {
      const msg = applyBackendFieldErrors(err, setError, [
        'email',
        'phone',
        'password',
        'fullName',
        'plateNumber',
        'licenseNumber',
        'assignedHubId',
      ]);
      setServerError(msg ?? 'Đăng ký thất bại.');
    } finally {
      setSubmitting(false);
    }
  });

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <Pressable onPress={() => router.back()} style={styles.backBtn}>
            <ArrowLeft size={16} color={colors.textPrimary} />
            <Text style={[styles.backText, { color: colors.textPrimary }]}>Quay lại Đăng nhập</Text>
          </Pressable>

          <Text style={[styles.title, { color: colors.textPrimary }]}>Đăng ký tài khoản</Text>
          <Text style={[styles.subtitle, { color: colors.textMuted }]}>
            Chọn đúng vai trò tham gia nền tảng Super Fast Delivery (Admin chỉ quản trị trên Web).
          </Text>

          <View style={styles.roleTabs}>
            {ROLE_TABS.map((tab) => {
              const active = selectedRole === tab.value;
              return (
                <Pressable
                  key={tab.value}
                  testID={`register-role-${tab.value}`}
                  onPress={() => handleSelectRole(tab.value)}
                  style={[
                    styles.roleTab,
                    {
                      backgroundColor: active ? colors.brandNavyDark : colors.card,
                      borderColor: active ? colors.brandNavyDark : colors.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.roleTabText,
                      { color: active ? '#FFFFFF' : colors.textSecondary },
                    ]}
                  >
                    {tab.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {pendingMessage ? (
            <AppCard highlighted>
              <View testID="register-pending-banner" style={styles.pendingBox}>
                <CheckCircle2 size={24} color={colors.success} />
                <View style={{ flex: 1, marginLeft: 10 }}>
                  <Text style={[styles.pendingTitle, { color: colors.textPrimary }]}>
                    Hồ sơ đang chờ Admin phê duyệt
                  </Text>
                  <Text style={[styles.pendingDesc, { color: colors.textSecondary }]}>
                    {pendingMessage}
                  </Text>
                </View>
              </View>
              <PrimaryButton
                title="Quay lại màn hình Đăng nhập"
                variant="navy"
                onPress={() => router.replace('/(auth)/login' as never)}
                style={{ marginTop: 14 }}
              />
            </AppCard>
          ) : (
            <AppCard>
              {serverError ? (
                <View
                  style={[
                    styles.errorBanner,
                    { backgroundColor: colors.dangerSoft, borderColor: colors.danger },
                  ]}
                >
                  <ShieldAlert size={16} color={colors.dangerText} />
                  <Text style={[styles.errorText, { color: colors.dangerText }]}>{serverError}</Text>
                </View>
              ) : null}

              <Controller
                control={control}
                name="fullName"
                render={({ field: { value, onChange, onBlur } }) => (
                  <StyledInput
                    testID="register-fullname-input"
                    label="Họ và tên"
                    required
                    value={value}
                    onChangeText={onChange}
                    onBlur={onBlur}
                    placeholder="Nguyễn Văn A"
                    error={errors.fullName?.message}
                  />
                )}
              />

              <Controller
                control={control}
                name="email"
                render={({ field: { value, onChange, onBlur } }) => (
                  <StyledInput
                    testID="register-email-input"
                    label="Email"
                    required
                    value={value}
                    onChangeText={onChange}
                    onBlur={onBlur}
                    autoCapitalize="none"
                    keyboardType="email-address"
                    placeholder="ten@domain.vn"
                    error={errors.email?.message}
                  />
                )}
              />

              <Controller
                control={control}
                name="phone"
                render={({ field: { value, onChange, onBlur } }) => (
                  <StyledInput
                    testID="register-phone-input"
                    label="Số điện thoại (10 số)"
                    required
                    value={value}
                    onChangeText={onChange}
                    onBlur={onBlur}
                    keyboardType="phone-pad"
                    placeholder="0912345678"
                    error={errors.phone?.message}
                  />
                )}
              />

              <Controller
                control={control}
                name="password"
                render={({ field: { value, onChange, onBlur } }) => (
                  <StyledInput
                    testID="register-password-input"
                    label="Mật khẩu"
                    required
                    hint="8–72 ký tự, không khoảng trắng, gồm chữ hoa, chữ thường, số & ký tự đặc biệt"
                    value={value}
                    onChangeText={onChange}
                    onBlur={onBlur}
                    secureTextEntry
                    autoCapitalize="none"
                    placeholder="Ví dụ: Khach@2026!"
                    error={errors.password?.message}
                  />
                )}
              />

              <Controller
                control={control}
                name="confirmPassword"
                render={({ field: { value, onChange, onBlur } }) => (
                  <StyledInput
                    testID="register-confirm-input"
                    label="Xác nhận mật khẩu"
                    required
                    value={value}
                    onChangeText={onChange}
                    onBlur={onBlur}
                    secureTextEntry
                    autoCapitalize="none"
                    placeholder="Nhập lại mật khẩu"
                    error={errors.confirmPassword?.message}
                  />
                )}
              />

              {selectedRole === 'CUSTOMER' ? (
                <View style={styles.section}>
                  <FormLabel label="Hạng khách hàng" required />
                  <View style={styles.chipRow}>
                    {TIER_OPTIONS.map((t) => {
                      const active = selectedTier === t.value;
                      return (
                        <Pressable
                          key={t.value}
                          onPress={() => setValue('tier', t.value)}
                          style={[
                            styles.chip,
                            {
                              backgroundColor: active ? colors.brandOrangeSoft : colors.elevated,
                              borderColor: active ? colors.brandOrange : colors.border,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.chipText,
                              { color: active ? colors.brandOrangeText : colors.textSecondary },
                            ]}
                          >
                            {t.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  {selectedTier === 'ENTERPRISE' ? (
                    <>
                      <Controller
                        control={control}
                        name="companyName"
                        render={({ field: { value, onChange } }) => (
                          <StyledInput
                            label="Tên doanh nghiệp"
                            required
                            value={value ?? ''}
                            onChangeText={onChange}
                            placeholder="Công ty TNHH ABC"
                            error={errors.companyName?.message}
                          />
                        )}
                      />
                      <Controller
                        control={control}
                        name="taxCode"
                        render={({ field: { value, onChange } }) => (
                          <StyledInput
                            label="Mã số thuế"
                            value={value ?? ''}
                            onChangeText={onChange}
                            placeholder="0311907295"
                          />
                        )}
                      />
                    </>
                  ) : null}
                </View>
              ) : null}

              {selectedRole === 'DRIVER' ? (
                <View style={styles.section}>
                  <FormLabel label="Loại phương tiện" required />
                  <View style={styles.chipRow}>
                    {VEHICLE_OPTIONS.map((v) => {
                      const active = selectedVehicleType === v.value;
                      return (
                        <Pressable
                          key={v.value}
                          onPress={() => setValue('vehicleType', v.value)}
                          style={[
                            styles.chip,
                            {
                              backgroundColor: active ? colors.brandBlueSoft : colors.elevated,
                              borderColor: active ? colors.brandNavy : colors.border,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.chipText,
                              { color: active ? colors.brandBlueText : colors.textSecondary },
                            ]}
                          >
                            {v.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  <SearchableSelectModal
                    label="Tỉnh/TP hoạt động chính (34 Tỉnh/TP)"
                    required
                    modalTitle="Chọn Tỉnh/TP hoạt động chính"
                    items={catalog.provinces.map((p) => ({
                      id: p.id,
                      label: p.name,
                      sublabel: p.region === 'NORTH' ? 'Miền Bắc' : p.region === 'CENTRAL' ? 'Miền Trung' : 'Miền Nam',
                    }))}
                    selectedId={selectedProvinceId}
                    onSelect={(id) => setValue('homeProvinceId', id)}
                  />

                  <Controller
                    control={control}
                    name="plateNumber"
                    render={({ field: { value, onChange } }) => (
                      <StyledInput
                        testID="register-plate-input"
                        label="Biển số xe"
                        required
                        value={value ?? ''}
                        onChangeText={onChange}
                        autoCapitalize="characters"
                        placeholder="29H-123.45"
                        error={errors.plateNumber?.message}
                      />
                    )}
                  />

                  <Controller
                    control={control}
                    name="licenseNumber"
                    render={({ field: { value, onChange } }) => (
                      <StyledInput
                        testID="register-license-input"
                        label="Số Giấy phép lái xe (GPLX)"
                        required
                        value={value ?? ''}
                        onChangeText={onChange}
                        placeholder="GPLX-01234567"
                        error={errors.licenseNumber?.message}
                      />
                    )}
                  />
                </View>
              ) : null}

              {selectedRole === 'OPERATIONS_STAFF' ? (
                <View style={styles.section}>
                  <SearchableSelectModal
                    label={`Bưu cục / Kho làm việc (${catalog.hubs.length} điểm)`}
                    required
                    modalTitle="Chọn Bưu cục / Kho làm việc"
                    items={catalog.hubs.map((h) => ({
                      id: h.id,
                      label: h.name,
                      sublabel: `${h.district} • ${h.provinceName} • ${h.address}`,
                    }))}
                    selectedId={selectedHubId}
                    onSelect={(id) => setValue('assignedHubId', id)}
                  />
                </View>
              ) : null}

              <PrimaryButton
                testID="register-submit-btn"
                title="Gửi đăng ký"
                variant="orange"
                loading={submitting}
                onPress={onSubmit}
                icon={<UserPlus size={16} color="#FFFFFF" />}
                style={{ marginTop: 6 }}
              />
            </AppCard>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { padding: 18, paddingBottom: 40 },
  backBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 12 },
  backText: { fontSize: 13.5, fontWeight: '600' },
  title: { fontSize: 22, fontWeight: '800' },
  subtitle: { fontSize: 12.5, marginTop: 4, marginBottom: 14, lineHeight: 18 },
  roleTabs: { flexDirection: 'row', gap: 8, marginBottom: 14 },
  roleTab: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 10,
    alignItems: 'center',
  },
  roleTabText: { fontSize: 12.5, fontWeight: '700' },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 12,
  },
  errorText: { flex: 1, fontSize: 12.5, fontWeight: '600' },
  section: { marginTop: 4 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 11, paddingVertical: 7 },
  chipText: { fontSize: 12, fontWeight: '700' },
  pendingBox: { flexDirection: 'row', alignItems: 'flex-start' },
  pendingTitle: { fontSize: 15, fontWeight: '800', marginBottom: 4 },
  pendingDesc: { fontSize: 13, lineHeight: 19 },
});
