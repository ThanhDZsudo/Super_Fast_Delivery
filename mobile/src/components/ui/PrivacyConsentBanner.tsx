import React, { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { ShieldCheck, SlidersHorizontal, X } from 'lucide-react-native';
import { usePrivacyConsent } from '../../context/PrivacyConsentContext';
import { useAppTheme } from '../../context/ThemeContext';
import { useSafeInsetsOrZero } from '../../utils/safeInsets';
import { PrimaryButton } from './FormLabel';

export function PrivacyConsentBanner() {
  const {
    consent,
    loaded,
    preferencesModalOpen,
    openPreferencesModal,
    closePreferencesModal,
    acceptAll,
    declineToEssentialOnly,
    saveCustomPreferences,
  } = usePrivacyConsent();
  const { colors } = useAppTheme();
  const insets = useSafeInsetsOrZero();

  const [sessionPref, setSessionPref] = useState(consent.preferences.sessionPersistence);
  const [optPref, setOptPref] = useState(consent.preferences.experienceOptimization);

  useEffect(() => {
    setSessionPref(consent.preferences.sessionPersistence);
    setOptPref(consent.preferences.experienceOptimization);
  }, [consent, preferencesModalOpen]);

  const showBanner = loaded && consent.status === 'UNDECIDED' && !preferencesModalOpen;

  return (
    <>
      {showBanner ? (
        <View
          testID="privacy-consent-banner"
          style={[
            styles.bannerContainer,
            {
              backgroundColor: colors.card,
              borderColor: colors.brandOrange,
              bottom: Math.max(76, insets.bottom + 72),
            },
          ]}
        >
          <View style={styles.bannerHeader}>
            <ShieldCheck size={18} color={colors.brandOrange} />
            <Text style={[styles.bannerTitle, { color: colors.textPrimary }]}>
              Quyền riêng tư & Lưu trữ dữ liệu (NĐ 13/2023)
            </Text>
          </View>
          <Text style={[styles.bannerBody, { color: colors.textSecondary }]}>
            Nếu bạn từ chối lưu trữ tối ưu, bạn vẫn dùng mọi tính năng bình thường, nhưng phiên đăng nhập sẽ xóa khi đóng ứng dụng và giao diện/AI không lưu trên thiết bị.
          </Text>
          <View style={styles.bannerActions}>
            <Pressable
              testID="consent-essential-only"
              onPress={() => void declineToEssentialOnly()}
              style={[styles.secondaryBtn, { borderColor: colors.border, backgroundColor: colors.elevated }]}
            >
              <Text style={[styles.secondaryText, { color: colors.textSecondary }]}>
                Chỉ thiết yếu
              </Text>
            </Pressable>
            <Pressable
              testID="consent-customize"
              onPress={openPreferencesModal}
              style={[styles.secondaryBtn, { borderColor: colors.border }]}
            >
              <SlidersHorizontal size={14} color={colors.textSecondary} style={{ marginRight: 4 }} />
              <Text style={[styles.secondaryText, { color: colors.textSecondary }]}>
                Tùy chỉnh
              </Text>
            </Pressable>
            <Pressable
              testID="consent-accept-all"
              onPress={() => void acceptAll()}
              style={[styles.acceptBtn, { backgroundColor: colors.brandOrange }]}
            >
              <Text style={styles.acceptText}>Chấp nhận</Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      <Modal
        visible={preferencesModalOpen}
        transparent
        animationType="slide"
        onRequestClose={closePreferencesModal}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalCard,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>
                Tùy chọn Lưu trữ & Dữ liệu thiết bị
              </Text>
              <Pressable onPress={closePreferencesModal} accessibilityLabel="Đóng">
                <X size={20} color={colors.textMuted} />
              </Pressable>
            </View>

            <View style={[styles.prefRow, { borderColor: colors.border }]}>
              <View style={styles.prefTextCol}>
                <Text style={[styles.prefTitle, { color: colors.textPrimary }]}>
                  Dữ liệu thiết yếu (Bắt buộc)
                </Text>
                <Text style={[styles.prefDesc, { color: colors.textMuted }]}>
                  Bảo mật CSRF/CAPTCHA, kết nối máy chủ và giữ quyền phiên làm việc hiện tại.
                </Text>
              </View>
              <Switch value disabled />
            </View>

            <View style={[styles.prefRow, { borderColor: colors.border }]}>
              <View style={styles.prefTextCol}>
                <Text style={[styles.prefTitle, { color: colors.textPrimary }]}>
                  Ghi nhớ đăng nhập (JWT SecureStore)
                </Text>
                <Text style={[styles.prefDesc, { color: colors.textMuted }]}>
                  Tự động giữ đăng nhập an toàn giữa các lần mở ứng dụng.
                </Text>
              </View>
              <Switch
                testID="switch-session-persistence"
                value={sessionPref}
                onValueChange={setSessionPref}
              />
            </View>

            <View style={[styles.prefRow, { borderColor: colors.border }]}>
              <View style={styles.prefTextCol}>
                <Text style={[styles.prefTitle, { color: colors.textPrimary }]}>
                  Tối ưu trải nghiệm (Theme, Cache, AI Chat)
                </Text>
                <Text style={[styles.prefDesc, { color: colors.textMuted }]}>
                  Lưu chế độ Dark/Light, danh mục bưu cục offline và lịch sử AI Copilot.
                </Text>
              </View>
              <Switch
                testID="switch-experience-optimization"
                value={optPref}
                onValueChange={setOptPref}
              />
            </View>

            <View style={styles.modalButtons}>
              <PrimaryButton
                title="Lưu tùy chọn"
                variant="navy"
                onPress={() =>
                  void saveCustomPreferences({
                    sessionPersistence: sessionPref,
                    experienceOptimization: optPref,
                  })
                }
                style={{ flex: 1, marginRight: 8 }}
              />
              <PrimaryButton
                title="Chấp nhận tất cả"
                variant="orange"
                onPress={() => void acceptAll()}
                style={{ flex: 1 }}
              />
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  bannerContainer: {
    position: 'absolute',
    left: 14,
    right: 14,
    bottom: 16,
    borderRadius: 16,
    borderWidth: 1.5,
    padding: 14,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 12,
    elevation: 8,
    zIndex: 40,
  },
  bannerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
  },
  bannerTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    marginLeft: 8,
  },
  bannerBody: {
    fontSize: 12,
    lineHeight: 17,
    marginBottom: 10,
  },
  bannerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 8,
  },
  secondaryBtn: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
  },
  secondaryText: {
    fontSize: 12,
    fontWeight: '600',
  },
  acceptBtn: {
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  acceptText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '700',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(2, 6, 23, 0.7)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    padding: 20,
    paddingBottom: 28,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  prefRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  prefTextCol: {
    flex: 1,
    paddingRight: 12,
  },
  prefTitle: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  prefDesc: {
    fontSize: 12,
    marginTop: 2,
    lineHeight: 16,
  },
  modalButtons: {
    flexDirection: 'row',
    marginTop: 16,
  },
});
