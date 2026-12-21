# Admin Governance, Analytics, Fleet Approval, 3-Strategy Pricing Matrix & COD Settlement Plan

> **For agentic workers:** Implement using TDD against Spec 07.

**Goal:** Build `AdminLayout` and all 5 Admin Desktop screens (`/admin/dashboard`, `/admin/provinces-hubs`, `/admin/fleet-drivers`, `/admin/pricing`, `/admin/cod-settlements`) with full CRUD, non-overlapping pricing validation, driver verification, atomic `FOR UPDATE` COD settlement payouts, and immutable Audit Log tracking.

**Architecture:** Reuses `VietnamHubMap` (Admin Hub mode), `validatePricingRuleOverlap`, `xlsx` statement/audit export, and store governance actions writing Audit Logs on every mutation.

**Tech Stack:** React 19, MapLibre GL, `xlsx`, Tailwind CSS v4, Vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-21-07-admin-governance-pricing-cod-design.md`

## Global Constraints
- `pricing_rules` cannot save overlapping `(minUnit, maxUnit)` ranges inside the same `(pricingModel, zoneType, vehicleType)` bucket.
- `cod_settlements` computes `netPayout = grossCod - feeDeducted` strictly over `DELIVERED` orders with `codAmount > 0 && codSettlementId === null`.
- All Admin pricing, driver approval/lock, and COD payout actions MUST append entries to `auditLogs`.

## Review Focus
- 10-column pricing table on `/admin/pricing` and 7-column COD ledger on `/admin/cod-settlements` render cleanly with zero horizontal clipping.
- Approving a `PENDING_APPROVAL` driver immediately enables `/login` for that driver.

---

### Task 1: `AdminLayout` & All 5 Admin Desktop Screens (`5A`–`5E`)
**Files:** `src/layouts/AdminLayout.tsx`, `src/pages/admin/AdminDashboardPage.tsx`, `src/pages/admin/AdminProvincesHubsPage.tsx`, `src/pages/admin/AdminFleetDriversPage.tsx`, `src/pages/admin/AdminPricingPage.tsx`, `src/pages/admin/AdminCodSettlementsPage.tsx`, `src/pages/admin/__tests__/admin.test.tsx`
- [ ] Write failing integration tests verifying pricing rule overlap conflict error, valid pricing edit appending `auditLogs` & recalculating quotes, driver approval changing status `PENDING_APPROVAL -> ACTIVE` + `auditLogs`, and COD settlement `FOR UPDATE` double-payout rejection.
- [ ] Verify RED -> Implement `AdminLayout` + all 5 Admin screens matching Stitch `5A`–`5E` -> Verify GREEN.

### Task 2: Final App Router (`App.tsx`), Full Suite, Build & Live Browser Verification
**Files:** `src/App.tsx`, `src/main.tsx`
- [ ] Wire all 22+ routes cleanly with RBAC `ProtectedRoute`, 404 fallback, and Demo Reset trigger.
- [ ] Run full `npx vitest run`, `npx tsc -b`, `npm run build`, and headless Chrome verification across Public, Customer, Ops, Driver Desktop, and Admin routes checking zero console errors & real GHN Vietnam map rendering.
