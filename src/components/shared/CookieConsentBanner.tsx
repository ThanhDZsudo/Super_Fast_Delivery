import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Cookie, ShieldCheck, SlidersHorizontal } from 'lucide-react';
import { useCookieConsent } from '../../store/CookieConsentContext';
import { Modal } from '../ui/Modal';

export function CookieConsentBanner() {
  const {
    consent,
    preferencesModalOpen,
    openPreferencesModal,
    closePreferencesModal,
    acceptAll,
    declineToEssentialOnly,
    saveCustomPreferences,
  } = useCookieConsent();

  // Strictly opt-in: never pre-check optional categories when UNDECIDED
  const [sessionDraft, setSessionDraft] = useState(
    () => consent.status !== 'UNDECIDED' && consent.preferences.sessionPersistence,
  );
  const [optimizationDraft, setOptimizationDraft] = useState(
    () => consent.status !== 'UNDECIDED' && consent.preferences.experienceOptimization,
  );

  useEffect(() => {
    if (preferencesModalOpen) {
      setSessionDraft(
        consent.status !== 'UNDECIDED' && consent.preferences.sessionPersistence,
      );
      setOptimizationDraft(
        consent.status !== 'UNDECIDED' && consent.preferences.experienceOptimization,
      );
    }
  }, [preferencesModalOpen, consent]);

  return (
    <>
      {consent.status === 'UNDECIDED' && (
        <aside
          role="region"
          aria-label="Tùy chọn Cookie & Quyền riêng tư"
          className="fixed bottom-4 left-4 right-4 z-40 mx-auto max-w-[1060px] rounded-2xl border border-[#CBD5E1] bg-white/95 p-4 shadow-[0_14px_38px_rgba(15,23,42,0.18)] backdrop-blur-md sm:p-5 dark:border-slate-700 dark:bg-[#111827]/95 dark:shadow-[0_14px_38px_rgba(0,0,0,0.65)]"
        >
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-start gap-3">
              <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#0F4C81] dark:bg-sky-950/60 dark:text-sky-400">
                <Cookie className="h-5 w-5" />
              </div>
              <div className="space-y-1 text-xs leading-relaxed text-[#334155] dark:text-slate-300">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-slate-100">
                    Quản lý Cookie &amp; Dữ liệu phiên (Tuân thủ Luật BVDLCN Việt Nam)
                  </h2>
                  <span className="inline-flex items-center gap-1 rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-2 py-0.5 text-[10px] font-bold text-[#0F4C81] dark:border-sky-800 dark:bg-sky-950/70 dark:text-sky-300">
                    <ShieldCheck className="h-3 w-3" />
                    Chủ động Opt-in
                  </span>
                </div>
                <p>
                  Bạn hoàn toàn có quyền <strong>Chỉ dùng Cookie thiết yếu</strong> để sử dụng bình thường mọi chức năng. Nếu không chấp nhận nhóm tối ưu,{' '}
                  <strong>lượt đăng nhập không được lưu lại sau khi đóng trang</strong> (tắt trình duyệt sẽ cần đăng nhập lại) và lịch sử gợi ý / AI không lưu dài hạn. Xem chi tiết tại{' '}
                  <Link
                    to="/chinh-sach-cookie"
                    className="font-bold text-[#0F4C81] underline hover:text-[#F97316] dark:text-sky-400"
                  >
                    Chính sách Cookie
                  </Link>
                  .
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 lg:shrink-0">
              <button
                type="button"
                onClick={declineToEssentialOnly}
                className="h-9 rounded-xl border border-[#CBD5E1] bg-white px-3.5 text-xs font-semibold text-[#334155] transition hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                Chỉ dùng Cookie thiết yếu
              </button>
              <button
                type="button"
                onClick={openPreferencesModal}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#0F4C81]/35 bg-[#EFF6FF] px-3.5 text-xs font-bold text-[#0F4C81] transition hover:bg-[#DBEAFE] dark:border-sky-700 dark:bg-sky-950/60 dark:text-sky-300 dark:hover:bg-sky-900/60"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                Tùy chỉnh
              </button>
              <button
                type="button"
                onClick={acceptAll}
                className="h-9 rounded-xl bg-[#F97316] px-4 text-xs font-bold text-white shadow-xs transition hover:bg-[#EA580C]"
              >
                Chấp nhận tất cả
              </button>
            </div>
          </div>
        </aside>
      )}

      <Modal
        open={preferencesModalOpen}
        onClose={closePreferencesModal}
        title="Tùy chỉnh Cookie & Lưu trữ Phiên"
        subtitle="Không tự động bật các nhóm không thiết yếu nếu bạn chưa đồng ý (Luật Bảo vệ Dữ liệu Cá nhân 91/2025/QH15)."
      >
        <div className="space-y-3 text-xs">
          <label className="flex items-start gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 dark:border-slate-700 dark:bg-slate-900">
            <input
              type="checkbox"
              checked
              disabled
              className="mt-0.5 rounded border-slate-300 accent-[#0F4C81]"
            />
            <div>
              <div className="font-bold text-[#0F172A] dark:text-slate-100">
                1. Cookie &amp; Bộ nhớ Thiết yếu (Luôn bật)
              </div>
              <p className="mt-0.5 text-[#475569] dark:text-slate-400">
                Duy trì phiên làm việc tạm trong tab hiện tại (<code>sessionStorage</code>), mã bảo mật CAPTCHA tra cứu và ghi nhớ lựa chọn Cookie của bạn.
              </p>
            </div>
          </label>

          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[#E2E8F0] bg-white p-3.5 transition hover:border-[#0F4C81]/40 dark:border-slate-700 dark:bg-[#111827]">
            <input
              type="checkbox"
              checked={sessionDraft}
              onChange={(e) => setSessionDraft(e.target.checked)}
              className="mt-0.5 rounded border-slate-300 accent-[#0F4C81]"
            />
            <div>
              <div className="font-bold text-[#0F172A] dark:text-slate-100">
                2. Lưu phiên đăng nhập dài hạn (&ldquo;Ghi nhớ đăng nhập&rdquo;)
              </div>
              <p className="mt-0.5 text-[#475569] dark:text-slate-400">
                Cho phép lưu token JWT &amp; tài khoản đang đăng nhập sau khi tắt trình duyệt hoặc mở lại trang. Nếu tắt, bạn luôn đăng xuất khi đóng tab/trình duyệt.
              </p>
            </div>
          </label>

          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[#E2E8F0] bg-white p-3.5 transition hover:border-[#0F4C81]/40 dark:border-slate-700 dark:bg-[#111827]">
            <input
              type="checkbox"
              checked={optimizationDraft}
              onChange={(e) => setOptimizationDraft(e.target.checked)}
              className="mt-0.5 rounded border-slate-300 accent-[#F97316]"
            />
            <div>
              <div className="font-bold text-[#0F172A] dark:text-slate-100">
                3. Tối ưu trải nghiệm, Giao diện &amp; Lịch sử Chatbot AI
              </div>
              <p className="mt-0.5 text-[#475569] dark:text-slate-400">
                Lưu chế độ Sáng/Tối, lịch sử hội thoại trợ lý AI liên phiên và gợi ý tìm kiếm bưu cục gần đây để tăng tốc trải nghiệm.
              </p>
            </div>
          </label>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            <Link
              to="/chinh-sach-cookie"
              onClick={closePreferencesModal}
              className="font-bold text-[#0F4C81] hover:underline dark:text-sky-400"
            >
              Xem Chính sách Cookie đầy đủ →
            </Link>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={declineToEssentialOnly}
                className="h-9 rounded-lg border border-[#CBD5E1] bg-white px-3 font-semibold text-[#475569] hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                Chỉ thiết yếu
              </button>
              <button
                type="button"
                onClick={() =>
                  saveCustomPreferences({
                    sessionPersistence: sessionDraft,
                    experienceOptimization: optimizationDraft,
                  })
                }
                className="h-9 rounded-lg bg-[#0F4C81] px-4 font-bold text-white hover:bg-[#0B3A63]"
              >
                Lưu lựa chọn
              </button>
            </div>
          </div>
        </div>
      </Modal>
    </>
  );
}
