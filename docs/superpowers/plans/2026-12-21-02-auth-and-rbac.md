# Auth, Multi-Role Onboarding & RBAC Guards Plan

> **For agentic workers:** Implement using TDD against Spec 02.

**Goal:** Deliver Desktop `/login` (`P0-A`), `/register` (`P0-B`), and `ProtectedRoute` enforcing 4-role RBAC + `PENDING_APPROVAL` driver verification gates.

**Architecture:** Auth UI consumes `login`, `loginDemoRole`, `registerCustomer`, and `registerDriver` actions from `OmniLogiXContext` and stores active user session safely. `ProtectedRoute` wraps `/portal/*`, `/ops/*`, `/driver/*`, and `/admin/*`.

**Tech Stack:** React 19, React Router 7, Tailwind CSS v4, Lucide Icons, Vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-21-02-auth-and-rbac-design.md`

## Global Constraints
- Phone validation `^0\d{9}$`, email uniqueness, unique truck plate number on driver registration.
- Newly registered drivers MUST enter `PENDING_APPROVAL` and cannot enter `/driver/tasks` until Admin sets `ACTIVE`.

## Review Focus
- Locked or `PENDING_APPROVAL` driver login displays helpful status banner without silently signing in.
- Unauthenticated deep-link navigation preserves redirect target cleanly.

---

### Task 1: `ProtectedRoute` Guard & Auth Workflows
**Files:** `src/components/auth/ProtectedRoute.tsx`, `src/pages/auth/LoginPage.tsx`, `src/pages/auth/RegisterPage.tsx`, `src/pages/auth/__tests__/auth.test.tsx`
- [ ] Write failing component tests covering role login/redirect, Customer B2B registration, Driver `PENDING_APPROVAL` registration blocking login until approved, and `ProtectedRoute` 403 blocking `CUSTOMER` on `/admin/pricing`.
- [ ] Verify RED -> Implement `ProtectedRoute.tsx`, `LoginPage.tsx`, `RegisterPage.tsx` matching Stitch `P0-A` and `P0-B` -> Verify GREEN & Commit.
