# Design Spec 16: Remote Access (Tailscale Funnel), Security CORS & Disk-Persisted Cross-Device Sync

**Date:** 2026-12-28  
**Implemented In Commits:** `6933a42`, `f97a37f`, `68ece2d`  
**Modules:** `vite.config.ts`, `backend/src/main/java/com/superfast/delivery/security/SecurityConfig.java`, `GlobalExceptionHandler.java`, `SuperFastApplication.java`, `application-dev.yml`, `OrderController.java`, `OrderService.java`, `OrderDtos.java`, `AuthService.java`, `AuthDtos.java`, `src/services/apiClient.ts`, `src/store/OmniLogiXContext.tsx`, `src/pages/portal/CreateOrderPage.tsx`, `.gitignore`

---

## 1. Intent & Why

Allow the user to expose the local development workstation securely over HTTPS (`https://msi.tail49f141.ts.net/` via Tailscale Funnel) without paying for a VPS, while guaranteeing that user accounts, `customerTier`, and created/modified/cancelled orders persist permanently across server restarts and synchronize seamlessly across all devices.

## 2. Architecture & Behavior

- **Tailscale Funnel & Vite Dev Proxy (`vite.config.ts`):**
  - Configure `server.host = true` and `allowedHosts = true` so remote HTTPS requests arriving via `https://msi.tail49f141.ts.net` proxy `/api/**` cleanly to Spring Boot (`localhost:8080`).
- **CORS & Global JSON Error Handling (`SecurityConfig.java`, `GlobalExceptionHandler.java`):**
  - Allow private/tunnel origin patterns (`https://*.ts.net`, `http://*.ts.net`, `http://192.168.*:*`, `http://10.*:*`, `http://100.*:*`, `https://*.trycloudflare.com`, ngrok patterns) alongside localhost, while rejecting arbitrary unauthorized origins (`HTTP 403`).
  - Add fallback `@ExceptionHandler(Exception.class)` JSON response formatting while re-throwing Spring Security / `ErrorResponse` exceptions intact.
- **Persistent Disk H2 Database (`SuperFastApplication.java`, `application-dev.yml`, `.gitignore`):**
  - Switch `dev` datasource from volatile `jdbc:h2:mem:superfast_dev` to file-backed `jdbc:h2:file:./backend/.h2data/superfast_dev;AUTO_SERVER=TRUE` (gitignored under `backend/.h2data/`), while keeping `SuperFastIntegrationTests` isolated in `jdbc:h2:mem:superfast_test`.
- **Cross-Device Sync & Form Defaults (`OrderController`, `AuthService`, `OmniLogiXContext`, `CreateOrderPage`):**
  - Include `customerTier` in `AuthDtos.UserDto` via `toUserDtoWithProfile`.
  - Expose `PATCH /api/orders/{orderId}/receiver` and `POST /api/orders/{orderId}/cancel` (FR-09 guarded) and sync `GET /api/orders` on mount/login/register; remove silent browser `localStorage` fallback on API failures (`mode !== 'test'`).
  - Initialize `CreateOrderPage` default `cargoType` to `'NORMAL'` (instead of invalid `'STANDARD'`).

## 3. Verification

- Backend `SuperFastIntegrationTests` `@Order(9)` & `@Order(10)` verify FR-09 receiver edit/cancel endpoints, allowed Tailscale Funnel/IP CORS origins, and rejection of arbitrary unauthorized origins.
- Post-restart browser & API QA on `https://msi.tail49f141.ts.net/` verified account & order survival on disk H2 (`backend/.h2data/superfast_dev`).
