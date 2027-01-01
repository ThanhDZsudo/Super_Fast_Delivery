# Unified Slash Search, Required Asterisks, Vietnam Cookie Compliance & Dark Mode Sync Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (or superpowers:subagent-driven-development) to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver 4 cohesive UX/Compliance upgrades cleanly via strict TDD (`RED -> verify RED -> GREEN`): `Tỉnh/TP / Phường/Xã` slash search (Spec 27), uniform red `*` required labels (Spec 28), Vietnam PDPL 91/2025 Cookie Consent with non-persistent login when unaccepted (Spec 29), and cohesive Dark Mode contrast + guaranteed Map Dark Mode switching (Spec 30).

**Architecture:** Modularize shared logic into focused utilities/contexts (`locationSlashSearch.ts`, `ProvinceWardSlashInput.tsx`, `FormLabel.tsx`, `cookieConsentStorage.ts`, `CookieConsentContext.tsx`, `CookieConsentBanner.tsx`, `CookiePolicyPage.tsx`, `@layer components` dark palette in `index.css`, and inline raster dark style + stateful theme sync in `mapStyles.ts`, `VietnamHubMap.tsx`, `VietnamCorridorMap.tsx`). Existing backend APIs require zero breaking schema changes; JWT session handling cleanly forks between `localStorage` (opted-in) and `sessionStorage` (essential-only).

**Tech Stack:** React 19, TypeScript, Tailwind CSS v4, React Hook Form + Zod, MapLibre GL JS, Vitest + Testing Library, Chrome DevTools verification.

**Specs:**
- `docs/superpowers/specs/2026-12-31-27-unified-province-ward-slash-search-design.md`
- `docs/superpowers/specs/2026-12-31-28-required-field-red-asterisk-design.md`
- `docs/superpowers/specs/2026-12-31-29-vietnam-cookie-consent-and-session-persistence-design.md`
- `docs/superpowers/specs/2026-12-31-30-dark-mode-contrast-and-map-theme-sync-design.md`

## Global Constraints
- Follow TDD strictly: write failing unit/integration tests FIRST, confirm failure reason, then implement minimal clean code to pass.
- Retain `noValidate` on all `<form>` elements and React Hook Form + Zod inline Vietnamese errors.
- Keep `34` provinces (25 Tỉnh, 9 TP TW) and `197` verified real hubs + Hoàng Sa / Trường Sa sovereignty labels intact.
- Respect Vietnam PDPL 91/2025 / HomeNest guidelines: NO pre-accepted tracking/persistence cookies and NO "continued use equals consent" copy.
- Keep Tailwind `@layer utilities` (`dark:*`) superior to legacy `html.dark` overrides by placing fallback overrides inside `@layer components`.

## Review Focus
- Typing trailing slash `"Hà Nội /"` or alias `"Bình Thuận / Phan Thiết"` must still resolve wards without breaking non-slash hub search queries.
- Required asterisk `*` in `<FormLabel required>` must not break existing RTL `getByLabelText(...)` queries in tests while rendering visible `#DC2626` / `dark:text-red-400`.
- Unaccepted / declined Cookie visitors must stay logged in across same-tab React navigation & F5 (`sessionStorage`), yet MUST require login again when token/session are cleared on simulated tab close (`sessionStorage` wiped, `localStorage` clean).
- `CookieConsentBanner` must never block core workflows in `MODE === 'test'` legacy suites, yet still render and respond interactively when explicitly mounted/enabled in Cookie tests and live browser.
- Switching Light ↔ Dark Mode rapidly on WebGL OR SVG-fallback maps must reliably switch `data-map-theme`, preserve camera zoom/center, and avoid `setWebglReady(false)` permanent fallback traps.

---

### Task 1 (Spec 30): Map Styles, Theme Sync (`VietnamHubMap` / `VietnamCorridorMap` / `DispatchClusterMap`) & Harmonized Dark Mode Palette
**Files:**
- Modify: `src/components/maps/mapStyles.ts`, `src/components/maps/VietnamHubMap.tsx`, `src/components/maps/VietnamCorridorMap.tsx`, `src/components/maps/DispatchClusterMap.tsx`, `src/index.css`
- Audit & Fix Dark Mode classes in: `src/pages/public/HomePage.tsx`, `src/pages/public/HubNetworkPage.tsx`, `src/pages/public/QuoteEstimatorPage.tsx`, `src/pages/public/WaybillTrackingPage.tsx`, `src/components/shared/SiteFooter.tsx`, `src/pages/auth/LoginPage.tsx`, `src/pages/auth/RegisterPage.tsx`, `src/pages/portal/CreateOrderPage.tsx`, `src/pages/admin/AdminFleetDriversPage.tsx`
- Test: `src/components/maps/__tests__/mapThemeSync.test.tsx`

- [ ] **Step 1 (RED):** Write failing test `src/components/maps/__tests__/mapThemeSync.test.tsx` checking that toggling `ThemeToggle` switches `data-map-theme` from `"light"` to `"dark"` on both `VietnamHubMap` and `VietnamCorridorMap`, updates Dark Mode zoom/popup/SVG stroke colors, and verifies `getMapStyle(true)` returns an inline MapLibre raster style specification (zero remote `style.json` single point of failure).
- [ ] **Step 2:** Run `npx vitest run src/components/maps/__tests__/mapThemeSync.test.tsx` — verify RED.
- [ ] **Step 3 (GREEN):** Implement inline `CARTO_DARK_RASTER_STYLE` in `mapStyles.ts`, update `VietnamHubMap.tsx` + `VietnamCorridorMap.tsx` + `DispatchClusterMap.tsx` (camera preservation across theme toggle, `setWebglReady(true)` recovery, non-fatal error filter, `data-map-theme`, Dark Mode zoom controls/popup/pills/casings), refactor `src/index.css` `html.dark` rules inside `@layer components` covering missing pastel/slate/text classes, and fix explicit dark-contrast gaps across key pages.
- [ ] **Step 4:** Re-run `npx vitest run src/components/maps/__tests__/mapThemeSync.test.tsx` & `ThemeToggle.test.tsx` — verify GREEN.

---

### Task 2 (Spec 27): Unified `Tỉnh/Thành phố / Phường/Xã/Thị xã` Slash Search & Autocomplete
**Files:**
- Create: `src/utils/locationSlashSearch.ts`, `src/components/shared/ProvinceWardSlashInput.tsx`
- Modify: `src/components/maps/hubFilter.ts`, `src/pages/public/HubNetworkPage.tsx`, `src/pages/public/HomePage.tsx`, `src/pages/portal/CreateOrderPage.tsx`, `src/pages/public/QuoteEstimatorPage.tsx`, `src/pages/portal/AddressesPage.tsx`, `src/pages/admin/AdminProvincesHubsPage.tsx`, `src/pages/portal/OrdersManagePage.tsx`, `src/pages/ops/DispatchPage.tsx`
- Test: `src/utils/__tests__/locationSlashSearch.test.ts` & extend `src/components/maps/__tests__/hubFilter.test.ts`

- [ ] **Step 1 (RED):** Write failing tests in `locationSlashSearch.test.ts` and `hubFilter.test.ts` verifying: parsing `"Hà Nội / Gia Thụy"`, trailing slash `"Lâm Đồng /"` suggesting real wards (`Phan Thiết`, `Phường Xuân Hương – Đà Lạt`, `Bảo Lộc`...), legacy alias `"Bình Thuận / Phan Thiết"` resolving `prov-ld` + filtering `filterHubs`, and interactive `ProvinceWardSlashInput` dropdown suggestion selection on `/`.
- [ ] **Step 2:** Run `npx vitest run src/utils/__tests__/locationSlashSearch.test.ts src/components/maps/__tests__/hubFilter.test.ts` — verify RED.
- [ ] **Step 3 (GREEN):** Implement `locationSlashSearch.ts`, update `hubFilter.ts`, build `ProvinceWardSlashInput.tsx` (Light & Dark Mode harmonized), and wire into `HubNetworkPage`, `HomePage`, `CreateOrderPage`, `QuoteEstimatorPage`, `AddressesPage`, `AdminProvincesHubsPage`, `OrdersManagePage`, `DispatchPage`.
- [ ] **Step 4:** Run tests — verify GREEN.

---

### Task 3 (Spec 28): Mandatory Field Red Asterisk (`*`) Standardization
**Files:**
- Create: `src/components/ui/FormLabel.tsx` (`FormLabel`, `RequiredMark`)
- Modify: `src/pages/auth/LoginPage.tsx`, `src/pages/auth/RegisterPage.tsx`, `src/components/auth/ForgotPasswordModal.tsx`, `src/components/auth/ProtectedRoute.tsx`, `src/components/ui/CaptchaChallengeBox.tsx`, `src/pages/public/HomePage.tsx`, `src/pages/public/WaybillTrackingPage.tsx`, `src/pages/public/QuoteEstimatorPage.tsx`, `src/pages/portal/CreateOrderPage.tsx`, `src/pages/portal/AddressesPage.tsx`, `src/components/b2b2c/B2b2cHubRelayPanel.tsx`, `src/pages/ops/HubScanPage.tsx`, `src/pages/ops/ManifestsPage.tsx`, `src/pages/ops/FailedOrdersPage.tsx`, `src/pages/driver/DriverTasksPage.tsx`, `src/pages/admin/AdminProvincesHubsPage.tsx`, `src/pages/admin/AdminFleetDriversPage.tsx`, `src/pages/admin/AdminPricingPage.tsx`, `src/pages/admin/AdminContentPage.tsx`, `src/pages/admin/AdminAiSettingsPage.tsx`
- Test: `src/components/ui/__tests__/FormLabel.test.tsx`

- [ ] **Step 1 (RED):** Write failing test `FormLabel.test.tsx` checking `<FormLabel required>Địa chỉ chi tiết (Google Places)</FormLabel>` renders a red asterisk `<span className="... text-[#DC2626] ...">*</span>`, keeps `getByLabelText(/Địa chỉ chi tiết/i)` working, and renders `<CreateOrderPage>` + `<LoginPage>` + `<RegisterPage>` + `<AddressesPage>` required labels with visible red `*` marks while leaving optional labels (`COD`) unmarked.
- [ ] **Step 2:** Run `npx vitest run src/components/ui/__tests__/FormLabel.test.tsx` — verify RED.
- [ ] **Step 3 (GREEN):** Implement `FormLabel.tsx` (`FormLabel` + `RequiredMark`) and update all mandatory labels across all pages/modals cleanly.
- [ ] **Step 4:** Re-run `FormLabel.test.tsx` & existing form tests (`auth.test.tsx`, `portal.test.tsx`) — verify GREEN.

---

### Task 4 (Spec 29): Vietnam Cookie Consent (`HomeNest` / PDPL 91/2025) & Session Persistence Governance
**Files:**
- Create: `src/utils/cookieConsentStorage.ts`, `src/store/CookieConsentContext.tsx`, `src/components/shared/CookieConsentBanner.tsx`, `src/pages/public/CookiePolicyPage.tsx`
- Modify: `src/services/apiClient.ts`, `src/store/OmniLogiXContext.tsx`, `src/store/ThemeContext.tsx`, `src/components/shared/AiChatbotWidget.tsx`, `src/pages/auth/LoginPage.tsx`, `src/components/shared/SiteFooter.tsx`, `src/App.tsx`, `src/main.tsx`
- Test: `src/store/__tests__/cookieConsent.test.tsx`

- [ ] **Step 1 (RED):** Write failing tests in `cookieConsent.test.tsx`:
  1. When consent is `UNDECIDED` or `ESSENTIAL_ONLY`: `setAuthToken('jwt-123', true)` writes ONLY to `sessionStorage` and NOT `localStorage`; simulating browser/tab close (`sessionStorage.clear()`, keeping `localStorage`) leaves `getAuthToken() === null` and `OmniLogiXStoreProvider` starts unauthenticated (`currentUser === null`).
  2. When user clicks `"Chấp nhận tất cả"` in `CookieConsentBanner`: consent persists, `setAuthToken` writes to `localStorage`, AI chat history & theme optimization persist to `localStorage`.
  3. Calling `"Chỉ dùng thiết yếu"` or withdrawing consent on `/chinh-sach-cookie` purges `localStorage` auth token & optional optimization keys cleanly while allowing normal active-session usage.
  4. Clicking `"Tùy chỉnh"` renders granular toggles without pre-checking non-essential items unless previously saved.
- [ ] **Step 2:** Run `npx vitest run src/store/__tests__/cookieConsent.test.tsx` — verify RED.
- [ ] **Step 3 (GREEN):** Implement `cookieConsentStorage.ts`, `CookieConsentContext.tsx`, `CookieConsentBanner.tsx`, `CookiePolicyPage.tsx`, wire `apiClient.ts`, `OmniLogiXContext.tsx`, `ThemeContext.tsx`, `AiChatbotWidget.tsx`, `LoginPage.tsx`, `SiteFooter.tsx`, `App.tsx`, `main.tsx`.
- [ ] **Step 4:** Re-run `cookieConsent.test.tsx`, `store.test.tsx`, `auth.test.tsx` — verify GREEN.

---

### Task 5: Full Regression Verification & Live Chrome Audit (Light & Dark Maps, Forms, Slash Search, Cookies)
- [ ] **Step 1:** Run full `npm test` (Vitest) and `npm run build` (`tsc -b && vite build`) — 0 failures.
- [ ] **Step 2:** Run `cd backend ; .\mvnw.cmd test` — ensure full parity if any backend checks exist.
- [ ] **Step 3:** Verify in live Chrome (`http://localhost:5173`):
  1. Fresh session -> `CookieConsentBanner` visible -> decline (`Chỉ dùng thiết yếu`) -> log in -> verify `localStorage` has NO `sfd_jwt_token_v1` & `currentUserId: null`, open `/chinh-sach-cookie` -> accept -> verify `localStorage` saves cleanly.
  2. Light -> Dark Mode switch on `/`, `/mang-luoi-buu-cuc`, `/tra-cuu/SFD-2612-88412`, `/uoc-tinh-cuoc` -> verify BOTH **map tiles AND map controls/pills/route casings AND page cards/badges** switch cleanly with zero light-on-light contrast issues.
  3. Type `"Hà Nội / Gia Thụy"` & `"Lâm Đồng / Phan Thiết"` in `/mang-luoi-buu-cuc` and `/portal/orders/create` -> confirm slash dropdown works smoothly and red `*` appears on mandatory field labels.
