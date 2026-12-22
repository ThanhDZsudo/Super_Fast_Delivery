# Design Spec 08: Multi-Tier Super Admin / Sub-Admin RBAC, PostgreSQL Persistence, Redis Rate Limiting, Strict Zod/Jakarta Validation & DataSeeder

**Date:** 2026-12-22  
**Modules:** `backend/` (`AuthController`, `AuthService`, `AdminController`, `RateLimitService`, `DataSeeder`, `GlobalExceptionHandler`), `src/pages/auth/`, `src/validation/schemas.ts`, `src/pages/admin/AdminFleetDriversPage.tsx`  
**SRS Traceability:** `FR-01`, `FR-02`, `FR-03`, `UC-01`, `Section 7.2 Security & RBAC`

---

## 1. Intent & Why

Move authentication, governance, and input validation from prototype/demo convenience to enterprise-grade security: zero hardcoded quick-demo login buttons on `/login`, a single Super Admin bootstrapped from `.env` (`BCrypt`), fine-grained Sub-Admin permission scopes (`MANAGE_DRIVERS`, `MANAGE_STAFF`, `MANAGE_HUBS`, `MANAGE_PRICING`, `MANAGE_COD`, `VIEW_REPORTS`), approval-gated onboarding (`PENDING_APPROVAL` for Drivers and Warehouse Staff), sliding-window anti-spam rate limiting, and synchronized non-native HTML5 (`noValidate` + Zod + Jakarta Bean Validation) field errors.

## 2. Goals, Non-Goals & Anti-Goals

### Goals
- Remove all Quick Demo Login buttons and client-side demo passwords from `/login` and UI chrome; add polite registration/approval policy banner.
- Support 1 Super Admin (`is_super_admin = true` initialized from `.env` `SUPER_ADMIN_EMAIL` / `SUPER_ADMIN_PASSWORD`) + delegated Sub-Admins (`permissions`, `assigned_hub_id`, `managed_region`) verified at service & `@PreAuthorize` layers.
- Enforce `PENDING_APPROVAL` on self-registered `DRIVER` and `OPERATIONS_STAFF` accounts, allow direct internal account creation (`must_change_password = true`), and expose 3 tabs on `/admin/fleet-drivers` plus full `CUSTOMER` inspection/lock for authorized Admins.
- Seed idempotent test datasets (1 Super Admin, 3 Sub-Admins, 18 Customers × 5 orders = 90 orders, 18 Operations Staff, 18 Drivers across 5 vehicle classes) documented internally in `docs/SEED_ACCOUNTS.md` (gitignored).
- Add `<form noValidate>` + React Hook Form + Zod (`onTouched` / `onChange`, auto-focus first error) and matching `@Valid` + `@RestControllerAdvice` `fieldErrors` JSON responses (`HTTP 400`).

### Non-Goals
- No plaintext password storage in SQL migrations, source code, or `.env.example`.
- Public `/api/auth/register` never accepts `ADMIN` role.

### Anti-Goals
- Never rely on browser native HTML5 validation bubbles.
- Never allow Sub-Admins to edit, lock, elevate, or create another Admin or touch outside their assigned permission/hub/region scope.

## 3. Verification & Contracts

- `SuperFastIntegrationTests`: verifies Super Admin creation, Sub-Admin 403 boundary checks, Customer inspection, single-order (`5/min`) vs bulk import (`2/min`) rate-limit isolation, and `400 fieldErrors` contract.
- `auth.test.tsx` & `admin.test.tsx`: verify zero Quick Demo buttons, `noValidate` attribute, `PENDING_APPROVAL` blocking, and Customer/Sub-Admin RBAC isolation.
