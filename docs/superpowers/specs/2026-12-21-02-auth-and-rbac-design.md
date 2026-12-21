# Design Spec 02: Multi-Role Authentication, Onboarding & RBAC Guards

**Date:** 2026-12-21  
**Module:** `src/pages/auth/`, `src/components/auth/`  
**Stitch Reference:** `P0-A` (`Đăng nhập hệ thống`), `P0-B` (`Đăng ký tài khoản`)  
**SRS Traceability:** `FR-01`, `Bảng 2.1 (RBAC Matrix)`, `Bảng 8.1 (/login, /register)`

---

## 1. Intent & Why

OmniLogiX serves 4 active authenticated user roles (`CUSTOMER`, `OPERATIONS_STAFF`, `DRIVER`, `ADMIN`) plus unauthenticated guests (`Guest`). Users and graders testing the application need both standard email/phone login + multi-role registration (`/login`, `/register`) AND instant 1-click role switching during UAT/demo sessions while still enforcing strict RBAC protections across routes and driver verification approval gates.

## 2. Goals, Non-Goals & Anti-Goals

### Goals
- Implement `/login` matching Stitch `P0-A` Desktop `1440×900`: 52/48 split screen with Deep Navy left showcase (`63 Tỉnh/TP`, `5 loại xe`, `99,5% SLA`, glowing Vietnam road corridor `Hà Nội – Đà Nẵng – TP. Hồ Chí Minh – Cần Thơ`), right white login card (`Email hoặc Số điện thoại`, `Mật khẩu` with visibility toggle, `Ghi nhớ đăng nhập`), **Quick Demo Role Switcher (4 roles)**, and link to `/register`.
- Implement `/register` matching Stitch `P0-B` Desktop `1440×900`: left Navy onboarding benefits card + 3 customer tier overview; right white tabbed card supporting BOTH **`Đăng ký Khách hàng (B2C / Shop / B2B)`** (selecting `INDIVIDUAL`, `SHOP`, or `ENTERPRISE` with Company Name + Tax ID fields) AND **`Đăng ký Tài xế Đường bộ`** (selecting 5 road vehicles, unique plate, GPLX number, hub province, payload kg/m³, GPLX + vehicle document upload previews -> saves user with `PENDING_APPROVAL`).
- Implement `ProtectedRoute` enforcing role authorization (`CUSTOMER`, `OPERATIONS_STAFF`, `DRIVER`, `ADMIN`) with clean redirect/access-denied UX and showing a clear `"Tài khoản đang chờ Admin duyệt"` state if a newly registered `PENDING_APPROVAL` driver attempts to log in before Admin approves them on `/admin/fleet-drivers`.

### Non-Goals
- No real external OAuth/SMS OTP gateway; demo uploads store mock preview file names/object URLs cleanly in memory.

### Anti-Goals
- Do not let `PENDING_APPROVAL` or `LOCKED` driver accounts bypass Admin verification and access `/driver/tasks`.
- Do not let `CUSTOMER` access `/ops/*` or `/admin/*` routes.

## 3. Constraints

- Passwords/login accept any seeded demo credential cleanly; phone format validates `^0\d{9}$` on registration.
- Plate numbers and emails validate uniqueness against existing store records on registration.
- Driver registration forces initial status `PENDING_APPROVAL` and appears immediately in `/admin/fleet-drivers` pending queue (`Chờ duyệt`).

## 4. Approaches Considered & Selected

1. **Separate Login Pages per Role (Rejected):** Violates `Bảng 8.1` single `/login` & `/register` architecture and adds friction.
2. **Unified Auth Split Screens + Role Guard HOC (Selected):** Exact match to Stitch `P0-A` and `P0-B`, unified session context, 1-click demo switcher for immediate testing, plus end-to-end integration with `/admin/fleet-drivers` approval flow.

## 5. Architecture & Component Contracts

- `src/pages/auth/LoginPage.tsx`: Email/phone + password login handler, password reveal toggle, 4 role demo buttons logging directly into corresponding workspace (`/portal/dashboard`, `/ops/hub-scan`, `/driver/tasks`, `/admin/dashboard`).
- `src/pages/auth/RegisterPage.tsx`: Interactive dual-tab switcher (`Customer` vs `Driver`), Customer 3-tier cards (`INDIVIDUAL 0%`, `SHOP 5–10%`, `ENTERPRISE 10–20% + B2B`), Driver 5-vehicle selector cards + capacity auto-defaults + license/registration dropzones. Submitting Customer logs in immediately; submitting Driver queues `PENDING_APPROVAL` driver profile + audit log and displays confirmation toast linking to Admin demo login if desired.
- `src/components/auth/ProtectedRoute.tsx`: Checks `currentUser` and `allowedRoles`; redirects unauthenticated users to `/login?redirect=...`, displays locked/pending notice if `DRIVER` is not `ACTIVE`, and renders a clean Vietnamese 403 panel for cross-role mismatches.

## 6. Test Cases

- Submitting `/register` as Customer (`SHOP`) creates user + profile and redirects to `/portal/dashboard`.
- Submitting `/register` as Driver creates driver profile with `status = 'PENDING_APPROVAL'`; attempting login returns pending-approval message until Admin approves in store.
- `ProtectedRoute` blocks `CUSTOMER` from `/admin/pricing` and allows `ADMIN`.

## 7. What's Left to Builder

- Provide crisp visual styling matching `P0-A` / `P0-B` Stitch screens verbatim (`#0F4C81`, `#F97316`, SVG Vietnam corridor).
