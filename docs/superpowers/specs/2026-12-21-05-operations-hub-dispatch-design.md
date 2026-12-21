# Design Spec 05: Operations & Dispatch Workspace — Hub USB Scan, Inter-Province Manifests, Cluster Dispatch & Failed Orders

**Date:** 2026-12-21  
**Module:** `src/layouts/OperationsLayout.tsx`, `src/pages/ops/`  
**Stitch Reference:** `3A` (`/ops/hub-scan`), `3B` (`/ops/dispatch`), `3C` (`/ops/manifests`), `3D` (`/ops/failed-orders`)  
**SRS Traceability:** `FR-10`, `FR-11`, `FR-12`, `FR-13`, `UC-03`, `SD-02`

---

## 1. Intent & Why

Operations Staff at Provincial Hubs & local Post Offices need high-speed keyboard/USB-barcode scanning ergonomics without mouse-heavy forms, plus reliable truck manifest consolidation (`PACKING -> SEALED -> IN_TRANSIT -> ARRIVED`), cluster-based driver assignment with payload/cargo guards (`FOR UPDATE`), and structured failed-delivery resolution (`<= 3` reschedules or `RETURNING`).

## 2. Goals, Non-Goals & Anti-Goals

### Goals
- **`OperationsLayout` (`230px` Dark Navy `#0B3A63` Sidebar):** Hub identity selector (`Kho tổng Hà Nội (HUB-HN-01)` / switchable across Provincial Hubs!), links to `/ops/hub-scan`, `/ops/manifests`, `/ops/dispatch`, `/ops/failed-orders` (with live red count badge of `DELIVERY_FAILED` orders).
- **`/ops/hub-scan` (`3A`):** `F2` keyboard hotkey auto-focuses the USB barcode scanner input; scanning/submitting a waybill code executes Inbound (`PICKED_UP/CREATED -> IN_ORIGIN_HUB` or `LINEHAUL_IN_TRANSIT -> IN_DEST_HUB`) or Outbound dispatch transitions, displays green success toast auto-sorting by `destProvinceId`, updates live ca KPIs, and lets staff bundle sorted inter-province orders directly into an active right-side Truck Manifest builder.
- **`/ops/manifests` (`3C`):** Dedicated Master-Detail Manifest Console filtering by `PACKING` / `SEALED` / `IN_TRANSIT` / `ARRIVED`, creating new manifests (`+ Lập Manifest mới`), dual progress bars for **Mass (`kg` / `maxWeightKg`)** & **Volume (`m³` / `maxVolumeCbm`)**, adding/removing waybills via barcode scan or click, `"Niêm phong & Xuất bến"` transitioning manifest to `IN_TRANSIT` + attached orders to `LINEHAUL_IN_TRANSIT`, `"Xác nhận xe cập bến Kho đích"` transitioning to `ARRIVED` + `IN_DEST_HUB`, and printable Manifest PDF/Print sheet.
- **`/ops/dispatch` (`3B`):** Split workspace with top leg-type / district / cargo filters, `Cơ chế chống gán trùng: Khóa dòng ACID (FOR UPDATE)` indicator, **interactive district/province order cluster map** (`52%` left top) synced with selectable `PENDING` legs table (`52%` left bottom), and **Smart Driver Suggestions** (`48%` right):
  - Displays orange banner: *"Lưu ý điều phối: Không ép tuyến đường cứng — Tài xế sẽ tự chủ chọn lộ trình tốt nhất trên Google Maps khi nhận chuyến."*
  - Matches `isAvailable === true`, active hub/province, cargo suitability, and checks total assigned `weightKg <= maxWeightKg` & `volumeCbm <= maxVolumeCbm` (red warning block disabling assign button on overloaded vehicles such as `68.5 / 50 kg` Motorbike!).
  - Enforces atomic `FOR UPDATE` check so any leg already claimed throws `409 Conflict` alert.
- **`/ops/failed-orders` (`3D`):** Failed-delivery queue (`DELIVERY_FAILED`), live count KPIs (`DELIVERY_FAILED`, warning `2–3` attempts, `RETURNING`), right detail workspace displaying failure reason badge, scene photo thumbnail + GPS + driver note, customer call-log history + inline add-log note, reschedule date + shift (`<= 3` max attempts enforced per `Sơ đồ 3.3`), and `"Hoàn hàng về Mốc Tỉnh gửi (RETURNING)"`.

### Non-Goals
- No physical HID serial driver integration needed; standard keyboard-emulated USB scanners submit straight into an auto-focused `<input>` + `Enter` listener (`F2` shortcut focuses it globally).

### Anti-Goals
- Never allow assigning selected legs to an overloaded vehicle (`weightKg > maxWeightKg` or `volumeCbm > maxVolumeCbm`) or `isAvailable === false` driver.
- Never allow rescheduling a failed order when `failedAttempts >= 3` — force `"Kích hoạt Hoàn hàng (RETURNING)"` per SRS State Machine (`Sơ đồ 3.3`).

## 3. Constraints

- Strictly Desktop (`1440×900`) dense two-column ergonomic split.
- Every hub-scan, manifest seal, driver assignment, and return trigger appends a `OrderStatusHistory` record.

## 4. Architecture & Component Contracts

- `src/domain/dispatch.ts`:
  - `scoreAndCheckDriverForLegs(driver: DriverProfile, legs: ShipmentLeg[], orders: Order[], activeLegs: ShipmentLeg[]): { eligible: boolean; projectedWeightKg: number; projectedVolumeCbm: number; reason?: string }`
  - Pure validation function unit-tested before UI consumption.
- `src/components/maps/DispatchClusterMap.tsx`: Interactive MapLibre district cluster view syncing cluster click → table filter.

## 5. Test Cases

- `dispatch.test.ts`:
  - `68.5 kg` legs on `50 kg` Motorbike returns `{ eligible: false, reason: 'Vượt tải trọng xe máy...' }`.
  - Cold-chain cargo blocked on non-matching/incompatible or overloaded vehicles cleanly; `Van (800kg)` / `Truck 2T` eligible.
  - `assignLegsToDriver` rejects re-assigning an already-assigned leg (`409 Conflict`).
  - Failed-order reschedule rejects 4th attempt (`failedAttempts >= 3`) and requires `RETURNING`.

## 6. What's Left to Builder

- Support keyboard shortcut `F2` listener cleaned up safely on unmount of `HubScanPage`.
