# Foundation, 15-Entity Domain Model, State Machine & Pricing Engine Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Build OmniLogiX's Vite + Tailwind v4 foundation, strict 15-table TypeScript domain types, full 63 Vietnam provinces + 70+ hubs dataset, 13-state machine, 3-strategy pricing engine, shared formatters, and reactive `localStorage`-backed `OmniLogiXContext` store.

**Architecture:** Pure domain calculations (`src/domain/pricing.ts`, `src/domain/stateMachine.ts`, `src/domain/dispatch.ts`, `src/utils/format.ts`) sit cleanly decoupled from UI and are TDD-verified first. `OmniLogiXContext` holds immutable state updates enforcing SRS concurrency (`FOR UPDATE`), `FR-09` lockouts, `AuditLog` tracking, and cross-portal propagation.

**Tech Stack:** React 19, TypeScript 5.8, Vite 6, Tailwind CSS v4 (`@tailwindcss/vite`), Vitest, Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-21-01-foundation-domain-store-design.md`

## Global Constraints
- 100% Vietnam domestic road freight ONLY (`MOTORBIKE`, `VAN`, `TRUCK_2T`, `TRUCK_5T`, `TRUCK_CONTAINER`).
- Brand colors: `#0F4C81` (Primary Navy), `#0B3A63` (Ops/Admin Dark Navy), `#F97316` (Accent Orange), `#C2410C` (accessible orange text link), `#FFF7F3` (active row/card tint), `#F8FAFC` (Canvas), `Inter` + `JetBrains Mono`.
- Formula: `W_charge = max(W_thuc, (D*R*C)/4000)`; `P_final = ((P_base * M_speed) + F_cargo + F_fuel) * (1 - D_customer) + F_insurance + F_cod`.
- Speed multipliers: `EXPRESS = 1.8`, `FAST = 1.3`, `STANDARD = 1.0`, `ECONOMY = 0.8`.
- Mandatory insurance if `declaredValue > 3_000_000`; `HIGH_VALUE` requires `declaredValue > 0`; `codAmount <= 100_000_000`.
- Auto-block `MOTORBIKE` for `BULKY`, weight > `50 kg`, or dimension sum > `180 cm` / max edge > `80 cm`.
- Edit/cancel allowed strictly for `CREATED` or `PICKUP_REQUESTED`.

## Review Focus
- `0 × 0 × 0` or negative weight/dimension inputs do not produce `NaN` or `Infinity`.
- Interval overlap detection accurately checks inclusive boundaries `(minUnit, maxUnit)` only within matching `(pricingModel, zoneType, vehicleType)`.
- Corrupted `localStorage` JSON falls back gracefully to clean initial seed data instead of crashing the app.
- Concurrent/duplicate driver leg assignment or duplicate COD settlement always returns explicit error messages without partial mutation.
- Vietnamese accent stripping (`removeAccents`) preserves `Đ`/`đ` -> `d`.

---

### Task 1: Vite, TypeScript, Vitest & Tailwind v4 Tooling + `domain.ts` & `format.ts`
**Files:** `tsconfig.json`, `vite.config.ts`, `vitest.config.ts`, `index.html`, `src/index.css`, `src/types/domain.ts`, `src/utils/format.ts`, `src/test/setup.ts`, `src/utils/__tests__/format.test.ts`
- [ ] Write failing unit tests for `removeAccents`, `formatVnd`, `maskPhone`, `maskAddress` (`0987654321` -> `098***4321`, `"Đà Nẵng"` -> `"da nang"`).
- [ ] Verify RED (`npx vitest run`).
- [ ] Add Vite/TS/Vitest configs, Google Fonts `Inter` + `JetBrains Mono` in `index.html`, Tailwind v4 theme variables in `src/index.css`, complete 15-table types in `src/types/domain.ts`, and `src/utils/format.ts`.
- [ ] Verify GREEN (`npx vitest run`).

### Task 2: 63 Provinces, 70+ Vietnam Hubs & Seeded Store Dataset
**Files:** `src/data/provinces63.ts`, `src/data/hubs.ts`, `src/data/seed.ts`, `src/data/__tests__/seed.test.ts`
- [ ] Write failing unit tests checking `PROVINCES_63.length === 63`, North/Central/South coverage, at least 1 `PROVINCIAL_HUB` per province, and valid coordinates inside Vietnam (`lat 8..24`, `lng 102..110`).
- [ ] Verify RED -> Implement `provinces63.ts`, `hubs.ts`, `seed.ts` -> Verify GREEN.

### Task 3: 3-Strategy Road Pricing Engine & Overlap Validator (`FR-04`, `FR-20`)
**Files:** `src/domain/pricing.ts`, `src/domain/__tests__/pricing.test.ts`
- [ ] Write failing tests covering `resolveZoneType`, `computeStandardDistanceKm`, `isVehicleAllowed` (`MOTORBIKE` blocked on `BULKY` / `>50kg`), all 3 `PricingModel` calculations (`ZONE_WEIGHT`, `DISTANCE_TIER`, `TRUCK_CHARTER`), `P_final` breakdown, and `validatePricingRuleOverlap`.
- [ ] Verify RED -> Implement `src/domain/pricing.ts` -> Verify GREEN.

### Task 4: 13-State Machine & Leg Decomposition (`FR-07`, `FR-09`, `FR-13`)
**Files:** `src/domain/stateMachine.ts`, `src/domain/__tests__/stateMachine.test.ts`
- [ ] Write failing tests for allowed transitions, `canEditOrCancelOrder`, failed attempt cap `>= 3` forcing `RETURNING`, and `decomposeRoadLegs` (`3` legs for inter-province vs `1–2` for intra-province).
- [ ] Verify RED -> Implement `src/domain/stateMachine.ts` -> Verify GREEN.

### Task 5: Reactive Store Context (`OmniLogiXContext`) & Core UI Primitives
**Files:** `src/store/OmniLogiXContext.tsx`, `src/store/__tests__/store.test.tsx`, `src/components/ui/BrandLogo.tsx`, `src/components/ui/StatusBadge.tsx`, `src/components/ui/KpiCard.tsx`, `src/components/ui/Modal.tsx`, `src/utils/barcodeSvg.ts`
- [ ] Write failing integration tests on `OmniLogiXStoreProvider`: creating an order -> scanning inbound -> sealing manifest -> assigning driver (`409` duplicate check) -> selecting route (shipping fee unchanged!) -> e-POD `DELIVERED` -> COD settlement (`FOR UPDATE` no double-payout).
- [ ] Verify RED -> Implement `OmniLogiXContext.tsx` & shared UI components -> Verify GREEN & Commit.
