import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowLeft, ShieldCheck } from 'lucide-react-native';
import { usePrivacyConsent } from '../../src/context/PrivacyConsentContext';
import { useAppTheme } from '../../src/context/ThemeContext';
import { AppBadge, AppCard, PrimaryButton } from '../../src/components/ui/FormLabel';

export default function CookiePolicyScreen() {
  const router = useRouter();
  const { consent, acceptAll, declineToEssentialOnly, openPreferencesModal } = usePrivacyConsent();
  const { colors } = useAppTheme();

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <ArrowLeft size={16} color={colors.textPrimary} />
          <Text style={[styles.backText, { color: colors.textPrimary }]}>Quay lại</Text>
        </Pressable>

        <AppCard>
          <View style={styles.headRow}>
            <ShieldCheck size={22} color={colors.brandOrange} />
            <Text style={[styles.title, { color: colors.textPrimary }]}>
              Chính sách Cookie & Quyền riêng tư
            </Text>
          </View>
          <AppBadge label={`Trạng thái hiện tại: ${consent.status}`} tone="blue" style={{ marginBottom: 12 }} />

          <Text style={[styles.paragraph, { color: colors.textSecondary }]}>
            Tuân thủ Nghị định 13/2023/NĐ-CP về Bảo vệ dữ liệu cá nhân tại Việt Nam:
          </Text>
          <Text style={[styles.paragraph, { color: colors.textPrimary }]}>
            1. Dữ liệu thiết yếu (Essential): chỉ giữ trong RAM khi chạy phiên, xử lý CAPTCHA và kết nối API :8080. Luôn bật để đảm bảo vận hành.
          </Text>
          <Text style={[styles.paragraph, { color: colors.textPrimary }]}>
            2. Ghi nhớ đăng nhập (JWT SecureStore): Nếu bạn chọn "Chỉ dùng thiết yếu" hoặc rút lại đồng ý, ứng dụng xóa hoàn toàn token khỏi SecureStore — bạn vẫn sử dụng đầy đủ tính năng trong phiên hiện tại nhưng sẽ cần đăng nhập lại khi đóng ứng dụng.
          </Text>
          <Text style={[styles.paragraph, { color: colors.textPrimary }]}>
            3. Tối ưu trải nghiệm: lưu giao diện Dark/Light Mode, danh mục bưu cục offline và lịch sử AI Copilot trên thiết bị.
          </Text>

          <View style={styles.actions}>
            <PrimaryButton
              testID="policy-accept-btn"
              title="Chấp nhận tất cả"
              variant="orange"
              onPress={() => void acceptAll()}
            />
            <PrimaryButton
              testID="policy-decline-btn"
              title="Chỉ dùng thiết yếu (Rút đồng ý)"
              variant="navy"
              onPress={() => void declineToEssentialOnly()}
            />
            <PrimaryButton
              title="Tùy chỉnh từng nhóm"
              variant="outline"
              onPress={openPreferencesModal}
            />
          </View>
        </AppCard>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { padding: 16, paddingBottom: 36 },
  backBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 14 },
  backText: { fontSize: 13.5, fontWeight: '700' },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 },
  title: { fontSize: 18, fontWeight: '800', flex: 1 },
  paragraph: { fontSize: 13.5, lineHeight: 20, marginBottom: 10 },
  actions: { gap: 10, marginTop: 10 },
});
