# Spec 18 — Xác thực 4 số cuối SĐT, CAPTCHA tra cứu đơn & Ẩn thông tin nhạy cảm (BE + FE)

**Ngày:** 2026-12-28  
**Dự án:** Super Fast Delivery  
**Trạng thái:** Đang triển khai

## 1. Mục tiêu
1. **Xác thực 4 số cuối SĐT (`phoneLast4`) khi tra cứu đơn khách hàng:**
   - Tra cứu công khai (`/tra-cuu`, `/tra-cuu/:waybillCode`, tìm kiếm nhanh trên `HomePage`) **bắt buộc** nhập đúng 4 số cuối SĐT người gửi hoặc người nhận (kèm CAPTCHA) trước khi trả về thông tin hành trình vận đơn.
   - Tìm kiếm đơn hàng trong Portal (`/portal/orders` cho Khách hàng/Điều phối) hỗ trợ rõ ràng tìm kiếm theo **4 số cuối SĐT người gửi hoặc người nhận**, đồng thời hiển thị gợi ý & lọc nhanh theo 4 số cuối SĐT.
2. **Bảo vệ bằng CAPTCHA tự lưu trữ có xác minh ở Backend:**
   - Endpoint `GET /api/public/captcha` sinh thử thách ảnh SVG méo chữ/số (ký tự rõ ràng tránh nhầm lẫn `23456789ABCDEFGHJKLMNPQRSTUVWXYZ`), lưu hash đáp án + thời hạn 5 phút + tối đa 3 lần thử trên Redis/in-memory; hết hiệu lực ngay sau khi xác minh thành công (single-use).
   - Endpoint `POST /api/public/tracking/verify` kiểm tra `waybillCode`, `phoneLast4` (`^\d{4}$`), `captchaId`, `captchaCode` dưới rate limit theo IP; hợp lệ sẽ cấp `trackingToken` (HMAC-SHA256 gắn chặt với đúng `waybillCode`, sống ngắn 15 phút) phục vụ auto-polling trên màn `/tra-cuu/:waybillCode` mà không bắt nhập lại CAPTCHA mỗi 12 giây.
   - **Không** đặt backdoor/bypass CAPTCHA cố định trong mã nguồn production.
3. **Ẩn/Che (Mask) toàn bộ thông tin quan trọng & nhạy cảm (PII / Tài chính / Nội bộ) trên cả Backend lẫn Frontend:**
   - **Backend `PublicController.trackWaybill` (`GET /api/public/tracking/{waybillCode}`):**
     - Từ chối (`403 Forbidden`) mọi truy vấn ẩn danh không có `trackingToken` hợp lệ hoặc không qua xác thực `(phoneLast4 + captchaId + captchaCode)`, trừ khi người dùng đã đăng nhập với vai trò hợp lệ (Chủ đơn / Điều phối / Admin / Tài xế được phân công chặng đó).
     - Khi truy vấn công khai (chưa đăng nhập chủ đơn/admin): **ẩn hoàn toàn** `codAmount` và `totalShippingFee` (`null`), **không** trả về `driverId`, `manifestId`, `hubId` thô trong `legs`, che SĐT (`098***4321`), che tên cá nhân (`Ng*** An`), che địa chỉ chi tiết (`*** Cầu Giấy, Hà Nội`), và làm sạch tên tài xế/biển số xe trong mô tả lịch sử hành trình (`Tài xế ***`).
   - **Backend `LogisticsAiToolService.trackWaybill` / `AiChatbotService` / `McpController`:**
     - Truyền `caller` (`UserPrincipal`) vào `track_waybill`; với khách vãng lai hoặc người không phải chủ đơn/nhân sự nội bộ, chỉ trả trạng thái tổng quan & tuyến tỉnh/thành đã che, **ẩn** `totalShippingFeeVnd`, `codAmountVnd`, địa chỉ/tên/SĐT chi tiết và yêu cầu qua `/tra-cuu` xác thực 4 số cuối SĐT + CAPTCHA.
   - **Backend `OrderService.listOrdersForUser`:**
     - Giới hạn vai trò `DRIVER` chỉ xem các vận đơn gắn với chặng xe (`ShipmentLegEntity.driverId`) của chính tài xế đó, thay vì trả toàn bộ `findAll()`.
   - **Backend `AdminGovernanceService.listCustomers` & `application.yml`:**
     - Che `bankAccountNumber` (`***7890`) và `taxCode` (`010***89`) trong danh sách khách hàng quản trị; cấu hình `server.error.include-message: never`, `include-stacktrace: never`, `include-binding-errors: never`, `include-exception: false` để không rò rỉ stack trace / tên class nội bộ khi gặp lỗi hệ thống.
   - **Frontend (`utils/format.ts`, `WaybillTrackingPage.tsx`, `HomePage.tsx`, `OrdersManagePage.tsx`, `CustomerCodPage.tsx`, `AdminCodSettlementsPage.tsx`, `AdminFleetDriversPage.tsx`, `OmniLogiXContext.tsx`):**
     - Bổ sung các helper mask chuẩn hóa (`maskName`, `maskBankAccount`, `maskTaxCode`, `maskLicenseNumber`, `maskEmail`, `maskPublicText`).
     - Bỏ hiển thị dữ liệu nhạy cảm thô trên giao diện (ẩn số tài khoản ngân hàng chỉ giữ 4 số cuối, ẩn MST/GPLX ở bản tóm tắt, chặn tab 3 trên `HomePage` lộ chi tiết đơn khi chưa đăng nhập/chưa xác minh CAPTCHA, làm sạch trường nhạy cảm trước khi hiển thị công khai).
     - Toàn bộ form dùng `noValidate` + React Hook Form + Zod (`trackingVerifySchema`).

## 2. Kiến trúc & Dữ liệu
- **Backend:**
  - `SensitiveDataMasker.java`: helper tĩnh chuẩn hóa che SĐT, Email, Họ tên, Địa chỉ chi tiết, Số tài khoản ngân hàng, Mã số thuế, Số GPLX và lọc chuỗi mô tả chứa SĐT/biển số/tên tài xế.
  - `CaptchaService.java`: sinh mã 5 ký tự SVG distorted (kèm nhiễu đường cong/chấm), lưu thử thách trên `StringRedisTemplate` (fallback `ConcurrentHashMap`) TTL 300s, ký & xác thực HMAC-SHA256 `trackingToken` (15 phút).
  - `RateLimitService.java`: thêm bucket chống brute-force theo IP (`checkCaptchaIssueLimit`, `checkTrackingLookupLimit`).
- **Frontend:**
  - `src/components/ui/CaptchaChallengeBox.tsx`: hộp hiển thị SVG CAPTCHA tải từ `/api/public/captcha`, nút làm mới ảnh, ô nhập mã chuẩn dark/light mode (`#0F4C81`, `#0B3A63`, `#F97316`).
  - `src/validation/schemas.ts`: `trackingVerifySchema` (`waybillCode`, `phoneLast4` đúng 4 chữ số, `captchaCode` >= 4 ký tự).
