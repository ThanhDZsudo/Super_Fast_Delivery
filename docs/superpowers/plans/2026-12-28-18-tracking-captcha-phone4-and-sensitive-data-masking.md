# Spec 18 Implementation Plan — Xác thực 4 số cuối SĐT, CAPTCHA tra cứu & Ẩn PII (BE + FE)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Bổ sung xác thực 4 số cuối SĐT + CAPTCHA tự host có xác minh server khi tra cứu đơn hàng, hỗ trợ tìm kiếm 4 số cuối SĐT trong quản lý đơn, và ẩn/che toàn bộ thông tin nhạy cảm trên cả Backend lẫn Frontend.

**Architecture:** Backend triển khai `SensitiveDataMasker` và `CaptchaService` (SVG + Redis/in-memory + HMAC `trackingToken`), khóa chặt `GET /api/public/tracking/{waybillCode}`, AI/MCP `track_waybill`, danh sách đơn tài xế và DTO khách hàng/lỗi hệ thống. Frontend bổ sung `CaptchaChallengeBox`, `trackingVerifySchema` (Zod + `noValidate`), cổng xác thực 4 số SĐT + CAPTCHA trên `/tra-cuu` & `HomePage`, tìm kiếm 4 số cuối trên `/portal/orders`, và mask đồng bộ thông tin tài khoản/MST/GPLX/PII.

**Tech Stack:** Spring Boot 3, Redis (`StringRedisTemplate` + ConcurrentHashMap fallback), HMAC-SHA256, React 18, TypeScript, React Hook Form + Zod, Vitest, JUnit 5 MockMvc.

**Spec:** [2026-12-28-18-tracking-captcha-phone4-and-sensitive-data-masking-design.md](file:///e:/BaiTap/Logistics/docs/superpowers/specs/2026-12-28-18-tracking-captcha-phone4-and-sensitive-data-masking-design.md)

## Global Constraints
- Giữ nguyên Design System (`#0F4C81`, `#0B3A63`, `#F97316`, font `Inter`, hỗ trợ Light/Dark mode, tiếng Việt có dấu).
- Tắt hoàn toàn HTML5 native validation (`noValidate` trên mọi `<form>`); frontend dùng React Hook Form + Zod, backend dùng `@Valid` + `GlobalExceptionHandler`.
- Không đặt CAPTCHA bypass/backdoor cố định trong mã nguồn production.
- Không phá vỡ các test & luồng nghiệp vụ hiện có của `CUSTOMER`, `DRIVER`, `OPERATIONS_STAFF`, `ADMIN`.

## Review Focus
- Tra cứu công khai thiếu `phoneLast4` hoặc sai CAPTCHA hoặc dùng lại CAPTCHA cũ phải bị từ chối rõ ràng (`400`/`403`), đồng thời auto-refresh CAPTCHA mới sau thất bại.
- Token `trackingToken` chỉ hợp lệ với đúng `waybillCode` đã xác minh, không thể dùng chéo sang mã vận đơn khác.
- Tài xế (`DRIVER`) chỉ nhìn thấy đơn có chặng được gán cho mình; khách vãng lai hỏi AI/MCP không lấy được `codAmount`, phí ship hay địa chỉ chi tiết.
- Trang chủ `HomePage` Tab 3 không render dữ liệu đơn hàng chi tiết cho người dùng chưa đăng nhập / chưa xác thực.
- Tìm kiếm theo 4 số cuối SĐT trên `/portal/orders` khớp cả SĐT người gửi lẫn người nhận, kể cả khi người dùng nhập 4 số cuối đơn thuần.

---

### Task 1: Backend `SensitiveDataMasker`, `CaptchaService` & `RateLimitService`

**Files:**
- Create: `backend/src/main/java/com/superfast/delivery/service/SensitiveDataMasker.java`
- Create: `backend/src/main/java/com/superfast/delivery/service/CaptchaService.java`
- Modify: `backend/src/main/java/com/superfast/delivery/service/RateLimitService.java`

**Interfaces:**
- Produces:
  - `SensitiveDataMasker.maskPhone(String)`, `maskEmail(String)`, `maskName(String)`, `maskAddress(String)`, `maskBankAccount(String)`, `maskTaxCode(String)`, `maskLicenseNumber(String)`, `sanitizePublicText(String)`
  - `CaptchaService.issueCaptcha()`, `verifyCaptchaAndConsume(String captchaId, String captchaCode)`, `issueTrackingToken(String waybillCode)`, `isValidTrackingToken(String token, String waybillCode)`
  - `RateLimitService.checkCaptchaIssueLimit(String ip)`, `checkTrackingLookupLimit(String ip)`

- [ ] Tạo `SensitiveDataMasker.java` với đầy đủ các hàm mask tiếng Việt/UTF-8 và chuẩn hóa chuỗi công khai (che SĐT, biển số, tên tài xế).
- [ ] Tạo `CaptchaService.java` sinh ảnh SVG 5 ký tự (màu nền & đường nhiễu), TTL 300s, tối đa 3 lần sai, single-use và cấp `trackingToken` HMAC-SHA256 gắn chặt `waybillCode`.
- [ ] Bổ sung `checkCaptchaIssueLimit` và `checkTrackingLookupLimit` vào `RateLimitService.java`.

---

### Task 2: Harden Public Tracking, AI/MCP, Driver Orders, Admin PII & Error Config

**Files:**
- Modify: `backend/src/main/java/com/superfast/delivery/controller/PublicController.java`
- Modify: `backend/src/main/java/com/superfast/delivery/repository/ShipmentLegRepository.java`
- Modify: `backend/src/main/java/com/superfast/delivery/service/OrderService.java`
- Modify: `backend/src/main/java/com/superfast/delivery/service/AdminGovernanceService.java`
- Modify: `backend/src/main/java/com/superfast/delivery/service/LogisticsAiToolService.java`
- Modify: `backend/src/main/java/com/superfast/delivery/service/AiChatbotService.java`
- Modify: `backend/src/main/resources/application.yml`
- Test: `backend/src/test/java/com/superfast/delivery/SuperFastIntegrationTests.java`

**Interfaces:**
- Produces:
  - `GET /api/public/captcha` -> `{ captchaId, imageSvg, expiresInSeconds }`
  - `POST /api/public/tracking/verify` (`waybillCode`, `phoneLast4`, `captchaId`, `captchaCode`) -> `{ verified: true, trackingToken, waybillCode, tracking }`
  - `GET /api/public/tracking/{waybillCode}` (header `X-Tracking-Token` hoặc query `trackingToken`/`phoneLast4`+`captchaId`+`captchaCode`, hoặc JWT hợp lệ)

- [ ] Cập nhật `PublicController`: thêm `/captcha`, `/tracking/verify`, và bảo vệ `/tracking/{waybillCode}` bằng `phoneLast4` + CAPTCHA / `trackingToken` / quyền chủ sở hữu; ẩn `codAmount`, `totalShippingFee`, `driverId`, `manifestId`, `hubId`, địa chỉ & tên tài xế khỏi payload công khai.
- [ ] Cập nhật `ShipmentLegRepository` + `OrderService.listOrdersForUser` để `DRIVER` chỉ xem đơn có chặng được giao cho chính mình.
- [ ] Cập nhật `AdminGovernanceService.listCustomers` mask `bankAccountNumber` & `taxCode`; cập nhật `LogisticsAiToolService` & `AiChatbotService` ẩn PII & tài chính khi `caller` là khách hoặc không phải chủ đơn/nội bộ; khóa `server.error.include-*` trong `application.yml`.
- [ ] Cập nhật `SuperFastIntegrationTests` (viết test xác minh 403 khi thiếu xác thực, CAPTCHA thành công/thất bại/hết hạn, token chỉ dùng cho 1 đơn, admin mask STK, AI `track_waybill` ẩn phí/COD với khách) rồi chạy `.\backend\mvnw.cmd -f backend\pom.xml clean test`.

---

### Task 3: Frontend Validation, API Client, `CaptchaChallengeBox` & Public Tracking / HomePage Gate

**Files:**
- Modify: `src/utils/format.ts`
- Modify: `src/validation/schemas.ts`
- Modify: `src/services/apiClient.ts`
- Create: `src/components/ui/CaptchaChallengeBox.tsx`
- Modify: `src/pages/public/WaybillTrackingPage.tsx`
- Modify: `src/pages/public/HomePage.tsx`

- [ ] Bổ sung `maskName`, `maskBankAccount`, `maskTaxCode`, `maskLicenseNumber`, `maskEmail`, `maskPublicText` vào `src/utils/format.ts` và `trackingVerifySchema` vào `src/validation/schemas.ts`.
- [ ] Cập nhật `apiClient.ts` hỗ trợ `getCaptcha()`, `verifyTracking()`, truyền `trackingToken` vào `trackWaybill()` và kiểu `PublicTrackingResponseDto` với `codAmount?: number | null`, `totalShippingFee?: number | null`.
- [ ] Tạo `CaptchaChallengeBox.tsx` và gắn form xác thực **4 số cuối SĐT + CAPTCHA (`noValidate` + RHF + Zod)** vào `WaybillTrackingPage.tsx` và `HomePage.tsx`; chặn `HomePage` Tab 3 lộ chi tiết đơn khi chưa đăng nhập; ẩn PII/tài chính khi không có quyền.

---

### Task 4: Frontend Portal Search (4 số cuối SĐT) & Mask Sensitive Info across Views

**Files:**
- Modify: `src/pages/portal/OrdersManagePage.tsx`
- Modify: `src/pages/portal/CustomerCodPage.tsx`
- Modify: `src/pages/admin/AdminCodSettlementsPage.tsx`
- Modify: `src/pages/admin/AdminFleetDriversPage.tsx`
- Modify: `src/pages/ops/FailedOrdersPage.tsx`
- Modify: `src/context/OmniLogiXContext.tsx`
- Test: `src/pages/public/__tests__/publicPages.test.tsx`, `src/pages/portal/__tests__\portal.test.tsx`

- [ ] Cập nhật `OrdersManagePage.tsx` tìm kiếm theo mã vận đơn, tên hoặc **4 số cuối SĐT** (`senderPhone` & `receiverPhone` + nhập 4 số đơn thuần), cập nhật placeholder & badge gợi ý.
- [ ] Mask số tài khoản ngân hàng, mã số thuế, số GPLX trên `CustomerCodPage.tsx`, `AdminCodSettlementsPage.tsx`, `AdminFleetDriversPage.tsx`, `FailedOrdersPage.tsx` và đảm bảo đồng bộ trong `OmniLogiXContext.tsx`.
- [ ] Cập nhật & bổ sung test Vitest (`publicPages.test.tsx`, `portal.test.tsx`) rồi chạy `npx vitest run`, `npx tsc -b`, `npm run build`.

---

### Task 5: Full Build, Restart Live Daemons, Live Verification & Git Push

- [ ] Dừng Spring Boot daemon đang giữ JAR, chạy `.\backend\mvnw.cmd -f backend\pom.xml clean test package`, khởi động lại Spring Boot daemon (`--spring.profiles.active=dev`).
- [ ] Kiểm tra trực tiếp trên `https://msi.tail49f141.ts.net/` (GET `/api/public/tracking/SFD-2612-88412` trả `403`, GET `/api/public/captcha` trả SVG hợp lệ, xác thực sai `phoneLast4` bị từ chối `400`, tài khoản admin `/api/admin/customers` trả `bankAccountNumber` đã che) và kiểm tra giao diện thực tế bằng browser.
- [ ] Commit toàn bộ thay đổi và push lên GitHub `master`.
