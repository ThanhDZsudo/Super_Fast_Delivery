# Design Spec 12: Branded Lottie Logistics Truck Loading & Initial Boot Experience

**Date:** 2026-12-25  
**Modules:** `index.html`, `src/assets/lottie/logistics-trucks.json`, `src/components/ui/LogisticsTruckLottie.tsx`, `src/components/ui/PageLoadingScreen.tsx`, `src/App.tsx`, `src/components/maps/VietnamHubMap.tsx`, `src/components/maps/VietnamCorridorMap.tsx`, `src/pages/admin/AdminFleetDriversPage.tsx`, `src/pages/admin/AdminAiSettingsPage.tsx`, `src/pages/admin/AdminContentPage.tsx`, `src/pages/portal/BulkImportPage.tsx`, `vite.config.ts`  
**Asset Source:** LottieFiles `logistics-trucks-DHvuLcYVdQ` (`Wg9bT36fHP.lottie` -> extracted pure-vector JSON `truck 3`, 500×500, 60fps, 235 frames)

---

## 1. Intent & Why

Currently, opening Super Fast Delivery, refreshing (`F5`), navigating to heavy lazy-loaded pages, loading MapLibre vector maps (`1.07 MB` GL engine + CARTO tiles), or waiting on backend API syncs leaves the user staring at either a blank white/dark screen (`<div id="root"></div>`), an empty map rectangle, or a minimal border spinner. Replacing those empty waits with a unified, brand-harmonized Lottie truck animation creates immediate visual feedback and strengthens logistics brand polish without slowing down cached views or automated tests.

## 2. Approaches Considered

1. **Runtime LottieFiles CDN (`@lottiefiles/dotlottie-react` WASM or remote `.lottie` URL):** Rejected because remote CDN fetches fail offline or under 403/CORS limits and WASM initialization adds load latency before the first animation frame.
2. **Self-hosted Vector Lottie JSON + `lottie-web/build/player/lottie_light` + Instant Pre-React HTML Splash (Recommended):** Extract the pure-vector `12345.json` animation from `Wg9bT36fHP.lottie` locally into `src/assets/lottie/logistics-trucks.json`, render via `lottie_light` (`renderer: 'svg'`), and pair it with an immediate CSS/SVG pre-boot splash inside `index.html` for byte-0 startup feedback before JavaScript bundles finish parsing.

## 3. Architecture & UX Design

### Local Asset & Brand Theme Harmonization
- Store extracted pure-vector Lottie animation at `src/assets/lottie/logistics-trucks.json` (zero external images/fonts).
- `recolorTruckAnimation(source, isDark)` deep-clones layer styles cleanly:
  - **Light Mode:** `head`, `chassis`, `glass`, `wheels_*`, `road` -> Deep Navy `#0F4C81`; `box`, `wind_blow`, `Eind_blow2` -> Express Orange `#F97316` (high WCAG contrast vs original `#A8AF48`).
  - **Dark Mode:** Chassis & road -> Sky Blue `#38BDF8`; container box & wind streaks -> Luminous Orange `#FB923C` on Midnight Slate `#0B1120` / `#111827`.
- **Accessibility (`prefers-reduced-motion`):** When reduced motion is active, `lottie-web` freezes at frame `90` (complete truck silhouette visible) with subtle label feedback and no distracting motion.
- **Test/Headless Safety:** Wrapped with `try/catch` and `SVGElement` check so `jsdom` (Vitest) renders `role="status"` and fallback vector cleanly without crashes.

### Multi-Layer Coverage Across All Slow Surfaces (Bare Animation Only — No Cards or Captions)
1. **Byte-0 Pre-React Boot & Reload Continuity (`index.html` `#sfd-boot-splash` + synchronous `lottie_light` in `App.tsx`):**
   - `index.html` renders `#sfd-boot-splash` as a pure full-screen `#F8FAFC` (Light) / `#0B1120` (Dark) canvas with no conflicting static icon or card wrapper, preventing flash or shape morph before JavaScript mounts.
   - `LogisticsTruckLottie` imports `lottie_light` synchronously so the genuine LottieFiles truck (`logistics-trucks.json`) plays on the very first React render frame without any async fallback swap pop.
   - `BootSplashOverlay` renders bare `<LogisticsTruckLottie size="xl" />` directly over the clean canvas (`role="status"`, `aria-label` only — zero visible text, boxes, borders, badges, or progress bars) until both initial lazy route (`RouteReadySignal`) and a smooth `750ms` minimum reveal pass (`<= 1800ms` max ceiling; bypassed in `MODE === 'test'`).
2. **Route & Lazy Chunk Transitions (`App.tsx` `<Suspense fallback>`):**
   - When `BootSplashOverlay` is not active, `<RouteLoadingFallback />` renders bare `<LogisticsTruckLottie size="xl" />` cleanly in Light & Dark modes.
3. **Heavy Map Loading Overlays (`VietnamHubMap.tsx`, `VietnamCorridorMap.tsx`):**
   - Display a centered bare `<LogisticsTruckLottie size="lg" />` (`pointer-events-none`) over a subtle frosted veil while `webglReady && !styleLoaded` (`VietnamHubMap`) or `webglReady && !mapReady` (`VietnamCorridorMap`), fading cleanly on `load`.
4. **Slow Async Actions & Data Syncs (Bare Inline Lottie Loader):**
   - `AdminFleetDriversPage`, `AdminAiSettingsPage`, `AdminContentPage`, and `BulkImportPage` show compact bare `<LogisticsTruckLottie size="sm" />` (`variant="inline"`, `aria-label` only) without surrounding text cards or borders.

## 4. Non-Goals & Anti-Goals
- Do not block user navigation indefinitely when backend `localhost:8080` is unreachable (strict `<= 1400ms` boot ceiling).
- Do not block or slow down Vitest execution (`MODE === 'test'` skips boot splash timers).
- Do not introduce white flash in Dark Mode during boot or route suspense.

## 5. Verification Plan
- Unit tests (`LogisticsTruckLottie.test.tsx`): verify recoloring transforms layers cleanly for Light/Dark modes, `PageLoadingScreen` renders accessible `role="status"` and custom Vietnamese message cleanly in Light & Dark modes, and `prefers-reduced-motion` pauses loop safely.
- Regression suite: all existing 19+ Vitest test files, `tsc -b`, `npm run build`, and live Chrome browser verification of `F5` reload + map loading + route navigation.
