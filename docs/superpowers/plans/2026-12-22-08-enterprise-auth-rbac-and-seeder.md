# Enterprise Auth, Super Admin / Sub-Admin RBAC, Rate Limiting & DataSeeder Plan

> **For agentic workers:** Implemented cleanly via TDD against Spec 08 (`V1`–`V2` Flyway migrations + React Hook Form/Zod UI + Spring Security JWT).

**Goal:** Harden authentication, RBAC boundaries, rate limiting, and validation across Spring Boot backend and React frontend while replacing prototype demo shortcuts with production workflows.

**Architecture:** `UserEntity` stores `is_super_admin`, JSON `permissions`, `assigned_hub_id`, `managed_region`, and `must_change_password`. `RateLimitService` uses Redis TTL counters with synchronized in-memory fallback. All forms use `noValidate` + Zod schemas mirroring Java Bean Validation constraints.

**Tech Stack:** Spring Boot 3.4, Spring Security JWT, Flyway, PostgreSQL/H2, Redis, React Hook Form, Zod.

**Spec:** `docs/superpowers/specs/2026-12-22-08-enterprise-auth-rbac-and-seeder-design.md`

---

### Task 1: Schema Migration (`V1`–`V2`), Super Admin Seeding & Multi-Tier RBAC
**Files:** `backend/src/main/resources/db/migration/V1__init_schema.sql`, `V2__add_rbac_super_admin_columns.sql`, `DataSeeder.java`, `SecurityConfig.java`, `AdminController.java`, `AdminService.java`
- [x] Seed single Super Admin from `.env`, 3 Sub-Admins, 18 Customers, 18 Staff, 18 Drivers, and 90 waybills idempotently.
- [x] Enforce 403 scope guards on `/api/admin/**` and add Customer inspection endpoint (`/api/admin/customers`).

### Task 2: Anti-Spam Rate Limiting, No-Demo Login & `noValidate` Form Validation
**Files:** `RateLimitService.java`, `GlobalExceptionHandler.java`, `src/validation/schemas.ts`, `src/pages/auth/LoginPage.tsx`, `RegisterPage.tsx`, `AdminFleetDriversPage.tsx`
- [x] Implement separate Redis/memory buckets (`single-order-per-min=5`, `bulk-import-per-min=2`, `register-per-min=10`).
- [x] Remove all Demo login buttons and apply `noValidate` + Zod `fieldErrors` sync across all forms.
