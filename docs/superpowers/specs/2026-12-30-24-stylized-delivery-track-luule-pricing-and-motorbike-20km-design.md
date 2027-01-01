# Spec 24: Stylized Delivery Progress Track, Vận Tải Lưu Lê Inter-Provincial Fixed Truck Tariffs, Motorbike ≤ 20 km Policy & Admin/Sub-Admin Pricing Governance

**Ngày thiết kế:** 30/12/2026  
**Dự án:** Super Fast Delivery (Vận tải Đường bộ Toàn quốc)  
**Phương án đã duyệt:** Phương án 1 — Thay bản đồ vẽ đường vận đơn bằng sơ đồ hành trình trực quan (`DeliveryTrackProgress`) có thể chuyển đường cong/thẳng, giữ nguyên bản đồ mạng lưới 945 bưu cục (`VietnamHubMap`).

---

## 1. Bối cảnh & Mục tiêu

1. **Loại bỏ vẽ lộ trình đường thực tế của tài xế trên giao diện vận đơn:**
   - Người dùng không cần hiển thị đường đi chi tiết của tài xế đang chạy trên bản đồ đường phố (OSRM/MapLibre) ở màn hình tra cứu, ước tính cước, tạo đơn và chọn tuyến. Tài xế hoàn toàn tự chủ chọn tuyến đường thực tế phù hợp (có nút mở Google Maps ngoài khi cần).
   - Thay thế `VietnamCorridorMap` bằng component đồ họa tiến trình vận chuyển nhẹ, sắc nét (`DeliveryTrackProgress`) hỗ trợ chuyển đổi **Đường cong (S-curve)** ↔ **Đường thẳng**, hỗ trợ đầy đủ Light Mode & Dark Mode:
     - **Xe van / Xe tải 2T / Xe tải 5–10T / Container (`VAN`, `TRUCK_2T`, `TRUCK_5T`, `TRUCK_CONTAINER`):** Hiển thị **2 vết bánh xe song song** (`data-track-count="2"`) kèm biểu tượng xe tải giao hàng (thùng cam `#F97316` có 2 vệt tốc độ + cabin xanh navy `#0F4C81`), ghim đỏ san hô `#E11D48` ở điểm gửi và ghim đích.
     - **Xe máy (`MOTORBIKE`):** Hiển thị **duy nhất 1 vết bánh xe** (`data-track-count="1"`) kèm biểu tượng shipper xe máy đội mũ bảo hiểm chở thùng hàng phía sau.
   - **Giữ nguyên 100% `VietnamHubMap`** (bản đồ 945 bưu cục toàn quốc kèm nhãn quần đảo Hoàng Sa & Trường Sa) tại `/` và `/mang-luoi-buu-cuc`.

2. **Chuẩn hóa quy tắc Xe máy (`MOTORBIKE`) phạm vi ≤ 20 km & 3 gói tốc độ (đồng bộ FE + BE):**
   - **Phạm vi địa lý:** Chỉ áp dụng **nội tỉnh** (`originProvinceId === destProvinceId`) và **khoảng cách lấy → giao/bưu cục ≤ 20 km** (`MOTORBIKE_MAX_DISTANCE_KM = 20`). Đơn liên tỉnh hoặc đơn nội tỉnh vượt 20 km bị chặn cả FE (`isVehicleAllowed`) lẫn BE (`OrderService.validateMotorbikeEligibility` → `HTTP 400`, `fieldErrors.vehicleType`).
   - **3 gói tốc độ hợp lệ:** Chỉ áp dụng **Chuẩn (`STANDARD`, ×1.0)**, **Nhanh (`FAST`, ×1.3)** và **Hỏa tốc (`EXPRESS`, ×1.8)**. Gói **Tiết kiệm (`ECONOMY`)** bị khóa/chặn cho Xe máy (`HTTP 400`, `fieldErrors.serviceSpeed` trên BE; vô hiệu hóa & tự chuyển `STANDARD` trên FE).
   - **Giữ nguyên các rào chắn hiện có của Xe máy:** Chặn `BULKY`, `COLD_CHAIN`, `actualWeightKg > 50`, `volumetricKg > 50`, và bất kỳ chiều `lengthCm / widthCm / heightCm > 80 cm`.

3. **Áp dụng Bảng giá cố định tuyến liên tỉnh & xe tải cự ly ngắn tham khảo Vận Tải Lưu Lê (`vantailuule.vn/blogs/gia-cuoc-xe-tai-cho-hang`):**
   - **Chiến lược 1 (`ZONE_WEIGHT` — Bưu kiện & Xe máy ≤ 20 km):** Giữ ổn định `PR-01..PR-07` để bảo toàn cước bưu kiện đang vận hành (`TC-11 = 131.725 ₫`).
   - **Chiến lược 2 (`DISTANCE_TIER` — Xe tải / Van theo km cự ly ngắn & liên tỉnh gần, nguồn Lưu Lê):**
     - `VAN (<1T)`: Phí mở cửa cố định `200.000 ₫` (`11–25 km`: `17.000 ₫/km`, `51–100 km`: `11.000 ₫/km`, `201–300 km`: `7.000 ₫/km`).
     - `TRUCK_2T (2–2.5T)`: Phí mở cửa `250.000 ₫` (`≤10 km`: `30.000`, `101–150 km`: `10.000`, `201–300+ km`: `8.000 ₫/km`).
     - `TRUCK_5T (5T)`: Phí mở cửa `500.000 ₫` (`≤10 km`: `50.000`, `151–200 km`: `10.000`, `201–300+ km`: `9.000 ₫/km`).
     - `TRUCK_CONTAINER (18T)`: Phí mở cửa `1.000.000 ₫` (`≤10 km`: `75.000`, `151–200 km`: `15.000`, `201–300+ km`: `13.500 ₫/km`).
   - **Chiến lược 3 (`TRUCK_CHARTER` — Thuê nguyên chuyến cố định tuyến liên tỉnh, nguồn Lưu Lê):**
     - Lưu trực tiếp trong bảng `pricing_rules` hiện có (không cần sửa Flyway `V1`–`V8`): `basePrice` = giá cố định tuyến **Bắc → Nam**, `stepPrice` = phụ trội tuyến ngược **Nam → Bắc**:
       - `PR-17` (`VAN ≤ 1T`): Bắc→Nam `10.000.000 ₫` | Nam→Bắc `14.000.000 ₫` (`+4.000.000 ₫`)
       - `PR-16` (`TRUCK_2T 1.1–2.5T`): Bắc→Nam `11.000.000 ₫` | Nam→Bắc `15.000.000 ₫` (`+4.000.000 ₫`)
       - `PR-12` (`TRUCK_5T 2.6–5T`): Bắc→Nam `14.000.000 ₫` | Nam→Bắc `16.000.000 ₫` (`+2.000.000 ₫`)
       - `PR-13` (`TRUCK_CONTAINER 18–30T`): Bắc→Nam `30.000.000 ₫` | Nam→Bắc `36.000.000 ₫` (`+6.000.000 ₫`)
       - `PR-11` (`TRUCK_2T INTRA_REGION`): Giá cố định nội miền `3.500.000 ₫/chuyến` (`stepPrice = 0`)
     - **Hệ số hành lang cố định:** Bắc↔Nam `100%`; Bắc↔Trung hoặc Nam↔Trung `60%`; Vùng xa/Hải đảo (`REMOTE`) `×1.10`; Nội tỉnh `25%` (hoặc giá nội miền riêng). Không phụ thuộc khoảng cách đường vẽ OSRM.
   - Hiển thị **Bảng giá tham khảo Vận Tải Lưu Lê** (xe tải ≤ 300 km & tuyến cố định Bắc–Nam hàng ghép + nguyên chuyến) tại `/uoc-tinh-cuoc` (chỉ đọc) và `/admin/pricing`.

4. **Phân quyền chỉnh sửa Bảng giá chỉ dành cho Admin tổng & Admin phụ (`MANAGE_PRICING`):**
   - **Backend (`AdminPricingController` + `AdminPricingService`):**
     - `GET /api/admin/pricing/rules`
     - `POST /api/admin/pricing/rules`
     - `PUT /api/admin/pricing/rules/{id}`
     - `PUT /api/admin/pricing/surcharges/{id}`
     - Bảo vệ bằng `@PreAuthorize("hasRole('SUPER_ADMIN') or hasAuthority('PERM_MANAGE_PRICING')")` (chặn `CUSTOMER`, `DRIVER`, `OPERATIONS_STAFF`, khách vãng lai và Admin phụ không có quyền `MANAGE_PRICING` bằng `HTTP 403` / `401`).
     - Kiểm tra chống chồng lấn `[minUnit, maxUnit]` trong cùng `(pricingModel, zoneType, vehicleType)`, tự động gọi `referenceCatalogService.evictAllReferenceCaches()` để RAM cache cập nhật ngay lập tức, và ghi vết bất biến vào `audit_logs`.
   - **Frontend (`AdminPricingPage.tsx` + `OmniLogiXContext.tsx`):**
     - Bổ sung nút **"Sửa giá"** trên từng dòng quy tắc giá (mở modal có sẵn dữ liệu để Admin tổng / Admin phụ sửa trực tiếp `basePrice`, `stepPrice`, `minUnit`, `maxUnit`).
     - Đồng bộ `pricingRules` và `surchargeConfigs` từ `/api/public/bootstrap` và gọi API Backend khi Admin chỉnh sửa.
     - Bảo vệ thêm ở tầng store (`upsertPricingRule`, `updateSurchargeConfig`) chặn thao tác từ role không phải `ADMIN` hoặc thiếu quyền `MANAGE_PRICING`.

---

## 2. Kiến trúc & Danh sách File Thay đổi

### Frontend
- **Tạo mới:**
  - `src/components/maps/DeliveryTrackProgress.tsx` — Component đồ họa tuyến giao hàng cong/thẳng (1 vết xe máy / 2 vết xe tải).
  - `src/components/maps/__tests__/DeliveryTrackProgress.test.tsx` — Unit test TDD cho track 1 vết / 2 vết, chuyển cong/thẳng, không phụ thuộc MapLibre.
- **Cập nhật:**
  - `src/types/domain.ts` — Thêm `deliveryDistanceKm?: number` vào `QuoteInput`.
  - `src/domain/pricing.ts` — Bổ sung `MOTORBIKE_MAX_DISTANCE_KM`, `isSpeedAllowedForVehicle`, cập nhật `isVehicleAllowed` (nội tỉnh ≤ 20 km + tốc độ), cập nhật `calculatePricingQuote` theo Lưu Lê `DISTANCE_TIER` & `TRUCK_CHARTER` cố định tuyến liên tỉnh, xuất hằng số `LUU_LE_SHORT_DISTANCE_TARIFF` & `LUU_LE_LONG_CORRIDOR_TARIFF`.
  - `src/data/seed.ts` — Đồng bộ `PR-01..PR-17` khớp Vận Tải Lưu Lê.
  - `src/utils/excelImport.ts` — Truyền `originProvinceId`, `destProvinceId`, `serviceSpeed` vào `isVehicleAllowed` để file Excel chặn xe máy liên tỉnh / gói `ECONOMY`.
  - `src/services/apiClient.ts` — Thêm `listAdminPricingRules`, `createAdminPricingRule`, `updateAdminPricingRule`, `updateAdminSurcharge`, mở rộng `getPublicBootstrap()` trả `pricingRules` & `surchargeConfigs`.
  - `src/store/OmniLogiXContext.tsx` — Đồng bộ `pricingRules` & `surchargeConfigs` từ bootstrap, siết RBAC + gọi Backend API cho `upsertPricingRule` & `updateSurchargeConfig`, truyền `deliveryDistanceKm` khi tạo đơn.
  - `src/pages/public/WaybillTrackingPage.tsx` — Thay `VietnamCorridorMap` bằng `DeliveryTrackProgress`.
  - `src/pages/public/HomePage.tsx` — Thay `VietnamCorridorMap` ở Tab 2 & Tab 3 bằng `DeliveryTrackProgress` (giữ nguyên `VietnamHubMap` ở Tab 1); hỗ trợ quy tắc xe máy ≤ 20 km.
  - `src/pages/public/QuoteEstimatorPage.tsx` — Thay `VietnamCorridorMap` bằng `DeliveryTrackProgress`, thêm ô khoảng cách nội tỉnh (km) cho xe máy, khóa `ECONOMY` khi chọn xe máy, thêm bảng giá tham khảo Vận Tải Lưu Lê.
  - `src/pages/portal/CreateOrderPage.tsx` — Thay `VietnamCorridorMap` bằng `DeliveryTrackProgress`, thêm ô khoảng cách nội tỉnh (km) và khóa `ECONOMY` khi chọn xe máy.
  - `src/pages/driver/DriverRouteSelectPage.tsx` — Thay `VietnamCorridorMap` bằng `DeliveryTrackProgress` + nút **"Mở chỉ đường Google Maps"**, giữ nguyên panel ghi chú tự chọn tuyến.
  - `src/pages/admin/AdminPricingPage.tsx` — Bổ sung sửa giá từng dòng (inline Edit modal), đồng bộ Backend API, thêm tab Bảng giá tham khảo Vận Tải Lưu Lê.

### Backend (Spring Boot 3.4 — Không sửa Flyway `V1`–`V8`)
- **Tạo mới:**
  - `backend/src/main/java/com/superfast/delivery/dto/PricingDtos.java`
  - `backend/src/main/java/com/superfast/delivery/service/AdminPricingService.java`
  - `backend/src/main/java/com/superfast/delivery/controller/AdminPricingController.java`
- **Cập nhật:**
  - `backend/src/main/java/com/superfast/delivery/dto/OrderDtos.java` — Thêm trường tùy chọn `Double deliveryDistanceKm` (`@DecimalMin("0.1") @DecimalMax("5000")`) vào `CreateOrderRequest`.
  - `backend/src/main/java/com/superfast/delivery/config/DataSeeder.java` — Seed idempotent `PR-01..PR-17` khớp Vận Tải Lưu Lê (nâng cấp in-place các rule mặc định cũ, bảo toàn mọi giá Admin đã tự chỉnh).
  - `backend/src/main/java/com/superfast/delivery/service/OrderService.java` — Đồng bộ `validateMotorbikeEligibility` (nội tỉnh ≤ 20 km + chặn `ECONOMY`) và `computeTotalShippingFee` khớp tuyệt đối `src/domain/pricing.ts`.

---

## 3. Kế hoạch Kiểm thử TDD (RED → GREEN → REFACTOR)

1. **FE Unit & UI Tests:**
   - `DeliveryTrackProgress.test.tsx`:
     - `MOTORBIKE` render `data-track-count="1"` và biểu tượng shipper xe máy (`data-vehicle-icon="motorbike"`).
     - `TRUCK_2T` / `VAN` / `TRUCK_5T` / `TRUCK_CONTAINER` render `data-track-count="2"` và biểu tượng xe tải (`data-vehicle-icon="truck"`).
     - Chuyển đổi qua lại chế độ `Đường cong` (`data-path-mode="curved"`) và `Đường thẳng` (`data-path-mode="straight"`).
   - `pricing.test.ts`:
     - Xe máy bị chặn khi liên tỉnh (`HN → HP`), bị chặn khi nội tỉnh > 20 km (`deliveryDistanceKm = 22`), bị chặn khi chọn gói `ECONOMY`.
     - Xe máy được phép khi nội tỉnh ≤ 20 km (`deliveryDistanceKm = 15`) với 3 gói `STANDARD`, `FAST`, `EXPRESS`.
     - Kiểm chứng bảng giá cố định tuyến liên tỉnh Vận Tải Lưu Lê: Bắc→Nam (`10tr / 11tr / 14tr / 30tr`), Nam→Bắc (`14tr / 15tr / 16tr / 36tr`), Bắc→Trung (`60%`), `DISTANCE_TIER` phí mở cửa (`200k / 250k / 500k / 1tr`).
2. **BE Integration Tests (`UserJourneyAcceptanceTests.java`):**
   - Kiểm chứng `MOTORBIKE` nội tỉnh ≤ 20 km (`STANDARD` / `FAST` / `EXPRESS`) → `201 Created`, vượt 20 km hoặc liên tỉnh → `400 (fieldErrors.vehicleType)`, chọn `ECONOMY` → `400 (fieldErrors.serviceSpeed)`.
   - Kiểm chứng đối chiếu cước FE = BE cho Vận Tải Lưu Lê (`DISTANCE_TIER`, `TRUCK_CHARTER` Bắc→Nam, Nam→Bắc, Bắc→Trung).
   - Kiểm chứng RBAC `/api/admin/pricing/**`: Super Admin và Admin phụ có `MANAGE_PRICING` (`subadmin.central`) tạo/sửa giá thành công (`200`/`201`), evict RAM cache ngay lập tức và ghi `audit_logs`; `CUSTOMER`, `DRIVER`, `OPERATIONS_STAFF` và `subadmin.north` (không có `MANAGE_PRICING`) nhận `403 Forbidden`.
3. **Full Regression & Build:**
   - `backend`: `UserJourneyAcceptanceTests`, `SuperFastIntegrationTests`.
   - `frontend`: `npm test` (toàn bộ Vitest suites), `npm run build`.
