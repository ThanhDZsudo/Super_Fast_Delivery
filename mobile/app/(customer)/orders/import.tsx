import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FileSpreadsheet, Upload } from 'lucide-react-native';
import { useAuthStore } from '../../../src/context/AuthStoreContext';
import { useAppTheme } from '../../../src/context/ThemeContext';
import { apiRequest } from '../../../src/services/apiClient';
import type { Order } from '../../../src/domain/types';
import { VN_PHONE_REGEX } from '../../../src/utils/format';
import { AppBadge, AppCard, PrimaryButton, StyledInput } from '../../../src/components/ui/FormLabel';

interface ParsedCsvRow {
  rowNum: number;
  valid: boolean;
  error?: string;
  payload?: Record<string, unknown>;
}

function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      out.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  out.push(current.trim());
  return out;
}

function parseCsvRows(rawCsv: string, senderName: string, senderPhone: string): ParsedCsvRow[] {
  const lines = rawCsv
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith('originProvinceId'));

  return lines.map((line, idx) => {
    const cols = splitCsvLine(line);
    const [originId, destId, receiverName, receiverPhone, receiverAddress, weightStr, codStr] = cols;
    const weight = Number((weightStr ?? '').replace(',', '.'));
    if (!originId || !destId) {
      return { rowNum: idx + 1, valid: false, error: 'Thiếu mã Tỉnh đi/đến' };
    }
    if (!receiverName || !VN_PHONE_REGEX.test(receiverPhone ?? '')) {
      return { rowNum: idx + 1, valid: false, error: 'Sai tên hoặc SĐT người nhận (10 số)' };
    }
    if (!Number.isFinite(weight) || weight <= 0) {
      return { rowNum: idx + 1, valid: false, error: 'Khối lượng phải > 0' };
    }
    return {
      rowNum: idx + 1,
      valid: true,
      payload: {
        originProvinceId: originId,
        destProvinceId: destId,
        senderName,
        senderPhone,
        senderAddress: 'Kho lấy hàng mặc định',
        receiverName,
        receiverPhone,
        receiverAddress: receiverAddress || 'Trung tâm Tỉnh/TP',
        lengthCm: 30,
        widthCm: 20,
        heightCm: 20,
        actualWeightKg: weight,
        cargoType: 'NORMAL',
        serviceSpeed: 'STANDARD',
        deliveryModel: 'DOOR_TO_DOOR',
        feePayer: 'SENDER',
        vehicleType: 'TRUCK_2T',
        pricingModel: 'ZONE_WEIGHT',
        declaredValue: 0,
        codAmount: Number(codStr) || 0,
      },
    };
  });
}

export default function CustomerImportScreen() {
  const { serverBaseUrl, currentUser } = useAuthStore();
  const { colors } = useAppTheme();

  const [csvText, setCsvText] = useState(
    'prov-hn,prov-dn,Anh Nam,0987654321,"123 Lê Duẩn, Hải Châu, Đà Nẵng",2.5,350000',
  );
  const [submitting, setSubmitting] = useState(false);
  const [resultMsg, setResultMsg] = useState<string | null>(null);

  const parsed = useMemo(
    () =>
      parseCsvRows(
        csvText,
        currentUser?.fullName ?? 'Shop Đối tác CSV',
        currentUser?.phone ?? '0911000001',
      ),
    [csvText, currentUser?.fullName, currentUser?.phone],
  );
  const validRows = parsed.filter((r) => r.valid && r.payload);
  const invalidRows = parsed.filter((r) => !r.valid);

  const handlePickCsv = async () => {
    const picked = await DocumentPicker.getDocumentAsync({
      type: ['text/csv', 'text/plain', 'text/comma-separated-values'],
      copyToCacheDirectory: true,
    });
    if (picked.canceled || !picked.assets?.[0]?.uri) return;
    try {
      const resp = await fetch(picked.assets[0].uri);
      const text = await resp.text();
      setCsvText(text);
    } catch {
      setResultMsg('Không đọc được nội dung tệp CSV đã chọn.');
    }
  };

  const handleImportSubmit = async () => {
    if (validRows.length === 0) return;
    setSubmitting(true);
    setResultMsg(null);
    try {
      const res = await apiRequest<Order[]>(serverBaseUrl, '/api/orders/import', {
        method: 'POST',
        body: { orders: validRows.map((r) => r.payload) },
      });
      setResultMsg(`Đã tạo thành công ${res.length} vận đơn từ CSV.`);
    } catch (err) {
      setResultMsg(err instanceof Error ? err.message : 'Import đơn hàng thất bại.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Text style={[styles.title, { color: colors.textPrimary }]}>Import Đơn hàng hàng loạt (CSV)</Text>
        <Text style={[styles.sub, { color: colors.textMuted }]}>
          Giới hạn tối đa 500 dòng/lượt và 2 lượt/phút (bucket tách biệt với tạo đơn lẻ).
        </Text>

        <AppCard style={{ marginBottom: 12 }}>
          <PrimaryButton
            title="Chọn tệp CSV từ điện thoại"
            variant="navy"
            onPress={() => void handlePickCsv()}
            icon={<FileSpreadsheet size={16} color="#FFFFFF" />}
            style={{ marginBottom: 12 }}
          />
          <StyledInput
            label="Nội dung CSV (originId,destId,ten,sdt,diachi,kg,cod)"
            value={csvText}
            onChangeText={setCsvText}
            multiline
            style={{ minHeight: 96, textAlignVertical: 'top' }}
          />
          <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
            <AppBadge label={`Hợp lệ: ${validRows.length}`} tone="green" />
            <AppBadge label={`Lỗi: ${invalidRows.length}`} tone="red" />
          </View>
          {invalidRows.map((r) => (
            <Text key={r.rowNum} style={{ color: colors.dangerText, fontSize: 12, marginBottom: 4 }}>
              • Dòng {r.rowNum}: {r.error}
            </Text>
          ))}
          {resultMsg ? (
            <Text style={{ color: colors.brandBlueText, fontSize: 13, fontWeight: '700', marginBottom: 10 }}>
              {resultMsg}
            </Text>
          ) : null}
          <PrimaryButton
            title={`Import ${validRows.length} đơn hợp lệ`}
            variant="orange"
            loading={submitting}
            disabled={validRows.length === 0 || validRows.length > 500}
            onPress={() => void handleImportSubmit()}
            icon={<Upload size={16} color="#FFFFFF" />}
          />
        </AppCard>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { padding: 16, paddingBottom: 36 },
  title: { fontSize: 20, fontWeight: '800' },
  sub: { fontSize: 12.5, marginTop: 4, marginBottom: 12, lineHeight: 18 },
});
