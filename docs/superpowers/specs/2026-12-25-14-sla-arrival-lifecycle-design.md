# Spec 14: SLA-Driven Arrival Determination & Short/Long Route Lifecycle Progression

**Date:** 2026-12-25  
**Scope:** Backend (`OrderLifecycleService`, `OrderService`, `PublicController`, `DataSeeder`, Flyway `V7`) + Frontend (`orderLifecycle` / `trackingTelemetry`, `OmniLogiXContext`, `seed`, `WaybillTrackingPage`, `HomePage`, `OrdersManagePage`, `CustomerDashboardPage`)  
**Supersedes:** Cosmetic 240-second truck-speed loop from Spec 13.

## 1. Problem Statement
Users tracking waybills do **not** want a cosmetic vehicle icon looping indefinitely across routes with simulated `km/h` readings while the underlying order stays frozen on its initial status even days after its expected delivery date. Instead, real-time tracking must answer:
1. **Has the parcel arrived/been delivered yet?** (`Đã đến nơi / Đã giao hàng`, `Đã đến kho nhận`, or `Chưa đến — Đang vận chuyển`).
2. **Automatic status advancement over real elapsed time (`now - createdAt`):** Once an order crosses scheduled milestones—or passes several days and reaches its estimated arrival timestamp (`estimatedDeliveryAt`)—it must automatically transition (`CREATED` → `PICKED_UP` → `IN_ORIGIN_HUB` → [`LINEHAUL_IN_TRANSIT` → `IN_DEST_HUB`] → `OUT_FOR_DELIVERY` → `DELIVERED`) with realistic milestone history timestamps rather than remaining static.
3. **Distinct Short (`Đơn ngắn`) vs Long (`Đơn dài`) route schedules:** Intra-province and short nearby routes complete within hours (`3h–28h`), whereas long-haul inter-province / cross-region routes span multi-day linehaul schedules (`20h–144h` scaled by `standardDistanceKm` and `serviceSpeed`).

## 2. Architecture & Rules
### 2.1 Short vs Long Route SLA Model
- **Đơn ngắn (`SHORT`)**:
  - `INTRA_PROVINCE`: `EXPRESS = 3h`, `FAST = 6h`, `STANDARD = 16h`, `ECONOMY = 28h`.
  - `INTRA_REGION` with `standardDistanceKm < 250`: `EXPRESS = 10h`, `FAST = 18h`, `STANDARD = 32h`, `ECONOMY = 48h`.
- **Đơn dài (`LONG`)**:
  - `INTER_REGION` or distance `>= 250 km`:
    - `EXPRESS = max(18, round(10 + distanceKm / 75))` hours
    - `FAST = max(24, round(14 + distanceKm / 50))` hours
    - `STANDARD = max(40, round(20 + distanceKm / 30))` hours
    - `ECONOMY = max(60, round(28 + distanceKm / 22))` hours
  - `REMOTE`: multiply inter-region hours by `1.35` (capped at `144h` / 6 days).
- `estimatedDeliveryAt = createdAt + totalSlaHours * 3600_000`.

### 2.2 Automatic Status & Milestone Reconciliation
- Terminal/exception statuses (`DELIVERED`, `DELIVERY_FAILED`, `RETURNING`, `RETURNED`, `CANCELLED`) NEVER auto-advance or regress.
- Active orders (`CREATED`, `PICKUP_REQUESTED`, `PICKED_UP`, `IN_ORIGIN_HUB`, `LINEHAUL_IN_TRANSIT`, `IN_TRANSIT_HUB`, `IN_DEST_HUB`, `OUT_FOR_DELIVERY`) never move backward in status rank.
- Milestone progression fractions along `(now - createdAt) / totalSlaMs`:
  - **Intra-province short route**: `0% CREATED` → `10% PICKED_UP` → `28% IN_ORIGIN_HUB` → `52% OUT_FOR_DELIVERY` → `100% DELIVERED`.
  - **Multi-province / Long route**: `0% CREATED` → `5% PICKED_UP` → `14% IN_ORIGIN_HUB` → `26% LINEHAUL_IN_TRANSIT` → `64% IN_DEST_HUB` → `80% OUT_FOR_DELIVERY` → `100% DELIVERED`.
- Crossing milestones appends idempotent `OrderStatusHistory` records stamped at exact scheduled timestamps (`createdAt + fraction * totalSlaMs`) and completes corresponding `ShipmentLeg` rows.
- Runs on backend startup (`DataSeeder`), periodic `@Scheduled(fixedDelay = 30000)` job, `OrderService.listOrdersForUser`, `PublicController.trackWaybill` (evicting stale Redis tracking entries on state transitions), frontend store hydration (`loadStateFromStorage`), and a 15-second frontend live reconciliation timer.

### 2.3 Showcase & Newly Created Orders
- `OrderDtos.CreateOrderRequest` accepts optional `waybillCode` so frontend-created orders (when JWT-authenticated) sync cleanly into backend H2/Redis tracking.
- Both frontend and backend compute exact `estimatedDeliveryAt` & `etaLabel` when creating orders (replacing static `"2–3 ngày"`).
- Seeded showcase covers all cases clearly:
  - `SFD-2612-88412`: **Đơn dài** (HN → Đà Nẵng `768 km`, FAST `29h`, tạo ~14h trước) → `LINEHAUL_IN_TRANSIT` (chưa đến, dự kiến ngày mai).
  - `SFD-2612-90124`: **Đơn ngắn** (Nội thành HN `18 km`, FAST `6h`, tạo ~4.25h trước) → `OUT_FOR_DELIVERY` (dự kiến đến hôm nay).
  - `SFD-2612-88390`: **Đơn dài đã quá ngày dự tính** (HN → TP.HCM `1652 km`, FAST `47h`, tạo 4 ngày trước) → tự động **`DELIVERED`** (đã đến đúng ngày dự tính ~2 ngày trước).
  - `SFD-2612-89001`: **Đơn ngắn đã quá ngày dự tính** (HN → Hải Phòng `112 km`, FAST `18h`, tạo 3 ngày trước) → tự động **`DELIVERED`** (đã đến đúng ngày dự tính ~2 ngày trước).
  - `SFD-2612-85210`: Giao thất bại (`DELIVERY_FAILED`) — ngoại lệ giữ nguyên.

### 2.4 Arrival-First UI
- Remove animated speed/km/h loop strip (`40 km/h`, 240s loop).
- Prominently render **Tình trạng đến nơi ("Hàng đã đến hay chưa?")**, **Đơn ngắn / Đơn dài**, **Ngày tạo**, **Thời gian đã qua**, **Dự kiến đến / Đã đến**, and true SLA schedule progress (`0%..100%`).
