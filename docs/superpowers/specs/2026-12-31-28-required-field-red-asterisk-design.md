# Spec 28: Mandatory Field Red Asterisk (`*`) Standardization Across All Forms

**Date:** 2026-12-31  
**Status:** Auto-Approved per User Instruction (#3, #28)  
**Scope:** Reusable `FormLabel` / `RequiredMark` UI Component + All Required Inputs Across Public, Auth, Portal, Ops, Driver, and Admin Forms  

---

## 1. Goal & User Requirement
Every form field where user input is mandatory must clearly display a red asterisk (`*`, color `#DC2626` in Light Mode / `#F87171` in Dark Mode) right in its label/title (for example: `Địa chỉ chi tiết (Google Places) *`), while keeping HTML5 native `noValidate` + React Hook Form + Zod custom Vietnamese validation intact.

## 2. Design & Component Standard
1. **Create `src/components/ui/FormLabel.tsx`:**
   - Export `RequiredMark`: `<span className="ml-0.5 font-bold text-[#DC2626] dark:text-red-400" aria-hidden="true">*</span>`
   - Export `FormLabel`: `<label htmlFor={htmlFor} className={...}>{children}{required && <RequiredMark />}</label>`
2. **Audit Rules (Required vs Optional):**
   - **Required (`*` red):** Any input/select required by Zod schema or submit guard in that active mode/tab:
     - `LoginPage`: `Email hoặc Số điện thoại *`, `Mật khẩu *`.
     - `RegisterPage`: `Họ và tên *`, `Số điện thoại *`, `Email *`, `Mốc Tỉnh/Thành phố hoạt động chính *`, `Bưu cục / Kho làm việc đăng ký *`, `Phân hạng Khách hàng *`, `Mật khẩu *`, `Xác nhận mật khẩu *`, `Biển số xe *` & `Số GPLX *` (when `DRIVER`), `Tên doanh nghiệp *` & `Mã số thuế *` (when `ENTERPRISE`).
     - `ForgotPasswordModal`: `Email tài khoản *`, `Mã OTP Gmail *`, `Mật khẩu mới *`, `Xác nhận mật khẩu mới *`.
     - `ProtectedRoute` change-password modal: `Mật khẩu hiện tại *`, `Mật khẩu mới *`, `Xác nhận mật khẩu mới *`.
     - `WaybillTrackingPage` & `HomePage` tracking verification + `CaptchaChallengeBox`: `Mã vận đơn *`, `4 số cuối SĐT (Người gửi hoặc Nhận) *`, `Mã xác thực CAPTCHA *`.
     - `QuoteEstimatorPage`: `Tỉnh/TP lấy hàng *`, `Tỉnh/TP giao hàng *`, `Khối lượng thực (kg) *`, `Dài (cm) *`, `Rộng (cm) *`, `Cao (cm) *`, `Loại hàng hóa *`, `Loại xe *`, and `Giá trị khai báo *` (only when `HIGH_VALUE`).
     - `CreateOrderPage`: `Mốc Tỉnh/TP đi *`, `Địa chỉ chi tiết (Google Places) *` (sender), `Tên người nhận *`, `Số điện thoại *`, `Mốc Tỉnh/TP đến *`, `Địa chỉ chi tiết (Google Places) *` (receiver), `Dài (cm) *`, `Rộng (cm) *`, `Cao (cm) *`, `KL thực (kg) *`, `Loại hàng hóa *`, `Giá trị khai báo (VNĐ) *` (when `HIGH_VALUE`). Optional fields (`Tiền thu hộ COD`, `Kho lấy hàng đã lưu`) remain without `*`.
     - `AddressesPage`: `Tên gợi nhớ / Kho *`, `Số điện thoại *`, `Mốc Tỉnh/Thành phố *`, `Địa chỉ chi tiết (Google Places Autocomplete) *` (`Phường / Xã / Khu vực` optional unless user enters).
     - `B2b2cHubRelayPanel` / `HubScanPage` / `ManifestsPage` / `FailedOrdersPage` / `DriverTasksPage` / `AdminProvincesHubsPage` / `AdminFleetDriversPage` / `AdminPricingPage` / `AdminContentPage` / `AdminAiSettingsPage`: Apply `FormLabel required` / `RequiredMark` to all mandatory inputs in modals, forms, and action panels (e.g., stamp code, refusal/lock reason, hub code/name/address, pricing rule fields, banner/news title & image/content, e-POD photo/reason).
3. **No Native HTML5 Validation Regression:**
   - All `<form>` tags retain `noValidate`. Labels keep `htmlFor` accessibility bindings and readable regex compatibility with tests (`Email` remains inside `Email *`).

## 3. Acceptance Criteria
- `RequiredMark` renders visible red `*` (`text-[#DC2626] dark:text-red-400`) on all mandatory form labels across all 5 portals.
- Optional inputs (`COD`, `Ghi chú`, optional filters) do not show false red asterisks.
- Existing & new Vitest + RHF/Zod form tests pass 100%.
