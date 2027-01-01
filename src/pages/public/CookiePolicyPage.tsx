import { CheckCircle2, Cookie, ShieldAlert, ShieldCheck, SlidersHorizontal } from 'lucide-react';
import { PublicLayout } from '../../layouts/PublicLayout';
import { useCookieConsent } from '../../store/CookieConsentContext';

const COOKIE_INVENTORY = [
  {
    key: 'sfd_cookie_consent_v1',
    group: 'Thiết yếu (Luôn bật)',
    purpose: 'Lưu trạng thái đồng ý hoặc từ chối Cookie của người dùng theo phiên bản chính sách.',
    retention: '12 tháng',
    declinedBehavior: 'Vẫn lưu quyết định từ chối để không hỏi lặp lại mỗi trang.',
  },
  {
    key: 'sfd_tab_session_user_v1 / CAPTCHA',
    group: 'Thiết yếu (Trong tab)',
    purpose: 'Duy trì đăng nhập tạm thời khi F5 trong tab đang mở và xác thực chống bot tra cứu vận đơn.',
    retention: 'Đến khi đóng tab / 15 phút',
    declinedBehavior: 'Hoạt động bình thường trong phiên mở tab; tự xóa sạch ngay khi tắt trang.',
  },
  {
    key: 'sfd_jwt_token_v1 / currentUserId',
    group: 'Lưu phiên đăng nhập',
    purpose: 'Hỗ trợ tính năng "Ghi nhớ đăng nhập" để quay lại không phải đăng nhập lại.',
    retention: 'Theo hạn JWT / Tới khi đăng xuất',
    declinedBehavior: 'Không ghi vào localStorage; tắt tab hoặc trình duyệt sẽ yêu cầu đăng nhập lại.',
  },
  {
    key: 'sfd_theme & sfd_ai_chat_history_v1_*',
    group: 'Tối ưu trải nghiệm & AI',
    purpose: 'Ghi nhớ giao diện Sáng/Tối, lịch sử hỏi đáp AI Copilot và gợi ý bưu cục/tuyến gần đây.',
    retention: 'Trong trình duyệt',
    declinedBehavior: 'Không lưu dài hạn xuống localStorage (lần truy cập mới khởi tạo lại mặc định).',
  },
];

export function CookiePolicyPage() {
  const {
    consent,
    sessionPersistenceAllowed,
    optimizationAllowed,
    acceptAll,
    declineToEssentialOnly,
    openPreferencesModal,
  } = useCookieConsent();

  return (
    <PublicLayout>
      <div className="mx-auto max-w-[1040px] space-y-6 px-6 py-8">
        <header className="rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xs dark:border-slate-700 dark:bg-[#111827]">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-3 py-1 text-xs font-bold text-[#0F4C81] dark:border-sky-800 dark:bg-sky-950/70 dark:text-sky-300">
                <Cookie className="h-3.5 w-3.5" />
                Chính sách Cookie &amp; Bộ nhớ trình duyệt (PDPL 91/2025/QH15)
              </div>
              <h1 className="text-2xl font-extrabold text-[#0F172A] dark:text-slate-100">
                Minh bạch quyền lựa chọn Cookie trên Super Fast Delivery
              </h1>
              <p className="max-w-2xl text-xs leading-relaxed text-[#475569] dark:text-slate-300">
                Áp dụng nguyên tắc đồng ý chủ động (Opt-in), không áp đặt đồng ý ngầm định. Bạn luôn có quyền sử dụng đầy đủ hệ thống dù chọn Chỉ dùng Cookie thiết yếu hay Chấp nhận tối ưu.
              </p>
            </div>

            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-xs dark:border-slate-700 dark:bg-slate-900">
              <div className="font-bold text-[#0F172A] dark:text-slate-100">
                Trạng thái hiện tại của bạn:
              </div>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 font-semibold text-emerald-700 border border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800">
                  <CheckCircle2 className="h-3 w-3" />
                  Thiết yếu: Bật
                </span>
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-semibold ${
                    sessionPersistenceAllowed
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                      : 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                  }`}
                >
                  Lưu đăng nhập: {sessionPersistenceAllowed ? 'Cho phép' : 'Tạm theo tab'}
                </span>
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-semibold ${
                    optimizationAllowed
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                      : 'border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  Tối ưu &amp; AI: {optimizationAllowed ? 'Bật' : 'Tắt'}
                </span>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={acceptAll}
                  className="rounded-lg bg-[#F97316] px-3 py-1.5 font-bold text-white hover:bg-[#EA580C]"
                >
                  Chấp nhận tất cả
                </button>
                <button
                  type="button"
                  onClick={openPreferencesModal}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 font-semibold text-[#0F4C81] hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800 dark:text-sky-300"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  Tùy chỉnh
                </button>
                <button
                  type="button"
                  onClick={declineToEssentialOnly}
                  className="rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 font-semibold text-red-700 hover:bg-red-100 dark:border-red-800 dark:bg-red-950/50 dark:text-red-300"
                >
                  Rút lại đồng ý &amp; chỉ dùng thiết yếu
                </button>
              </div>
              {consent.updatedAt && (
                <div className="mt-2 text-[11px] text-[#64748B] dark:text-slate-400">
                  Cập nhật lần cuối: {new Date(consent.updatedAt).toLocaleString('vi-VN')} ({consent.status})
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Comparison: Accepted vs Declined */}
        <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-5 dark:border-emerald-800 dark:bg-emerald-950/25">
            <h2 className="flex items-center gap-2 text-sm font-extrabold text-emerald-800 dark:text-emerald-300">
              <ShieldCheck className="h-4 w-4" />
              Khi bạn CHẤP NHẬN Cookie tối ưu
            </h2>
            <ul className="mt-2.5 space-y-1.5 text-xs text-[#334155] dark:text-slate-300">
              <li>• Ghi nhớ phiên đăng nhập an toàn ngay cả khi tắt trình duyệt và mở lại.</li>
              <li>• Lưu toàn bộ lịch sử trò chuyện Trợ lý AI Copilot và ngữ cảnh tạo đơn.</li>
              <li>• Ghi nhớ giao diện Sáng/Tối và ưu tiên tốc độ tải tra cứu lặp lại.</li>
            </ul>
          </div>

          <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-5 dark:border-amber-800 dark:bg-amber-950/25">
            <h2 className="flex items-center gap-2 text-sm font-extrabold text-amber-800 dark:text-amber-300">
              <ShieldAlert className="h-4 w-4" />
              Khi bạn CHỈ DÙNG THIẾT YẾU / KHÔNG CHẤP NHẬN
            </h2>
            <ul className="mt-2.5 space-y-1.5 text-xs text-[#334155] dark:text-slate-300">
              <li>• Vẫn sử dụng bình thường mọi chức năng: tạo đơn, tra cứu, báo giá, điều phối, giao hàng.</li>
              <li>• <strong>Không lưu đăng nhập lâu dài:</strong> đóng tab / tắt trình duyệt sẽ yêu cầu đăng nhập lại ở lần truy cập kế tiếp.</li>
              <li>• Không lưu dữ liệu tối ưu hóa cá nhân (lịch sử AI, giao diện) sang phiên sau — trải nghiệm ở mức cơ bản thay vì tối ưu sẵn.</li>
            </ul>
          </div>
        </section>

        {/* Detailed Inventory Table */}
        <section className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-xs dark:border-slate-700 dark:bg-[#111827]">
          <div className="border-b border-[#E2E8F0] bg-[#F8FAFC] px-5 py-3 dark:border-slate-700 dark:bg-slate-900">
            <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-slate-100">
              Danh mục Cookie &amp; Bộ nhớ Cục bộ đang sử dụng
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">
                <tr>
                  <th className="py-3 pl-5 pr-3">Khóa / Nhóm</th>
                  <th className="px-3 py-3">Phân loại</th>
                  <th className="px-3 py-3">Mục đích</th>
                  <th className="px-3 py-3">Thời hạn</th>
                  <th className="py-3 pl-3 pr-5">Khi không chấp nhận</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] dark:divide-slate-800">
                {COOKIE_INVENTORY.map((row) => (
                  <tr key={row.key} className="hover:bg-slate-50 dark:hover:bg-slate-800/60">
                    <td className="py-3 pl-5 pr-3 font-mono text-[11px] font-bold text-[#0F4C81] dark:text-sky-400">
                      {row.key}
                    </td>
                    <td className="px-3 py-3 font-semibold text-[#0F172A] dark:text-slate-100">
                      {row.group}
                    </td>
                    <td className="px-3 py-3 text-[#334155] dark:text-slate-300">
                      {row.purpose}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap text-[#475569] dark:text-slate-400">
                      {row.retention}
                    </td>
                    <td className="py-3 pl-3 pr-5 text-[#475569] dark:text-slate-300">
                      {row.declinedBehavior}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </PublicLayout>
  );
}
