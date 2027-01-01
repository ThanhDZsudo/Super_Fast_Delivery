import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  Activity,
  ArrowLeft,
  Cookie,
  KeyRound,
  LogOut,
  Moon,
  Server,
  Sun,
} from 'lucide-react-native';
import { useAuthStore } from '../src/context/AuthStoreContext';
import { usePrivacyConsent } from '../src/context/PrivacyConsentContext';
import { useAppTheme } from '../src/context/ThemeContext';
import { changePasswordSchema } from '../src/domain/schemas';
import {
  resolveApiBaseUrl,
  TAILSCALE_FUNNEL_URL,
  type ServerConnectionMode,
} from '../src/services/apiBaseUrlResolver';
import { apiRequest, applyBackendFieldErrors } from '../src/services/apiClient';
import { AppBadge, AppCard, PrimaryButton, StyledInput } from '../src/components/ui/FormLabel';
import type { z } from 'zod';

type ChangePasswordForm = z.infer<typeof changePasswordSchema>;

const PRESETS: Array<{ mode: ServerConnectionMode; label: string; desc: string }> = [
  { mode: 'AUTO', label: 'Tự động (LAN / Emulator)', desc: 'Ưu tiên IP Wi-Fi Metro rồi mới Tailscale' },
  { mode: 'LAN', label: 'Wi-Fi LAN (:8080)', desc: 'Cùng mạng Wi-Fi với máy tính chạy Spring Boot' },
  { mode: 'TAILSCALE', label: 'Tailscale HTTPS', desc: TAILSCALE_FUNNEL_URL },
  { mode: 'EMULATOR', label: 'Android Emulator', desc: 'http://10.0.2.2:8080' },
  { mode: 'CUSTOM', label: 'URL Tùy chỉnh', desc: 'Nhập địa chỉ Backend riêng' },
];

export default function SettingsScreen() {
  const router = useRouter();
  const {
    currentUser,
    serverMode,
    resolvedMode,
    serverBaseUrl,
    customServerUrl,
    setServerConnection,
    checkBackendHealth,
    logout,
  } = useAuthStore();
  const { consent, openPreferencesModal } = usePrivacyConsent();
  const { isDark, colors, toggleTheme } = useAppTheme();

  const [customInput, setCustomInput] = useState(customServerUrl);
  const [healthResult, setHealthResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [checkingHealth, setCheckingHealth] = useState(false);
  const [pwMessage, setPwMessage] = useState<string | null>(null);
  const [pwError, setPwError] = useState<string | null>(null);

  const {
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<ChangePasswordForm>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { currentPassword: '', newPassword: '', confirmNewPassword: '' },
  });

  const handleTestConnection = async () => {
    setCheckingHealth(true);
    let overrideUrl: string | undefined;
    if (serverMode === 'CUSTOM' && customInput.trim()) {
      await setServerConnection('CUSTOM', customInput.trim());
      overrideUrl = resolveApiBaseUrl({ preferredMode: 'CUSTOM', customUrl: customInput.trim() }).url;
    }
    const res = await checkBackendHealth(overrideUrl);
    setHealthResult(res);
    setCheckingHealth(false);
  };

  const handleChangePassword = handleSubmit(async (values) => {
    setPwError(null);
    setPwMessage(null);
    try {
      await apiRequest<Record<string, unknown>>(serverBaseUrl, '/api/auth/change-password', {
        method: 'POST',
        body: {
          currentPassword: values.currentPassword,
          newPassword: values.newPassword,
        },
      });
      setPwMessage('Đổi mật khẩu thành công.');
      reset();
    } catch (err) {
      const msg = applyBackendFieldErrors(err, setError, ['currentPassword', 'newPassword']);
      setPwError(msg ?? 'Đổi mật khẩu thất bại.');
    }
  });

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <ArrowLeft size={18} color={colors.textPrimary} />
          <Text style={[styles.backText, { color: colors.textPrimary }]}>Cài đặt hệ thống</Text>
        </Pressable>

        <AppCard style={{ marginBottom: 14 }}>
          <View style={styles.cardHeader}>
            <Server size={18} color={colors.brandNavy} />
            <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>
              Kết nối Máy chủ Backend (:8080)
            </Text>
          </View>
          <AppBadge label={`Đang dùng: ${resolvedMode} • ${serverBaseUrl}`} tone="blue" style={{ marginBottom: 12 }} />

          {PRESETS.map((p) => {
            const active = serverMode === p.mode;
            return (
              <Pressable
                key={p.mode}
                onPress={() => void setServerConnection(p.mode, p.mode === 'CUSTOM' ? customInput : undefined)}
                style={[
                  styles.presetRow,
                  {
                    backgroundColor: active ? colors.brandBlueSoft : colors.elevated,
                    borderColor: active ? colors.brandNavy : colors.border,
                  },
                ]}
              >
                <Text style={[styles.presetLabel, { color: colors.textPrimary }]}>{p.label}</Text>
                <Text style={[styles.presetDesc, { color: colors.textMuted }]}>{p.desc}</Text>
              </Pressable>
            );
          })}

          {serverMode === 'CUSTOM' ? (
            <StyledInput
              label="URL Máy chủ tùy chỉnh"
              value={customInput}
              onChangeText={setCustomInput}
              autoCapitalize="none"
              placeholder="http://192.168.1.50:8080"
              containerStyle={{ marginTop: 8 }}
            />
          ) : null}

          {healthResult ? (
            <View
              style={[
                styles.healthBanner,
                {
                  backgroundColor: healthResult.ok ? colors.successSoft : colors.dangerSoft,
                  borderColor: healthResult.ok ? colors.success : colors.danger,
                },
              ]}
            >
              <Text style={{ color: healthResult.ok ? colors.successText : colors.dangerText, fontSize: 12.5, fontWeight: '600' }}>
                {healthResult.message}
              </Text>
            </View>
          ) : null}

          <PrimaryButton
            title="Kiểm tra kết nối máy chủ"
            variant="navy"
            loading={checkingHealth}
            onPress={() => void handleTestConnection()}
            icon={<Activity size={16} color="#FFFFFF" />}
            style={{ marginTop: 8 }}
          />
        </AppCard>

        <AppCard style={{ marginBottom: 14 }}>
          <View style={styles.switchRow}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              {isDark ? <Moon size={18} color={colors.brandOrange} /> : <Sun size={18} color={colors.brandOrange} />}
              <View>
                <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>
                  Giao diện Midnight Dark Mode
                </Text>
                <Text style={{ fontSize: 12, color: colors.textMuted }}>
                  Đồng bộ màu chữ, biểu mẫu & bản đồ Google Maps
                </Text>
              </View>
            </View>
            <Switch value={isDark} onValueChange={toggleTheme} />
          </View>

          <View style={[styles.divider, { backgroundColor: colors.border }]} />

          <Pressable onPress={openPreferencesModal} style={styles.privacyAction}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Cookie size={18} color={colors.brandNavy} />
              <View>
                <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>
                  Quyền riêng tư & Dữ liệu thiết bị
                </Text>
                <Text style={{ fontSize: 12, color: colors.textMuted }}>
                  Trạng thái: {consent.status} • Chạm để tùy chỉnh
                </Text>
              </View>
            </View>
          </Pressable>

          <PrimaryButton
            title="Xem Chính sách Dữ liệu & Cookie"
            variant="outline"
            onPress={() => router.push('/(public)/cookie-policy' as never)}
            style={{ marginTop: 10 }}
          />
        </AppCard>

        {currentUser ? (
          <AppCard>
            <View style={styles.cardHeader}>
              <KeyRound size={18} color={colors.brandOrange} />
              <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>
                Đổi mật khẩu ({currentUser.fullName})
              </Text>
            </View>
            {pwError ? (
              <Text style={{ color: colors.dangerText, fontSize: 12.5, marginBottom: 8 }}>{pwError}</Text>
            ) : null}
            {pwMessage ? (
              <Text style={{ color: colors.successText, fontSize: 12.5, marginBottom: 8 }}>{pwMessage}</Text>
            ) : null}

            <Controller
              control={control}
              name="currentPassword"
              render={({ field: { value, onChange } }) => (
                <StyledInput
                  label="Mật khẩu hiện tại"
                  required
                  value={value}
                  onChangeText={onChange}
                  secureTextEntry
                  error={errors.currentPassword?.message}
                />
              )}
            />
            <Controller
              control={control}
              name="newPassword"
              render={({ field: { value, onChange } }) => (
                <StyledInput
                  label="Mật khẩu mới"
                  required
                  value={value}
                  onChangeText={onChange}
                  secureTextEntry
                  error={errors.newPassword?.message}
                />
              )}
            />
            <Controller
              control={control}
              name="confirmNewPassword"
              render={({ field: { value, onChange } }) => (
                <StyledInput
                  label="Xác nhận mật khẩu mới"
                  required
                  value={value}
                  onChangeText={onChange}
                  secureTextEntry
                  error={errors.confirmNewPassword?.message}
                />
              )}
            />

            <PrimaryButton
              title="Cập nhật mật khẩu"
              variant="orange"
              onPress={handleChangePassword}
              style={{ marginBottom: 10 }}
            />
            <PrimaryButton
              title="Đăng xuất"
              variant="danger"
              onPress={() => {
                void logout().then(() => router.replace('/(auth)/login' as never));
              }}
              icon={<LogOut size={16} color="#FFFFFF" />}
            />
          </AppCard>
        ) : null}
      </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { padding: 16, paddingBottom: 40 },
  backBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 14 },
  backText: { fontSize: 17, fontWeight: '800' },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 },
  cardTitle: { fontSize: 15, fontWeight: '800' },
  presetRow: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 10,
    marginBottom: 8,
  },
  presetLabel: { fontSize: 13.5, fontWeight: '700' },
  presetDesc: { fontSize: 11.5, marginTop: 2 },
  healthBanner: { borderWidth: 1, borderRadius: 10, padding: 10, marginTop: 8 },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  divider: { height: 1, marginVertical: 14 },
  privacyAction: { paddingVertical: 4 },
});
