# UI/UX Pro Max Visual Polish & Dual Light/Dark Mode Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans / TDD against Spec 11.

**Goal:** Deliver full Light/Dark theme switching with zero white flash, UI/UX Pro Max contrast/typography/motion polish, dark-aware Vietnam maps, and crisp styling across Public, Auth, and all 4 role portals.

**Architecture:** Tailwind v4 `@custom-variant dark` + memoized `ThemeContext` + `index.html` pre-paint theme script + global semantic surface cascade in `src/index.css` combined with explicit `dark:` variants on headers, sidebars, KPI cards, modals, badges, AI Copilot, Hero/Footer, and MapLibre/SVG maps.

**Tech Stack:** React 19 Context + `useMemo`, Tailwind CSS v4, Lucide Icons, MapLibre GL (Carto Voyager / Dark Matter), Vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-22-11-uiux-pro-max-dark-light-theme-design.md`

## Global Constraints
- Minimum `4.5:1` WCAG text contrast in both Light (`#0F172A` on `#FFFFFF`) and Dark (`#F8FAFC` on `#111827`, `#60A5FA` link ink) modes.
- Zero breaking changes to `@media print` `#printable-area` labels or `data-theme="light" | "dark"` toggles.
- `prefers-reduced-motion: reduce` disables Hero auto-slide timer and decorative transitions.

## Review Focus
- Brand buttons (`bg-[#0F4C81] text-white`) and Hero banner image overlays must stay readable and vibrant in Dark Mode without inverted backgrounds.
- Inputs, modals, tables, scrollbars, and SVG bar charts on `/admin/dashboard` must remain legible in both modes.
- MapLibre maps (`VietnamHubMap`, `VietnamCorridorMap`) cleanly switch basemap styles without losing hubs or Hoàng Sa/Trường Sa markers.

---

### Task 1: Theme Engine (`ThemeContext`, `ThemeToggle`), Fonts & Tailwind v4 Dark Tokens (TDD)
**Files:** `index.html`, `src/index.css`, `src/main.tsx`, `src/store/ThemeContext.tsx`, `src/components/ui/ThemeToggle.tsx`, `src/components/ui/__tests__/ThemeToggle.test.tsx`
- [ ] Write failing unit test `ThemeToggle.test.tsx` verifying initial theme, click toggle updates `html.dark` class + `localStorage.sfd_theme` + `aria-pressed`, and restores saved dark mode on mount.
- [ ] Verify RED -> Implement `ThemeContext` (`useMemo`), `ThemeToggle`, `index.html` pre-paint script + `Plus Jakarta Sans` font, and `src/index.css` `@custom-variant dark` + focus/reduced-motion + dark surface cascade -> Verify GREEN.

### Task 2: Layouts, Auth, Maps & Core UI Dark/Light Polish
**Files:** `PublicLayout.tsx`, `SidebarShell.tsx`, `SiteFooter.tsx`, `HeroBannerCarousel.tsx`, `LoginPage.tsx`, `RegisterPage.tsx`, `ForgotPasswordModal.tsx`, `AiChatbotWidget.tsx`, `KpiCard.tsx`, `StatusBadge.tsx`, `Modal.tsx`, `BrandLogo.tsx`, `HomePage.tsx`, `AdminDashboardPage.tsx`, `DispatchClusterMap.tsx`, `AddressPinMap.tsx`, `VietnamSvgBase.tsx`, `VietnamHubMap.tsx`, `VietnamCorridorMap.tsx`
- [ ] Integrate `<ThemeToggle />` into `PublicLayout`, `SidebarShell`, `LoginPage`, and `RegisterPage`.
- [ ] Connect `useTheme().isDark` to `VietnamSvgBase`, `VietnamHubMap`, and `VietnamCorridorMap` (Carto Dark Matter basemap in Dark Mode), `HeroBannerCarousel` (`prefers-reduced-motion`), and add `dark:` polish to shared cards, KPI widgets, charts, badges, and footer.
- [ ] Run `npx vitest run && npx tsc -b && npm run build` and audit live Chrome screenshots in both Light Mode & Dark Mode at `1440x900`.
