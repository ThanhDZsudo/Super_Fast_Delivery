# Implementation Plan 17: Real OpenStreetMap Road-Network Routing & Map Snapping

**Design Spec:** [Spec 17](file:///e:/BaiTap/Logistics/docs/superpowers/specs/2026-12-28-17-real-road-routing-osrm-and-map-snapping-design.md)

## Tasks

1. **Backend Two-Tier Cached Road Routing (`CacheConfig.java`, `DynamicRedisCacheService.java`, `RoadRoutingService.java`, `PublicController.java`):**
   - Register `CACHE_ROAD_ROUTES_RAM` (`road_routes_ram`) in `CacheConfig.java` and include it in telemetry/eviction in `DynamicRedisCacheService.java`.
   - Implement `RoadRoutingService.java` supporting OSRM + Valhalla + offline corridor fallback, inland Vietnam corridor checkpoints per variant (`CT01`, `QL1A`, `HCM`), intra-province street alternatives (`LOCAL_FAST`, `LOCAL_SHORT`, `LOCAL_SAFE`), and Ramer-Douglas-Peucker simplification.
   - Add `GET /api/public/routing/road` to `PublicController.java`.

2. **Frontend Shared Road Routing Service & React Hooks (`src/services/roadRoutingService.ts`, `src/hooks/useRealRoadRoutes.ts`):**
   - Implement deduplicated cached client lookup (`/api/public/routing/road` -> direct OSRM fallback in standalone mode -> offline corridor fallback) plus deterministic test-mode bypass (`MODE === 'test'`).
   - Provide `useRealRoadPolyline` and `useRealRoadRouteOptions` hooks.

3. **Integrate Real Road Snapping Across Maps & Pages (`VietnamCorridorMap.tsx`, `WaybillTrackingPage.tsx`, `HomePage.tsx`, `DriverRouteSelectPage.tsx`):**
   - Auto-snap `< 40`-point single polylines inside `VietnamCorridorMap.tsx` and decouple `cameraSignature` from point counts so upgrading geometry updates MapLibre smoothly with zero camera jump.
   - Feed snapped polylines into live truck telemetry (`WaybillTrackingPage.tsx`, `HomePage.tsx`) and upgrade all 3 driver route cards/polylines (`DriverRouteSelectPage.tsx`).

4. **Tests & Live Verification:**
   - Add frontend + backend tests, run `npx vitest run`, `npx tsc -b`, `npm run build`, and `.\backend\mvnw.cmd -f backend\pom.xml test package`.
   - Restart services cleanly, test live `GET /api/public/routing/road` and Chrome rendering on `/tra-cuu/...` at Hà Nội zoom to verify the route follows actual streets instead of flying straight, then commit & push to GitHub.
