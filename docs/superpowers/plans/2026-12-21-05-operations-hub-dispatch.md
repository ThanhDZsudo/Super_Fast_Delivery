# Operations & Dispatch Workspace Plan

> **For agentic workers:** Implement using TDD against Spec 05.

**Goal:** Build `OperationsLayout` and all 4 Operations Desktop screens (`/ops/hub-scan`, `/ops/manifests`, `/ops/dispatch`, `/ops/failed-orders`) with keyboard `F2` USB barcode scanning, kg/m³ Manifest sealing, cluster-map `FOR UPDATE` dispatch, and `<= 3` reschedule / `RETURNING` handling.

**Architecture:** Pure driver eligibility & payload validator (`src/domain/dispatch.ts`) verified via TDD, integrated with `OmniLogiXContext` mutations and interactive cluster map (`DispatchClusterMap`).

**Tech Stack:** React 19, MapLibre GL / Cluster overlay, Tailwind CSS v4, Vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-21-05-operations-hub-dispatch-design.md`

## Global Constraints
- `F2` shortcut focuses barcode input on `/ops/hub-scan`.
- `FOR UPDATE` guard rejects duplicate assignment of non-`PENDING` legs with explicit `409 Conflict` message.
- Overloaded vehicles (`projectedWeightKg > maxWeightKg` or `projectedVolumeCbm > maxVolumeCbm`) block dispatch selection.
- Orders with `failedAttempts >= 3` cannot reschedule — must trigger `RETURNING`.

## Review Focus
- Hub switcher in sidebar immediately scopes `/ops/hub-scan` and `/ops/dispatch` views cleanly.
- Rescheduling failed order keeps existing call log notes intact and increments future attempt state properly.

---

### Task 1: Dispatch Eligibility Logic (`dispatch.ts`)
**Files:** `src/domain/dispatch.ts`, `src/domain/__tests__/dispatch.test.ts`
- [ ] Write failing unit tests for weight/volume overload blocking (`68.5 kg` on `50 kg` motorbike), unavailable driver check, and sorting best-fit drivers first.
- [ ] Verify RED -> Implement `src/domain/dispatch.ts` -> Verify GREEN.

### Task 2: `OperationsLayout`, `DispatchClusterMap` & 4 Ops Pages (`3A`, `3B`, `3C`, `3D`)
**Files:** `src/layouts/OperationsLayout.tsx`, `src/components/maps/DispatchClusterMap.tsx`, `src/pages/ops/HubScanPage.tsx`, `src/pages/ops/ManifestsPage.tsx`, `src/pages/ops/DispatchPage.tsx`, `src/pages/ops/FailedOrdersPage.tsx`, `src/pages/ops/__tests__/ops.test.tsx`
- [ ] Write failing integration tests covering `F2` focus & barcode inbound scan toast, Manifest sealing `kg`/`m³` update, overloaded Motorbike assign button disabled, `409` duplicate lock guard, and `3/3` failed order blocking reschedule while allowing `RETURNING`.
- [ ] Verify RED -> Implement `OperationsLayout` + 4 Ops pages matching Stitch `3A`–`3D` -> Verify GREEN & Commit.
