import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowLeft, CheckCircle2, KeyRound, Mail, ShieldAlert } from 'lucide-react-native';
import { useAuthStore } from '../../src/context/AuthStoreContext';
import { useAppTheme } from '../../src/context/ThemeContext';
import {
  forgotPasswordSchema,
  resetPasswordOtpSchema,
} from '../../src/domain/schemas';
import { apiRequest, applyBackendFieldErrors } from '../../src/services/apiClient';
import { AppCard, PrimaryButton, StyledInput } from '../../src/components/ui/FormLabel';
import type { z } from 'zod';

type EmailForm = z.infer<typeof forgotPasswordSchema>;
type ResetForm = z.infer<typeof resetPasswordOtpSchema>;

export default function ForgotPasswordScreen() {
  const router = useRouter();
  const { serverBaseUrl } = useAuthStore();
  const { colors } = useAppTheme();

  const [step, setStep] = useState<1 | 2>(1);
  const [targetEmail, setTargetEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const emailForm = useForm<EmailForm>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
  });

  const resetForm = useForm<ResetForm>({
    resolver: zodResolver(resetPasswordOtpSchema),
    defaultValues: { otp: '', newPassword: '', confirmPassword: '' },
  });

  const handleRequestOtp = emailForm.handleSubmit(async (values) => {
    setServerError(null);
    setLoading(true);
    try {
      await apiRequest<{ message: string }>(serverBaseUrl, '/api/auth/forgot-password', {
        method: 'POST',
        body: { email: values.email.trim() },
        skipAuth: true,
      });
      setTargetEmail(values.email.trim());
      setStep(2);
    } catch (err) {
      const msg = applyBackendFieldErrors(err, emailForm.setError, ['email']);
      setServerError(msg ?? 'Không thể gửi mã OTP.');
    } finally {
      setLoading(false);
    }
  });

  const handleConfirmReset = resetForm.handleSubmit(async (values) => {
    setServerError(null);
    setLoading(true);
    try {
      const res = await apiRequest<{ message: string }>(serverBaseUrl, '/api/auth/reset-password', {
        method: 'POST',
        body: {
          email: targetEmail,
          otp: values.otp.trim(),
          newPassword: values.newPassword,
        },
        skipAuth: true,
      });
      setSuccessMsg(res.message ?? 'Đặt lại mật khẩu thành công.');
    } catch (err) {
      const msg = applyBackendFieldErrors(err, resetForm.setError, ['otp', 'newPassword']);
      setServerError(msg ?? 'Xác thực OTP thất bại.');
    } finally {
      setLoading(false);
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

          <Text style={[styles.title, { color: colors.textPrimary }]}>Khôi phục mật khẩu OTP</Text>
          <Text style={[styles.subtitle, { color: colors.textMuted }]}>
            Bước {step}/2 • Mã OTP 6 chữ số được gửi từ hộp thư CSKH Gmail và khóa sau 5 lần nhập sai.
          </Text>

          <AppCard>
            {serverError ? (
              <View
                style={[
                  styles.banner,
                  { backgroundColor: colors.dangerSoft, borderColor: colors.danger },
                ]}
              >
                <ShieldAlert size={16} color={colors.dangerText} />
                <Text style={[styles.bannerText, { color: colors.dangerText }]}>{serverError}</Text>
              </View>
            ) : null}

            {successMsg ? (
              <View>
                <View
                  style={[
                    styles.banner,
                    { backgroundColor: colors.successSoft, borderColor: colors.success },
                  ]}
                >
                  <CheckCircle2 size={18} color={colors.success} />
                  <Text style={[styles.bannerText, { color: colors.successText }]}>{successMsg}</Text>
                </View>
                <PrimaryButton
                  title="Đăng nhập bằng mật khẩu mới"
                  variant="orange"
                  onPress={() => router.replace('/(auth)/login' as never)}
                />
              </View>
            ) : step === 1 ? (
              <>
                <Controller
                  control={emailForm.control}
                  name="email"
                  render={({ field: { value, onChange } }) => (
                    <StyledInput
                      testID="forgot-email-input"
                      label="Email tài khoản đã đăng ký"
                      required
                      value={value}
                      onChangeText={onChange}
                      autoCapitalize="none"
                      keyboardType="email-address"
                      placeholder="khachhang@congty.vn"
                      error={emailForm.formState.errors.email?.message}
                    />
                  )}
                />
                <PrimaryButton
                  testID="forgot-send-otp-btn"
                  title="Gửi mã OTP qua Gmail"
                  variant="orange"
                  loading={loading}
                  onPress={handleRequestOtp}
                  icon={<Mail size={16} color="#FFFFFF" />}
                />
              </>
            ) : (
              <>
                <Text style={[styles.emailHint, { color: colors.textSecondary }]}>
                  Đang xác thực cho: <Text style={{ fontWeight: '800' }}>{targetEmail}</Text>
                </Text>
                <Controller
                  control={resetForm.control}
                  name="otp"
                  render={({ field: { value, onChange } }) => (
                    <StyledInput
                      testID="forgot-otp-input"
                      label="Mã OTP (6 chữ số)"
                      required
                      value={value}
                      onChangeText={onChange}
                      keyboardType="number-pad"
                      maxLength={6}
                      placeholder="123456"
                      error={resetForm.formState.errors.otp?.message}
                    />
                  )}
                />
                <Controller
                  control={resetForm.control}
                  name="newPassword"
                  render={({ field: { value, onChange } }) => (
                    <StyledInput
                      testID="forgot-newpw-input"
                      label="Mật khẩu mới"
                      required
                      value={value}
                      onChangeText={onChange}
                      secureTextEntry
                      autoCapitalize="none"
                      placeholder="8–72 ký tự, không khoảng trắng"
                      error={resetForm.formState.errors.newPassword?.message}
                    />
                  )}
                />
                <Controller
                  control={resetForm.control}
                  name="confirmPassword"
                  render={({ field: { value, onChange } }) => (
                    <StyledInput
                      testID="forgot-confirmpw-input"
                      label="Xác nhận mật khẩu mới"
                      required
                      value={value}
                      onChangeText={onChange}
                      secureTextEntry
                      autoCapitalize="none"
                      placeholder="Nhập lại mật khẩu mới"
                      error={resetForm.formState.errors.confirmPassword?.message}
                    />
                  )}
                />
                <PrimaryButton
                  testID="forgot-reset-btn"
                  title="Xác nhận đổi mật khẩu"
                  variant="orange"
                  loading={loading}
                  onPress={handleConfirmReset}
                  icon={<KeyRound size={16} color="#FFFFFF" />}
                />
              </>
            )}
          </AppCard>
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
  subtitle: { fontSize: 12.5, marginTop: 4, marginBottom: 16, lineHeight: 18 },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 12,
  },
  bannerText: { flex: 1, fontSize: 12.5, fontWeight: '600' },
  emailHint: { fontSize: 13, marginBottom: 10 },
});
