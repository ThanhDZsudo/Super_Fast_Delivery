# Implementation Plan 20: Dot-Formatted VNĐ Money Input, Clean Form Defaults & UX Polish

> **For agentic workers:** Backfill / reference plan matching [Design Spec 20](file:///e:/BaiTap/Logistics/docs/superpowers/specs/2026-12-29-20-vnd-money-input-clean-form-defaults-and-ui-polish-design.md). Status: **Implemented & Verified**.

**Goal:** Format all VNĐ financial inputs cleanly with period separators (`5.000.000`), eliminate unintended sample pre-fills across order creation, bulk import, and tracking search bars, and polish OTP modal placeholders.

**Tech Stack:** React 18, TypeScript, Tailwind CSS, Vitest, Testing Library.

**Spec:** [2026-12-29-20-vnd-money-input-clean-form-defaults-and-ui-polish-design.md](file:///e:/BaiTap/Logistics/docs/superpowers/specs/2026-12-29-20-vnd-money-input-clean-form-defaults-and-ui-polish-design.md)

## Global Constraints
- Never expose sample defaults that silently submit fake COD amounts or sample orders as user data.
- Preserve accessibility (`aria-label`, `inputMode="numeric"`) and dark/light theme readability.

---

### Task 1: VNĐ Formatter Helpers & Reusable `MoneyInput` Component
**Files:** `src/utils/format.ts`, `src/components/ui/MoneyInput.tsx`, `src/utils/__tests__/format.test.ts`, `src/components/ui/__tests__/MoneyInput.test.tsx`
- [x] Implement `formatVndDots` and `parseVndDigits` and wire into `formatVnd`.
- [x] Build `<MoneyInput>` and replace plain `<input type="number">` currency inputs in `CreateOrderPage.tsx`, `QuoteEstimatorPage.tsx`, and `AdminPricingPage.tsx`.
- [x] Verify unit tests in `format.test.ts` and `MoneyInput.test.tsx`.

### Task 2: Empty Form Initialization & Placeholder Cleanups
**Files:** `src/pages/portal/CreateOrderPage.tsx`, `src/pages/portal/BulkImportPage.tsx`, `src/pages/public/HomePage.tsx`, `src/pages/public/WaybillTrackingPage.tsx`, `src/components/auth/ForgotPasswordModal.tsx`
- [x] Zero initial COD/declared values on `CreateOrderPage.tsx` and keep `BulkImportPage.tsx` empty until file upload or explicit sample preview click.
- [x] Clear prefilled waybill codes in tracking search inputs and simplify OTP/password placeholders in `ForgotPasswordModal.tsx`.
- [x] Verify `portal.test.tsx` and `publicPages.test.tsx`.
