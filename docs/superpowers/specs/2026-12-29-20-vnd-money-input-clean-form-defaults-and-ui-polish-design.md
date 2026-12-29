# Design Spec 20: Dot-Formatted VNĐ Currency Inputs, Clean Empty Form Defaults & Input UX Polish

**Date:** 2026-12-29  
**Implemented In Commits:** `e192f38`, `b2dd9e4`, `9cb63e5`, `e0669eb`  
**Modules:** `src/components/ui/MoneyInput.tsx`, `src/utils/format.ts`, `src/pages/portal/CreateOrderPage.tsx`, `src/pages/portal/BulkImportPage.tsx`, `src/pages/public/QuoteEstimatorPage.tsx`, `src/pages/admin/AdminPricingPage.tsx`, `src/components/auth/ForgotPasswordModal.tsx`, `src/pages/public/HomePage.tsx`, `src/pages/public/WaybillTrackingPage.tsx`

---

## 1. Intent & Why

Unformatted numeric money fields (`2000000`, `1250000`) are error-prone for Vietnamese shippers when entering COD amounts, declared values, and base tariffs. Meanwhile, pre-populated sample COD amounts (`2.000.000 ₫` / `850.000 ₫`), pre-loaded Excel rows on `/portal/orders/import`, hardcoded tracking bar values (`SFD-2612-88412`), and overly long/wide-tracked placeholders in OTP forms confuse real users into submitting sample values unintentionally.

## 2. Architecture & UX Behavior

### Dot-Separated VNĐ Money Input (`MoneyInput` + `format.ts`)
- **`formatVndDots(amount: number)` & `parseVndDigits(raw: string)` (`src/utils/format.ts`):** Formats integer VNĐ amounts with period thousands separators (e.g., `5.000.000`, `0`) while stripping non-digit input safely (`Number.isSafeInteger`).
- **`MoneyInput` (`src/components/ui/MoneyInput.tsx`):** Reusable controlled numeric-text input (`inputMode="numeric"`) displaying live dot-grouped formatting with a non-intrusive trailing `₫` currency adornment (`showCurrency = true`), dark/light mode parity, and auto-select on focus when the value is `0`.
- Applied across order creation (`CreateOrderPage.tsx` for declared value & COD), public quote estimation (`QuoteEstimatorPage.tsx`), and admin pricing configuration (`AdminPricingPage.tsx`).

### Clean Empty-State Defaults & Input Polish
- **Order Creation (`CreateOrderPage.tsx`):** Initialized declared value and COD amounts to `0` rather than hardcoded sample money amounts.
- **Bulk Excel/CSV Import (`BulkImportPage.tsx`):** Starts empty (`EMPTY_IMPORT_RESULT`, `0` rows) awaiting an actual `.xlsx`/`.csv` upload, with an explicit opt-in `"Xem thử dữ liệu mẫu"` preview button (`createSampleDemoImportRows`) instead of auto-loading fake rows on mount.
- **Tracking Search Inputs (`HomePage.tsx`, `WaybillTrackingPage.tsx`):** Removed hardcoded `SFD-2612-88412` default value inside search input bars so visitors type freely (kept explicit clickable quick-fill actions separate).
- **OTP Password Reset UX (`ForgotPasswordModal.tsx`):** Removed wide letter-spaced and long placeholder text inside the OTP and password inputs for clean scannability.

## 3. Verification

- `src/utils/__tests__/format.test.ts`: asserts `formatVndDots`, `parseVndDigits`, and `formatVnd`.
- `src/components/ui/__tests__/MoneyInput.test.tsx`: verifies live dot-formatted rendering, currency change callbacks, and digit sanitization.
- `src/pages/portal/__tests__/portal.test.tsx`: asserts empty initial state on `/portal/orders/import` and explicit sample-preview trigger.
- `src/pages/public/__tests__/publicPages.test.tsx`: verifies empty initial hero tracking input.
