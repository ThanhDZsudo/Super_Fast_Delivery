# GHN Light & Heavy Parcel Pricing Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Align `ZONE_WEIGHT` pricing across Frontend, Backend, DataSeeder, UI, and AI with GHN's Light (`< 20 kg`, from `15.500 ₫`, `/5000`) and Heavy (`>= 20 kg`, `4.000 ₫/kg` first 20 kg + `3.500 ₫/kg` from kg 21) parcel tariff plus `> 1.000.000 ₫` declared-value insurance threshold while preserving Lưu Lê truck rates and `MOTORBIKE <= 20 km`.

**Architecture:** Share one unified bracket selection (`findMatchingRule` / `OrderService.findMatchingPricingRule`) and weight calculation (`includedWeight = minUnit > 0 ? minUnit : maxUnit`) across TS (`src/domain/pricing.ts`) and Java (`OrderService.java` + `LogisticsAiToolService.java`). Seed non-overlapping `[0, 20]` Light and `[20, max]` Heavy rules cleanly in `src/data/seed.ts` and `DataSeeder.java` without altering Flyway migrations `V1`–`V8`.

**Tech Stack:** TypeScript, React 19, Zod, Vitest, Spring Boot 3.4, H2/PostgreSQL, JUnit 5 MockMvc.

**Spec:** [2026-12-30-25-ghn-light-heavy-parcel-pricing-design.md](../../docs/superpowers/specs/2026-12-30-25-ghn-light-heavy-parcel-pricing-design.md)

## Global Constraints
- Do NOT edit Flyway migrations `V1`–`V8` or reset `backend/.h2data/superfast_dev`.
- Keep `PR-*` ranges non-overlapping per `(pricingModel, zoneType, vehicleType)` bucket (`[0, 20]` and `[20, max]`).
- Keep `TRUCK_CHARTER` and `DISTANCE_TIER` Lưu Lê rates (`/4000`) and `MOTORBIKE <= 20 km` 3-speed restrictions intact.
- Maintain exact parity between Frontend `calculatePricingQuote()` and Backend `OrderService.computeTotalShippingFee()`.

## Review Focus
- Parcel exactly `20.0 kg` selects Heavy bracket `[20, max]` (`80.000 ₫`), while `19.99 kg` selects Light bracket `[0, 20]`.
- Parcel with `actualWeightKg < 20` (e.g. `5 kg`) whose dimensions yield `volumetricWeightKg >= 20` under `/ 5000` (e.g. `60×50×40 = 24 kg`) crosses into the Heavy bracket cleanly on both FE & BE.
- Vehicle with no explicit Heavy rule in an exact `(zone, vehicle)` slot still resolves a Heavy fallback rule rather than a `< 20 kg` rule when weight `>= 20 kg`.
- Editing a `ZONE_WEIGHT` rule in `AdminPricingPage` preserves `volumetricDivisor = 5000` instead of resetting it to `4000`.
- `declaredValue = 2_000_000` (`NORMAL` cargo) triggers GHN insurance (`> 1.000.000 ₫`), while `declaredValue = 1_000_000` stays `0 ₫`.

---

### Task 1: Domain & Backend Pricing Engine + Seed Parity (TDD)

**Files:**
- Modify: `src/types/domain.ts`, `src/domain/pricing.ts`, `src/data/seed.ts`
- Modify: `backend/src/main/java/com/superfast/delivery/service/OrderService.java`, `backend/src/main/java/com/superfast/delivery/config/DataSeeder.java`
- Modify: `src/domain/__tests__/pricing.test.ts`, `src/flows/__tests__/userScenarios25.test.tsx`, `backend/src/test/java/com/superfast/delivery/UserJourneyAcceptanceTests.java`

- [ ] **Step 1: Write failing GHN tariff tests** in `src/domain/__tests__/pricing.test.ts`, `src/flows/__tests__/userScenarios25.test.tsx`, and `UserJourneyAcceptanceTests.java` covering: `/5000` volumetric, `< 20 kg` Light (`15.500 ₫` intra-city), `20 kg` & `25 kg` Heavy (`80.000 ₫` & `97.500 ₫`), dimensional weight crossing 20 kg, `<= 1M` free vs `2M` insured, and updated `TC-11`/`TC-30` parity assertions.
- [ ] **Step 2: Run targeted Vitest** (`npx vitest run src/domain/__tests__/pricing.test.ts`) to observe RED failure before implementation edits.
- [ ] **Step 3: Implement GHN pricing in `src/types/domain.ts`, `src/domain/pricing.ts`, `src/data/seed.ts`, `OrderService.java`, and `DataSeeder.java`:**
  - Export `GHN_SOURCE_URL`, `GHN_PARCEL_TARIFF` constants in `pricing.ts`; add optional `volumetricDivisor`, `parcelTier`, `parcelTierLabel` to `QuoteBreakdown`.
  - Update `isVehicleAllowed` volumetric calculation to accept `volumetricDivisor` (default `5000` for `ZONE_WEIGHT`, `4000` for `DISTANCE_TIER`/`TRUCK_CHARTER`).
  - Update `findMatchingRule` & `OrderService.findMatchingPricingRule` to match `chargeableWeightKg` brackets (`[minUnit, maxUnit)`) and `ZONE_WEIGHT` base-weight calculation (`includedWeight = minUnit > 0 ? minUnit : maxUnit`).
  - Update insurance threshold from `> 3_000_000` to `> 1_000_000` in both FE & BE.
  - Seed GHN Light (`0–20 kg`, `/5000`) + Heavy (`20–max kg`, `80.000 ₫` + `3.500 ₫/kg`, `/5000`) rules + idempotent upgrade logic in `DataSeeder.java`.
- [ ] **Step 4: Run FE tests + Backend `tc11`, `tc29`, `tc30` tests** and verify GREEN parity.

### Task 2: UI Reference Tables, Admin Divisor Editing, & AI Grounding

**Files:**
- Modify: `src/pages/public/QuoteEstimatorPage.tsx`, `src/pages/portal/CreateOrderPage.tsx`, `src/pages/admin/AdminPricingPage.tsx`
- Modify: `backend/src/main/java/com/superfast/delivery/service/LogisticsAiToolService.java`, `backend/src/main/java/com/superfast/delivery/service/AiChatbotService.java`

- [ ] **Step 1:** Update `QuoteEstimatorPage.tsx` and `CreateOrderPage.tsx` to display dynamic `volumetricDivisor` (`5000` / `4000`), `parcelTierLabel` badge (`Gói Hàng nhẹ (< 20 kg)` / `Gói Hàng nặng (≥ 20 kg)`), `> 1.000.000 ₫` insurance copy, and a GHN Hàng nhẹ/Hàng nặng reference section alongside Lưu Lê on `/uoc-tinh-cuoc` and `/admin/pricing`.
- [ ] **Step 2:** Add `volumetricDivisor` input in `AdminPricingPage.tsx` rule modal initialized from the edited rule (default `5000` for `ZONE_WEIGHT`, `4000` for trucks) so edits preserve divisor `/5000`.
- [ ] **Step 3:** Update `LogisticsAiToolService.java` and `AiChatbotService.java` prompts/tool summaries to use GHN `/5000`, `15.500 ₫` light / `4.000–3.500 ₫/kg` heavy, and `1.000.000 ₫` free insurance copy, and adjust `tc39` if needed.

### Task 3: Full Verification, JAR Rebuild & Live Check

- [ ] **Step 1:** Run full `npm test` and `npm run build`.
- [ ] **Step 2:** Run full Backend `.\mvnw.cmd test` (`SuperFastIntegrationTests` + `UserJourneyAcceptanceTests`).
- [ ] **Step 3:** Rebuild JAR (`.\mvnw.cmd package -DskipTests`), restart live Backend daemon on `8080`, run live multi-role API verification + Chrome check on `/uoc-tinh-cuoc` & `/admin/pricing`.
