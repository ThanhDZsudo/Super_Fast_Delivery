# Design Spec 06: Driver Desktop Portal — Self-Selected Google Maps Routes & 2-Tap e-POD Completion

**Date:** 2026-12-21  
**Module:** `src/layouts/DriverDesktopLayout.tsx`, `src/pages/driver/`  
**Stitch Reference:** `4A-Desktop` (`/driver/tasks/:legId`), `4B-Desktop` (`/driver/tasks`) *(strictly Desktop `1440×900`, replacing cancelled Mobile views per explicit user instruction)*  
**SRS Traceability:** `FR-14`, `FR-15`, `FR-16`, `UC-04`, `SD-03`

---

## 1. Intent & Why

Unlike rigid legacy fleet tools, OmniLogiX empowers road drivers to choose among multiple alternative road routes (e.g., Expressway vs National Highway 1A vs HCM Highway, or custom detour notes) while keeping the customer's milestone-locked shipping fee unchanged (`SRS Section 2.5 #2`). Per user override, **all screens including Driver views are Desktop (`1440×900`)** so testing, grading, and Desktop browser usage remain unified without narrow mobile viewports.

## 2. Goals, Non-Goals & Anti-Goals

### Goals
- **`DriverDesktopLayout` (`220px` Navy `#0F4C81` Sidebar):** Driver profile badge (`isAvailable` status dot, assigned vehicle + plate), links to `Danh sách chuyến được gán` (`/driver/tasks`), `Chọn tuyến đường & Chạy` (`/driver/tasks/:legId`), `Lịch sử chuyến & Nộp COD` (tab/drawer view inside Driver portal), plus `Tổng đài Điều phối 24/7`.
- **`/driver/tasks` (`4B-Desktop`):**
  - Top bar with live `"Sẵn sàng nhận chuyến"` (`isAvailable`) toggle switch updating driver availability in `Ops Dispatch` immediately! + 3 KPI cards (`Đơn cần giao hôm nay`, `Đã hoàn tất (e-POD)`, `Tiền COD đang giữ`).
  - Left `55%` assigned legs table filterable across `Tất cả`, `Chờ xuất phát (ASSIGNED)`, `Đang chạy (IN_PROGRESS)`, `Đã giao (COMPLETED)`, `Thất bại (FAILED)`.
  - Right `45%` **2-Tap Completion & e-POD Panel**:
    - Recipient info + Call trigger + active driver route summary (`selectedRouteName`).
    - Amber COD collection confirmation checkbox (required when `codAmount > 0`).
    - **Required e-POD image upload** (supports clicking sample/camera mock photo OR uploading real local image preview) + captured GPS coordinates (`lat, lng`) & timestamp (`21/12/2026 ...`).
    - Primary green button `"Xác nhận Giao thành công (DELIVERED)"` -> completes leg, advances order (`DELIVERED` or next hub/last-mile state), saves `podImageUrl` & notification log (`FR-16` simulated SMS/Email dispatch toast!).
    - Secondary red button `"Báo Giao thất bại (Chọn lý do & ảnh)"` opening modal with standard failure reason codes (`Khách không nghe máy`, `Sai địa chỉ giao hàng`, `Khách hẹn ngày khác`, `Khách từ chối nhận hàng`), failure scene photo + note -> increments `failedAttempts` and sends order directly into `/ops/failed-orders`!
- **`/driver/tasks/:legId` (`4A-Desktop`):**
  - Top header with back to `/driver/tasks`, Leg ID & status badge, quick Call Dest Hub / View Bundled Waybills modal.
  - Left `38%`: Origin Milestone (`Mốc đi`) -> Destination Milestone (`Mốc đến`), cargo/weight/vehicle specs, **3 Interactive Alternative Road Route Cards** (`Tuyến 1: Cao tốc Bắc – Nam (CT01)`, `Tuyến 2: Quốc lộ 1A (QL1A)`, `Tuyến 3: Đường Hồ Chí Minh`) with km + ETA + toll tags, **Custom Self-Routing option** (`Tự đi theo lộ trình riêng / Mở Google Maps ngoài` + custom note + external Google Maps deep-link `https://www.google.com/maps/dir/...`), and primary orange CTA `"Xác nhận tuyến & Bắt đầu chạy"` (or `"Cập nhật tuyến đang chạy"` when changing route mid-trip per `UC-04 E1`!).
  - Right `62%`: Large Vietnam Corridor Map (`VietnamCorridorMap`) highlighting all **3 alternative polylines simultaneously** (selected route in vivid `#F97316` `5px`, unselected in slate/dashed `3px` — clicking EITHER map polyline OR left card syncs active selection!), floating reassurance pill `"Tự chọn tuyến phù hợp mặt đường — Cước khách không đổi"`.

### Non-Goals
- No `390×844` mobile frame wrapper or mobile-only bottom sheet lock.

### Anti-Goals
- Never allow completing `DELIVERED` without an uploaded/captured e-POD photo (`FR-15` mandatory e-POD rule) or unconfirmed COD collection when `codAmount > 0`.
- Never recalculate/modify `order.totalShippingFee` when saving `selectedRouteName` / `selectedPolyline`.

## 3. Constraints

- Selecting a route saves `selectedRouteName`, `selectedPolyline`, `selectedDistanceKm`, `selectedEtaMinutes` onto `ShipmentLeg` AND transitions leg `ASSIGNED -> IN_PROGRESS`, visible live on `/tra-cuu/:waybillCode`.
- Route change mid-trip (`UC-04 E1`) remains unlocked on `IN_PROGRESS` legs without modifying order price.

## 4. Architecture & Component Contracts

- `src/pages/driver/DriverTasksPage.tsx` (`4B-Desktop`)
- `src/pages/driver/DriverRouteSelectPage.tsx` (`4A-Desktop`)
- Shared `src/domain/routeOptions.ts`: `generateAlternativeRoutes(origin: Province, dest: Province, isLocal: boolean): RouteOption[]` generating realistic 3 road route variants (`Expressway`, `QL1A`, `HCM / Local bypass`) with polylines rendered directly on `VietnamCorridorMap`.

## 5. Test Cases

- `driverWorkflow.test.ts`:
  - Saving a driver route updates `leg.selectedRouteName` and `leg.selectedPolyline`, transitions leg to `IN_PROGRESS`, and leaves `order.totalShippingFee` strictly identical.
  - Attempting `completeLegDelivery` without `podImageUrl` fails validation error.
  - Reporting failure appends failure reason + photo, increments `order.failedAttempts`, and puts order into `DELIVERY_FAILED`.

## 6. What's Left to Builder

- Support 1-click sample e-POD image attachment button next to `<input type="file">` so testers can test 2-tap completion in 1 second even without picking a local file on disk.
