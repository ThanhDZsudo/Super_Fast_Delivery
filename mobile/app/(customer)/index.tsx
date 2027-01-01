import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  Bot,
  FileSpreadsheet,
  MapPin,
  Moon,
  Package,
  PlusCircle,
  Settings,
  Sun,
  Wallet,
} from 'lucide-react-native';
import { useAuthStore } from '../../src/context/AuthStoreContext';
import { useAppTheme } from '../../src/context/ThemeContext';
import { apiRequest } from '../../src/services/apiClient';
import type { Order } from '../../src/domain/types';
import { formatVnd } from '../../src/utils/format';
import { AppBadge, AppCard } from '../../src/components/ui/FormLabel';

export default function CustomerHomeScreen() {
  const router = useRouter();
  const { currentUser, serverBaseUrl } = useAuthStore();
  const { isDark, colors, toggleTheme } = useAppTheme();
  const [orders, setOrders] = useState<Order[]>([]);

  const loadOrders = useCallback(async () => {
    try {
      const list = await apiRequest<Order[]>(serverBaseUrl, '/api/orders');
      setOrders(list);
    } catch {
      // keep previous
    }
  }, [serverBaseUrl]);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  const activeCount = orders.filter(
    (o) => o.status !== 'DELIVERED' && o.status !== 'CANCELLED' && o.status !== 'RETURNED',
  ).length;
  const totalCod = orders
    .filter((o) => o.status !== 'CANCELLED')
    .reduce((acc, o) => acc + (o.codAmount || 0), 0);

  return (
    <SafeAreaView edges={['top']} style={[styles.safe, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <AppBadge label={`HẠNG ${currentUser?.customerTier ?? 'INDIVIDUAL'}`} tone="orange" />
            <Text style={[styles.title, { color: colors.textPrimary }]}>
              Xin chào, {currentUser?.fullName ?? 'Khách hàng'}
            </Text>
          </View>
          <View style={styles.headerBtns}>
            <Pressable
              onPress={toggleTheme}
              style={[styles.iconBtn, { backgroundColor: colors.card, borderColor: colors.border }]}
            >
              {isDark ? <Sun size={18} color={colors.brandOrange} /> : <Moon size={18} color={colors.brandNavy} />}
            </Pressable>
            <Pressable
              onPress={() => router.push('/settings' as never)}
              style={[styles.iconBtn, { backgroundColor: colors.card, borderColor: colors.border }]}
            >
              <Settings size={18} color={colors.textSecondary} />
            </Pressable>
          </View>
        </View>

        <View style={styles.kpiRow}>
          <AppCard style={styles.kpiCard}>
            <Text style={[styles.kpiLabel, { color: colors.textMuted }]}>Tổng đơn của bạn</Text>
            <Text style={[styles.kpiValue, { color: colors.brandNavy }]}>{orders.length}</Text>
          </AppCard>
          <AppCard style={styles.kpiCard}>
            <Text style={[styles.kpiLabel, { color: colors.textMuted }]}>Đang vận chuyển</Text>
            <Text style={[styles.kpiValue, { color: colors.brandOrange }]}>{activeCount}</Text>
          </AppCard>
        </View>

        <AppCard style={{ marginBottom: 14 }}>
          <Text style={[styles.kpiLabel, { color: colors.textMuted }]}>Tổng COD đơn hoạt động</Text>
          <Text style={[styles.kpiValue, { color: colors.success }]}>{formatVnd(totalCod)}</Text>
        </AppCard>

        <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>Tác vụ Khách hàng / Shop</Text>
        <View style={styles.actionGrid}>
          {[
            { label: 'Tạo đơn + AI', route: '/(customer)/orders/create', icon: PlusCircle, color: colors.brandOrange },
            { label: 'Danh sách đơn', route: '/(customer)/orders', icon: Package, color: colors.brandNavy },
            { label: 'Import CSV', route: '/(customer)/orders/import', icon: FileSpreadsheet, color: colors.success },
            { label: 'Sổ địa chỉ', route: '/(customer)/addresses', icon: MapPin, color: colors.brandNavy },
            { label: 'Ví COD & B2B', route: '/(customer)/cod', icon: Wallet, color: colors.brandOrange },
            { label: 'AI Copilot', route: '/(customer)/ai-chat', icon: Bot, color: colors.brandNavy },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <Pressable
                key={item.route}
                onPress={() => router.push(item.route as never)}
                style={[styles.actionTile, { backgroundColor: colors.card, borderColor: colors.border }]}
              >
                <Icon size={22} color={item.color} />
                <Text style={[styles.actionLabel, { color: colors.textPrimary }]}>{item.label}</Text>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { padding: 16, paddingBottom: 32 },
  header: { flexDirection: 'row', alignItems: 'center', marginBottom: 14 },
  title: { fontSize: 19, fontWeight: '800', marginTop: 6 },
  headerBtns: { flexDirection: 'row', gap: 8 },
  iconBtn: { width: 38, height: 38, borderRadius: 11, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  kpiRow: { flexDirection: 'row', gap: 10, marginBottom: 10 },
  kpiCard: { flex: 1 },
  kpiLabel: { fontSize: 12, fontWeight: '600' },
  kpiValue: { fontSize: 22, fontWeight: '900', marginTop: 4 },
  sectionTitle: { fontSize: 15.5, fontWeight: '800', marginBottom: 10 },
  actionGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  actionTile: {
    width: '48%',
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    gap: 8,
  },
  actionLabel: { fontSize: 13.5, fontWeight: '700' },
});
