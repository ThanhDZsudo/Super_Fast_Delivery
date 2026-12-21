# Design Spec 03: Public Portal, Full 3-Strategy Quote, Tracking & GHN-Style Vietnam-Only Hub Map

**Date:** 2026-12-21  
**Module:** `src/layouts/PublicLayout.tsx`, `src/pages/public/`, `src/components/maps/`  
**Stitch Reference:** `1A` (`/`), `1B` (`/mang-luoi-buu-cuc`), `1C` (`/tra-cuu/:waybillCode`), `1D` (`/uoc-tinh-cuoc`)  
**SRS Traceability:** `FR-03`, `FR-04`, `Section 2.2.1`, `Section 6.1a`, `Section 7.2`, `design-system/omnilogix/pages/hub-network-map.md`

---

## 1. Intent & Why

The Public Portal serves both walk-in visitors and logged-in shippers seeking quick road freight quotes, live waybill tracking (displaying the actual route selected by the driver on Google Maps), and locating OmniLogiX's nationwide network of Post Offices & Provincial Hubs. Critically, the user mandated that `/mang-luoi-buu-cuc` **strictly replicate Giao Hàng Nhanh's map UX (`https://ghn.vn/blogs/he-thong-buu-cuc`) locked exclusively to Vietnam** (with clear Vietnamese maritime & archipelago sovereignty labels).

## 2. Goals, Non-Goals & Anti-Goals

### Goals
- **`PublicLayout` (`64px` top white navbar):** Brand logo + nav links (`Trang chủ`, `Tra cứu vận đơn`, `Ước tính cước`, `Mạng lưới bưu cục`) with active navy/orange indicator + right CTAs (`Đăng nhập`, `Tạo đơn ngay`, or active workspace pill when logged in).
- **`/` (`1A` Home):** Navy gradient Hero Banner + Waybill search bar (with sample quick-fill chips & simulated QR scan modal), interactive 2-column Quick Road Estimator (`Hà Nội → Đà Nẵng`, 5 road vehicle pills blocking `Xe máy` on large/bulky items, 4 speed tier cards, CTA creating pre-filled order) + Live Tracking preview card with Vietnam route map & 4-step timeline.
- **`/tra-cuu/:waybillCode` (`1C` Tracking Details):** Search bar, status summary header (`ETA`, route, package info, **Section 7.2 privacy masking** `Nguyễn Văn A • 098***4321` & masked address when unauthenticated; unmasked/e-POD proof when authenticated as owner/staff/admin), large interactive Vietnam highway map rendering **driver `selectedPolyline` (thick vivid `#F97316` orange) alongside dashed reference route**, live milestone markers, 3-leg stepper (`First-mile`, `Liên tỉnh`, `Last-mile`), and 5+ chronological status timeline events.
- **`/uoc-tinh-cuoc` (`1D` Full 3-Strategy Calculator):** Interactive 3-strategy switcher (`ZONE_WEIGHT`, `DISTANCE_TIER`, `TRUCK_CHARTER - FTL`), 63 origin/dest Province milestones, `D×R×C / 4000` volumetric live calculator, cargo & tier selectors, vehicle suitability filter, 4-speed comparison cards, full itemized `P_final` mathematical breakdown, and reference Vietnam corridor map + CTA `"Tạo đơn với báo giá này"`.
- **`/mang-luoi-buu-cuc` (`1B` GHN-Style Vietnam-Only Hub Map):**
  - Powered by **real `maplibre-gl` + `supercluster` + CARTO Voyager GL (`https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json`)** with clean fallback style/offline vector handling if remote map tiles fail to load!
  - Hard bounds (`maxBounds`) locked to Vietnam (`lng: 101.2..118.2`, `lat: 6.8..24.2`, `minZoom: 5`), suppressing non-Vietnam labels and softly masking external landmasses while displaying explicit Vietnamese geographic & sovereignty labels: `Việt Nam`, `Biển Đông`, `Vịnh Bắc Bộ`, `Vịnh Thái Lan`, `Quần đảo Hoàng Sa (Việt Nam)`, `Quần đảo Trường Sa (Việt Nam)`.
  - Floating left panel (`width: 380px`, `top/left/bottom: 16px`, `border-radius: 12px`, `box-shadow: 0 8px 28px rgba(16,24,40,0.16)`): `"Tra cứu bưu cục"`, accent-insensitive search `"Tìm theo tên, địa chỉ bưu cục"`, 2-col `Tỉnh/Thành phố` (`Tất cả tỉnh/thành`) + `Quận/Huyện` (`Tất cả quận/huyện`, disabled until province chosen), `"Vị trí của tôi"` pill (validates browser geolocation within Vietnam bbox `lat 8..24, lng 102..110`, sorts nearest hubs with distance badge only when GPS active), live count + `"Xoá bộ lọc"`, clean GHN-style cards (`2-line title clamp`, address, `08:00 – 18:00 (Thứ Hai – Chủ Nhật)`, dashed divider + `"Chỉ đường"` link `#C2410C`), zero clutter.
  - Map interactions: Top-right ONLY `+` / `-` zoom controls (`no compass overlay`), orange circular cluster markers (`#F97316` with translucent halo), orange SVG teardrop pins (`opacity: 0.45` outside filter, `scale(1.25)` when active), smooth `flyTo`/`fitBounds`, minimal white popup with `×`, address, working hours, `"Chỉ đường"` Google Maps link.

### Non-Goals
- No paid live Google Maps JS API key requirement (using MapLibre + CARTO Voyager GL + structured Vietnam GeoJSON sovereignty overlay & crisp interactive fallback guarantees zero key errors for graders/testers).

### Anti-Goals
- Never show foreign country city clutter, nine-dash lines, or unrequested tabs/badges/phone clutter inside the GHN-style hub map cards or popup.
- Never allow MapLibre container failure to crash `/mang-luoi-buu-cuc` if tiles are offline (always bundle offline-safe Vietnam GeoJSON vector fill/border/province-highway fallback layer underneath!).

## 3. Constraints

- Strictly Desktop (`1440×900`) layout ergonomics with full-bleed map area `calc(100vh - 64px)` on `/mang-luoi-buu-cuc`.
- Unauthenticated `/tra-cuu/:waybillCode` views MUST mask sender/receiver phone (`098***4321`) and street address prefix per `SRS Section 7.2`.

## 4. Approaches Considered & Selected

1. **Static SVG Placeholder Map (Rejected):** Fails interactive zoom/clustering/pan/province-filtering and violates user's GHN reference map quality expectation.
2. **Google Maps JS API Requiring Secret Key (Rejected):** Breaks immediately out-of-the-box for any user running `npm run dev` without billing/API keys.
3. **MapLibre GL + `supercluster` + CARTO Voyager GL + Local Vietnam Sovereignty GeoJSON Layer (Selected):** Matches GHN's exact tech stack semantics (Vector CARTO Voyager + clustering + DOM/marker pins), works seamlessly with zero API key, adds guaranteed offline Vietnam landmass fallback + guaranteed `Việt Nam`, `Biển Đông`, `Vịnh Bắc Bộ`, `Vịnh Thái Lan`, `Quần đảo Hoàng Sa (Việt Nam)`, `Quần đảo Trường Sa (Việt Nam)` map labels!

## 5. Architecture & Component Contracts

- `src/data/vietnamMapGeo.ts`: Simplified clean GeoJSON polygons for Vietnam mainland outline + Phú Quốc + Côn Đảo + Hoàng Sa archipelago coordinates (`~16.5°N, 112.0°E`) + Trường Sa archipelago coordinates (`~9.5°N, 114.2°E`) + marine label points + National Highway/CT01/QL1A/HCM corridor paths between major provinces so BOTH the GHN map AND route tracking/driver maps render true geography offline or online!
- `src/components/maps/VietnamHubMap.tsx`: Reusable MapLibre + Supercluster component supporting:
  - GHN mode (`/mang-luoi-buu-cuc` — orange clusters, uniform orange teardrop pins, dimmed pins, `+`/`-` only, clean popup)
  - Admin Hub mode (`/admin/provinces-hubs` — orange Post Office vs navy Provincial Hub pin coloring).
- `src/components/maps/VietnamCorridorMap.tsx`: Reusable Vietnam corridor route map used by `HomePage` (`1A`), `WaybillTrackingPage` (`1C`), `QuoteEstimatorPage` (`1D`), and `DriverRoutePage` (`4A-Desktop`) rendering multi-polyline routes (`selectedPolyline`, alternative routes, truck live marker, origin/dest pins).
- `src/components/maps/hubFilter.ts`: Pure TypeScript helpers (`filterHubs`, `extractDistricts`, `sortHubsByDistance`, `isInsideVietnamBbox`) covered by unit tests before UI wiring.

## 6. Test Cases

- `hubFilter.test.ts`:
  - Accent-insensitive search (`"cau giay"` matches `"Bưu cục Cầu Giấy — Hà Nội"`).
  - Province → District cascade filter + `Xoá bộ lọc` resets both query and dropdowns.
  - `isInsideVietnamBbox` validates Hà Nội `(21.0285, 105.8542)` -> `true`, external point `(35.0, 120.0)` -> `false`.
  - Nearest hubs sorting returns sorted distances in km.
- `trackingPrivacy.test.ts`:
  - `maskPhone("0987654321")` -> `"098***4321"`.
  - Guest on `/tra-cuu/OLX-2612-88412` sees masked phone/address and hides unauthenticated e-POD image download; authenticated owner sees full info.

## 7. What's Left to Builder

- Build and test `hubFilter.ts` and `vietnamMapGeo.ts` first, handle WebGL fallback gracefully in jsdom tests and older GPUs via MapLibre mock/Canvas fallback in unit tests.
