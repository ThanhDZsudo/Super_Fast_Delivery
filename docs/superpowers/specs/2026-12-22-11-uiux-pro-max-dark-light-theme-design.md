# Design Spec 11: UI/UX Pro Max Design System Refinement, Typography & Dual Light/Dark Mode Engine

**Date:** 2026-12-22  
**Modules:** `index.html`, `src/index.css`, `src/store/ThemeContext.tsx`, `src/components/ui/ThemeToggle.tsx`, `src/layouts/`, `src/components/shared/`, `src/components/maps/`, `src/components/ui/`, `src/pages/auth/`  
**Skill Grounding:** `ui-ux-pro-max` (`Minimalism & Swiss Style`, `Dark Mode`, `ux-guidelines.csv`, `html-tailwind`, `react`)

---

## 1. Intent & Why

Apply `ui-ux-pro-max` recommendations systematically across Super Fast Delivery while introducing full, first-class **Light Mode & Dark Mode** switching across public pages, auth flows, maps, AI Copilot, and all 4 authenticated workspaces (`CUSTOMER`, `OPERATIONS_STAFF`, `DRIVER`, `ADMIN`) without compromising the signature `#0F4C81` Navy & `#F97316` Orange logistics identity or breaking readability/print output.

## 2. UI/UX Pro Max Design Decisions & Architecture

### Typography & Elevation
- **Display Font:** Pair `Plus Jakarta Sans` (for geometric display headings `h1, h2, h3`) alongside `Inter` (body) and `JetBrains Mono` (`tabular-nums`, waybills, barcodes) via Google Fonts (`index.html`).
- **Focus & Motion Accessibility (WCAG 2.2 AA/AAA):**
  - Clear `:focus-visible` indicator (`2px` `#F97316` / `#60A5FA` outline offset `2px`).
  - `@media (prefers-reduced-motion: reduce)` honors reduced motion across Hero Banner carousel auto-rotation, transitions, and hover lifts.
  - Consistent `cursor-pointer` affordance and smooth `150-250ms` transitions without layout shift jitter.

### Dual Theme System (No-FOUC Light & Midnight Dark)
- **Tailwind CSS v4 Class Variant:** `@custom-variant dark (&:where(.dark, .dark *));` in `src/index.css`.
- **No-FOUC Inline Boot Script (`index.html`):** Reads `localStorage.sfd_theme` (falling back to OS `prefers-color-scheme: dark`) and toggles `html.dark` + `color-scheme` before first paint.
- **`ThemeContext` (`src/store/ThemeContext.tsx`):** Memoized `useMemo` context value (`theme`, `isDark`, `setTheme`, `toggleTheme`) persisted in `localStorage.sfd_theme`. Safe default context allows isolated component tests to mount without throwing if wrapped directly.
- **`ThemeToggle` (`src/components/ui/ThemeToggle.tsx`):** Two accessible variants (`surface` for Light/Dark top bars & auth pages; `sidebar` for Navy workspace sidebars) with `aria-label`, `aria-pressed`, and Sun/Moon icons.
- **Midnight Slate Dark Palette (WCAG >= 4.5:1 text contrast):**
  - Canvas: `#0B1120` | Elevated Card/Panel: `#111827` | Subtle Control/Input Fill: `#1E293B` | Borders: `#334155`
  - Primary Text: `#F8FAFC` | Secondary Text: `#CBD5E1` | Muted Meta: `#94A3B8`
  - Brand Link Ink on Dark: `#0F4C81` text elevates to `#60A5FA` (`>7:1` contrast) and `#C2410C` ink elevates to `#FB923C` on dark cards, while solid Navy (`#0F4C81`) and Orange (`#EA580C`/`#F97316`) CTA buttons retain white text.
- **Map & Print Protection:**
  - `VietnamHubMap` and `VietnamCorridorMap` dynamically switch MapLibre basemap between Carto Voyager (`light`) and Carto Dark Matter (`dark`), and `VietnamSvgBase` adapts ocean/mainland/route strokes smoothly while keeping `Hoàng Sa` & `Trường Sa` sovereignty markers sharp.
  - `@media print` forces pure white background + crisp black ink on `#printable-area` (A5/A6 waybill labels & COD receipts) regardless of active UI theme.

## 3. Non-Goals & Anti-Goals
- Do not add AI purple/pink neon gradients that clash with industrial road logistics branding.
- Do not degrade MapLibre canvas contrast or darken A5/A6 printable waybill labels.

## 4. Test Cases
- `ThemeToggle.test.tsx`: toggling switches `document.documentElement.classList.contains('dark')`, updates `localStorage.sfd_theme`, updates `aria-pressed`, and preserves theme across remounts.
- Existing `publicPages.test.tsx`, `auth.test.tsx`, `admin.test.tsx`, `portal.test.tsx`, `ops.test.tsx`, `driver.test.tsx`, and `AiChatbotWidget.test.tsx` remain green.
