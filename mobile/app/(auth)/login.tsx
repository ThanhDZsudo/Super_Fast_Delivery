import React, { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowLeft, Eye, EyeOff, Lock, Settings, ShieldAlert } from 'lucide-react-native';
import { useAuthStore } from '../../src/context/AuthStoreContext';
import { usePrivacyConsent } from '../../src/context/PrivacyConsentContext';
import { useAppTheme } from '../../src/context/ThemeContext';
import { loginSchema, type LoginFormValues } from '../../src/domain/schemas';
import { applyBackendFieldErrors } from '../../src/services/apiClient';
import { AppBadge, AppCard, PrimaryButton, StyledInput } from '../../src/components/ui/FormLabel';
import { resolvePostAuthRoute } from '../../src/utils/roleRoute';

export default function LoginScreen() {
  const router = useRouter();
  const { login, serverBaseUrl } = useAuthStore();
  const { isSessionPersistenceAllowed, openPreferencesModal } = usePrivacyConsent();
  const { colors } = useAppTheme();

  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    control,
    handleSubmit,
    setValue,
    setError,
    formState: { errors },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      identifier: '',
      password: '',
      rememberMe: isSessionPersistenceAllowed,
    },
  });

  useEffect(() => {
    setValue('rememberMe', isSessionPersistenceAllowed);
  }, [isSessionPersistenceAllowed, setValue]);

  const onSubmit = handleSubmit(async (values) => {
    setServerError(null);
    setSubmitting(true);
    try {
      const user = await login(
        values.identifier,
        values.password,
        isSessionPersistenceAllowed ? Boolean(values.rememberMe) : false,
      );
      router.replace(resolvePostAuthRoute(user) as never);
    } catch (err) {
      const msg = applyBackendFieldErrors(err, setError, ['identifier', 'password']);
      setServerError(msg ?? 'Đăng nhập thất bại.');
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
          <View style={styles.topRow}>
            <Pressable
              onPress={() => router.replace('/(public)' as never)}
              style={[styles.iconPill, { backgroundColor: colors.card, borderColor: colors.border }]}
            >
              <ArrowLeft size={16} color={colors.textPrimary} />
              <Text style={[styles.topLink, { color: colors.textPrimary }]}>Cổng công khai</Text>
            </Pressable>

            <Pressable
              onPress={() => router.push('/settings' as never)}
              style={[styles.iconPill, { backgroundColor: colors.card, borderColor: colors.border }]}
            >
              <Settings size={15} color={colors.textSecondary} />
              <Text style={[styles.topLink, { color: colors.textSecondary }]}>Kết nối</Text>
            </Pressable>
          </View>

          <View style={styles.heroHeader}>
            <AppBadge label="SUPER FAST DELIVERY • MOBILE" tone="orange" />
            <Text style={[styles.title, { color: colors.textPrimary }]}>Đăng nhập hệ thống</Text>
            <Text style={[styles.subtitle, { color: colors.textMuted }]}>
              Dành cho Khách hàng, Tài xế và Nhân viên Kho. Backend: {serverBaseUrl}
            </Text>
          </View>

          <AppCard>
            {serverError ? (
              <View
                style={[
                  styles.errorBanner,
                  { backgroundColor: colors.dangerSoft, borderColor: colors.danger },
                ]}
              >
                <ShieldAlert size={16} color={colors.dangerText} />
                <Text style={[styles.errorBannerText, { color: colors.dangerText }]}>
                  {serverError}
                </Text>
              </View>
            ) : null}

            <Controller
              control={control}
              name="identifier"
              render={({ field: { value, onChange, onBlur } }) => (
                <StyledInput
                  testID="login-identifier-input"
                  label="Email hoặc Số điện thoại"
                  required
                  value={value}
                  onChangeText={onChange}
                  onBlur={onBlur}
                  autoCapitalize="none"
                  keyboardType="email-address"
                  placeholder="khachhang@congty.vn hoặc 0912345678"
                  error={errors.identifier?.message}
                />
              )}
            />

            <Controller
              control={control}
              name="password"
              render={({ field: { value, onChange, onBlur } }) => (
                <StyledInput
                  testID="login-password-input"
                  label="Mật khẩu"
                  required
                  value={value}
                  onChangeText={onChange}
                  onBlur={onBlur}
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  placeholder="Nhập mật khẩu tài khoản"
                  error={errors.password?.message}
                  rightElement={
                    <Pressable onPress={() => setShowPassword((v) => !v)} hitSlop={8}>
                      {showPassword ? (
                        <EyeOff size={18} color={colors.textMuted} />
                      ) : (
                        <Eye size={18} color={colors.textMuted} />
                      )}
                    </Pressable>
                  }
                />
              )}
            />

            <View style={[styles.rememberRow, { borderColor: colors.border }]}>
              <View style={{ flex: 1, paddingRight: 10 }}>
                <Text style={[styles.rememberTitle, { color: colors.textPrimary }]}>
                  Ghi nhớ đăng nhập
                </Text>
                {!isSessionPersistenceAllowed ? (
                  <Pressable onPress={openPreferencesModal}>
                    <Text style={[styles.rememberNote, { color: colors.warningText }]}>
                      Chế độ Chỉ thiết yếu: đóng app sẽ đăng xuất (không lưu phiên). Chạm để bật lại.
                    </Text>
                  </Pressable>
                ) : (
                  <Text style={[styles.rememberNote, { color: colors.textMuted }]}>
                    Lưu JWT an toàn trong Expo SecureStore.
                  </Text>
                )}
              </View>
              <Controller
                control={control}
                name="rememberMe"
                render={({ field: { value, onChange } }) => (
                  <Switch
                    testID="login-remember-switch"
                    value={isSessionPersistenceAllowed ? Boolean(value) : false}
                    disabled={!isSessionPersistenceAllowed}
                    onValueChange={onChange}
                  />
                )}
              />
            </View>

            <PrimaryButton
              testID="login-submit-btn"
              title="Đăng nhập"
              variant="orange"
              loading={submitting}
              onPress={onSubmit}
              icon={<Lock size={16} color="#FFFFFF" />}
              style={{ marginTop: 8 }}
            />

            <View style={styles.footerLinks}>
              <Pressable onPress={() => router.push('/(auth)/forgot-password' as never)}>
                <Text style={[styles.linkText, { color: colors.brandNavy }]}>Quên mật khẩu?</Text>
              </Pressable>
              <Pressable onPress={() => router.push('/(auth)/register' as never)}>
                <Text style={[styles.linkText, { color: colors.brandOrangeText }]}>
                  Đăng ký tài khoản mới
                </Text>
              </Pressable>
            </View>
          </AppCard>

          <View style={[styles.roleNotice, { backgroundColor: colors.brandBlueSoft, borderColor: colors.border }]}>
            <Text style={[styles.roleNoticeTitle, { color: colors.brandBlueText }]}>
              Phân quyền rõ ràng trên Mobile
            </Text>
            <Text style={[styles.roleNoticeBody, { color: colors.textSecondary }]}>
              • Khách hàng (CUSTOMER) dùng ngay sau đăng ký.{'\n'}
              • Tài xế (DRIVER) & Nhân viên Kho (OPERATIONS_STAFF) cần Admin duyệt trước khi đăng nhập.{'\n'}
              • Quản trị viên (Admin / Sub-Admin) thao tác độc quyền trên cổng Web.
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { padding: 18, paddingBottom: 40 },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 18,
  },
  iconPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  topLink: { fontSize: 12.5, fontWeight: '600' },
  heroHeader: { marginBottom: 16 },
  title: { fontSize: 24, fontWeight: '800', marginTop: 10 },
  subtitle: { fontSize: 13, marginTop: 4, lineHeight: 18 },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 12,
  },
  errorBannerText: { flex: 1, fontSize: 12.5, fontWeight: '600' },
  rememberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    marginTop: 2,
  },
  rememberTitle: { fontSize: 13.5, fontWeight: '700' },
  rememberNote: { fontSize: 11.5, marginTop: 2, lineHeight: 16 },
  footerLinks: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 16,
  },
  linkText: { fontSize: 13, fontWeight: '700' },
  roleNotice: {
    marginTop: 16,
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
  },
  roleNoticeTitle: { fontSize: 13, fontWeight: '800', marginBottom: 4 },
  roleNoticeBody: { fontSize: 12, lineHeight: 18 },
});
