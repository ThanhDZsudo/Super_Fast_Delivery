# Public Portal & GHN-Style Vietnam-Only Hub Map Plan

> **For agentic workers:** Implement using TDD against Spec 03 and `design-system/omnilogix/pages/hub-network-map.md`.

**Goal:** Deliver `PublicLayout`, Home (`/`), Tracking Details (`/tra-cuu/:waybillCode`), Full 3-Strategy Calculator (`/uoc-tinh-cuoc`), and the GHN-style Vietnam-only Hub Map (`/mang-luoi-buu-cuc`) backed by real MapLibre GL + Supercluster + Vietnam sovereignty GeoJSON layers.

**Architecture:** Pure filtering (`src/components/maps/hubFilter.ts`), sovereignty GeoJSON (`src/data/vietnamMapGeo.ts`), reusable `VietnamHubMap` & `VietnamCorridorMap` components (with clean canvas/WebGL headless fallback if GPU/network tiles unavailable), wired into the 4 public screens.

**Tech Stack:** React 19, MapLibre GL 5, Supercluster 8, CARTO Voyager GL, Tailwind CSS v4.

**Spec:** `docs/superpowers/specs/2026-12-21-03-public-portal-and-vietnam-hub-map-design.md`

## Global Constraints
- GHN map bounds locked to `lng: 101.2..118.2`, `lat: 6.8..24.2`, `minZoom: 5`.
- Sovereignty & sea labels: `Việt Nam`, `Biển Đông`, `Vịnh Bắc Bộ`, `Vịnh Thái Lan`, `Quần đảo Hoàng Sa (Việt Nam)`, `Quần đảo Trường Sa (Việt Nam)`.
- Floating `380px` left panel (`#FFFFFF`, `border-radius: 12px`) with search, `Tỉnh/Thành phố` + `Quận/Huyện` cascade, `Vị trí của tôi`, counter + `Xoá bộ lọc`, card hours `08:00 – 18:00 (Thứ Hai – Chủ Nhật)`, dashed divider + `Chỉ đường`. Zero branch-type/phone/code clutter inside GHN card/popup.
- Top-right `+` / `-` zoom only on GHN map.
- Mask phone (`098***4321`) & street prefix on `/tra-cuu/:waybillCode` when unauthenticated.

## Review Focus
- Map gracefully renders interactive Vietnam GeoJSON polygons, clusters, pins, and Hoàng Sa/Trường Sa labels even when CARTO external tiles are slow or offline.
- Filtering by Province dims outside pins (`opacity: 0.45`) on canvas while fitting bounds to active hubs.
- Selecting `"Vị trí của tôi"` outside Vietnam bbox shows polite out-of-coverage Vietnamese notice instead of garbage distances.

---

### Task 1: Pure Hub Filter Logic & Vietnam Sovereignty GeoJSON
**Files:** `src/components/maps/hubFilter.ts`, `src/data/vietnamMapGeo.ts`, `src/components/maps/__tests__/hubFilter.test.ts`
- [ ] Write failing unit tests for accent-insensitive filtering, Province -> District cascade, GPS Vietnam bbox validation, Haversine distance sorting.
- [ ] Verify RED -> Implement `hubFilter.ts` & `vietnamMapGeo.ts` -> Verify GREEN.

### Task 2: `VietnamHubMap` (GHN + Admin Modes) & `VietnamCorridorMap`
**Files:** `src/components/maps/VietnamHubMap.tsx`, `src/components/maps/VietnamCorridorMap.tsx`
- [ ] Implement MapLibre GL + Supercluster map with CARTO Voyager GL style + injected Vietnam sovereignty GeoJSON layers, DOM/symbol cluster circles (`#F97316`), orange SVG teardrop pins (`opacity: 0.45` dim, `scale(1.25)` active), minimal white popup (`×` + `Chỉ đường`), plus vector canvas fallback when headless WebGL context is absent.

### Task 3: `PublicLayout` & 4 Public Desktop Pages (`1A`, `1B`, `1C`, `1D`)
**Files:** `src/layouts/PublicLayout.tsx`, `src/pages/public/HomePage.tsx`, `src/pages/public/HubNetworkPage.tsx`, `src/pages/public/WaybillTrackingPage.tsx`, `src/pages/public/QuoteEstimatorPage.tsx`, `src/pages/public/__tests__/publicPages.test.tsx`
- [ ] Write failing UI/integration tests for `/` quick quote blocking `Xe máy`, `/tra-cuu/:waybillCode` privacy masking for guests, `/uoc-tinh-cuoc` 3-strategy switching (`ZONE_WEIGHT` / `DISTANCE_TIER` / `TRUCK_CHARTER`), and `/mang-luoi-buu-cuc` filtering & clearing filters (`Xoá bộ lọc`).
- [ ] Verify RED -> Implement `PublicLayout` + all 4 pages matching Stitch `1A`, `1B`, `1C`, `1D` -> Verify GREEN & Commit.
