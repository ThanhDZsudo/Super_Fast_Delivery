# SLA-Driven Arrival & Short/Long Lifecycle Progression Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Deliver an automatic, real-time elapsed-SLA lifecycle engine across Spring Boot backend and React frontend that distinguishes Short vs Long routes, transitions orders through milestones to `DELIVERED` once expected arrival time passes, and displays clear "arrived vs in-transit + ETA" UX instead of fake moving-speed animations.

**Architecture:** Compute deterministic `RouteDurationTier` (`SHORT` / `LONG`), `totalSlaHours`, and `estimatedDeliveryAt` in shared SLA formulas (`OrderLifecycleService.java` + `trackingTelemetry.ts`). Reconcile active orders idempotently at backend boot/poll/request boundaries and frontend storage hydration/interval ticks, evicting Redis caches on state change and syncing frontend-created orders to backend when authenticated.

**Tech Stack:** Java 21 / Spring Boot 3.4 / Flyway / Spring Data JPA / Redis + React 19 / TypeScript / Tailwind CSS / Vitest / JUnit 5 MockMvc.

**Spec:** [2026-12-25-14-sla-arrival-lifecycle-design.md](file:///e:/BaiTap/Logistics/docs/superpowers/specs/2026-12-25-14-sla-arrival-lifecycle-design.md)

## Global Constraints
- Follow existing Design System (`#0F4C81`, `#0B3A63`, `#F97316`, `Inter`, Vietnamese labels, Light & Dark mode contrast).
- Keep all existing Vitest (`store`, `ops`, `driver`, `portal`, `publicPages`, `auth`, `admin`) and JUnit integration tests green without weakening assertions.
- Never overwrite Flyway `V1..V6`; add `V7__add_estimated_delivery_at.sql`.

## Review Focus
- Old `DELIVERY_FAILED`, `RETURNING`, `RETURNED`, `CANCELLED` orders with old `createdAt` must NEVER auto-promote to `DELIVERED`.
- New `CREATED` orders (0–20 min old) must remain `CREATED` so FR-09 edit/cancel and HubScan tests stay valid.
- Backend H2 PostgreSQL compatibility for `ALTER TABLE orders ADD COLUMN IF NOT EXISTS estimated_delivery_at`.
- Frontend `localStorage.sfd_state_v4` migration + live 15s tick handles missing `estimatedDeliveryAt` cleanly without NaN dates.
- Re-running reconciliation multiple times must never duplicate `OrderStatusHistory` rows.

---

### Task 1: Backend Schema, SLA Lifecycle Engine & Seeder/Controller Sync
**Files:**
- Create: `backend/src/main/resources/db/migration/V7__add_estimated_delivery_at.sql`
- Modify: `backend/src/main/java/com/superfast/delivery/entity/OrderEntity.java`
- Modify: `backend/src/main/java/com/superfast/delivery/dto/OrderDtos.java`
- Modify: `backend/src/main/java/com/superfast/delivery/SuperFastApplication.java`
- Create: `backend/src/main/java/com/superfast/delivery/service/OrderLifecycleService.java`
- Modify: `backend/src/main/java/com/superfast/delivery/service/OrderService.java`
- Modify: `backend/src/main/java/com/superfast/delivery/controller/PublicController.java`
- Modify: `backend/src/main/java/com/superfast/delivery/config/DataSeeder.java`
- Test: `backend/src/test/java/com/superfast/delivery/SuperFastIntegrationTests.java`

- [ ] Add `V7__add_estimated_delivery_at.sql` and wire `estimatedDeliveryAt` into `OrderEntity` + optional `waybillCode` in `OrderDtos.CreateOrderRequest`.
- [ ] Implement `OrderLifecycleService` (`computeSlaSpec`, `reconcileOrder`, `reconcileByWaybillCode`, `@Scheduled reconcileAllActiveOrders`).
- [ ] Wire `OrderLifecycleService` into `OrderService`, `PublicController.trackWaybill`, and `DataSeeder` (`seedOrders90` short/long spread + `SFD-2612-89001` overdue short & `SFD-2612-88390` overdue long auto-delivered).
- [ ] Add JUnit integration test verifying short vs long ETA calculation, automatic `DELIVERED` promotion of elapsed orders, and `/api/public/tracking/{code}` arrival metadata.
- [ ] Run `backend/mvnw.cmd test` and confirm 0 failures.

### Task 2: Frontend Domain SLA Engine, Context Auto-Progression & Arrival-First UI
**Files:**
- Modify: `src/types/domain.ts`
- Modify: `src/domain/trackingTelemetry.ts`
- Modify: `src/data/seed.ts`
- Modify: `src/store/OmniLogiXContext.tsx`
- Modify: `src/pages/public/WaybillTrackingPage.tsx`
- Modify: `src/pages/public/HomePage.tsx`
- Modify: `src/pages/portal/OrdersManagePage.tsx`
- Modify: `src/pages/portal/CustomerDashboardPage.tsx`
- Test: `src/domain/__tests__/trackingTelemetry.test.ts`, `src/pages/public/__tests__/publicPages.test.tsx`

- [ ] Extend `Order` in `src/types/domain.ts` with `estimatedDeliveryAt?: string`.
- [ ] Upgrade `src/domain/trackingTelemetry.ts` with `computeOrderSlaSpec`, `computeOrderArrivalAssessment`, `reconcileSingleOrderLifecycle`, `reconcileAllOrdersLifecycle`, and real-SLA `computeRealtimeProgress` (removing fake 240s loop / synthetic `km/h` wave).
- [ ] Update `src/data/seed.ts` and `OmniLogiXContext.tsx` (`loadStateFromStorage`, periodic 15s reconciliation, JWT background order sync, and real SLA ETA on `createOrder`).
- [ ] Update `WaybillTrackingPage.tsx`, `HomePage.tsx`, `OrdersManagePage.tsx`, and `CustomerDashboardPage.tsx` to replace speed loop widgets with crisp "Hàng đã đến hay chưa?" status, `Đơn ngắn / Đơn dài` classification, and exact creation/ETA arrival timestamps.
- [ ] Add/update unit tests and run `npx vitest run`, `npx tsc -b`, `npm run build`.

### Task 3: Live End-to-End Verification & Push
- [ ] Restart backend JAR & Vite if needed, run Chrome QA against `/tra-cuu/SFD-2612-88412`, `/tra-cuu/SFD-2612-90124`, `/tra-cuu/SFD-2612-88390`, `/tra-cuu/SFD-2612-89001`, `/tra-cuu/SFD-2612-85210`, and `/portal/orders`.
- [ ] Verify 0 console errors, 0 API errors, dark/light contrast, and push verified commit to `origin/master`.
