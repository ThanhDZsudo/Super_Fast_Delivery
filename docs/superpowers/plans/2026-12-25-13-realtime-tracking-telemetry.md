# Real-Time Tracking Telemetry Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver genuine real-time waybill tracking telemetry with current dynamic dates, smooth GPS truck movement along realistic multi-waypoint street corridors, cross-tab instant sync, and live backend tracking API polling.

**Architecture:** Extract pure distance-weighted polyline interpolation & telemetry math into `src/domain/trackingTelemetry.ts`, isolate MapLibre `truckMarkerRef` updates in `VietnamCorridorMap.tsx` for flicker-free live movement, add cross-tab `BroadcastChannel` + `storage` sync in `OmniLogiXContext.tsx`, refresh active seed dates & Hanoi street polyline with auto-migration for cached `localStorage`, and enrich `PublicController.java` + `DataSeeder.java`.

**Tech Stack:** React 19, TypeScript, MapLibre GL, Spring Boot 3, Redis Cache, Vitest + React Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-25-13-realtime-tracking-telemetry-design.md`

## Global Constraints

- Preserve `#0F4C81`, `#F97316`, Dark/Light contrast tokens, and Vietnamese copy.
- Keep Vitest tests deterministic (`MODE === 'test'` skips active polling intervals while still exercising pure interpolation & live DOM status).
- Do not modify existing Flyway SQL migrations (`V1..V6`).

## Review Focus

- `interpolatePolylinePoint` must guard empty or 1-point polylines without dividing by zero (`NaN`).
- Cached `localStorage.sfd_state_v4` with stale `2026-12-21` timestamps or 3-point `leg-90124-2` must auto-upgrade transparently without wiping custom user orders.
- Updating `truckMarker` every `1.2s` must never call `fitBounds` or recreate MapLibre route layers.
- Navigating between `/tra-cuu/SFD-2612-88412` and `/tra-cuu/SFD-2612-90124` must smoothly snap telemetry to the newly selected waybill without throwing if backend lacks local-only demo order codes (`400`/`404` handled gracefully).
- `DataSeeder.java` timestamps remain valid ISO-8601 `+07:00` strings compatible with existing API DTOs.

---

### Task 1: Pure Telemetry Math & Unit Tests (TDD)
- [ ] Write `src/domain/__tests__/trackingTelemetry.test.ts` testing `interpolatePolylinePoint`, `computeOrderProgress`, `formatRelativeSyncVi`, and `shiftIsoMinutesFromNow`.
- [ ] Run test to confirm red failure before creating implementation.
- [ ] Implement `src/domain/trackingTelemetry.ts`.
- [ ] Run unit tests to verify green pass.

### Task 2: Realistic Street Polylines, Live Seed Timestamps & Cross-Tab Broadcast
- [ ] Update `src/data/seed.ts` (`leg-90124-2` 10-waypoint Hanoi street route + current-day relative timestamps for active demo orders/histories) and `src/domain/routeOptions.ts` (richer local street waypoints).
- [ ] Update `src/store/OmniLogiXContext.tsx` (`loadStateFromStorage` auto-migration for stale seed timestamps & `leg-90124-2` polyline, plus `BroadcastChannel` + `storage` cross-tab sync).
- [ ] Isolate `truckMarkerRef` updates in `src/components/maps/VietnamCorridorMap.tsx` for flicker-free real-time marker movement.

### Task 3: Backend Live Tracking Endpoint & Seeder + Frontend Real-Time UI
- [ ] Update `backend/.../PublicController.java` (`CacheControl.noStore()`, `10s` Redis TTL, `serverTime` + order telemetry fields) and `backend/.../DataSeeder.java` (dynamic `Asia/Ho_Chi_Minh` dates).
- [ ] Add `PublicTrackingResponseDto` & `trackWaybill` in `src/services/apiClient.ts`.
- [ ] Upgrade `src/pages/public/WaybillTrackingPage.tsx` and `src/pages/public/HomePage.tsx` with pulsing `LIVE • Thời gian thực`, ticking clock, relative sync indicator, live moving GPS marker, speed & progress strip, and live backend polling + manual refresh.

### Task 4: Verification, Backend JAR Rebuild, Live Chrome Inspection & Git Push
- [ ] Rebuild Spring Boot backend (`mvn -DskipTests package`) and restart daemon on port `8080`.
- [ ] Run full `npx vitest run`, `npx tsc -b`, and `npm run build`.
- [ ] Inspect `/tra-cuu/SFD-2612-90124` in live Chrome via `browser` subagent confirming current date, 10-waypoint Hanoi road corridor, moving truck GPS telemetry, and zero console errors.
- [ ] Commit and push cleanly to `origin/master`.
