# Implementation Plan 23: Mô hình B2B2C Khép Kín 3 Chặng, Gợi ý Kho Gần, Kiểm tra Tem & Tồn kho Hub

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:test-driven-development — write failing tests first (RED), verify failure, implement clean Backend + Frontend code (GREEN), then verify full build & live smoke.

**Goal:** Triển khai quy trình vận chuyển B2B2C đầy đủ từ Shop → Kho gốc (duyệt, nhận hàng, kiểm tra, dán tem, cộng kho, chọn kho đích gần khách, kiểm tra hệ thống & trừ kho) → Tài xế trung chuyển → Kho đích (nhận, kiểm tra tem, nhập kho, phát chặng cuối) → Tài xế chặng cuối (nhận, trừ kho đích, giao khách).

**Architecture:** Tái sử dụng kiến trúc Spring Boot 3 + Flyway (`V8__add_b2b2c_relay_inventory.sql`) + React/TypeScript store, bổ sung hàm gợi ý kho gần Haversine (`B2b2cRelayService` / `src/domain/b2b2c.ts`), state machine `b2b2cStage` song hành với 13 trạng thái đơn để tương thích ngược toàn bộ tính năng cũ, và giao diện trực quan tại `CreateOrderPage`, `HubScanPage` (tab Quy trình B2B2C), và `DriverTasksPage`.

**Tech Stack:** Spring Boot 3, JPA/Flyway, React 18, TypeScript, Zod, Vitest, JUnit 5 MockMvc.

**Spec:** [2026-12-29-23-b2b2c-3leg-hub-relay-and-inventory-design.md](file:///e:/BaiTap/Logistics/docs/superpowers/specs/2026-12-29-23-b2b2c-3leg-hub-relay-and-inventory-design.md)

## Global Constraints
- Không phá vỡ bất kỳ test nào trong 82 Frontend tests và 12 Backend integration tests hiện có.
- Mọi thao tác trừ tồn kho (`stockCount`) bắt buộc kiểm tra điều kiện tiên quyết (`originStocked` / `destStocked`, `stampCode`, `stockCount >= 1`) và không bao giờ cho số lượng tồn kho âm.
- Giao diện hỗ trợ Light/Dark mode và dùng `<form noValidate>`.

---

### Task 1: Viết Test B2B2C Trước (TDD RED Phase)
- [ ] Tạo `src/flows/__tests__/b2b2cRelayFlow.test.tsx` mô tả đầy đủ 8 bước B2B2C + các case lỗi (chưa duyệt, chưa dán tem đã trừ kho, trừ kho lặp, sai mã tem tại kho đích, kho đích sai vai trò).
- [ ] Bổ sung `@Order(13) b2b2cFullRelayLifecycleAndInventoryGuards()` vào `SuperFastIntegrationTests.java`.
- [ ] Chạy test để xác nhận fail (RED) do API/logic B2B2C chưa tồn tại.

### Task 2: Backend B2B2C (`V8`, Entities, `B2b2cRelayService`, `B2b2cController`, `OrderService`)
- [ ] Tạo migration `backend/src/main/resources/db/migration/V8__add_b2b2c_relay_inventory.sql` bổ sung `origin_hub_id`, `dest_hub_id`, `b2b2c_stage`, `stamp_code`, các cờ kiểm tra/tồn kho trên `orders`, `stock_count` trên `hubs`, `accepted_at` trên `shipment_legs`.
- [ ] Cập nhật `HubEntity`, `OrderEntity`, `ShipmentLegEntity`, `OrderService` (gợi ý `originHubId` & `destHubId` gần nhất ngay lúc tạo đơn).
- [ ] Tạo `B2b2cDtos.java`, `B2b2cRelayService.java` và `B2b2cController.java` xử lý tuần tự tất cả các bước duyệt, nhận chặng, kiểm tra/dán tem, cộng/trừ tồn kho và soi tem kho đích với guard `@Transactional` & RBAC chặt chẽ.
- [ ] Chạy `.\backend\mvnw.cmd -f backend\pom.xml clean test` xác nhận `13/13` GREEN.

### Task 3: Frontend Domain, Context & UI (`src/domain/b2b2c.ts`, `OmniLogiXContext.tsx`, `CreateOrderPage`, `HubScanPage`, `DriverTasksPage`)
- [ ] Tạo helper `src/domain/b2b2c.ts` (gợi ý kho gốc/kho đích theo Haversine, nhãn stage B2B2C tiếng Việt, trình tạo mã tem chuẩn).
- [ ] Cập nhật `src/types/domain.ts`, `src/data/seed.ts` (`stockCount` khởi tạo hợp lý), và bổ sung actions B2B2C vào `OmniLogiXContext.tsx` + `src/services/apiClient.ts`.
- [ ] Tích hợp hiển thị gợi ý kho gần trên `CreateOrderPage.tsx`, quy trình Kho gốc/Kho đích (Duyệt, Kiểm tra & Dán tem, Nhập/Trừ kho, Chọn kho đích gần khách, Soi tem & Mở Chặng 3) trong `HubScanPage.tsx`, và nút xác nhận/giao trạm Tài xế trong `DriverTasksPage.tsx`.

### Task 4: Xác minh Toàn bộ & Đẩy Git
- [ ] Chạy `npm run test:flows`, `npx vitest run`, `npx tsc -b`, `npm run build`, và `.\backend\mvnw.cmd -f backend\pom.xml clean test package`.
- [ ] Khởi động lại Spring Boot daemon (`8080`) với JAR mới, chạy `npm run test:smoke` kiểm tra live, commit và push `master`.
