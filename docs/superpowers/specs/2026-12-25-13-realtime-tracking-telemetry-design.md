# Design Spec 13: Real-Time Waybill Tracking Telemetry, Live Street Polylines & Multi-Channel Sync

**Date:** 2026-12-25  
**Modules:** `src/domain/trackingTelemetry.ts`, `src/data/seed.ts`, `src/domain/routeOptions.ts`, `src/store/OmniLogiXContext.tsx`, `src/components/maps/VietnamCorridorMap.tsx`, `src/pages/public/WaybillTrackingPage.tsx`, `src/pages/public/HomePage.tsx`, `src/services/apiClient.ts`, `backend/.../PublicController.java`, `backend/.../DataSeeder.java`

---

## 1. Intent & Why

The `/tra-cuu/:waybillCode` tracking page claimed `"Cập nhật thời gian thực"` ("Real-time updates") while actually displaying frozen dates (`21/12/2026` even on `25/12/2026`), a coarse 3-point straight triangle polyline across Hanoi, a stationary truck marker, zero cross-tab sync, and zero live backend polling. This breaks user trust. Upgrading tracking into genuine real-time telemetry fixes the stale timestamps, animates live GPS movement along realistic road corridors, and syncs order status updates immediately across tabs and from the backend API.

## 2. Architecture & Design

### 2.1 Realistic Road Polylines & `localStorage` Auto-Migration
- Replace `leg-90124-2`'s 3-point triangle with a 10-waypoint Hanoi street polyline (`Kho tổng Long Biên -> Cầu Chương Dương -> Trần Nhật Duật -> Phan Đình Phùng -> Thụy Khuê -> Đường Bưởi -> Cầu Giấy -> Xuân Thủy`) and enrich `generateAlternativeRoutes` local options with realistic multi-point offsets.
- Generate active demo order timestamps dynamically relative to current system time (`shiftIsoMinutesFromNow` / `Trong ngày DD/MM/YYYY`) in both `seed.ts` and `DataSeeder.java`.
- In `OmniLogiXContext.tsx` (`loadStateFromStorage`), auto-upgrade untouched legacy `2026-12-21` demo order timestamps and `<= 3`-point `leg-90124-2` polylines already stored in `localStorage.sfd_state_v4` without overwriting user-created orders or completed custom changes.

### 2.2 Real-Time GPS Interpolation & Zero-Flicker Map Marker (`trackingTelemetry.ts` + `VietnamCorridorMap.tsx`)
- `interpolatePolylinePoint(polyline, progress01)` interpolates exact `[lng, lat]` by cumulative haversine segment length.
- `computeRealtimeTrackingTelemetry(order, leg, nowMs)` computes live GPS coordinates, leg progress (`0..1`), simulated road speed (`km/h`), and live remaining ETA minutes for active transit statuses (`PICKUP_REQUESTED`, `PICKED_UP`, `LINEHAUL_IN_TRANSIT`, `OUT_FOR_DELIVERY`, `RETURNING`).
- `VietnamCorridorMap.tsx` isolates `truckMarkerRef` in its own dedicated `useEffect([truckMarker, webglReady, mapReady])`, calling `setLngLat` & updating its label directly without re-rendering routes, pins, or resetting camera bounds.

### 2.3 Multi-Channel Real-Time Sync (`WaybillTrackingPage.tsx` + `PublicController.java`)
- **Cross-Tab Sync (`BroadcastChannel('sfd_state_sync')` + `storage` event):** Any order/leg/dispatch/driver mutation in `OmniLogiXContext` broadcasts immediately to open tabs so `/tra-cuu/:waybillCode` reflects real Ops/Driver actions instantaneously.
- **Backend Live Polling (`GET /api/public/tracking/{waybillCode}`):** Add `backendApi.trackWaybill` + uncached `CacheControl.noStore()`, `serverTime`, extended order metrics, and `10s` Redis TTL on `PublicController.trackWaybill`; poll every `8s` (outside `MODE === 'test'`).
- **Live Telemetry Header UI:** Replace static text with pulsing emerald `LIVE • Thời gian thực`, ticking wall clock (`HH:mm:ss`), relative sync counter (`"Vừa đồng bộ"` / `"cách đây Xs"`), live GPS/speed/progress strip, and manual `"Làm mới"` trigger.

## 3. Non-Goals & Anti-Goals
- Keep `Vitest` deterministic (`MODE === 'test'` disables background timers/network polling and retains existing status/route assertions cleanly).
- Never reset map zoom/pan when only `truckMarker.point` moves along the corridor.

## 4. Verification Plan
- Unit tests (`trackingTelemetry.test.ts`): verify `interpolatePolylinePoint` bounds (`0`, `0.5`, `1`), live progress monotonicity across time ticks, and relative sync labels.
- Regression tests: full Vitest suite (`npm test`), `tsc -b`, `npm run build`, backend `mvn test-compile`/`package`, and live Chrome QA verifying live ticking clock, moving truck GPS coordinates, 10-waypoint Hanoi street polyline, and today's dates (`25/12/2026`).
