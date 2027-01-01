import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Clipboard from 'expo-clipboard';
import { Copy, LogOut, ShieldCheck } from 'lucide-react-native';
import { useAuthStore } from '../src/context/AuthStoreContext';
import { useAppTheme } from '../src/context/ThemeContext';
import { AppBadge, AppCard, PrimaryButton } from '../src/components/ui/FormLabel';
import { TAILSCALE_FUNNEL_URL } from '../src/services/apiBaseUrlResolver';

export default function AdminWebOnlyScreen() {
  const router = useRouter();
  const { currentUser, logout, serverBaseUrl } = useAuthStore();
  const { colors } = useAppTheme();
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);

  const webUrl = serverBaseUrl.startsWith('https://')
    ? serverBaseUrl
    : `${TAILSCALE_FUNNEL_URL} (hoặc http://localhost:5173 trên máy tính)`;

  const handleCopy = async () => {
    const cleanUrl = serverBaseUrl.startsWith('https://')
      ? serverBaseUrl
      : 'http://localhost:5173';
    await Clipboard.setStringAsync(cleanUrl);
    setCopiedUrl(cleanUrl);
  };

  const handleLogout = async () => {
    await logout();
    router.replace('/(auth)/login' as never);
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <View style={styles.container}>
        <AppCard highlighted>
          <View style={styles.headerIcon}>
            <ShieldCheck size={36} color={colors.brandOrange} />
          </View>
          <View style={{ alignItems: 'center', marginBottom: 12 }}>
            <AppBadge label="QUẢN TRỊ WEB ĐỘC QUYỀN" tone="orange" />
          </View>
          <Text style={[styles.title, { color: colors.textPrimary }]}>
            Tài khoản Quản trị (Admin / Sub-Admin) sử dụng cổng Web
          </Text>
          <Text style={[styles.desc, { color: colors.textSecondary }]}>
            {currentUser?.fullName ? `Xin chào ${currentUser.fullName}. ` : ''}
            Theo quy định phân quyền vận hành Super Fast Delivery, các tác vụ Admin Tổng & Admin phụ (duyệt tài xế, bảng giá 34 tỉnh, cấu hình AI Key Vault, Audit Log, CMS Banner) chỉ hoạt động trên cổng Web Desktop.
          </Text>

          <View style={[styles.urlBox, { backgroundColor: colors.elevated, borderColor: colors.border }]}>
            <Text style={[styles.urlLabel, { color: colors.textMuted }]}>Địa chỉ cổng Web Quản trị:</Text>
            <Text style={[styles.urlValue, { color: colors.brandNavy }]}>{webUrl}</Text>
            {copiedUrl ? (
              <Text style={[styles.copiedText, { color: colors.successText }]}>
                Đã sao chép: {copiedUrl}
              </Text>
            ) : null}
          </View>

          <PrimaryButton
            testID="copy-web-url-btn"
            title="Sao chép liên kết cổng Web"
            variant="navy"
            onPress={() => void handleCopy()}
            icon={<Copy size={16} color="#FFFFFF" />}
            style={{ marginBottom: 10 }}
          />
          <PrimaryButton
            testID="admin-logout-btn"
            title="Đăng xuất khỏi ứng dụng Mobile"
            variant="outline"
            onPress={() => void handleLogout()}
            icon={<LogOut size={16} color={colors.textPrimary} />}
          />
        </AppCard>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  container: { flex: 1, justifyContent: 'center', padding: 20 },
  headerIcon: { alignItems: 'center', marginBottom: 10 },
  title: { fontSize: 18.5, fontWeight: '800', textAlign: 'center', marginBottom: 8 },
  desc: { fontSize: 13.5, lineHeight: 20, textAlign: 'center', marginBottom: 16 },
  urlBox: { borderWidth: 1, borderRadius: 12, padding: 12, marginBottom: 16 },
  urlLabel: { fontSize: 11.5, fontWeight: '600', marginBottom: 4 },
  urlValue: { fontSize: 13, fontWeight: '800' },
  copiedText: { fontSize: 12, fontWeight: '700', marginTop: 6 },
});
