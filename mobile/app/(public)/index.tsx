import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  Calculator,
  Cookie,
  LogIn,
  MapPin,
  Moon,
  Newspaper,
  QrCode,
  Settings,
  Sun,
  Truck,
} from 'lucide-react-native';
import { useAuthStore } from '../../src/context/AuthStoreContext';
import { useAppTheme } from '../../src/context/ThemeContext';
import { AppBadge, AppCard, PrimaryButton } from '../../src/components/ui/FormLabel';

export default function PublicHomeScreen() {
  const router = useRouter();
  const { catalog, backendReachable } = useAuthStore();
  const { isDark, colors, toggleTheme } = useAppTheme();

  const activeBanners = catalog.banners.filter((b) => b.active);
  const activeNews = catalog.news.filter((n) => n.active).slice(0, 6);

  return (
    <SafeAreaView edges={['top']} style={[styles.safe, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.headerRow}>
          <View style={styles.brandGroup}>
            <View style={[styles.logoBadge, { backgroundColor: colors.brandNavyDark }]}>
              <Truck size={18} color="#FFFFFF" />
            </View>
            <View>
              <Text style={[styles.brandName, { color: colors.textPrimary }]}>
                Super Fast Delivery
              </Text>
              <Text style={[styles.brandSub, { color: colors.textMuted }]}>
                {catalog.provinces.length} Tỉnh/TP • {catalog.hubs.length} Bưu cục
              </Text>
            </View>
          </View>

          <View style={styles.headerActions}>
            <Pressable
              onPress={toggleTheme}
              style={[styles.iconBtn, { backgroundColor: colors.card, borderColor: colors.border }]}
              accessibilityLabel="Chuyển chế độ Sáng/Tối"
            >
              {isDark ? <Sun size={17} color={colors.brandOrange} /> : <Moon size={17} color={colors.brandNavy} />}
            </Pressable>
            <Pressable
              onPress={() => router.push('/settings' as never)}
              style={[styles.iconBtn, { backgroundColor: colors.card, borderColor: colors.border }]}
              accessibilityLabel="Cài đặt kết nối"
            >
              <Settings size={17} color={colors.textSecondary} />
            </Pressable>
          </View>
        </View>

        <View style={[styles.heroCard, { backgroundColor: colors.brandNavyDark }]}>
          <View style={styles.heroTopRow}>
            <AppBadge
              label={backendReachable ? 'ĐÃ KẾT NỐI SERVER :8080' : 'CHẾ ĐỘ OFFLINE DANH MỤC'}
              tone={backendReachable ? 'green' : 'orange'}
            />
          </View>
          <Text style={styles.heroTitle}>
            Vận tải đường bộ 34 Tỉnh/Thành & Mô hình B2B2C chuẩn GHN
          </Text>
          <Text style={styles.heroDesc}>
            Quét mã QR tra cứu bảo mật, tìm 197 bưu cục trên bản đồ Google Bright/Night, ước tính cước tức thì và tạo đơn chỉ trong 1 chạm.
          </Text>
          <View style={styles.heroBtns}>
            <PrimaryButton
              title="Đăng nhập"
              variant="orange"
              onPress={() => router.push('/(auth)/login' as never)}
              icon={<LogIn size={16} color="#FFFFFF" />}
              style={{ flex: 1, marginRight: 8 }}
            />
            <PrimaryButton
              title="Đăng ký"
              variant="outline"
              onPress={() => router.push('/(auth)/register' as never)}
              style={{ flex: 1, backgroundColor: '#FFFFFF' }}
              textStyle={{ color: '#0F4C81' }}
            />
          </View>
        </View>

        <View style={styles.quickGrid}>
          <Pressable
            onPress={() => router.push('/(public)/tracking' as never)}
            style={[styles.quickCard, { backgroundColor: colors.card, borderColor: colors.border }]}
          >
            <QrCode size={22} color={colors.brandOrange} />
            <Text style={[styles.quickTitle, { color: colors.textPrimary }]}>Tra cứu & QR</Text>
            <Text style={[styles.quickSub, { color: colors.textMuted }]}>Bảo mật 4 số cuối</Text>
          </Pressable>

          <Pressable
            onPress={() => router.push('/(public)/hubs' as never)}
            style={[styles.quickCard, { backgroundColor: colors.card, borderColor: colors.border }]}
          >
            <MapPin size={22} color={colors.brandNavy} />
            <Text style={[styles.quickTitle, { color: colors.textPrimary }]}>Bưu cục GPS</Text>
            <Text style={[styles.quickSub, { color: colors.textMuted }]}>Tìm Tỉnh / Phường</Text>
          </Pressable>

          <Pressable
            onPress={() => router.push('/(public)/quote' as never)}
            style={[styles.quickCard, { backgroundColor: colors.card, borderColor: colors.border }]}
          >
            <Calculator size={22} color={colors.success} />
            <Text style={[styles.quickTitle, { color: colors.textPrimary }]}>Ước tính cước</Text>
            <Text style={[styles.quickSub, { color: colors.textMuted }]}>GHN & Lưu Lê 3 gói</Text>
          </Pressable>
        </View>

        {activeBanners.length > 0 ? (
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
              Ưu đãi & Thông báo chiến dịch
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              {activeBanners.map((b) => (
                <AppCard key={b.id} style={styles.bannerCard} highlighted>
                  <AppBadge label={b.occasionTag || 'ƯU ĐÃI'} tone="orange" />
                  <Text style={[styles.bannerTitle, { color: colors.textPrimary }]}>{b.title}</Text>
                  <Text style={[styles.bannerSub, { color: colors.textSecondary }]} numberOfLines={3}>
                    {b.subtitle}
                  </Text>
                </AppCard>
              ))}
            </ScrollView>
          </View>
        ) : null}

        <View style={styles.section}>
          <View style={styles.sectionHead}>
            <Newspaper size={17} color={colors.brandNavy} />
            <Text style={[styles.sectionTitle, { color: colors.textPrimary, marginBottom: 0 }]}>
              Tin tức Logistics Việt Nam
            </Text>
          </View>
          {activeNews.length === 0 ? (
            <AppCard style={{ marginTop: 8 }}>
              <Text style={{ color: colors.textMuted, fontSize: 13 }}>
                Kết nối tới Backend :8080 trong phần Cài đặt để đồng bộ bản tin mới nhất từ Cục XNK & VLR.
              </Text>
            </AppCard>
          ) : (
            activeNews.map((article) => (
              <Pressable
                key={article.id}
                onPress={() => router.push(`/(public)/news/${article.slug}` as never)}
                style={{ marginTop: 10 }}
              >
                <AppCard>
                  <AppBadge label={article.category} tone="blue" />
                  <Text style={[styles.newsTitle, { color: colors.textPrimary }]}>{article.title}</Text>
                  <Text style={[styles.newsSummary, { color: colors.textSecondary }]} numberOfLines={2}>
                    {article.summary}
                  </Text>
                </AppCard>
              </Pressable>
            ))
          )}
        </View>

        <View style={[styles.footerCard, { backgroundColor: colors.elevated, borderColor: colors.border }]}>
          <Text style={[styles.footerText, { color: colors.textSecondary }]}>
            Hotline: 0368318206 • Email: cskhsfdk6@gmail.com{'\n'}
            Giấy phép bưu chính số 310/GP-BTTTT & 84/GP-BTTTT
          </Text>
          <Pressable
            onPress={() => router.push('/(public)/cookie-policy' as never)}
            style={styles.policyLink}
          >
            <Cookie size={14} color={colors.brandNavy} />
            <Text style={[styles.policyLinkText, { color: colors.brandNavy }]}>
              Chính sách Cookie & Quyền riêng tư NĐ 13/2023
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { padding: 16, paddingBottom: 32 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
  brandGroup: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  logoBadge: { width: 38, height: 38, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  brandName: { fontSize: 16, fontWeight: '800' },
  brandSub: { fontSize: 11.5 },
  headerActions: { flexDirection: 'row', gap: 8 },
  iconBtn: { width: 38, height: 38, borderRadius: 11, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  heroCard: { borderRadius: 20, padding: 18, marginBottom: 14 },
  heroTopRow: { marginBottom: 10 },
  heroTitle: { color: '#FFFFFF', fontSize: 18.5, fontWeight: '800', lineHeight: 25, marginBottom: 6 },
  heroDesc: { color: '#DBEAFE', fontSize: 12.5, lineHeight: 18, marginBottom: 14 },
  heroBtns: { flexDirection: 'row' },
  quickGrid: { flexDirection: 'row', gap: 10, marginBottom: 18 },
  quickCard: { flex: 1, borderWidth: 1, borderRadius: 14, padding: 12, alignItems: 'flex-start', gap: 5 },
  quickTitle: { fontSize: 13, fontWeight: '800' },
  quickSub: { fontSize: 11 },
  section: { marginBottom: 18 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  sectionTitle: { fontSize: 15.5, fontWeight: '800', marginBottom: 8 },
  bannerCard: { width: 250, marginRight: 10 },
  bannerTitle: { fontSize: 14.5, fontWeight: '800', marginTop: 8, marginBottom: 4 },
  bannerSub: { fontSize: 12, lineHeight: 17 },
  newsTitle: { fontSize: 14, fontWeight: '800', marginTop: 8, marginBottom: 4 },
  newsSummary: { fontSize: 12.5, lineHeight: 18 },
  footerCard: { borderRadius: 14, borderWidth: 1, padding: 14 },
  footerText: { fontSize: 11.5, lineHeight: 17, marginBottom: 8 },
  policyLink: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  policyLinkText: { fontSize: 12.5, fontWeight: '700' },
});
