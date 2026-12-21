# Design Spec 07: Admin Governance — Executive Analytics, 63 Provinces & Hubs, 5-Vehicle Fleet Approval, 3-Strategy Pricing Matrix, COD Settlement & Audit Log

**Date:** 2026-12-21  
**Module:** `src/layouts/AdminLayout.tsx`, `src/pages/admin/`  
**Stitch Reference:** `5A` (`/admin/dashboard`), `5B` (`/admin/cod-settlements`), `5C` (`/admin/provinces-hubs`), `5D` (`/admin/fleet-drivers`), `5E` (`/admin/pricing`)  
**SRS Traceability:** `FR-17`, `FR-18`, `FR-19`, `FR-20`, `UC-05`, `SD-04`

---

## 1. Intent & Why

Administrators oversee network coverage across 63 Vietnam provinces & hubs, verify road driver/vehicle onboarding (`PENDING_APPROVAL -> ACTIVE`), maintain non-overlapping tariff matrices across all 3 road pricing strategies & surcharges, execute atomic COD settlement payouts (`FOR UPDATE`), and review KPIs & immutable audit logs (`audit_logs`). Every admin change immediately governs customer quotes, hub lookups, driver eligibility, and financial ledgers across the entire app.

## 2. Goals, Non-Goals & Anti-Goals

### Goals
- **`AdminLayout` (`256px` Dark Navy `#0B3A63` Sidebar):** `OmniLogiX Admin`, nav items (`Tổng quan & Báo cáo`, `Mốc Tỉnh/TP & Bưu cục`, `Đội xe đường bộ & Tài xế` with live pending count badge, `Bảng giá 3 chiến lược`, `Đối soát COD & Công nợ`, and Audit Log quick anchor/drawer).
- **`/admin/dashboard` (`5A`):** 4 executive KPI cards (monthly road revenue, order volume split Nội/Liên tỉnh, delivery success rate vs `>= 95%` target, active vehicles `X / Y`), interactive grouped SVG bar chart by 5 road vehicle categories (`Liên tỉnh` navy vs `Nội tỉnh` orange), Top Province corridor ranked bars, CSV/Print report export, and quick pricing summary table linking to `/admin/pricing`.
- **`/admin/provinces-hubs` (`5C`):** Dual tabs (`Danh mục 63 Tỉnh/TP` with `Bắc / Trung / Nam` & `REMOTE` filter vs `Bưu cục & Kho tổng tỉnh • POST_OFFICE / PROVINCIAL_HUB`), CRUD modal (`+ Thêm Bưu cục / Kho tỉnh` / edit coordinates / toggle `isRemote` or `active`), paired right-side GHN-clean Vietnam network map differentiating `Kho tổng tỉnh` (navy) & `Bưu cục` (orange) with Hoàng Sa & Trường Sa labels.
- **`/admin/fleet-drivers` (`5D`):** 5-vehicle KPI strip (`Xe máy`, `Xe van`, `Xe tải 2T`, `Xe tải 5–10T`, `Container`), tabs (`Chờ duyệt`, `Đang hoạt động`, `Đã khóa`), master table, right detail inspection card with GPLX & Đăng kiểm previews, Admin note, `"Duyệt hồ sơ"` & `"Khóa tài khoản"` actions writing `audit_logs`.
- **`/admin/pricing` (`5E`):** Full 4-tab pricing configurator (`1. ZONE_WEIGHT • k=4000`, `2. DISTANCE_TIER`, `3. TRUCK_CHARTER - FTL`, `4. Phụ phí & Chiết khấu` editing `M_speed`, `F_cargo`, `F_fuel`, `D_customer`, `F_insurance`, `F_cod`), live `"Kiểm tra không chồng lấn"` conflict detector verifying every active `(pricingModel, zoneType, vehicleType)` range `(minUnit, maxUnit)` has zero overlaps, `+ Thêm quy tắc giá` / inline edit modal saving updates into `audit_logs` (`OLD -> NEW`), plus bottom filterable `audit_logs` table + CSV export.
- **`/admin/cod-settlements` (`5B`):** Left customer pending-COD ledger (Customer tier filter `Tất cả / Chủ Shop / Doanh nghiệp B2B`, `DELIVERED` order count, Gross COD, Fee deducted, Net Payout = Gross - Fee), right confirmation panel showing bank account, breakdown box, `bank_ref` validation (`required`), atomic `FOR UPDATE` double-payout check preventing already-settled orders from re-inclusion, `"Xác nhận chi trả & Chốt phiên (PAID)"` linking `codSettlementId`, generating Excel/CSV statement (`FR-18`), and recording Audit Log + bottom pending drivers & latest audit log cards.

### Non-Goals
- No third-party charting library bloat needed — custom crisp SVG grouped bar chart + responsive HTML/CSS bars match Stitch `5A` cleanly with zero bundle overhead and full React reactivity.

### Anti-Goals
- Never allow adding/saving a pricing rule that overlaps an existing active range in the same `(pricingModel, zoneType, vehicleType)` bucket (`Bảng 3.1`).
- Never settle orders where `status !== 'DELIVERED'` or `codSettlementId !== null` (`UC-05`).
- Never mutate pricing rules, driver status, or COD settlements without writing an immutable entry into `audit_logs` (`Section 7.2`).

## 3. Constraints

- All tables stay compact with zero horizontal overflow inside `1440×900`.
- Updating pricing rules on `/admin/pricing` immediately changes live calculations on `/` (`HomePage`), `/uoc-tinh-cuoc` (`QuoteEstimatorPage`), `/portal/orders/create`, and `/portal/orders/import`.

## 4. Architecture & Component Contracts

- `src/pages/admin/AdminDashboardPage.tsx` (`5A`)
- `src/pages/admin/AdminProvincesHubsPage.tsx` (`5C`)
- `src/pages/admin/AdminFleetDriversPage.tsx` (`5D`)
- `src/pages/admin/AdminPricingPage.tsx` (`5E`)
- `src/pages/admin/AdminCodSettlementsPage.tsx` (`5B`)

## 5. Test Cases

- `adminGovernance.test.ts`:
  - Overlap check detects overlapping `(0..5)` and `(3..10)` in same `(ZONE_WEIGHT, INTER_REGION, TRUCK_2T)` bucket and accepts `(5..20)` adjacent range cleanly.
  - `confirmCodSettlement` accurately sets `netPayout = grossCod - feeDeducted`, stamps `codSettlementId` onto settled orders, writes an Audit Log entry, and rejects duplicate settlement attempts.
  - Approving a `PENDING_APPROVAL` driver transitions status to `ACTIVE` and appends an Audit Log entry.

## 6. What's Left to Builder

- Provide Audit Log CSV download utility & COD statement Excel export via shared `xlsx` utility.
