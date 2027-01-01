import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Modal, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Edit3, QrCode, RefreshCw, X, XCircle } from 'lucide-react-native';
import { useAuthStore } from '../../../src/context/AuthStoreContext';
import { useAppTheme } from '../../../src/context/ThemeContext';
import { updateReceiverSchema } from '../../../src/domain/schemas';
import { apiRequest } from '../../../src/services/apiClient';
import type { Order } from '../../../src/domain/types';
import { formatVnd, matchesSearchWithPhoneLast4 } from '../../../src/utils/format';
import { AppBadge, AppCard, PrimaryButton, StyledInput } from '../../../src/components/ui/FormLabel';
import { SvgQrBarcode } from '../../../src/components/ui/SvgQrBarcode';
import type { z } from 'zod';

type UpdateReceiverForm = z.infer<typeof updateReceiverSchema>;

export default function CustomerOrdersScreen() {
  const { serverBaseUrl } = useAuthStore();
  const { colors } = useAppTheme();

  const [orders, setOrders] = useState<Order[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [qrOrder, setQrOrder] = useState<Order | null>(null);
  const [editingOrder, setEditingOrder] = useState<Order | null>(null);

  const editForm = useForm<UpdateReceiverForm>({
    resolver: zodResolver(updateReceiverSchema),
    defaultValues: { receiverName: '', receiverPhone: '', receiverAddress: '' },
  });

  const loadOrders = useCallback(async () => {
    setLoading(true);
    try {
      const list = await apiRequest<Order[]>(serverBaseUrl, '/api/orders');
      setOrders(list);
      setStatusMessage(null);
    } catch (err) {
      setStatusMessage(
        err instanceof Error ? err.message : 'Không tải được danh sách đơn hàng. Chạm làm mới để thử lại.',
      );
    } finally {
      setLoading(false);
    }
  }, [serverBaseUrl]);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  const filteredOrders = useMemo(() => {
    return orders.filter((o) =>
      matchesSearchWithPhoneLast4(
        searchQuery,
        [o.senderPhone, o.receiverPhone],
        [o.waybillCode, o.senderName, o.receiverName, o.receiverAddress],
      ),
    );
  }, [orders, searchQuery]);

  const openEditModal = (order: Order) => {
    setEditingOrder(order);
    editForm.reset({
      receiverName: order.receiverName,
      receiverPhone: order.receiverPhone,
      receiverAddress: order.receiverAddress,
    });
  };

  const handleSaveReceiver = editForm.handleSubmit(async (values) => {
    if (!editingOrder) return;
    try {
      const updated = await apiRequest<Order>(
        serverBaseUrl,
        `/api/orders/${encodeURIComponent(editingOrder.id)}/receiver`,
        { method: 'PATCH', body: values },
      );
      setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
      setStatusMessage(`Đã cập nhật người nhận đơn ${updated.waybillCode}.`);
      setEditingOrder(null);
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Không thể sửa đơn hàng.');
    }
  });

  const handleCancelOrder = async (order: Order) => {
    try {
      const updated = await apiRequest<Order>(
        serverBaseUrl,
        `/api/orders/${encodeURIComponent(order.id)}/cancel`,
        { method: 'POST' },
      );
      setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
      setStatusMessage(`Đã hủy đơn ${updated.waybillCode}.`);
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Không thể hủy đơn hàng.');
    }
  };

  return (
    <SafeAreaView edges={['top']} style={[styles.safe, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.topRow}>
          <Text style={[styles.title, { color: colors.textPrimary }]}>Đơn hàng của tôi</Text>
          <Pressable
            onPress={() => void loadOrders()}
            style={[styles.refreshBtn, { backgroundColor: colors.card, borderColor: colors.border }]}
          >
            <RefreshCw size={16} color={colors.textPrimary} />
          </Pressable>
        </View>

        <StyledInput
          testID="orders-search-input"
          label="Tìm mã vận đơn / 4 số cuối SĐT"
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder="VD: SFD- hoặc 4321"
        />

        {statusMessage ? (
          <View style={[styles.banner, { backgroundColor: colors.brandBlueSoft, borderColor: colors.border }]}>
            <Text style={{ color: colors.brandBlueText, fontSize: 12.5, fontWeight: '700' }}>
              {statusMessage}
            </Text>
          </View>
        ) : null}

        {loading && orders.length === 0 ? (
          <Text style={{ color: colors.textMuted, fontSize: 13 }}>Đang tải danh sách đơn...</Text>
        ) : null}

        {filteredOrders.map((order) => {
          const editable = order.status === 'CREATED' || order.status === 'PICKUP_REQUESTED';
          return (
            <AppCard key={order.id} style={{ marginBottom: 12 }}>
              <View style={styles.cardHead}>
                <Text style={[styles.waybill, { color: colors.textPrimary }]}>{order.waybillCode}</Text>
                <AppBadge
                  label={order.status}
                  tone={
                    order.status === 'DELIVERED'
                      ? 'green'
                      : order.status === 'CANCELLED'
                        ? 'red'
                        : 'orange'
                  }
                />
              </View>

              <Text style={[styles.line, { color: colors.textSecondary }]}>
                Người nhận: {order.receiverName} • {order.receiverPhone}
              </Text>
              <Text style={[styles.line, { color: colors.textMuted }]}>{order.receiverAddress}</Text>
              <Text style={[styles.feeLine, { color: colors.textPrimary }]}>
                COD: {formatVnd(order.codAmount)} • Cước: {formatVnd(order.totalShippingFee)}
              </Text>

              <View style={styles.actionsRow}>
                <Pressable
                  testID={`order-qr-${order.id}`}
                  onPress={() => setQrOrder(order)}
                  style={[styles.actionBtn, { backgroundColor: colors.brandBlueSoft }]}
                >
                  <QrCode size={14} color={colors.brandBlueText} />
                  <Text style={[styles.actionText, { color: colors.brandBlueText }]}>Nhãn QR</Text>
                </Pressable>

                {editable ? (
                  <>
                    <Pressable
                      testID={`order-edit-${order.id}`}
                      onPress={() => openEditModal(order)}
                      style={[styles.actionBtn, { backgroundColor: colors.elevated }]}
                    >
                      <Edit3 size={14} color={colors.textPrimary} />
                      <Text style={[styles.actionText, { color: colors.textPrimary }]}>Sửa nhận</Text>
                    </Pressable>
                    <Pressable
                      testID={`order-cancel-${order.id}`}
                      onPress={() => void handleCancelOrder(order)}
                      style={[styles.actionBtn, { backgroundColor: colors.dangerSoft }]}
                    >
                      <XCircle size={14} color={colors.dangerText} />
                      <Text style={[styles.actionText, { color: colors.dangerText }]}>Hủy đơn</Text>
                    </Pressable>
                  </>
                ) : (
                  <Text style={{ fontSize: 11, color: colors.textMuted }}>
                    FR-09: Đã bàn giao vận chuyển (khóa sửa/hủy)
                  </Text>
                )}
              </View>
            </AppCard>
          );
        })}
      </ScrollView>

      <Modal visible={Boolean(qrOrder)} transparent animationType="fade" onRequestClose={() => setQrOrder(null)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.modalHead}>
              <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>Nhãn QR Vận đơn</Text>
              <Pressable testID="qr-modal-close-btn" onPress={() => setQrOrder(null)}>
                <X size={20} color={colors.textMuted} />
              </Pressable>
            </View>
            {qrOrder ? (
              <SvgQrBarcode
                code={qrOrder.waybillCode}
                caption={`${qrOrder.receiverName} • ${qrOrder.receiverPhone}`}
              />
            ) : null}
          </View>
        </View>
      </Modal>

      <Modal
        visible={Boolean(editingOrder)}
        transparent
        animationType="slide"
        onRequestClose={() => setEditingOrder(null)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.modalOverlay}
        >
          <View style={[styles.modalCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.modalHead}>
              <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>
                Sửa người nhận ({editingOrder?.waybillCode})
              </Text>
              <Pressable onPress={() => setEditingOrder(null)}>
                <X size={20} color={colors.textMuted} />
              </Pressable>
            </View>
            <Controller
              control={editForm.control}
              name="receiverName"
              render={({ field: { value, onChange } }) => (
                <StyledInput
                  label="Tên người nhận"
                  required
                  value={value}
                  onChangeText={onChange}
                  error={editForm.formState.errors.receiverName?.message}
                />
              )}
            />
            <Controller
              control={editForm.control}
              name="receiverPhone"
              render={({ field: { value, onChange } }) => (
                <StyledInput
                  label="Số điện thoại"
                  required
                  value={value}
                  onChangeText={onChange}
                  keyboardType="phone-pad"
                  error={editForm.formState.errors.receiverPhone?.message}
                />
              )}
            />
            <Controller
              control={editForm.control}
              name="receiverAddress"
              render={({ field: { value, onChange } }) => (
                <StyledInput
                  label="Địa chỉ giao hàng"
                  required
                  value={value}
                  onChangeText={onChange}
                  error={editForm.formState.errors.receiverAddress?.message}
                />
              )}
            />
            <PrimaryButton title="Lưu thay đổi" variant="orange" onPress={handleSaveReceiver} />
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { padding: 16, paddingBottom: 36 },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  title: { fontSize: 21, fontWeight: '800' },
  refreshBtn: { width: 38, height: 38, borderRadius: 11, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  banner: { borderWidth: 1, borderRadius: 10, padding: 10, marginBottom: 12 },
  cardHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  waybill: { fontSize: 15.5, fontWeight: '800' },
  line: { fontSize: 12.5, marginTop: 2 },
  feeLine: { fontSize: 13, fontWeight: '700', marginTop: 6 },
  actionsRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginTop: 10 },
  actionBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6 },
  actionText: { fontSize: 12, fontWeight: '700' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(2,6,23,0.72)', justifyContent: 'center', padding: 18 },
  modalCard: { borderRadius: 18, borderWidth: 1, padding: 16 },
  modalHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  modalTitle: { fontSize: 16, fontWeight: '800' },
});
