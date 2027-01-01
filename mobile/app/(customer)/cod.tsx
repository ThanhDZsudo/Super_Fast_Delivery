import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ShieldCheck, Wallet } from 'lucide-react-native';
import { useAuthStore } from '../../src/context/AuthStoreContext';
import { useAppTheme } from '../../src/context/ThemeContext';
import { apiRequest } from '../../src/services/apiClient';
import { formatVnd } from '../../src/utils/format';
import { AppBadge, AppCard, PrimaryButton } from '../../src/components/ui/FormLabel';

interface SettlementItem {
  id: string;
  settlementCode?: string;
  cutoffDate?: string;
  grossCodAmount?: number;
  totalFeeDeducted?: number;
  netPayoutAmount?: number;
  bankAccount?: string;
  status: string;
  settledAt?: string;
}

interface WalletPayload {
  profile: {
    tier: string;
    discountRate: number;
    creditLimit: number;
    currentDebt: number;
    bankName?: string;
    maskedBankAccount?: string;
  };
  settlements: SettlementItem[];
  invoices: Array<{ id: string; invoiceCode: string; periodLabel: string; amount: number; status: string }>;
}

export default function CustomerCodScreen() {
  const { serverBaseUrl } = useAuthStore();
  const { colors } = useAppTheme();

  const [wallet, setWallet] = useState<WalletPayload | null>(null);
  const [payingId, setPayingId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ ok: boolean; text: string } | null>(null);

  const loadWallet = useCallback(async () => {
    try {
      const res = await apiRequest<WalletPayload>(serverBaseUrl, '/api/customer/wallet');
      setWallet(res);
    } catch (err) {
      setBanner({
        ok: false,
        text: err instanceof Error ? err.message : 'Không tải được dữ liệu ví COD.',
      });
    }
  }, [serverBaseUrl]);

  useEffect(() => {
    void loadWallet();
  }, [loadWallet]);

  const handlePayInvoice = async (invoiceId: string) => {
    setPayingId(invoiceId);
    setBanner(null);
    try {
      const res = await apiRequest<{ currentDebt?: number }>(
        serverBaseUrl,
        `/api/customer/invoices/${encodeURIComponent(invoiceId)}/pay-mock`,
        {
          method: 'POST',
          body: { gateway: 'VNPAY' },
        },
      );
      setWallet((prev) =>
        prev
          ? {
              ...prev,
              profile: {
                ...prev.profile,
                currentDebt:
                  typeof res.currentDebt === 'number'
                    ? res.currentDebt
                    : Math.max(
                        0,
                        prev.profile.currentDebt -
                          (prev.invoices.find((i) => i.id === invoiceId)?.amount ?? 0),
                      ),
              },
              invoices: prev.invoices.map((inv) =>
                inv.id === invoiceId ? { ...inv, status: 'PAID' } : inv,
              ),
            }
          : prev,
      );
      setBanner({ ok: true, text: 'Thanh toán hóa đơn công nợ thành công qua VNPay.' });
    } catch (err) {
      setBanner({
        ok: false,
        text: err instanceof Error ? err.message : 'Thanh toán hóa đơn thất bại.',
      });
    } finally {
      setPayingId(null);
    }
  };

  return (
    <SafeAreaView edges={['top']} style={[styles.safe, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.titleRow}>
          <Wallet size={20} color={colors.brandOrange} />
          <Text style={[styles.title, { color: colors.textPrimary }]}>Ví COD & Công nợ B2B</Text>
        </View>

        {banner ? (
          <View
            style={[
              styles.bannerBox,
              {
                backgroundColor: banner.ok ? colors.successSoft : colors.dangerSoft,
                borderColor: banner.ok ? colors.success : colors.danger,
              },
            ]}
          >
            <Text style={{ color: banner.ok ? colors.successText : colors.dangerText, fontSize: 12.5, fontWeight: '700' }}>
              {banner.text}
            </Text>
          </View>
        ) : null}

        {wallet ? (
          <>
            <AppCard highlighted style={{ marginBottom: 14 }}>
              <AppBadge
                label={`Hạng ${wallet.profile.tier} • Chiết khấu ${wallet.profile.discountRate}%`}
                tone="orange"
              />
              <Text style={[styles.debtValue, { color: colors.textPrimary }]}>
                Dư nợ kỳ hiện tại: {formatVnd(Number(wallet.profile.currentDebt) || 0)}
              </Text>
              <Text style={{ color: colors.textSecondary, fontSize: 13 }}>
                Hạn mức B2B: {formatVnd(Number(wallet.profile.creditLimit) || 0)}
              </Text>
              <View style={[styles.bankRow, { backgroundColor: colors.elevated, borderColor: colors.border }]}>
                <ShieldCheck size={15} color={colors.success} />
                <Text style={{ color: colors.textPrimary, fontSize: 13, fontWeight: '700' }}>
                  Ngân hàng nhận COD: {wallet.profile.bankName ?? 'Vietcombank'} ({wallet.profile.maskedBankAccount ?? '****'})
                </Text>
              </View>
            </AppCard>

            <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
              Hóa đơn công nợ theo kỳ ({wallet.invoices.length})
            </Text>
            {wallet.invoices.map((inv) => (
              <AppCard key={inv.id} style={{ marginBottom: 10 }}>
                <View style={styles.invHead}>
                  <Text style={{ color: colors.textPrimary, fontSize: 14.5, fontWeight: '800' }}>
                    {inv.invoiceCode} ({inv.periodLabel})
                  </Text>
                  <AppBadge label={inv.status} tone={inv.status === 'PAID' ? 'green' : 'orange'} />
                </View>
                <Text style={{ color: colors.brandNavy, fontSize: 16, fontWeight: '800', marginVertical: 6 }}>
                  {formatVnd(Number(inv.amount) || 0)}
                </Text>
                {inv.status !== 'PAID' ? (
                  <PrimaryButton
                    testID={`pay-invoice-${inv.id}`}
                    title="Thanh toán nhanh VNPay"
                    variant="orange"
                    loading={payingId === inv.id}
                    onPress={() => void handlePayInvoice(inv.id)}
                  />
                ) : null}
              </AppCard>
            ))}

            <Text style={[styles.sectionTitle, { color: colors.textPrimary, marginTop: 8 }]}>
              Phiên đối soát COD ({wallet.settlements.length})
            </Text>
            {wallet.settlements.map((s) => (
              <AppCard key={s.id} style={{ marginBottom: 8 }}>
                <View style={styles.invHead}>
                  <Text style={{ color: colors.textPrimary, fontWeight: '800', fontSize: 14 }}>
                    {s.settlementCode ?? s.id}
                  </Text>
                  <AppBadge label={s.status} tone={s.status === 'TRANSFERRED' ? 'green' : 'blue'} />
                </View>
                <Text style={{ color: colors.brandNavy, fontSize: 15, fontWeight: '800', marginTop: 4 }}>
                  Thực nhận: {formatVnd(Number(s.netPayoutAmount) || 0)}
                </Text>
                <Text style={{ color: colors.textSecondary, fontSize: 12, marginTop: 2 }}>
                  Thu hộ gộp: {formatVnd(Number(s.grossCodAmount) || 0)} • Trừ phí: {formatVnd(Number(s.totalFeeDeducted) || 0)}
                </Text>
                {s.bankAccount ? (
                  <Text style={{ color: colors.textMuted, fontSize: 11.5, marginTop: 2 }}>
                    Tài khoản: {s.bankAccount}
                  </Text>
                ) : null}
              </AppCard>
            ))}
          </>
        ) : (
          <PrimaryButton title="Tải lại Ví COD" variant="outline" onPress={() => void loadWallet()} />
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { padding: 16, paddingBottom: 36 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  title: { fontSize: 21, fontWeight: '800' },
  bannerBox: { borderWidth: 1, borderRadius: 10, padding: 10, marginBottom: 12 },
  debtValue: { fontSize: 18, fontWeight: '900', marginTop: 10, marginBottom: 4 },
  bankRow: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 10, padding: 10, marginTop: 10 },
  sectionTitle: { fontSize: 15.5, fontWeight: '800', marginBottom: 8 },
  invHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
});
