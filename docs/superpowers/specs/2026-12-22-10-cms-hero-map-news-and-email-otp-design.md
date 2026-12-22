# Design Spec 10: Dynamic Hero Banner CMS, GHN-Style Vietnam Hub Map (GPS + Wheel Zoom), 28 Curated Logistics News Articles, Customer Portal Isolation & Gmail OTP Password Reset

**Date:** 2026-12-22  
**Modules:** `V4__add_hero_banners_and_news.sql`, `V6__add_password_reset_tokens.sql`, `CmsController`, `PasswordResetService`, `HeroBannerCarousel.tsx`, `SiteFooter.tsx`, `NewsListPage.tsx`, `NewsDetailPage.tsx`, `AdminContentPage.tsx`, `ForgotPasswordModal.tsx`, `VietnamHubMap.tsx`, `VietnamCorridorMap.tsx`

---

## 1. Intent & Why

Bring the public logistics portal up to commercial completeness: Admin-curated reusable sliding hero banners (`AdminContentPage`), embedded GHN-style hub locator map with real Geolocation GPS & mouse wheel zoom inside map bounds (while preventing page-scroll traps on minor route previews), 28 curated logistics articles from `logistics.gov.vn` (14) and `vlr.vn` (14), custom legal/contact footer (`0368318206`, `cskhsfdk6@gmail.com`, Facebook & YouTube), clean zero-data portal state for newly registered customers, and an end-to-end Gmail SMTP 6-digit OTP Forgot Password flow (`cskhsfdk6@gmail.com` via `.env`).

## 2. Goals & Guardrails

- **Unlimited Reusable Hero Slides:** Toggle active/archived occasion banners cleanly with `AdminContentPage` CRUD and immediate RAM cache eviction.
- **Map Precision & Wheel Zoom:** Full Vietnam sovereign view including Hoàng Sa & Trường Sa, accurate `navigator.geolocation` + Haversine nearest hub sorting, wheel zoom inside `/mang-luoi-buu-cuc` & homepage hub finder without leaking page scroll.
- **28 Curated News Articles:** 14 `logistics.gov.vn` + 14 `vlr.vn` with source filter tabs, pagination (`9/page`), and full article detail route (`/tin-tuc/:slug`).
- **Fresh Customer Isolation:** Newly registered `CUSTOMER` accounts start with zero orders, zero COD balance, and zero saved addresses (`useMemo` filter strictly scoped by `currentUser.id`).
- **Email OTP Forgot Password (`V6`):** Cryptographically random 6-digit OTP stored BCrypt-hashed (`expires_at + 10m`, `max_attempts = 5`, `noRollbackFor = BadRequestException`), served from `.env` (`MAIL_USERNAME` / `MAIL_PASSWORD`) with clear HTTP `503` guidance if Google App Password is needed.

## 3. Verification

- `publicPages.test.tsx`, `portal.test.tsx`, `auth.test.tsx`, `admin.test.tsx`, and `SuperFastIntegrationTests` (`Order(7)` CMS + `Order(8)` Email OTP reset).
