# Design Spec 04: Customer Portal — Orders, 500-Row Excel Import, A5/A6 PDF/QR Label, COD & Addresses

**Date:** 2026-12-21  
**Module:** `src/layouts/CustomerLayout.tsx`, `src/pages/portal/`, `src/components/portal/`, `src/utils/excelImport.ts`  
**Stitch Reference:** `2A` (`/portal/orders/create`), `2B` (`/portal/dashboard`), `2C` (`/portal/orders`), `2D` (`/portal/orders/import`), `2E` (`/portal/cod-settlements`), `2F` (`/portal/addresses`)  
**SRS Traceability:** `FR-02`, `FR-05`, `FR-06`, `FR-07`, `FR-08`, `FR-09`, `FR-17`, `FR-18`, `UC-01`, `UC-02`, `Bảng 5.1`

---

## 1. Intent & Why

B2C individuals, TMĐT Shops, and B2B Enterprises spend their daily shipping workflow inside `CustomerLayout`. Every action — creating a single road freight order, printing A5/A6 thermal labels with 1D barcodes & QR codes, bulk-importing up to 500 Excel/CSV rows with per-cell error highlighting, saving standardized Google Places addresses, and settling COD/B2B debt — must work seamlessly end-to-end and mutate the shared store immediately.

## 2. Goals, Non-Goals & Anti-Goals

### Goals
- **`CustomerLayout` (`256px` Navy `#0F4C81` Sidebar + `64px` Top Bar):** Tier badge (`INDIVIDUAL`, `Hạng SHOP • Chiết khấu 8%`, `Hạng DOANH NGHIỆP B2B • Chiết khấu 15%`), links to `/portal/dashboard`, `/portal/orders/create`, `/portal/orders/import`, `/portal/orders`, `/portal/cod-settlements`, `/portal/addresses`, user card + logout.
- **`/portal/dashboard` (`2B`):** 4 KPI stat cards (monthly orders, delivery rate %, pending COD balance, active/failed count), quick Excel/CSV summary preview card, COD Net Payout wallet preview card, status-tabbed recent orders table.
- **`/portal/orders/create` (`2A`):** 3-card form (Sender saved address/province + Receiver details with simulated Vietnamese address autocomplete suggestions & green verified GPS badge; Dimensions `D×R×C`, actual weight, live `W_quy_doi = D×R×C/4000`, cargo type, declared value forcing insurance `> 3.000.000 ₫`, COD `<= 100.000.000 ₫`; Delivery model `DOOR_TO_DOOR` / `DROP_OFF_TO_DOOR` / `HUB_TO_HUB`, 4 speed cards, Fee payer including `MONTHLY_DEBT` blocked if non-Enterprise or credit limit exceeded per `UC-01 E2`) + Sticky right breakdown card (`Tạo vận đơn` generates unique `waybillCode`, decomposes 3 legs, opens A5/A6 label preview).
- **`/portal/orders` & `/portal/orders/:id` (`2C`):** Full filter strip across all 13 lifecycle states, master table, sticky right detail panel showing 3 legs, e-POD proof photo + GPS strip when `DELIVERED`, **`Sửa địa chỉ` & `Hủy đơn` controls strictly enabled only in `CREATED` / `PICKUP_REQUESTED` (`FR-09`)**, plus **Thermal A5/A6 Shipping Label Card** with clean vector Code-128 style 1D Barcode SVG, deterministic scannable-style QR SVG, destination routing code (`ĐN - HUB01`), COD highlight & cargo warnings (`HÀNG DỄ VỠ`, `HÀNG LẠNH`), plus real print trigger (`In nhãn PDF khổ A5/A6`).
- **`/portal/orders/import` (`2D`):** Full-featured `.xlsx` / `.csv` parser using `xlsx` library:
  - Button `"Tải file mẫu chuẩn (.xlsx)"` generating and downloading a real valid sample `.xlsx` template with sample rows.
  - Accepts file drop/upload up to `500` rows (rejects `> 500` rows or missing required headers per `UC-02 E1`), maps province names accent-insensitively to `Province` IDs, validates phone (`10 digits`), weight/dimensions (`Chặn Xe máy: Hàng cồng kềnh`), and COD (`<= 100.000.000 ₫`).
  - Interactive filter tabs (`Tất cả`, `Dòng hợp lệ`, `Dòng lỗi cần sửa`), cell-level red error borders matching Stitch `2D`, `"Xuất dòng lỗi ra Excel (.xlsx)"`, and `"Xác nhận tạo X đơn hợp lệ"` inserting all valid orders into shared store + opening batch label print view.
- **`/portal/cod-settlements` (`2E`):** Financial KPI strip (pending COD, paid COD month-to-date, B2B `MONTHLY_DEBT` progress bar), interactive VNPay Sandbox / Ví MoMo payment modal paying pending B2B invoices (`INV-...`), expandable settlement history rows showing per-order deduction breakdown + Excel/CSV statement download.
- **`/portal/addresses` (`2F`):** Saved address directory (`Địa chỉ lấy mặc định` toggle, edit/delete), Google Places-style Vietnamese address suggestion dropdown updating `(lat, lng)` coordinates, paired with an interactive Vietnam neighborhood pin selector map on the right.

### Non-Goals
- Real external HTTP calls to Google Places API or real payment bank redirects (simulated cleanly with authentic VNPay Sandbox / MoMo modal receipt & HMAC confirmation feedback).

### Anti-Goals
- Never allow a customer to cancel or edit receiver address after an order reaches `PICKED_UP` or `IN_ORIGIN_HUB` (`FR-09`).
- Never allow `> 500` rows in Excel import or allow `MOTORBIKE` rows on bulky cargo to pass validation silently.

## 3. Constraints

- Table columns on `/portal/orders/import` and `/portal/cod-settlements` must use compact padding so zero horizontal text clipping occurs at `1440px` width (explicitly fixing the Stitch prototype polish notes).
- All Excel exports/imports work offline in-browser via `xlsx`.

## 4. Architecture & Component Contracts

- `src/utils/excelImport.ts`:
  - `generateSampleTemplateWorkbook(): void`
  - `parseAndValidateOrderFile(file: File, provinces: Province[], rules: PricingRule[], surcharges: SurchargeConfig[], customerTier: CustomerTier): Promise<ImportParseResult>` (tested against valid rows, bad phone, unknown province, bulky motorbike, COD > 100M, >500 rows limit!)
  - `exportErrorRowsWorkbook(rows: ImportRowResult[]): void`
- `src/components/portal/WaybillLabelCard.tsx`: Reusable thermal A5/A6 shipping label SVG Barcode 1D + SVG QR + Routing box + Print action.
- `src/components/portal/AddressPinMap.tsx`: Interactive MapLibre local coordinate picker map for `/portal/addresses` and `/portal/orders/create`.

## 5. Test Cases

- `excelImport.test.ts`: Validates all 5 error classes from Stitch `2D` (`091234` phone error, unknown province error, `120x90x80 / 85kg` motorbike block, `150_000_000` COD limit error, `>500` rows file rejection) and computes exact estimated freight per valid row.
- `customerActions.test.ts`: Tests `FR-09` edit/cancel lock (succeeds when `CREATED`, blocked when `IN_ORIGIN_HUB`), B2B `MONTHLY_DEBT` block when debt + new fee > `creditLimit`.

## 6. What's Left to Builder

- Build shared barcode/QR SVG generator utility (`src/utils/barcodeSvg.ts`) deterministically seeded from `waybillCode` so every order gets a crisp unique barcode/QR.
