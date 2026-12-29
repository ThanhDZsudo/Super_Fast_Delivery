# Design Spec 22: Fast Automated E2E Business Workflow Suite, Vitest Optimization & Live Smoke Script

**Date:** 2026-12-29  
**Modules:** `vitest.config.ts`, `package.json`, `src/flows/__tests__/e2eBusinessFlows.test.tsx`, `scripts/quick-smoke.ps1`

---

## 1. Intent & Why

With 21+ business workflows spanning Public tracking, Customer order/Excel/B2B debt portals, Operations hub/manifest/dispatch, Driver routing/e-POD, Admin pricing/RBAC/COD settlements, SLA lifecycle, and AI NLU, manual click-testing every flow after changes takes excessive time. Meanwhile, `vitest.config.ts` previously created fresh `jsdom` + full CSS parser contexts per test file (~43s per run). Optimizing the test runner and consolidating all core cross-portal journeys into one fast automated suite cuts full verification time down to seconds.

## 2. Architecture & Commands

- **Vitest Speed Optimization (`vitest.config.ts`):**
  - Uses `pool: 'vmThreads'` (reusing worker VM contexts while maintaining per-file isolation) and `css: false` (skipping redundant CSS parsing when unit/component tests assert DOM/state rather than computed styles), reducing full 23-file suite duration to ~17s.
- **8-Flow Cross-Portal Automated Suite (`src/flows/__tests__/e2eBusinessFlows.test.tsx`):**
  - `Flow 1`: Customer create COD order (`8%` Shop discount) → guest `phoneLast4`/redaction checks → Ops `IN_ORIGIN_HUB` scan + Manifest seal/arrive → Driver route selection (zero shipping-fee change) + e-POD GPS delivery → Finance Sub-Admin COD settlement with duplicate payout lock & masked bank account.
  - `Flow 2`: Enterprise B2B `MONTHLY_DEBT` creation, credit limit rejection, and online invoice payment reducing debt.
  - `Flow 3`: Driver 3× `reportLegFailure` → Ops call log + `3/3` reschedule lock → `RETURNING` trigger.
  - `Flow 4 & 5`: Mixed valid/invalid Excel sample validation, bulky `MOTORBIKE` rejection, pricing range overlap guard, live quote calculation, and `FR-09` order cancel.
  - `Flow 6 & 7`: Sub-Admin anti-escalation lock + `SHORT`/`LONG` SLA auto-arrival vs `DELIVERY_FAILED` exception hold.
  - `Flow 8`: AI NLU vague anti-hallucination guard, multi-turn `Phan thiết cơ mà` context merge (`prov-bth`), and multiline deposit vs COD separation.
- **Live Server Smoke Verification (`scripts/quick-smoke.ps1`):**
  - Verifies `/api/public/bootstrap` (`63` provinces), `403` unauthenticated `/api/public/tracking/...`, `400` wrong `phoneLast4`, `200` valid SVG CAPTCHA + `4321` unlock with masked PII and redacted `codAmount`/`totalShippingFee`, plus guest AI redaction.
- **1-Command npm Scripts (`package.json`):**
  - `npm run test:flows` (~3s), `npm run test:fast` (~17s), `npm run test:smoke` (live server smoke check).
