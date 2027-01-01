# Spec 29: Vietnam Cookie Compliance (PDPL 91/2025 & HomeNest) + Session Persistence Governance

**Date:** 2026-12-31  
**Status:** Auto-Approved per User Instruction (#3, #29)  
**Reference:** `https://homenest.com.vn/quy-dinh-cookie-viet-nam-huong-dan-tuan-thu` & Luật Bảo vệ Dữ liệu Cá nhân 91/2025/QH15  
**Scope:** CookieConsentContext, Storage Gate (`safeStorage`), Cookie Banner, Cookie Preferences Modal, `/chinh-sach-cookie` Page, Footer Controls  

---

## 1. Goal & User Requirement
Implement compliant Vietnam Cookie / Browser Storage consent management (strict explicit opt-in — **NO implied consent**):
- Users who **decline or only allow Essential Cookies** (`ESSENTIAL_ONLY` / `UNDECIDED`) can still use every feature of Super Fast Delivery normally during their active browser session, **HOWEVER**:
  - Login sessions (`sfd_jwt_token_v1`, `currentUserId`, `"Ghi nhớ đăng nhập"`) are **NOT persisted across browser/tab closes** (stored only in `sessionStorage` + memory, purged from `localStorage`), so closing the tab/browser requires logging in again next visit.
  - Non-essential optimization data (long-lived AI chat history across visits, theme persistence across closes, recent hub lookup history / form drafts) is **not written to persistent `localStorage`** (stays in ephemeral memory / `sessionStorage` for the open tab only, providing a functional but less optimized returning experience).
- Users who **accept optimization cookies** (`ACCEPTED_ALL` or opted-in categories) get the full optimized experience: persistent login (`localStorage`), preserved `"Ghi nhớ đăng nhập"`, persistent theme, persistent AI chat history, and local fast-lookup preferences.

## 2. Classification & Legal Compliance Model
Per HomeNest Vietnam Cookie Guidelines & PDPL 91/2025/QH15:
1. **Strictly Necessary (Cookie Thiết yếu — Always Active):**
   - Keeps active tab authentication token & state alive while tab is open (`sessionStorage`), anti-bot CAPTCHA token verification, and stores the user's consent decision record (`sfd_cookie_consent_v1`) so declined users are not endlessly nagged.
2. **Session Persistence (Lưu phiên đăng nhập):**
   - Controls whether JWT (`sfd_jwt_token_v1`) & `currentUserId` survive closing the browser (`localStorage` vs `sessionStorage`-only).
3. **Experience Optimization & AI History (Tối ưu trải nghiệm & Tiện ích):**
   - Controls persistent AI chat history (`sfd_ai_chat_history_v1_*`), persistent theme (`sfd_theme`), recent slash-search suggestions, and client optimization caches.

## 3. Architecture
1. **`src/utils/cookieConsentStorage.ts` & `src/store/CookieConsentContext.tsx`:**
   - Persistent key `sfd_cookie_consent_v1` storing `{ status: 'UNDECIDED' | 'ESSENTIAL_ONLY' | 'CUSTOM' | 'ACCEPTED_ALL', preferences: { essential: true, sessionPersistence: boolean, experienceOptimization: boolean }, updatedAt: string, policyVersion: '2026-12-31' }`.
   - Helper guards callable synchronously outside React (used by `apiClient.ts`, `ThemeContext.tsx`, `OmniLogiXContext.tsx`):
     - `isSessionPersistenceAllowed()`: `true` only if `ACCEPTED_ALL` or (`CUSTOM` && `preferences.sessionPersistence === true`). Notice: during Vitest (`import.meta.env.MODE === 'test'`), test helper defaults can respect explicit consent tests while preserving backward compatibility for legacy integration tests unless explicitly reset via `clearCookieConsentForTest()`! Wait — verify carefully: in real browser (`MODE !== 'test'`), fresh visitor starts `UNDECIDED` (so persistent login is disabled until Opt-In!).
     - `isOptimizationCookieAllowed()`: `true` only if `ACCEPTED_ALL` or (`CUSTOM` && `preferences.experienceOptimization === true`).
     - `purgeDisallowedPersistentData()`: immediately cleans `localStorage` keys (`sfd_jwt_token_v1`, `sfd_theme`, `sfd_ai_chat_history_v1_*`, `sfd_ai_guest_session_v1`) and updates `sfd_state_v4` without `currentUserId` when user declines / withdraws consent!
2. **Integration with Auth & Store:**
   - **[apiClient.ts](file:///e:/BaiTap/Logistics/src/services/apiClient.ts):**
     - `setAuthToken(token, rememberMe = true)`: if `rememberMe && isSessionPersistenceAllowed()`, writes to `localStorage` (and clears `sessionStorage` copy); otherwise writes ONLY to `sessionStorage` and removes from `localStorage`.
     - `getAuthToken()`: checks `localStorage` (only if allowed) then falls back to `sessionStorage`.
   - **[OmniLogiXContext.tsx](file:///e:/BaiTap/Logistics/src/store/OmniLogiXContext.tsx):**
     - `loadStateFromStorage()`: reconciles persisted `sfd_state_v4` + tab `sessionStorage.getItem('sfd_tab_session_user_v1')`. If `isSessionPersistenceAllowed()` is false, any stale `currentUserId` inside `localStorage` is ignored on fresh browser/tab open (only tab `sessionStorage` keeps current tab logged in across F5!).
     - Persistence `useEffect`: when saving `sfd_state_v4` to `localStorage`, if `!isSessionPersistenceAllowed()`, stores `currentUserId: null` in `localStorage` while keeping `currentUserId` in `sessionStorage` (`sfd_tab_session_user_v1`)! When user unchecks `"Ghi nhớ đăng nhập"` on `/login`, also keeps session tab-only.
   - **[AiChatbotWidget.tsx](file:///e:/BaiTap/Logistics/src/components/shared/AiChatbotWidget.tsx) & [ThemeContext.tsx](file:///e:/BaiTap/Logistics/src/store/ThemeContext.tsx):**
     - Respect `isOptimizationCookieAllowed()` before writing AI chat history / theme preference to `localStorage` (falling back to `sessionStorage` / memory otherwise).
   - **[LoginPage.tsx](file:///e:/BaiTap/Logistics/src/pages/auth/LoginPage.tsx):**
     - Shows clear policy status badge if optimization cookies are not accepted (*"Chế độ Cookie thiết yếu: phiên đăng nhập chỉ giữ trong tab hiện tại; tắt trình duyệt sẽ cần đăng nhập lại"* with 1-click button to allow).
3. **UI Banner, Modal & Policy Page:**
   - **`src/components/shared/CookieConsentBanner.tsx`**: Compact bottom bar rendered when `status === 'UNDECIDED'` (outside test mode unless rendered explicitly in tests), with explicit buttons **"Chấp nhận tất cả"**, **"Chỉ dùng thiết yếu"**, **"Tùy chỉnh"**, and link **"Chính sách Cookie"** (`/chinh-sach-cookie`). Zero pre-checked non-essential boxes or "continued browsing implies consent" wording.
   - **`src/pages/public/CookiePolicyPage.tsx`** (`/chinh-sach-cookie`) + **[SiteFooter.tsx](file:///e:/BaiTap/Logistics/src/components/shared/SiteFooter.tsx)**: Full Vietnamese Cookie Policy table, side-by-side comparison (`Chấp nhận tối ưu` vs `Chỉ thiết yếu`), and persistent `"Quản lý / Rút lại Cookie"` button in footer.

## 4. Acceptance Criteria
- Unaccepted / declined visitor can browse, track, quote, log in, and create orders normally during their tab session.
- Declined visitor's JWT token & `currentUserId` are absent from `localStorage` (stored only in `sessionStorage`), so closing the tab/browser forces re-login on next visit.
- Accepting all cookies enables `localStorage` login persistence, AI history persistence, and optimization preferences immediately.
- Users can withdraw consent anytime from `/chinh-sach-cookie` or Footer `"Cài đặt Cookie"`, purging persisted optional keys immediately.
