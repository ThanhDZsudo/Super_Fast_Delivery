# Design Spec 17: Real OpenStreetMap Road-Network Routing & Map Snapping (OSRM + Valhalla + Two-Tier Cache)

**Date:** 2026-12-28  
**Modules:** `backend/src/main/java/com/superfast/delivery/config/CacheConfig.java`, `backend/src/main/java/com/superfast/delivery/service/RoadRoutingService.java`, `backend/src/main/java/com/superfast/delivery/controller/PublicController.java`, `src/services/roadRoutingService.ts`, `src/hooks/useRealRoadRoutes.ts`, `src/components/maps/VietnamCorridorMap.tsx`, `src/pages/public/WaybillTrackingPage.tsx`, `src/pages/public/HomePage.tsx`, `src/pages/driver/DriverRouteSelectPage.tsx`

---

## 1. Intent & Why

Currently, `VIETNAM_EXPRESSWAY_BACKBONE` and `generateAlternativeRoutes` represent inter-province corridors using ~48 manual city-level points (~50–60km apart, e.g., Hà Nội directly to Phủ Lý) and 6-point urban stubs. When zoomed in on MapLibre GL (Carto Voyager / Dark Matter OSM tiles), the rendered polyline cuts in straight chords across rivers, neighborhoods, and fields instead of following real roads. All route visualizations (order tracking after packing, order creation preview, quote map, homepage tracker, and driver route selection) must snap onto real OpenStreetMap road geometry while staying strictly inside Vietnam territory.

## 2. Goals & Architecture

- **Backend Real OSM Road Routing Engine & Cache (`RoadRoutingService.java`):**
  - Expose `GET /api/public/routing/road?originLng=...&originLat=...&destLng=...&destLat=...&variant=CT01|QL1A|HCM|LOCAL_FAST|LOCAL_SHORT|LOCAL_SAFE`.
  - **Primary Provider:** OSRM (`https://router.project-osrm.org/route/v1/driving/{waypoints}?overview=full&geometries=geojson&alternatives=...`).
  - **Secondary Provider:** Valhalla OpenStreetMap router (`https://valhalla1.openstreetmap.de/route`) if OSRM times out or returns non-2xx.
  - **Deterministic Offline Fallback:** Vietnam expressway/highway corridor slices if both public OSM engines are unreachable (and inside unit tests without external network dependency).
  - **Strict Inland Vietnam Waypoint Guardrail:** For routes `> 75 km`, inject balanced inland Vietnamese checkpoints along `CT01` (Expressway), `QL1A` (National Route 1A), or `HCM` (Ho Chi Minh Highway / Central Highlands) strictly between endpoints so OSRM snaps to real highways inside Vietnam without crossing Laos/Cambodia borders or coastal water. For intra-city/short routes (`<= 75 km`), leverage OSRM alternatives or small perpendicular urban offsets so all 3 driver options track genuine street paths.
  - **Ramer-Douglas-Peucker Simplification & Caching:** Keep dense geometry (`<= 900` raw vertices untouched for city accuracy; simplify `> 900` long-haul routes at `~0.00012°` / ~13m tolerance) and cache in L1 Caffeine RAM (`road_routes_ram`, 12h) + L2 Redis (`route:road:...`, 24h TTL).
- **Frontend Shared Snapping Service & Map Integration (`roadRoutingService.ts`, `useRealRoadRoutes.ts`, `VietnamCorridorMap.tsx`):**
  - Deduplicate in-flight requests and cache snapped `[lng, lat][]` geometry in memory across views.
  - Snap coarse `< 40`-point polylines automatically inside `VietnamCorridorMap.tsx` (fixing `WaybillTrackingPage`, `CreateOrderPage`, `QuoteEstimatorPage`, `HomePage` seamlessly) without re-centering camera jumps (`cameraSignature` tracks endpoints & route IDs rather than raw vertex count).
  - Upgrade live tracking truck interpolation (`WaybillTrackingPage.tsx`, `HomePage.tsx`) and 3-option route chooser (`DriverRouteSelectPage.tsx`) to consume snapped road vertices, real road distances, and ETAs.

## 3. Verification

- Backend unit/integration checks for `RoadRoutingService` (simplification math, inland checkpoint injection, deterministic offline fallback) and `GET /api/public/routing/road` controller contract.
- Frontend `vitest` tests for `roadRoutingService`, `useRealRoadRoutes`, and route selection integration.
- Live end-to-end check on `https://msi.tail49f141.ts.net/api/public/routing/road` and Chrome screenshot inspection verifying road alignment on `Hà Nội -> Phủ Lý` / `Đà Nẵng`.
