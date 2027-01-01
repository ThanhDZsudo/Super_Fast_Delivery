# Spec 30: Dark Mode Contrast Harmony & Instant Map Dark Mode Synchronization

**Date:** 2026-12-31  
**Status:** Auto-Approved per User Instruction (#3, #30)  
**Scope:** `src/index.css` Cascade & Color System, `src/components/maps/*` (MapStyles, VietnamHubMap, VietnamCorridorMap, DispatchClusterMap), Public / Auth / Portal / Ops / Driver / Admin Pages  

---

## 1. Goal & User Requirement
1. Fix broken / inconsistent Dark Mode text colors, pastel-on-pastel badges, and non-harmonized card/table/form surfaces across the entire application so Dark Mode feels cohesive, readable (WCAG AA >= 4.5:1), and aligned with Midnight Navy design tokens.
2. Fix Maps failing to switch to Dark Mode (or losing WebGL / leaving bright Light UI elements behind) when the user switches between Light and Dark Mode.

## 2. Root Causes Identified
1. **CSS Cascade Layer Conflict in `src/index.css`:**
   - Unlayered `html.dark .bg-white`, `html.dark .text-[#0F172A]`, etc. sit above Tailwind v4's `@layer utilities`, overriding explicit `dark:*` classes (e.g., `dark:bg-slate-800`, `dark:text-sky-300`, `dark:bg-slate-900`) and causing mismatched shades.
2. **Missing Dark Mode Overrides Creating Illegible Text:**
   - Light pastel badges (`bg-emerald-100`, `bg-amber-100`, `bg-red-100`, `bg-orange-100`, `bg-blue-100`, `bg-slate-200`, `bg-slate-300`, `bg-white/80`, `bg-sky-50/*`) stayed bright light while `.text-emerald-700` / `.text-red-700` / `.text-amber-800` were brightened to light pastel ink — resulting in **light text on light background**.
   - Several ink hexes/utilities (`text-[#0B3A63]`, `text-[#1E293B]`, `text-gray-700`, `text-gray-900`, `text-emerald-600`, `text-emerald-900`, `text-red-600`, `text-amber-600`) lacked harmonious Dark Mode colors.
3. **Map Theme Sync Failures:**
   - `CARTO_DARK_MATTER_STYLE` relied on a remote vector `style.json` + `.mvt` + sprite bundle; transient network/glyph/abort errors before `load` fired `map.on('error')` -> `setWebglReady(false)`, permanently locking MapLibre into SVG fallback even across subsequent Light/Dark toggles.
   - `VietnamCorridorMap` route casing (`#FFFFFF`), route selection pills (`#FFFFFF` / `#0F172A`), and `VietnamHubMap` zoom buttons + detail popup (`bg-white text-[#18181B]`) remained unharmonized or bright in Dark Mode.
   - `DispatchClusterMap` bottom hint pill stayed `bg-white/95` without coordinated dark border/text harmony.

## 3. Architecture & Fixes
1. **Inline Dark Raster Basemap (`src/components/maps/mapStyles.ts`):**
   - Replace remote `CARTO_DARK_MATTER_STYLE` `style.json` dependency with inline `CARTO_DARK_RASTER_STYLE` (`https://{a,b,c,d}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png`, `tileSize: 256`, Carto glyphs `0-255.pbf` for cluster counts). Both Light (`GOOGLE_MAPS_BRIGHT_STYLE`) and Dark (`CARTO_DARK_RASTER_STYLE`) load instantaneously in `0ms` style time with zero remote `style.json` failure modes.
2. **Reliable Map Dark Mode Transitions (`VietnamHubMap.tsx` & `VietnamCorridorMap.tsx`):**
   - Expose `data-map-theme={isDark ? 'dark' : 'light'}` on map wrapper elements for reliable verification.
   - Preserve camera viewport (`center`, `zoom`) in a `ref` across `isDark` changes and reset `setWebglReady(true)` on every theme change cleanly.
   - Guard `map.on('error')` so transient tile cancellations/non-fatal tile errors do not kill WebGL permanently; only disable WebGL on context loss / empty style failure.
   - Dynamically theme MapLibre route casings (`#0F172A` in Dark Mode vs `#FFFFFF` in Light Mode), driver route pills (`#1E293B` bg / `#F8FAFC` text / `#334155` border in Dark Mode), `VietnamHubMap` top-right zoom controls & selected-hub detail popup, and `DispatchClusterMap` floating legend pill.
3. **Cohesive Midnight Navy Token Architecture (`src/index.css`):**
   - Place legacy `html.dark` utility overrides inside **`@layer components`** so Tailwind v4 `@layer utilities` (`dark:*`) **ALWAYS** take precedence when explicitly provided, while every non-annotated page inherits clean Midnight Navy tokens automatically!
   - Harmonize all 4 surface tiers (`#0B1120` canvas, `#111827` card, `#0F172A`/`#1E293B` elevated/input/hover, `#334155` border) and cover ALL missing badge/tint/text classes (`bg-emerald-100`, `bg-amber-100`, `bg-red-100`, `bg-orange-100`, `bg-blue-100`, `bg-slate-200`, `bg-slate-300`, `bg-white/80`, `bg-slate-50/70`, `bg-sky-50/*`, `bg-[#EFF6FF]/*`, `text-[#0B3A63]`, `text-[#1E293B]`, `text-emerald-600`, `text-emerald-900`, `text-red-600`, `text-amber-600`, `table` headers/rows, `select` options!).
   - Also audit key pages (`HomePage`, `HubNetworkPage`, `WaybillTrackingPage`, `QuoteEstimatorPage`, `LoginPage`, `RegisterPage`, `CreateOrderPage`, `AdminFleetDriversPage`, `AdminContentPage`) to ensure explicit contrast, placeholder visibility, focus rings, and zero light-on-light or dark-on-dark badges.

## 4. Acceptance Criteria
- Toggling `Chế độ sáng` ↔ `Chế độ tối` immediately switches both `VietnamHubMap` and `VietnamCorridorMap` (`data-map-theme` updates, tile source switches cleanly between Google Maps bright and Carto Dark raster, route casings/pills/popups/controls update contrast).
- Zero light-pastel-on-light-pastel or dark-ink-on-dark-card contrast bugs across all 5 portals (`HomePage`, `HubNetworkPage`, `WaybillTrackingPage`, `QuoteEstimatorPage`, `LoginPage`, `RegisterPage`, Portal, Ops, Driver, Admin).
- Automated Vitest suites + live Chrome visual check across both themes pass with 0 console/runtime errors.
