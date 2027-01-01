import React, { useEffect, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import { QrCode, Settings, X } from 'lucide-react-native';
import { useAppTheme } from '../../context/ThemeContext';
import { PrimaryButton } from '../ui/FormLabel';
import { useSafeInsetsOrZero } from '../../utils/safeInsets';

export interface QrScannerModalProps {
  visible: boolean;
  title?: string;
  onClose: () => void;
  onScanned: (code: string) => void;
}

export function QrScannerModal({
  visible,
  title = 'Quét mã QR / Mã vạch vận đơn',
  onClose,
  onScanned,
}: QrScannerModalProps) {
  const { colors } = useAppTheme();
  const insets = useSafeInsetsOrZero();
  const [permission, requestPermission] = useCameraPermissions();
  const [manualCode, setManualCode] = useState('');
  const [locked, setLocked] = useState(false);
  const unlockTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (unlockTimerRef.current) clearTimeout(unlockTimerRef.current);
    };
  }, []);

  const handleBarcode = (result: BarcodeScanningResult) => {
    if (locked || !result?.data) return;
    setLocked(true);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    const clean = result.data.trim().toUpperCase();
    onScanned(clean);
    onClose();
    if (unlockTimerRef.current) clearTimeout(unlockTimerRef.current);
    unlockTimerRef.current = setTimeout(() => setLocked(false), 600);
  };

  const permanentlyDenied = permission && !permission.granted && permission.canAskAgain === false;

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        testID="qr-scanner-modal"
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={[styles.container, { backgroundColor: colors.background }]}
      >
        <View
          style={[
            styles.header,
            {
              borderBottomColor: colors.border,
              paddingTop: Math.max(16, insets.top + 8),
            },
          ]}
        >
          <View style={styles.headerLeft}>
            <QrCode size={20} color={colors.brandOrange} />
            <Text style={[styles.headerTitle, { color: colors.textPrimary }]}>{title}</Text>
          </View>
          <Pressable
            testID="qr-scanner-close-btn"
            onPress={onClose}
            style={[styles.closeBtn, { backgroundColor: colors.elevated }]}
          >
            <X size={20} color={colors.textPrimary} />
          </Pressable>
        </View>

        <View style={styles.cameraArea}>
          {permission?.granted ? (
            <CameraView
              style={styles.camera}
              facing="back"
              barcodeScannerSettings={{
                barcodeTypes: ['qr', 'code128', 'code39', 'ean13', 'ean8'],
              }}
              onBarcodeScanned={handleBarcode}
            />
          ) : (
            <View style={[styles.permBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Text style={[styles.permTitle, { color: colors.textPrimary }]}>
                Cần cấp quyền Camera
              </Text>
              <Text style={[styles.permDesc, { color: colors.textMuted }]}>
                {permanentlyDenied
                  ? 'Quyền Camera đang bị từ chối trên hệ thống. Mở Cài đặt thiết bị để cấp lại quyền cho Expo Go / Super Fast Delivery.'
                  : 'Ứng dụng cần Camera để quét mã QR trên phiếu gửi hàng hoặc tem niêm phong B2B2C.'}
              </Text>
              {permanentlyDenied ? (
                <PrimaryButton
                  title="Mở Cài đặt thiết bị"
                  variant="navy"
                  icon={<Settings size={15} color="#FFFFFF" />}
                  onPress={() => void Linking.openSettings()}
                />
              ) : (
                <PrimaryButton
                  title="Cấp quyền Camera ngay"
                  variant="orange"
                  onPress={() => void requestPermission()}
                />
              )}
            </View>
          )}
        </View>

        <View
          style={[
            styles.manualFooter,
            {
              backgroundColor: colors.card,
              borderTopColor: colors.border,
              paddingBottom: Math.max(16, insets.bottom + 8),
            },
          ]}
        >
          <Text style={[styles.manualLabel, { color: colors.textSecondary }]}>
            Hoặc nhập mã thủ công nếu tem bị mờ:
          </Text>
          <View style={styles.manualRow}>
            <TextInput
              value={manualCode}
              onChangeText={setManualCode}
              placeholder="SFD-2612-88412 hoặc TEM-..."
              placeholderTextColor={colors.textMuted}
              autoCapitalize="characters"
              style={[
                styles.manualInput,
                {
                  color: colors.textPrimary,
                  backgroundColor: colors.inputBg,
                  borderColor: colors.border,
                },
              ]}
            />
            <PrimaryButton
              title="Dùng mã"
              variant="navy"
              onPress={() => {
                if (!manualCode.trim()) return;
                onScanned(manualCode.trim().toUpperCase());
                setManualCode('');
                onClose();
              }}
            />
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    paddingBottom: 14,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 },
  headerTitle: { fontSize: 15.5, fontWeight: '800' },
  closeBtn: { padding: 8, borderRadius: 999 },
  cameraArea: { flex: 1, padding: 16, justifyContent: 'center' },
  camera: { flex: 1, borderRadius: 18, overflow: 'hidden' },
  permBox: { borderWidth: 1, borderRadius: 16, padding: 20, gap: 10 },
  permTitle: { fontSize: 16, fontWeight: '800' },
  permDesc: { fontSize: 13, lineHeight: 19 },
  manualFooter: { borderTopWidth: 1, padding: 16 },
  manualLabel: { fontSize: 12.5, fontWeight: '600', marginBottom: 8 },
  manualRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  manualInput: {
    flex: 1,
    minHeight: 46,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    fontSize: 14,
  },
});
