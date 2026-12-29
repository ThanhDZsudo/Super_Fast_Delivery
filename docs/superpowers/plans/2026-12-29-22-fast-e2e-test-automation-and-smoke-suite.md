# Implementation Plan 22: Fast Automated E2E Flows, Vitest Tuning & Live Smoke Suite

> **For agentic workers:** Reference plan matching [Design Spec 22](file:///e:/BaiTap/Logistics/docs/superpowers/specs/2026-12-29-22-fast-e2e-test-automation-and-smoke-suite-design.md). Status: **Implemented & Verified**.

**Goal:** Give developers one-command fast automated regression coverage across all 8 multi-role business workflows and live security endpoints without manual UI clicking.

**Tech Stack:** Vitest 5 (`vmThreads`), React Testing Library, TypeScript, PowerShell `Invoke-RestMethod`.

**Spec:** [2026-12-29-22-fast-e2e-test-automation-and-smoke-suite-design.md](file:///e:/BaiTap/Logistics/docs/superpowers/specs/2026-12-29-22-fast-e2e-test-automation-and-smoke-suite-design.md)

---

### Task 1: Tune Vitest Pool & CSS Config
**Files:** `vitest.config.ts`, `package.json`
- [x] Set `pool: 'vmThreads'` and `css: false` in `vitest.config.ts`.
- [x] Expose `test:fast`, `test:flows`, and `test:smoke` scripts in `package.json`.

### Task 2: Automated 8-Flow Business Suite & Live Smoke Script
**Files:** `src/flows/__tests__/e2eBusinessFlows.test.tsx`, `scripts/quick-smoke.ps1`
- [x] Cover all 5 portals, RBAC, B2B debt, 3× failed return, Excel/FR-09, pricing overlaps, SLA tiers, CAPTCHA/masking, and AI NLU in `e2eBusinessFlows.test.tsx`.
- [x] Implement `scripts/quick-smoke.ps1` to validate live bootstrap, CAPTCHA, 4-digit phone gating, and PII redaction.
- [x] Verify `npm run test:flows` (6/6), `npx vitest run` (23 files / 82 tests), `npx tsc -b`, and `npm run test:smoke` cleanly.
