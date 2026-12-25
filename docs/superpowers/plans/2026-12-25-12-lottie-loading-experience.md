# Branded Lottie Logistics Truck Loading Experience Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Eliminate empty blank waits on project boot, page reloads (`F5`), lazy route switches, MapLibre map initialization, and heavy async syncs by integrating the LottieFiles logistics truck animation (`logistics-trucks-DHvuLcYVdQ`).

**Architecture:** Self-host the extracted pure-vector JSON (`src/assets/lottie/logistics-trucks.json`) rendered via `lottie-web/build/player/lottie_light` (SVG renderer, zero CDN/WASM dependencies), harmonize layer strokes with Light (`#0F4C81` / `#F97316`) and Dark (`#38BDF8` / `#FB923C`) themes, pair with a byte-0 inline splash in `index.html`, and wire into `App.tsx`, MapLibre maps, and async sync screens.

**Tech Stack:** `lottie-web` (`lottie_light`), React 19, Vite, Tailwind CSS v4, Vitest + React Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-25-12-lottie-loading-experience-design.md`

## Global Constraints

- Preserve `#0F4C81` Navy, `#F97316` Orange, `Inter`/`Plus Jakarta Sans` fonts, Vietnamese copy, and Dark/Light theme tokens (`html.dark`, `localStorage.sfd_theme`).
- Never leave initial boot overlay stuck if backend port `8080` is offline (`<= 1400ms` max ceiling).
- Bypass boot delay automatically under `MODE === 'test'` so Vitest stays fast and deterministic.
- Respect `@media (prefers-reduced-motion: reduce)`.

## Review Focus

- Dark mode `F5` reload must never flash white in `index.html` or `RouteLoadingFallback`.
- `lottie_light` SVG playback under `jsdom` (Vitest) or browsers with strict CSP/no-canvas must never throw uncaught runtime errors.
- Map overlays must be `pointer-events-none` and disappear cleanly once `load` fires so drag/zoom/click pins remain responsive.
- `AdminFleetDriversPage` / `BulkImportPage` inline loaders must not obscure interactive tables or prevent testing form controls.
- Initial `index.html` `#sfd-boot-splash` must be cleanly removed after React mounts so it never blocks clicks (`z-index`).

---

### Task 1: Asset Installation & Vite Chunk Setup
- [ ] Copy extracted Lottie JSON `12345.json` to `src/assets/lottie/logistics-trucks.json`.
- [ ] Install `lottie-web` (`npm install lottie-web`).
- [ ] Verify `lottie-web/build/player/lottie_light` builds cleanly with Vite & TypeScript, and configure `vendor-lottie` chunk in `vite.config.ts` if appropriate (keep initial entry optimal).

### Task 2: `LogisticsTruckLottie` & `PageLoadingScreen` Components (TDD)
- [ ] Write `src/components/ui/__tests__/LogisticsTruckLottie.test.tsx` testing:
  - `recolorTruckAnimation` maps Light (`#0F4C81` / `#F97316`) and Dark (`#38BDF8` / `#FB923C`) stroke RGBs across layers without mutating source JSON.
  - `LogisticsTruckLottie` renders accessible container with `size="sm" | "md" | "lg"` and falls back safely in `jsdom`.
  - `PageLoadingScreen` renders `role="status"`, custom Vietnamese status message, progress bar in `boot`/`route` mode, and Dark mode classes.
- [ ] Run test to confirm failure before implementation.
- [ ] Create `src/components/ui/LogisticsTruckLottie.tsx` and `src/components/ui/PageLoadingScreen.tsx`.
- [ ] Run Vitest on `LogisticsTruckLottie.test.tsx` to verify pass.

### Task 3: Byte-0 Pre-React Splash (`index.html`) & App Boot / Route Suspense (`src/App.tsx`)
- [ ] Update `index.html` with `#sfd-boot-splash` styled via `html.dark` tokens + crisp inline CSS/SVG moving truck silhouette visible from 0ms until JS mounts.
- [ ] Update `src/App.tsx`:
  - Dismiss `#sfd-boot-splash` on React mount (`useEffect`).
  - Add bounded initial boot reveal (`AppBootSplash`) in real browser sessions (~`650ms` smooth transition while public CMS/data hydrates, bypassed in `MODE === 'test'` and `prefers-reduced-motion`).
  - Replace `RouteLoadingFallback` spinner with `<PageLoadingScreen label="Đang tải phân hệ Super Fast Delivery..." />` inside `<Suspense>`.

### Task 4: Map Viewports & Async Heavy Screens
- [ ] Add translucent centered Lottie truck loading badge to `src/components/maps/VietnamHubMap.tsx` (`webglReady && !styleLoaded`) and `src/components/maps/VietnamCorridorMap.tsx` (`webglReady && !mapReady`).
- [ ] Add compact inline Lottie loading indicators during async fetches/file parsing in:
  - `src/pages/admin/AdminFleetDriversPage.tsx` (`isSyncingGovernance`)
  - `src/pages/admin/AdminAiSettingsPage.tsx` (`isLoadingConfig`)
  - `src/pages/admin/AdminContentPage.tsx` (`isSyncingCms`)
  - `src/pages/portal/BulkImportPage.tsx` (`isParsingFile`)

### Task 5: End-to-End Verification & Git Push
- [ ] Run `npx vitest run`, `npx tsc -b`, `npm run build`.
- [ ] Inspect live Chrome (`http://localhost:5173`) on reload (`F5`), Dark Mode reload, route switch, and Hub Map tile loading via `browser` subagent.
- [ ] Commit and push to `origin/master`.
