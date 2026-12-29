# Design Spec 23: Mô hình Vận tải B2B2C Khép Kín — Gợi ý Kho gần, Kiểm tra & Dán tem, Tồn kho Hub & Điều phối 3 Chặng Tài xế

**Date:** 2026-12-29  
**Method:** Test-Driven Development (TDD — viết Spec + Fail Tests trước khi triển khai code)  
**Modules:**  
- **Backend:** `V8__add_b2b2c_relay_inventory.sql`, `OrderEntity.java`, `HubEntity.java`, `ShipmentLegEntity.java`, `OrderService.java`, `B2b2cRelayService.java`, `B2b2cController.java`, `SuperFastIntegrationTests.java`  
- **Frontend:** `src/types/domain.ts`, `src/domain/b2b2c.ts`, `src/data/seed.ts`, `src/store/OmniLogiXContext.tsx`, `src/pages/portal/CreateOrderPage.tsx`, `src/pages/ops/HubScanPage.tsx`, `src/pages/driver/DriverTasksPage.tsx`, `src/flows/__tests__/b2b2cRelayFlow.test.tsx`

---

## 1. Intent & Why

Chuẩn hóa toàn bộ luồng vận hành **Business-to-Business-to-Consumer (B2B2C)** thực tế giữa **Shop (Business 1) → Kho gốc & Kho đích (Business 2 / Hub Network) → Khách hàng cuối (Consumer)** thông qua 3 chặng Tài xế độc lập, bảo đảm kiểm soát chặt chẽ từng điểm bàn giao bằng **gợi ý kho gần nhất (Haversine)**, **kiểm định kiện hàng**, **mã tem dán vật lý**, **cộng/trừ tồn kho thực tế tại từng kho**, và **xác nhận nhận đơn của Tài xế** trước khi chạy mỗi chặng.

---

## 2. Quy trình B2B2C 8 Bước & Ràng buộc Nghiệp vụ

### Bước 1 — Shop lên đơn & Hệ thống tự gợi ý Kho gốc + Kho đích gần nhất
- Shop (`CUSTOMER` / `SHOP` / `ENTERPRISE`) tạo đơn kèm địa chỉ lấy hàng và địa chỉ Khách hàng (`CreateOrderPage` / `POST /api/orders`).
- Hệ thống chạy `recommendNearestHubs` (ưu tiên Hub `active = true` trong tỉnh gần nhất theo Haversine; fallback kho gần nhất toàn mạng lưới):
  - Gắn tự động `originHubId` (Kho gốc gần Shop nhất).
  - Tính sẵn `suggestedDestHubId` (Kho đích gần Khách hàng nhất).
  - Khởi tạo `b2b2cStage = "SUBMITTED_TO_ORIGIN_HUB"`, đồng bộ `status = "CREATED"`.

### Bước 2 — Hệ thống / Kho gốc duyệt đơn & phát lên hệ thống cho Tài xế Chặng 1 (`FIRST_MILE`)
- Nhân viên Kho gốc (hoặc Admin) bấm **Duyệt đơn & Mở lấy hàng Chặng 1** (`POST /api/b2b2c/orders/{id}/origin-approve`).
- Chỉ cho phép duyệt khi đang ở `SUBMITTED_TO_ORIGIN_HUB`.
- Sinh/mở Chặng 1 (`FIRST_MILE`: Shop → Kho gốc) sẵn sàng cho Tài xế nhận (`b2b2cStage = "ORIGIN_HUB_APPROVED"`, `status = "PICKUP_REQUESTED"`).

### Bước 3 — Tài xế Chặng 1 nhận đơn, đến Shop lấy hàng & chở về Kho gốc
- Tài xế bấm **Xác nhận nhận đơn Chặng 1** (`POST /api/b2b2c/legs/{legId}/accept` -> ghi nhận `acceptedAt`, `leg.status = "IN_PROGRESS"`, `b2b2cStage = "LEG1_DRIVER_ACCEPTED"`).
- Sau khi tới Shop lấy hàng: bấm **Đã lấy hàng tại Shop** (`POST /api/b2b2c/orders/{id}/pickup-from-shop` -> `status = "PICKED_UP"`, `b2b2cStage = "LEG1_PICKED_UP_FROM_SHOP"`).

### Bước 4 — Kho gốc nhận từ Tài xế 1, kiểm tra kiện, dán tem & cộng Tồn kho gốc (+1)
- Nhân viên Kho gốc (`originHub`) thực hiện `POST /api/b2b2c/orders/{id}/origin-inspect-stock` với `inspectionPassed`, `stampCode` (tự động cấp nếu trống theo chuẩn `TEM-{HUBCODE}-{SUFFIX}`), ghi chú kiểm tra.
- **Ràng buộc:** Nếu `inspectionPassed = false` -> từ chối nhập kho chuẩn (yêu cầu xử lý ngoại lệ/trả shop).
- Khi đạt: lưu `stampCode`, `originInspectedAt`, đặt `originStocked = true`, **cộng `originHub.stockCount += 1`**, đóng Chặng 1 (`COMPLETED`), chuyển `b2b2cStage = "ORIGIN_HUB_INSPECTED_STAMPED"`, `status = "IN_ORIGIN_HUB"`.

### Bước 5 — Kho gốc chọn Kho đích gần Khách hợp lý, kiểm tra hệ thống & TRỪ KHO (-1) rồi đẩy Chặng 2
- Hệ thống gợi ý danh sách 3 Kho đích gần địa chỉ Khách hàng nhất kèm khoảng cách `km` (`recommendDestHubCandidates`). Nhân viên Kho gốc chọn `destHubId` (mặc định là kho gần nhất).
- Khi bấm **Lên đơn giao Kho đích & Trừ kho gốc** (`POST /api/b2b2c/orders/{id}/origin-dispatch-dest`):
  - **Kiểm tra hệ thống bắt buộc:** `originStocked == true`, `stampCode` khác rỗng, chưa trừ kho trước đó, và `originHub.stockCount >= 1`. Vi phạm trả lỗi `400` rõ ràng.
  - **Trừ tồn kho gốc:** `originHub.stockCount -= 1`, `originStocked = false`, ghi `originDeductedAt`.
  - Cập nhật `destHubId`, tạo Chặng 2 (`INTER_PROVINCE`: Kho gốc → Kho đích chỉ định, `hubId = destHubId`, `status = "PENDING"`), chuyển `b2b2cStage = "ORIGIN_DISPATCHED_DEDUCTED"`.

### Bước 6 — Tài xế Chặng 2 xác nhận đơn, tới Kho gốc lấy hàng & giao tới đúng Kho đích chỉ định
- Tài xế Chặng 2 bấm **Xác nhận nhận chuyến & Lấy hàng tại Kho gốc** (`accept` + `pickup-at-origin` -> `leg2.status = "IN_PROGRESS"`, `status = "LINEHAUL_IN_TRANSIT"`, `b2b2cStage = "LEG2_DRIVER_ACCEPTED"`).
- Tới Bưu cục/Kho đích đã chỉ định: bấm **Đã giao tới Kho đích** (`POST /api/b2b2c/orders/{id}/dropoff-dest-hub` -> `leg2.status = "COMPLETED"`, `b2b2cStage = "LEG2_DELIVERED_TO_DEST_HUB"`).

### Bước 7 — Kho đích nhận hàng, kiểm tra tem & tình trạng kiện rồi nhập Kho đích (+1)
- Nhân viên Kho đích (`destHub`) gọi `POST /api/b2b2c/orders/{id}/dest-inspect-stock` kèm `scannedStampCode` và `conditionOk`.
- **Ràng buộc chống thất thoát/nhầm hàng:** `scannedStampCode` phải khớp đúng `order.stampCode` đã dán tại Kho gốc và `conditionOk == true`; sai tem hoặc rách hỏng trả `400`.
- Đạt: ghi `destInspectedAt`, đặt `destStocked = true`, **cộng `destHub.stockCount += 1`**, chuyển `b2b2cStage = "DEST_HUB_INSPECTED_STOCKED"`, `status = "IN_DEST_HUB"`.

### Bước 8 — Kho đích đẩy Chặng 3 lên hệ thống → Tài xế cuối xác nhận, trừ Kho đích (-1) & giao Khách
- Kho đích gọi `POST /api/b2b2c/orders/{id}/dest-publish-lastmile`: kiểm tra `destStocked == true`, sinh/mở Chặng 3 (`LAST_MILE`: Kho đích → Khách hàng, `status = "PENDING"`), chuyển `b2b2cStage = "DEST_DISPATCHED_TO_LAST_MILE"`.
- Tài xế Chặng 3 bấm **Xác nhận nhận đơn & Lấy hàng tại Kho đích đi giao** (`POST /api/b2b2c/orders/{id}/lastmile-pickup`): kiểm tra `destStocked == true && destHub.stockCount >= 1`, **trừ kho đích (`destHub.stockCount -= 1`, `destStocked = false`, `destDeductedAt`)**, đặt `leg3.status = "IN_PROGRESS"`, `b2b2cStage = "LEG3_DRIVER_ACCEPTED_DELIVERING"`, `status = "OUT_FOR_DELIVERY"`.
- Tài xế Chặng 3 hoàn tất giao cho Khách + e-POD GPS + thu COD -> `leg3.status = "COMPLETED"`, `b2b2cStage = "DELIVERED_TO_CUSTOMER"`, `status = "DELIVERED"`.

---

## 3. Verification Plan (TDD First)

1. **Test-First (RED):**
   - `src/flows/__tests__/b2b2cRelayFlow.test.tsx`: kiểm thử toàn bộ 8 bước khép kín, cộng/trừ tồn kho 2 chiều, gợi ý kho gần, và toàn bộ error guard (chưa duyệt không cho nhận, chưa dán tem không cho trừ kho, trừ kho 2 lần bị chặn, sai tem ở kho đích bị chặn).
   - `SuperFastIntegrationTests` `@Order(13)`: kiểm thử API B2B2C từ `POST /api/orders` -> duyệt -> Tài xế 1 nhận/lấy -> Kho gốc kiểm tra dán tem (+1) -> Lên lệnh kho đích & trừ kho (-1) -> Tài xế 2 nhận/giao kho đích -> Kho đích soi tem (+1) -> Mở Chặng 3 -> Tài xế 3 nhận lấy trừ kho (-1) -> Giao Khách `DELIVERED`.
2. **Code & Verify (GREEN):**
   - Chạy lại toàn bộ Backend (`mvnw clean test package`) + Frontend (`npm run test:flows`, `npx vitest run`, `npx tsc -b`, `npm run build`) + Smoke check live trên server.
