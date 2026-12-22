# CMS Hero Carousel, Hub Map, 28 News Articles, Customer Isolation & Email OTP Reset Plan

> **For agentic workers:** Implemented via TDD against Spec 10 (`V4` & `V6` Flyway migrations, Spring Mail SMTP, MapLibre GL wheel/GPS behavior, and React Hook Form + Zod UI).

**Goal:** Unify Homepage CMS slider, 945-hub GPS/wheel-zoom map, 28 curated logistics articles, fresh-account isolation, and Gmail OTP password reset.

**Tech Stack:** Spring Boot Mail (`spring-boot-starter-mail`), Flyway `V4`/`V6`, MapLibre GL + Supercluster, React Hook Form + Zod, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-22-10-cms-hero-map-news-and-email-otp-design.md`

---

### Task 1: Hero Banner Carousel (`V4`), 28 Curated News Articles & Legal Footer
- [x] Seed banners + 28 articles (`logistics.gov.vn` & `vlr.vn`), add `AdminContentPage`, `NewsListPage`, `NewsDetailPage`, `HeroBannerCarousel`, and `SiteFooter`.

### Task 2: Hub Map GPS/Wheel Zoom, Fresh Customer Isolation & Gmail OTP Reset (`V6`)
- [x] Fix wheel-zoom containment & GPS location sorting in `VietnamHubMap`, `hubFilter.ts`, and `HomePage`.
- [x] Isolate `CustomerDashboardPage`, `OrdersManagePage`, `CustomerCodPage`, and `AddressesPage` to `currentUser.id`.
- [x] Build `V6` `password_reset_tokens`, `PasswordResetService`, `/api/auth/forgot-password` & `/api/auth/reset-password`, and `ForgotPasswordModal`.
