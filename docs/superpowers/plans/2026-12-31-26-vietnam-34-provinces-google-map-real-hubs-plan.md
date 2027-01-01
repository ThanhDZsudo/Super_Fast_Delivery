# Vietnam 34 Provinces, Google Maps Bright Style & Real Verified Hubs Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Chuyển toàn hệ thống Super Fast Delivery sang **34 đơn vị hành chính cấp tỉnh (2026: 25 Tỉnh + 9 Thành phố trực thuộc Trung ương)** theo Phương án A (giữ tương thích ngược DB/orders/alias), loại bỏ cấp huyện (`Phường/Xã / Khu vực`), thay toàn bộ địa chỉ bưu cục giả bằng **100% địa chỉ & tọa độ thực tế**, và nâng cấp bản đồ sang phong cách **Google Maps Roadmap tươi sáng**.

**Architecture:** Dùng chung tập dữ liệu hub thực tế (`src/data/realHubs34.json` và `backend/src/main/resources/data/real-hubs-34.json`), migrate DB an toàn bằng Flyway `V9` + `DataSeeder.java` idempotent (remap FK cũ trước khi giữ đúng 34 dòng `provinces`), nâng cấp `ProvinceAliasMatcher` / `provinceAliases` ánh xạ 63 → 34 tên cũ, và cấu hình MapLibre GL Light Mode dùng tile Google Maps (`hl=vi&gl=VN`) với glyph CartoDB và fallback OpenFreeMap Bright + SVG.

**Tech Stack:** Java 17, Spring Boot 3.4.1, Flyway V9, H2 / PostgreSQL 16, React 19, TypeScript, MapLibre GL 5.4, Vitest, Maven.

**Spec:** `docs/superpowers/specs/2026-12-31-26-vietnam-34-provinces-google-map-real-hubs-design.md`

## Global Constraints
- Không sửa trực tiếp các file Flyway `V1`–`V8`; mọi thay đổi DB thực hiện qua `V9__migrate_to_34_provinces.sql` và `DataSeeder.java`.
- Không hardcode credential Admin tổng trong file test hoặc seed public.
- Cấm bịa địa chỉ bưu cục hoặc tọa độ vòng tròn toán học; mọi điểm phải có tọa độ & địa chỉ thực từ OSM / nguồn công khai xác minh.
- Giữ nguyên công thức cước GHN (Spec 25), bảng giá Lưu Lê (Spec 24), và lớp chủ quyền Quần đảo Hoàng Sa / Trường Sa (Việt Nam).

## Review Focus
- Đơn hàng/địa chỉ/user cũ trong DB dev trỏ vào 29 `prov-*` đã sáp nhập hoặc hub cũ không bị lỗi khóa ngoại (`FK`) khi server khởi động lại.
- Khách hoặc AI Copilot gõ tên tỉnh/TP cũ (*"Bình Dương"*, *"Phan Thiết"*, *"Quảng Nam"*, *"Quy Nhơn"*) phải phân giải chuẩn về 34 đơn vị mới (*TP.HCM*, *Lâm Đồng*, *Đà Nẵng*, *Gia Lai*).
- Không còn bất kỳ nhãn `Quận/Huyện`, `63 Tỉnh`, hoặc chuỗi giả `"Đường Trung tâm"` / `"Khu vực #"` xuất hiện trên UI & bưu cục.
- Bản đồ Light Mode hiển thị tile Google Maps tươi sáng kèm đủ cluster count (glyphs hoạt động), Dark Mode giữ tương phản tốt, headless Vitest vẫn chạy SVG fallback không lỗi.
- Tất cả 34 Tỉnh/TP đều có ít nhất 1 `PROVINCIAL_HUB` và danh sách bưu cục thực tế để gợi ý hub gần nhất trong luồng B2B2C luôn hoạt động.

---

### Task 1: Hoàn thiện dữ liệu chuẩn 34 Tỉnh/TP & Danh sách Bưu cục 100% Thực tế
**Files:**
- Create: `src/data/realHubs34.json`, `backend/src/main/resources/data/real-hubs-34.json`, `src/data/provinces34.ts`
- Modify: `src/types/domain.ts`, `src/data/hubs.ts`
- Remove: `src/data/provinces63.ts` (sau khi chuyển toàn bộ import sang `provinces34.ts`)

- [ ] **Step 1:** Chạy script thu thập & chuẩn hóa dữ liệu OSM (`amenity=post_office`, `office=courier`) + địa chỉ chính thức cấp tỉnh qua Nominatim & Photon, kiểm tra đủ **34/34 Tỉnh/TP** đều có `PROVINCIAL_HUB` và địa chỉ thật (không chứa `"Đường Trung tâm"` hay `"Khu vực #"`).
- [ ] **Step 2:** Copy file JSON chuẩn sang `src/data/realHubs34.json` và `backend/src/main/resources/data/real-hubs-34.json`.
- [ ] **Step 3:** Tạo `src/data/provinces34.ts` (9 TP trực thuộc TW + 25 Tỉnh + `LEGACY_TO_NEW_PROVINCE_ID` + `resolveProvinceId()`), cập nhật `Province.unitType` trong `src/types/domain.ts`, và cập nhật `src/data/hubs.ts` dùng trực tiếp `realHubs34.json`.

### Task 2: Migration DB V9, DataSeeder 34 Tỉnh/Hub Thực tế & Alias Backend
**Files:**
- Create: `backend/src/main/resources/db/migration/V9__migrate_to_34_provinces.sql`
- Modify: `backend/src/main/java/com/superfast/delivery/entity/ProvinceEntity.java`, `backend/src/main/java/com/superfast/delivery/dto/PublicDtos.java`, `backend/src/main/java/com/superfast/delivery/config/DataSeeder.java`, `backend/src/main/java/com/superfast/delivery/service/ProvinceAliasMatcher.java`, `backend/src/main/java/com/superfast/delivery/service/LogisticsAiToolService.java`, `backend/src/main/java/com/superfast/delivery/service/AiChatbotService.java`, `backend/src/main/java/com/superfast/delivery/service/PublicService.java` (nếu map DTO)

- [ ] **Step 1:** Tạo `V9__migrate_to_34_provinces.sql` thêm `unit_type VARCHAR(32) NOT NULL DEFAULT 'PROVINCE'` vào bảng `provinces`.
- [ ] **Step 2:** Cập nhật `ProvinceEntity` và `ProvinceDto` mang thêm trường `unitType`.
- [ ] **Step 3:** Cập nhật `DataSeeder.java`: upsert 34 tỉnh/TP, thực hiện remap an toàn mọi FK (`orders`, `driver_profiles`, `saved_addresses`, `shipment_legs`, `manifests`, `hubs`, `users`) từ 29 `prov-*` cũ sang 34 ID chuẩn rồi xóa sạch bản ghi tỉnh thừa; nạp toàn bộ hub từ `classpath:data/real-hubs-34.json`, remap `assigned_hub_id` / `home_hub_id` cũ trỏ về hub hợp lệ tương ứng rồi deactivate hoặc dọn hub giả cũ.
- [ ] **Step 4:** Cập nhật `ProvinceAliasMatcher.java` (mọi địa danh/tỉnh cũ trỏ về tên tỉnh mới trong 34 đơn vị) và `LogisticsAiToolService.java` / `AiChatbotService.java` (copy `"34 Tỉnh/TP"` + bỏ `"Quận/Huyện"`).

### Task 3: Nâng cấp Bản đồ Google Maps Tươi sáng & Giao diện 2 Cấp (`Phường/Xã / Khu vực`)
**Files:**
- Modify: `src/components/maps/VietnamHubMap.tsx`, `src/components/maps/VietnamCorridorMap.tsx`, `src/components/maps/DispatchClusterMap.tsx`, `src/data/seed.ts`, `src/utils/provinceAliases.ts`, `src/utils/aiLocalParser.ts`, `src/utils/excelImport.ts`, `src/store/OmniLogiXContext.tsx`
- Modify UI & copy: `HomePage.tsx`, `HubNetworkPage.tsx`, `WaybillTrackingPage.tsx`, `QuoteEstimatorPage.tsx`, `AdminProvincesHubsPage.tsx`, `AdminDashboardPage.tsx`, `AdminFleetDriversPage.tsx`, `AdminAiSettingsPage.tsx`, `CreateOrderPage.tsx`, `BulkImportPage.tsx`, `AddressesPage.tsx`, `HubScanPage.tsx`, `DispatchPage.tsx`, `DriverRouteSelectPage.tsx`, `SiteFooter.tsx`, `LoginPage.tsx`, `RegisterPage.tsx`, `AiChatbotWidget.tsx`, `design-system/omnilogix/pages/hub-network-map.md`.

- [ ] **Step 1:** Cấu hình `GOOGLE_BRIGHT_STYLE` (`https://mt0..mt3.google.com/vt/lyrs=m&hl=vi&gl=VN&x={x}&y={y}&z={z}` + fallback OpenFreeMap Bright + glyphs CartoDB + Hoàng Sa/Trường Sa) trong `VietnamHubMap.tsx` và `VietnamCorridorMap.tsx`.
- [ ] **Step 2:** Cập nhật `src/data/seed.ts`, `src/utils/provinceAliases.ts`, `src/utils/aiLocalParser.ts` và `src/store/OmniLogiXContext.tsx` dùng `PROVINCES_34`, legacy resolver `63 → 34`, và địa chỉ/phường xã thực tế (bỏ `"Quận/Huyện"`).
- [ ] **Step 3:** Đổi toàn bộ bộ lọc, cột bảng, modal và copy hiển thị sang **`34 Tỉnh/TP (25 Tỉnh, 9 TP trực thuộc TW)`** và **`Phường/Xã / Khu vực`**, đồng thời cập nhật `DispatchClusterMap.tsx`.

### Task 4: Cập nhật Kiểm thử, Build & Xác minh Thực tế (Maven + Vitest + Live Chrome)
**Files:**
- Modify: `backend/src/test/java/com/superfast/delivery/SuperFastIntegrationTests.java`, `backend/src/test/java/com/superfast/delivery/UserJourneyAcceptanceTests.java`, và các test FE (`seed.test.ts`, `aiParser.test.ts`, `publicPages.test.tsx`, `admin.test.tsx`, `portal.test.tsx`, `ops.test.tsx`, `trackingTelemetry.test.ts`, `e2eBusinessFlows.test.tsx`, `userScenarios25.test.tsx`, `store.test.tsx`, `hubFilter.test.ts`, `b2b2cRelayFlow.test.tsx`, `b2b2cNegativeScenarios.test.tsx`).

- [ ] **Step 1:** Cập nhật assertion theo 34 Tỉnh/TP, kiểm tra legacy alias `63 → 34` (*Bình Dương → TP. Hồ Chí Minh*, *Phan Thiết → Lâm Đồng*), kiểm tra không có hub nào chứa `"Đường Trung tâm"`.
- [ ] **Step 2:** Chạy `cd backend && .\mvnw.cmd test` -> 0 failures.
- [ ] **Step 3:** Chạy `npm test && npm run build` -> 0 failures, build sạch.
- [ ] **Step 4:** Build lại JAR, khởi động lại server port `8080`, chạy kiểm thử live API + kiểm tra trực quan Chrome tại `/`, `/mang-luoi-buu-cuc`, `/admin/provinces-hubs` để xác nhận bản đồ màu tươi sáng chuẩn Google Maps và danh sách 34 Tỉnh/TP + bưu cục thật hiển thị sạch lỗi.
