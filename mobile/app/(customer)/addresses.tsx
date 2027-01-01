import React, { useCallback, useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Edit3, MapPin, Plus, Star, Trash2 } from 'lucide-react-native';
import { useAuthStore } from '../../src/context/AuthStoreContext';
import { useAppTheme } from '../../src/context/ThemeContext';
import { savedAddressSchema } from '../../src/domain/schemas';
import { apiRequest } from '../../src/services/apiClient';
import type { SavedAddress } from '../../src/domain/types';
import { AppBadge, AppCard, PrimaryButton, StyledInput } from '../../src/components/ui/FormLabel';
import { ProvinceWardSlashInput } from '../../src/components/ui/ProvinceWardSlashInput';
import type { z } from 'zod';

type AddressForm = z.infer<typeof savedAddressSchema>;

export default function CustomerAddressesScreen() {
  const { serverBaseUrl, catalog } = useAuthStore();
  const { colors } = useAppTheme();

  const [addresses, setAddresses] = useState<SavedAddress[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [slashText, setSlashText] = useState('');
  const [banner, setBanner] = useState<string | null>(null);

  const form = useForm<AddressForm>({
    resolver: zodResolver(savedAddressSchema),
    defaultValues: {
      label: '',
      contactName: '',
      phone: '',
      provinceId: 'prov-hn',
      ward: '',
      streetAddress: '',
      defaultAddress: false,
    },
  });

  const loadAddresses = useCallback(async () => {
    try {
      const list = await apiRequest<SavedAddress[]>(serverBaseUrl, '/api/customer/addresses');
      setAddresses(list);
    } catch (err) {
      setBanner(err instanceof Error ? err.message : 'Không tải được sổ địa chỉ.');
    }
  }, [serverBaseUrl]);

  useEffect(() => {
    void loadAddresses();
  }, [loadAddresses]);

  const handleSave = form.handleSubmit(async (values) => {
    setBanner(null);
    try {
      if (editingId) {
        const updated = await apiRequest<SavedAddress>(
          serverBaseUrl,
          `/api/customer/addresses/${encodeURIComponent(editingId)}`,
          { method: 'PUT', body: values },
        );
        setAddresses((prev) =>
          prev.map((a) =>
            a.id === updated.id
              ? updated
              : updated.defaultAddress
                ? { ...a, defaultAddress: false }
                : a,
          ),
        );
        setEditingId(null);
        setBanner(`Đã cập nhật địa chỉ "${updated.label}".`);
      } else {
        const created = await apiRequest<SavedAddress>(serverBaseUrl, '/api/customer/addresses', {
          method: 'POST',
          body: values,
        });
        setAddresses((prev) => [
          created,
          ...prev.map((a) => (created.defaultAddress ? { ...a, defaultAddress: false } : a)),
        ]);
        setBanner(`Đã thêm địa chỉ "${created.label}".`);
      }
      form.reset();
      setSlashText('');
    } catch (err) {
      setBanner(err instanceof Error ? err.message : 'Không thể lưu địa chỉ.');
    }
  });

  const handleEdit = (addr: SavedAddress) => {
    setEditingId(addr.id);
    form.reset({
      label: addr.label,
      contactName: addr.contactName,
      phone: addr.phone,
      provinceId: addr.provinceId,
      ward: addr.ward,
      streetAddress: addr.streetAddress,
      defaultAddress: addr.defaultAddress,
    });
  };

  const handleSetDefault = async (id: string) => {
    try {
      const updated = await apiRequest<SavedAddress>(
        serverBaseUrl,
        `/api/customer/addresses/${encodeURIComponent(id)}/default`,
        { method: 'PATCH' },
      );
      setAddresses((prev) =>
        prev.map((a) => ({ ...a, defaultAddress: a.id === updated.id })),
      );
    } catch (err) {
      setBanner(err instanceof Error ? err.message : 'Không đặt mặc định được.');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await apiRequest(serverBaseUrl, `/api/customer/addresses/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      setAddresses((prev) => prev.filter((a) => a.id !== id));
    } catch (err) {
      setBanner(err instanceof Error ? err.message : 'Không xóa được địa chỉ.');
    }
  };

  return (
    <SafeAreaView edges={['top']} style={[styles.safe, { backgroundColor: colors.background }]}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <Text style={[styles.title, { color: colors.textPrimary }]}>Sổ địa chỉ lấy hàng</Text>

          <AppCard style={{ marginBottom: 14 }}>
            {banner ? (
              <Text style={{ color: colors.brandBlueText, fontSize: 12.5, fontWeight: '700', marginBottom: 8 }}>
                {banner}
              </Text>
            ) : null}

            <ProvinceWardSlashInput
              label="Chọn Tỉnh/TP / Phường nhanh"
              required
              value={slashText}
              onChangeText={setSlashText}
              provinces={catalog.provinces}
              hubs={catalog.hubs}
              onSelectSuggestion={(s) => {
                setSlashText(s.formattedValue);
                form.setValue('provinceId', s.provinceId);
                if (s.ward) form.setValue('ward', s.ward);
              }}
            />

            <Controller
              control={form.control}
              name="label"
              render={({ field: { value, onChange } }) => (
                <StyledInput
                  label="Nhãn gợi nhớ (VD: Kho Gia Thụy)"
                  required
                  value={value}
                  onChangeText={onChange}
                  error={form.formState.errors.label?.message}
                />
              )}
            />
            <Controller
              control={form.control}
              name="contactName"
              render={({ field: { value, onChange } }) => (
                <StyledInput
                  label="Người liên hệ"
                  required
                  value={value}
                  onChangeText={onChange}
                  error={form.formState.errors.contactName?.message}
                />
              )}
            />
            <Controller
              control={form.control}
              name="phone"
              render={({ field: { value, onChange } }) => (
                <StyledInput
                  label="Số điện thoại"
                  required
                  value={value}
                  onChangeText={onChange}
                  keyboardType="phone-pad"
                  error={form.formState.errors.phone?.message}
                />
              )}
            />
            <Controller
              control={form.control}
              name="ward"
              render={({ field: { value, onChange } }) => (
                <StyledInput
                  label="Phường / Xã / Thị xã"
                  required
                  value={value}
                  onChangeText={onChange}
                  error={form.formState.errors.ward?.message}
                />
              )}
            />
            <Controller
              control={form.control}
              name="streetAddress"
              render={({ field: { value, onChange } }) => (
                <StyledInput
                  label="Số nhà, tên đường"
                  required
                  value={value}
                  onChangeText={onChange}
                  error={form.formState.errors.streetAddress?.message}
                />
              )}
            />
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
              <Text style={{ color: colors.textSecondary, fontSize: 13, fontWeight: '600' }}>Đặt làm địa chỉ mặc định</Text>
              <Controller
                control={form.control}
                name="defaultAddress"
                render={({ field: { value, onChange } }) => <Switch value={value} onValueChange={onChange} />}
              />
            </View>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {editingId ? (
                <PrimaryButton
                  title="Hủy sửa"
                  variant="outline"
                  onPress={() => {
                    setEditingId(null);
                    form.reset();
                  }}
                  style={{ flex: 1 }}
                />
              ) : null}
              <PrimaryButton
                title={editingId ? 'Cập nhật địa chỉ' : 'Lưu địa chỉ mới'}
                variant="orange"
                onPress={handleSave}
                icon={<Plus size={16} color="#FFFFFF" />}
                style={{ flex: 1 }}
              />
            </View>
          </AppCard>

          {addresses.map((addr) => (
            <AppCard key={addr.id} highlighted={addr.defaultAddress} style={{ marginBottom: 10 }}>
              <View style={styles.addrHead}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <MapPin size={15} color={colors.brandNavy} />
                  <Text style={[styles.addrLabel, { color: colors.textPrimary }]}>{addr.label}</Text>
                </View>
                {addr.defaultAddress ? <AppBadge label="Mặc định" tone="orange" /> : null}
              </View>
              <Text style={{ color: colors.textSecondary, fontSize: 13 }}>
                {addr.contactName} • {addr.phone}
              </Text>
              <Text style={{ color: colors.textMuted, fontSize: 12.5, marginTop: 2 }}>
                {addr.streetAddress}, {addr.ward}
              </Text>
              <View style={styles.actions}>
                <Pressable onPress={() => handleEdit(addr)} style={styles.smallAction}>
                  <Edit3 size={14} color={colors.textPrimary} />
                  <Text style={{ color: colors.textPrimary, fontSize: 12, fontWeight: '700' }}>Sửa</Text>
                </Pressable>
                {!addr.defaultAddress ? (
                  <Pressable onPress={() => void handleSetDefault(addr.id)} style={styles.smallAction}>
                    <Star size={14} color={colors.brandNavy} />
                    <Text style={{ color: colors.brandNavy, fontSize: 12, fontWeight: '700' }}>Đặt mặc định</Text>
                  </Pressable>
                ) : null}
                <Pressable onPress={() => void handleDelete(addr.id)} style={styles.smallAction}>
                  <Trash2 size={14} color={colors.dangerText} />
                  <Text style={{ color: colors.dangerText, fontSize: 12, fontWeight: '700' }}>Xóa</Text>
                </Pressable>
              </View>
            </AppCard>
          ))}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { padding: 16, paddingBottom: 36 },
  title: { fontSize: 21, fontWeight: '800', marginBottom: 12 },
  addrHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  addrLabel: { fontSize: 15, fontWeight: '800' },
  actions: { flexDirection: 'row', gap: 16, marginTop: 10 },
  smallAction: { flexDirection: 'row', alignItems: 'center', gap: 4 },
});
