# Driver Desktop Portal Plan

> **For agentic workers:** Implement using TDD against Spec 06 (`Desktop 1440×900 ONLY`).

**Goal:** Build `DriverDesktopLayout`, `/driver/tasks` (`4B-Desktop`), and `/driver/tasks/:legId` (`4A-Desktop`) enabling self-selected 3-alternative Google Maps routes without altering fixed shipping fee, plus 2-tap e-POD upload & delivery failure reporting.

**Architecture:** `src/domain/routeOptions.ts` deterministically produces 3 road corridor variants (`CT01 Expressway`, `QL1A`, `HCM Highway / City Bypass`) with geo-polylines rendered inside `VietnamCorridorMap`. Store actions persist `selectedRouteName`/`selectedPolyline` while freezing `order.totalShippingFee`.

**Tech Stack:** React 19, MapLibre GL / Vector corridor overlay, Tailwind CSS v4, Vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-21-06-driver-desktop-routing-epod-design.md`

## Global Constraints
- Strictly Desktop (`1440×900`) split workspace — zero mobile frames.
- Picking or switching alternative routes mid-trip MUST NOT mutate `order.totalShippingFee`.
- Completing `DELIVERED` requires uploaded/captured `e-POD` image and COD checkbox confirmation when `codAmount > 0`.

## Review Focus
- Selecting route on `/driver/tasks/:legId` immediately updates `/tra-cuu/:waybillCode` live tracking map.
- Availability toggle (`Sẵn sàng nhận chuyến`) reflects immediately in `/ops/dispatch`.

---

### Task 1: Alternative Road Routes Generator (`routeOptions.ts`)
**Files:** `src/domain/routeOptions.ts`, `src/domain/__tests__/routeOptions.test.ts`
- [ ] Write failing unit tests asserting 3 distinct road route options per leg with realistic highway distance/ETA differences and encoded coordinate polylines.
- [ ] Verify RED -> Implement `src/domain/routeOptions.ts` -> Verify GREEN.

### Task 2: `DriverDesktopLayout`, `DriverTasksPage` (`4B-Desktop`) & `DriverRouteSelectPage` (`4A-Desktop`)
**Files:** `src/layouts/DriverDesktopLayout.tsx`, `src/pages/driver/DriverTasksPage.tsx`, `src/pages/driver/DriverRouteSelectPage.tsx`, `src/pages/driver/__tests__/driver.test.tsx`
- [ ] Write failing component tests verifying route selection saves `selectedPolyline` & preserves fee, `DELIVERED` disabled without e-POD photo, and failure modal transitions order to `DELIVERY_FAILED`.
- [ ] Verify RED -> Implement `DriverDesktopLayout` + both Desktop Driver pages matching Stitch `4A-Desktop` & `4B-Desktop` -> Verify GREEN & Commit.
