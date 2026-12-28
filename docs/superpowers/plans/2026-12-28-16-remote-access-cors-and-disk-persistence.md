# Implementation Plan 16: Remote Access (Tailscale Funnel), Security CORS & Disk-Persisted Cross-Device Sync

**Design Spec:** [Spec 16](file:///e:/BaiTap/Logistics/docs/superpowers/specs/2026-12-28-16-remote-access-cors-and-disk-persistence-design.md)  
**Status:** Implemented & verified (`6933a42`, `f97a37f`, `68ece2d`)

## Completed Tasks

1. Configure `vite.config.ts` (`host: true`, `allowedHosts: true`) and install Tailscale CLI (`E:\APP\Tailscale`) with Funnel routing `https://msi.tail49f141.ts.net/ -> http://127.0.0.1:5173`.
2. Expand allowed CORS origin patterns in `SecurityConfig.java`, add JSON fallback `@ExceptionHandler(Exception.class)` in `GlobalExceptionHandler.java`, and improve `apiClient.ts` error messaging.
3. Configure disk-backed H2 `dev` database (`backend/.h2data/superfast_dev`) in `SuperFastApplication.java` and `application-dev.yml`, ignoring `backend/.h2data/` in `.gitignore`.
4. Add `customerTier` to `AuthDtos.UserDto`, add `PATCH /api/orders/{orderId}/receiver` and `POST /api/orders/{orderId}/cancel` in `OrderController.java`/`OrderService.java`, sync orders/tiers from backend in `OmniLogiXContext.tsx`, and fix `CreateOrderPage.tsx` default `cargoType: 'NORMAL'`.
5. Verify via `SuperFastIntegrationTests` (`@Order(9)`/`@Order(10)`), `vitest`, `vite build`, and live post-restart Chrome QA over `https://msi.tail49f141.ts.net/`.
