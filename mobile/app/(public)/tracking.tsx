import React, { useCallback, useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { SafeAreaView } from 'react-native-safe-area-context';
import { SvgXml } from 'react-native-svg';
import { Lock, QrCode, RefreshCw, Search, ShieldAlert } from 'lucide-react-native';
import { useAuthStore } from '../../src/context/AuthStoreContext';
import { useAppTheme } from '../../src/context/ThemeContext';
import { trackingVerifySchema } from '../../src/domain/schemas';
import { apiRequest } from '../../src/services/apiClient';
import type { z } from 'zod';
import {
  AppBadge,
  AppCard,
  FormLabel,
  PrimaryButton,
  StyledInput,
} from '../../src/components/ui/FormLabel';
import { QrScannerModal } from '../../src/components/scanner/QrScannerModal';
import { RoadMapWebView } from '../../src/components/maps/RoadMapWebView';
import { formatDateTimeVi, formatVnd } from '../../src/utils/format';
import type { RoutePoint } from '../../src/domain/types';

type TrackingVerifyFormValues = z.infer<typeof trackingVerifySchema>;

interface CaptchaResponse {
  captchaId: string;
  imageSvg?: string;
  svgDataUri?: string;
  expiresInSeconds: number;
}

interface TrackingHistoryItem {
  status: string;
  title?: string;
  description?: string;
  note?: string;
  location?: string;
  createdAt?: string;
  timestamp?: string;
}

interface PublicTrackingDto {
  waybillCode: string;
  status: string;
  originProvinceId?: string;
  destProvinceId?: string;
  originProvinceName?: string;
  destProvinceName?: string;
  senderName: string;
  senderPhone: string;
  senderAddress?: string;
  receiverName: string;
  receiverPhone: string;
  receiverAddress?: string;
  cargoType?: string;
  serviceSpeed?: string;
  etaLabel?: string;
  financialsRedacted?: boolean;
  codAmount?: number | null;
  totalShippingFee?: number | null;
  histories?: TrackingHistoryItem[];
  history?: TrackingHistoryItem[];
}

function extractSvgXml(challenge: CaptchaResponse | null): string | null {
  const raw = challenge?.imageSvg ?? challenge?.svgDataUri;
  if (!raw) return null;
  const trimmed = raw.trim();
  if (trimmed.startsWith('<svg')) return trimmed;
  const prefix = 'data:image/svg+xml;utf8,';
  if (trimmed.startsWith(prefix)) {
    try {
      return decodeURIComponent(trimmed.slice(prefix.length));
    } catch {
      return trimmed.slice(prefix.length);
    }
  }
  return null;
}

export default function TrackingScreen() {
  const { serverBaseUrl, catalog } = useAuthStore();
  const { colors } = useAppTheme();

  const [captcha, setCaptcha] = useState<CaptchaResponse | null>(null);
  const [captchaError, setCaptchaError] = useState<string | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [trackingResult, setTrackingResult] = useState<PublicTrackingDto | null>(null);
  const [routePolyline, setRoutePolyline] = useState<RoutePoint[]>([]);

  const {
    control,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<TrackingVerifyFormValues>({
    resolver: zodResolver(trackingVerifySchema),
    mode: 'onBlur',
    defaultValues: { waybillCode: '', phoneLast4: '', captchaCode: '' },
  });

  const loadCaptcha = useCallback(async () => {
    setCaptchaError(null);
    try {
      const res = await apiRequest<CaptchaResponse>(serverBaseUrl, '/api/public/captcha', {
        skipAuth: true,
      });
      setCaptcha(res);
    } catch (err) {
      setCaptcha(null);
      setCaptchaError(err instanceof Error ? err.message : 'Không tải được CAPTCHA từ máy chủ.');
    }
  }, [serverBaseUrl]);

  useEffect(() => {
    void loadCaptcha();
  }, [loadCaptcha]);

  const onSubmit = handleSubmit(async (values) => {
    setVerifyError(null);
    setLoading(true);
    const code = values.waybillCode.trim().toUpperCase();
    try {
      const verifyRes = await apiRequest<{
        trackingToken: string;
        expiresInSeconds: number;
        tracking?: PublicTrackingDto;
      }>(serverBaseUrl, '/api/public/tracking/verify', {
        method: 'POST',
        skipAuth: true,
        body: {
          waybillCode: code,
          phoneLast4: values.phoneLast4.trim(),
          captchaId: captcha?.captchaId ?? '',
          captchaCode: values.captchaCode.trim().toUpperCase(),
        },
      });

      const detail =
        verifyRes.tracking ??
        (await apiRequest<PublicTrackingDto>(
          serverBaseUrl,
          `/api/public/tracking/${encodeURIComponent(code)}`,
          {
            headers: { 'X-Tracking-Token': verifyRes.trackingToken },
            skipAuth: true,
          },
        ));
      setTrackingResult(detail);

      const orig = catalog.provinces.find((p) => p.id === detail.originProvinceId);
      const dest = catalog.provinces.find((p) => p.id === detail.destProvinceId);
      if (orig && dest) {
        try {
          const road = await apiRequest<{ coordinates?: RoutePoint[] }>(
            serverBaseUrl,
            `/api/public/routing/road?originLng=${orig.centerLng}&originLat=${orig.centerLat}&destLng=${dest.centerLng}&destLat=${dest.centerLat}&variant=CT01`,
            { skipAuth: true },
          );
          setRoutePolyline(Array.isArray(road.coordinates) ? road.coordinates : []);
        } catch {
          setRoutePolyline([]);
        }
      }
    } catch (err) {
      setVerifyError(
        err instanceof Error ? err.message : 'Xác thực tra cứu thất bại. Kiểm tra 4 số cuối & CAPTCHA.',
      );
      void loadCaptcha();
      setValue('captchaCode', '');
    } finally {
      setLoading(false);
    }
  });

  const svgXml = extractSvgXml(captcha);
  const originProv = catalog.provinces.find((p) => p.id === trackingResult?.originProvinceId) ?? catalog.provinces[0];
  const destProv = catalog.provinces.find((p) => p.id === trackingResult?.destProvinceId) ?? catalog.provinces[1] ?? catalog.provinces[0];
  const timelineItems = trackingResult?.histories ?? trackingResult?.history ?? [];

  return (
    <SafeAreaView edges={['top']} style={[styles.safe, { backgroundColor: colors.background }]}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <Text style={[styles.title, { color: colors.textPrimary }]}>Tra cứu Vận đơn Công khai</Text>
          <Text style={[styles.subtitle, { color: colors.textMuted }]}>
            Bảo mật PII: yêu cầu đúng 4 số cuối SĐT người gửi/nhận + mã CAPTCHA một lần.
          </Text>

          <AppCard style={{ marginBottom: 14 }}>
            {verifyError ? (
              <View style={[styles.errBox, { backgroundColor: colors.dangerSoft, borderColor: colors.danger }]}>
                <ShieldAlert size={16} color={colors.dangerText} />
                <Text style={[styles.errText, { color: colors.dangerText }]}>{verifyError}</Text>
              </View>
            ) : null}

            <View style={styles.qrRow}>
              <View style={{ flex: 1 }}>
                <Controller
                  control={control}
                  name="waybillCode"
                  render={({ field: { value, onChange } }) => (
                    <StyledInput
                      testID="tracking-code-input"
                      label="Mã vận đơn"
                      required
                      value={value}
                      onChangeText={onChange}
                      autoCapitalize="characters"
                      placeholder="VD: SFD-2612-88412"
                      error={errors.waybillCode?.message}
                    />
                  )}
                />
              </View>
              <Pressable
                testID="tracking-open-qr-btn"
                onPress={() => setScannerOpen(true)}
                style={[styles.qrBtn, { backgroundColor: colors.brandNavyDark }]}
              >
                <QrCode size={18} color="#FFFFFF" />
                <Text style={styles.qrBtnText}>Quét QR</Text>
              </Pressable>
            </View>

            <Controller
              control={control}
              name="phoneLast4"
              render={({ field: { value, onChange } }) => (
                <StyledInput
                  testID="tracking-phone4-input"
                  label="4 số cuối SĐT người gửi hoặc nhận"
                  required
                  value={value}
                  onChangeText={onChange}
                  keyboardType="number-pad"
                  maxLength={4}
                  placeholder="VD: 4321"
                  error={errors.phoneLast4?.message}
                />
              )}
            />

            <FormLabel label="Mã xác thực CAPTCHA" required />
            <View style={styles.captchaRow}>
              <View
                testID="tracking-captcha-svg"
                style={[styles.captchaBox, { backgroundColor: '#FFFFFF', borderColor: colors.border }]}
              >
                {svgXml ? (
                  <SvgXml xml={svgXml} width={140} height={44} />
                ) : (
                  <Text style={{ color: '#64748B', fontSize: 11.5, textAlign: 'center', paddingHorizontal: 6 }}>
                    {captchaError ? 'Lỗi kết nối' : 'Đang tải CAPTCHA...'}
                  </Text>
                )}
              </View>
              <Pressable
                onPress={() => void loadCaptcha()}
                style={[styles.refreshBtn, { borderColor: colors.border, backgroundColor: colors.elevated }]}
              >
                <RefreshCw size={16} color={colors.textPrimary} />
              </Pressable>
            </View>
            {captchaError ? (
              <Text style={{ color: colors.dangerText, fontSize: 12, marginBottom: 8 }}>{captchaError}</Text>
            ) : null}

            <Controller
              control={control}
              name="captchaCode"
              render={({ field: { value, onChange } }) => (
                <StyledInput
                  testID="tracking-captcha-input"
                  value={value}
                  onChangeText={onChange}
                  autoCapitalize="characters"
                  placeholder="Nhập mã trên hình"
                  error={errors.captchaCode?.message}
                />
              )}
            />

            <PrimaryButton
              testID="tracking-verify-btn"
              title="Xác thực & Tra cứu"
              variant="orange"
              loading={loading}
              onPress={onSubmit}
              icon={<Search size={16} color="#FFFFFF" />}
            />
          </AppCard>

          {trackingResult ? (
            <AppCard highlighted>
              <View style={styles.resultTop}>
                <Text style={[styles.resultCode, { color: colors.textPrimary }]}>
                  {trackingResult.waybillCode}
                </Text>
                <AppBadge label={trackingResult.status} tone="orange" />
              </View>

              <View style={[styles.piiBox, { backgroundColor: colors.elevated, borderColor: colors.border }]}>
                <Text style={[styles.piiLine, { color: colors.textPrimary }]}>
                  Người gửi: {trackingResult.senderName} • {trackingResult.senderPhone}
                </Text>
                <Text style={[styles.piiLine, { color: colors.textPrimary }]}>
                  Người nhận: {trackingResult.receiverName} • {trackingResult.receiverPhone}
                </Text>
                {trackingResult.receiverAddress ? (
                  <Text style={[styles.piiLine, { color: colors.textSecondary }]}>
                    Giao tới: {trackingResult.receiverAddress}
                  </Text>
                ) : null}
              </View>

              <View style={[styles.financeBox, { backgroundColor: colors.brandBlueSoft, borderColor: colors.border }]}>
                <Lock size={15} color={colors.brandBlueText} />
                <Text style={[styles.financeText, { color: colors.brandBlueText }]}>
                  {trackingResult.financialsRedacted || trackingResult.codAmount == null
                    ? 'Tiền COD & Cước phí: Đã ẩn để bảo mật công khai (đăng nhập chủ đơn để xem đầy đủ).'
                    : `Thu hộ COD: ${formatVnd(trackingResult.codAmount)} • Tổng cước: ${formatVnd(
                        trackingResult.totalShippingFee ?? 0,
                      )}`}
                </Text>
              </View>

              {originProv && destProv ? (
                <View style={{ marginVertical: 12 }}>
                  <RoadMapWebView
                    mode="corridor"
                    height={210}
                    originPoint={[originProv.centerLng, originProv.centerLat]}
                    destPoint={[destProv.centerLng, destProv.centerLat]}
                    originName={originProv.name}
                    destName={destProv.name}
                    polyline={routePolyline}
                  />
                </View>
              ) : null}

              {timelineItems.map((h, i) => (
                <View key={i} style={[styles.histRow, { borderLeftColor: colors.brandOrange }]}>
                  <Text style={[styles.histStatus, { color: colors.textPrimary }]}>
                    {h.title ? `${h.title} (${h.status})` : h.status}
                  </Text>
                  {h.description || h.note ? (
                    <Text style={[styles.histNote, { color: colors.textSecondary }]}>
                      {h.description ?? h.note}
                    </Text>
                  ) : null}
                  {h.location ? (
                    <Text style={[styles.histTime, { color: colors.textMuted }]}>Tại: {h.location}</Text>
                  ) : null}
                  {h.createdAt || h.timestamp ? (
                    <Text style={[styles.histTime, { color: colors.textMuted }]}>
                      {formatDateTimeVi(h.createdAt ?? h.timestamp ?? '')}
                    </Text>
                  ) : null}
                </View>
              ))}
            </AppCard>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>

      <QrScannerModal
        visible={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onScanned={(code) => {
          setValue('waybillCode', code);
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { padding: 16, paddingBottom: 36 },
  title: { fontSize: 21, fontWeight: '800' },
  subtitle: { fontSize: 12.5, marginTop: 4, marginBottom: 14, lineHeight: 18 },
  errBox: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 10, padding: 10, marginBottom: 12 },
  errText: { flex: 1, fontSize: 12.5, fontWeight: '600' },
  qrRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  qrBtn: { marginTop: 24, borderRadius: 12, paddingHorizontal: 12, height: 46, flexDirection: 'row', alignItems: 'center', gap: 6 },
  qrBtnText: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '700' },
  captchaRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 },
  captchaBox: { width: 148, height: 48, borderRadius: 10, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  refreshBtn: { width: 46, height: 46, borderRadius: 10, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  resultTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  resultCode: { fontSize: 17, fontWeight: '800' },
  piiBox: { borderWidth: 1, borderRadius: 12, padding: 10, gap: 4, marginBottom: 10 },
  piiLine: { fontSize: 13, fontWeight: '600' },
  financeBox: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 12, padding: 10 },
  financeText: { flex: 1, fontSize: 12.5, fontWeight: '700', lineHeight: 18 },
  histRow: { borderLeftWidth: 3, paddingLeft: 10, paddingVertical: 6, marginTop: 6 },
  histStatus: { fontSize: 13, fontWeight: '700' },
  histNote: { fontSize: 12, marginTop: 2 },
  histTime: { fontSize: 11, marginTop: 2 },
});
