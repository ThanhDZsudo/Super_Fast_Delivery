# Customer Portal — Orders, 500-Row Excel Import, A5/A6 PDF/QR Label, COD & Addresses Plan

> **For agentic workers:** Implement using TDD against Spec 04.

**Goal:** Build `CustomerLayout` and all 6 Customer Desktop screens (`/portal/dashboard`, `/portal/orders/create`, `/portal/orders`, `/portal/orders/:id`, `/portal/orders/import`, `/portal/cod-settlements`, `/portal/addresses`) plus A5/A6 printable Barcode/QR labels and real `.xlsx`/`.csv` import/export.

**Architecture:** `xlsx` parses and exports Excel templates/error sheets cleanly in `src/utils/excelImport.ts`; `WaybillLabelCard` renders deterministic Code-128 style Barcode 1D + QR SVGs; all order/address/invoice mutations sync with `OmniLogiXContext`.

**Tech Stack:** React 19, `xlsx`, Tailwind CSS v4, Lucide Icons, Vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-21-04-customer-portal-orders-excel-cod-design.md`

## Global Constraints
- Excel/CSV import rejects files exceeding `500` rows or missing required headers (`UC-02 E1`).
- Edit receiver address/phone and cancel order allowed strictly when `status` is `CREATED` or `PICKUP_REQUESTED` (`FR-09`).
- B2B `MONTHLY_DEBT` blocked if `customerProfile.tier !== 'ENTERPRISE'` or `currentDebt + fee > creditLimit` (`UC-01 E2`).

## Review Focus
- Excel column mapping handles both diacritic Vietnamese headers and ASCII aliases gracefully.
- 10-column validation table fits cleanly without horizontal clipping at `1440×900`.
- Printing A5/A6 thermal label uses dedicated `@media print` styling isolating the shipping label cleanly.

---

### Task 1: Excel/CSV Parser, Validator & Template Exporter (`UC-02`)
**Files:** `src/utils/excelImport.ts`, `src/utils/__tests__/excelImport.test.ts`
- [ ] Write failing unit tests covering valid row parsing + pricing, invalid phone, unknown province, blocked bulky motorbike, COD > 100M, >500-row cap rejection, and error rows Excel export.
- [ ] Verify RED -> Implement `src/utils/excelImport.ts` -> Verify GREEN.

### Task 2: `CustomerLayout`, Thermal A5/A6 Label & Address Pin Map
**Files:** `src/layouts/CustomerLayout.tsx`, `src/components/portal/WaybillLabelCard.tsx`, `src/components/portal/AddressPinMap.tsx`
- [ ] Implement reusable `CustomerLayout` (`256px` Navy sidebar), thermal `WaybillLabelCard` (`ĐN - HUB01`, SVG barcode + QR, COD + warning badges, `@media print` support), and interactive `AddressPinMap`.

### Task 3: Customer Portal Desktop Screens (`2A`, `2B`, `2C`, `2D`, `2E`, `2F`)
**Files:** `src/pages/portal/CustomerDashboardPage.tsx`, `src/pages/portal/CreateOrderPage.tsx`, `src/pages/portal/OrdersManagePage.tsx`, `src/pages/portal/BulkImportPage.tsx`, `src/pages/portal/CustomerCodPage.tsx`, `src/pages/portal/AddressesPage.tsx`, `src/pages/portal/__tests__/portal.test.tsx`
- [ ] Write failing component tests verifying order creation + volumetric conversion, `FR-09` edit/cancel disablement when `IN_ORIGIN_HUB`, B2B `MONTHLY_DEBT` credit-limit guard, and VNPay/MoMo invoice settlement modal.
- [ ] Verify RED -> Implement all 6 Customer pages matching Stitch `2A`–`2F` -> Verify GREEN & Commit.
