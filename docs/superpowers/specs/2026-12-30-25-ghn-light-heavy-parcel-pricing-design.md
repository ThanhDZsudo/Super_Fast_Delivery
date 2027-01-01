# Spec 25 — Chính sách Cước Hàng Nhẹ (< 20 kg) & Hàng Nặng (≥ 20 kg), Quy đổi /5.000 & Khai giá theo GHN

- **Ngày lập:** 30/12/2026
- **Trạng thái:** Đã phê duyệt (`"lấy theo bọn GHN đi"`)
- **Nguồn tham chiếu:** `https://ghn.vn/blogs/thong-tin-giao-hang/gia-dich-vu-van-chuyen-hang-nhe-hang-nang`

## 1. Mục tiêu & Phạm vi
Áp dụng chuẩn định giá dịch vụ **Hàng nhẹ (< 20 kg)** và **Hàng nặng (≥ 20 kg)** từ Giao Hàng Nhanh (GHN) cho chiến lược bưu kiện/ghép **`ZONE_WEIGHT`** trên **Super Fast Delivery**, đồng thời bảo toàn nguyên vẹn:
- Bảng giá xe tải cự ly ngắn (**`DISTANCE_TIER`**) và thuê nguyên chuyến cố định liên tỉnh (**`TRUCK_CHARTER`**) theo **Vận Tải Lưu Lê** (Spec 24).
- Giới hạn **Xe máy nội tỉnh `≤ 20 km`** với **3 gói tốc độ** (`STANDARD`, `FAST`, `EXPRESS`; khóa `ECONOMY`, `TRUCK_CHARTER`, `BULKY`, `COLD_CHAIN`, `> 50 kg`, `> 80 cm`).
- Quyền **chỉ Admin tổng và Admin phụ (`MANAGE_PRICING`)** mới được chỉnh sửa bảng giá/phụ phí (`403 Forbidden` cho mọi vai trò khác).

## 2. Quy tắc Nghiệp vụ & Công thức

### 2.1. Công thức quy đổi thể tích GHN
- Toàn bộ quy tắc **`ZONE_WEIGHT`** dùng **`volumetricDivisor = 5000`**:
  $$W_{\text{quy đổi}} = \frac{D \times R \times C}{5.000}$$
- **`W_tính cước` = $\max(W_{\text{thực}}, W_{\text{quy đổi}})$**.
- Chiến lược xe tải **`DISTANCE_TIER`** và **`TRUCK_CHARTER`** giữ **`volumetricDivisor = 4000`** theo chuẩn xe tải (hiển thị động `/{volumetricDivisor}` trên UI thay vì hardcode `/ 4000`).
- Admin / Admin phụ (`MANAGE_PRICING`) có thể chỉnh `volumetricDivisor` (`1000..10000`) trực tiếp trong modal chỉnh sửa quy tắc giá.

### 2.2. Hai nấc Hàng nhẹ (< 20 kg) vs Hàng nặng (≥ 20 kg) trong `ZONE_WEIGHT`
1. **Phân loại tự động (`parcelTier`):**
   - **`LIGHT` (`< 20 kg`) — Hàng nhẹ:** `chargeableWeightKg < 20`. Đồng giá khởi điểm theo vùng từ **`15.500 ₫/đơn`** (kích thước khuyến nghị mỗi chiều ≤ 200 cm cho bưu kiện nhẹ).
     - `PR-01`: `INTRA_PROVINCE | MOTORBIKE` (`0 – 20 kg`): `basePrice = 15.500 ₫`, `stepPrice = 0`
     - `PR-02`: `INTRA_PROVINCE | VAN` (`0 – 20 kg`): `basePrice = 15.500 ₫`, `stepPrice = 0`
     - `PR-03`: `INTRA_REGION | TRUCK_2T` (`0 – 20 kg`): `basePrice = 22.000 ₫`, `stepPrice = 0`
     - `PR-09`: `INTER_REGION | VAN` (`0 – 20 kg`): `basePrice = 26.000 ₫`, `stepPrice = 0`
     - `PR-04`: `INTER_REGION | TRUCK_2T` (`0 – 20 kg`): `basePrice = 29.000 ₫`, `stepPrice = 0`
     - `PR-05`: `INTER_REGION | TRUCK_5T` (`0 – 20 kg`): `basePrice = 35.000 ₫`, `stepPrice = 0`
     - `PR-08`: `REMOTE | TRUCK_5T` (`0 – 20 kg`): `basePrice = 39.000 ₫`, `stepPrice = 0`
   - **`HEAVY` (`≥ 20 kg`) — Hàng nặng / Cồng kềnh:** `chargeableWeightKg >= 20`. Theo biểu phí GHN: **`4.000 ₫/kg` cho 20 kg đầu tiên** (`80.000 ₫`), **mỗi kg từ kg thứ 21 trở đi cộng `3.500 ₫/kg`**:
     - `PR-18`: `INTRA_PROVINCE | MOTORBIKE` (`20 – 50 kg`): `basePrice = 80.000 ₫`, `stepUnit = 1`, `stepPrice = 3.500 ₫`
     - `PR-19`: `INTRA_PROVINCE | VAN` (`20 – 800 kg`): `basePrice = 80.000 ₫`, `stepUnit = 1`, `stepPrice = 3.500 ₫`
     - `PR-20`: `INTRA_REGION | TRUCK_2T` (`20 – 2000 kg`): `basePrice = 80.000 ₫`, `stepUnit = 1`, `stepPrice = 3.500 ₫`
     - `PR-21`: `INTER_REGION | VAN` (`20 – 800 kg`): `basePrice = 80.000 ₫`, `stepUnit = 1`, `stepPrice = 3.500 ₫`
     - `PR-22`: `INTER_REGION | TRUCK_2T` (`20 – 2000 kg`): `basePrice = 80.000 ₫`, `stepUnit = 1`, `stepPrice = 3.500 ₫`
     - `PR-23`: `INTER_REGION | TRUCK_5T` (`20 – 10000 kg`): `basePrice = 80.000 ₫`, `stepUnit = 1`, `stepPrice = 3.500 ₫`
     - `PR-24`: `REMOTE | TRUCK_5T` (`20 – 10000 kg`): `basePrice = 95.000 ₫`, `stepUnit = 1`, `stepPrice = 4.000 ₫`
2. **Cách chọn nấc & công thức tính `P_base` đồng nhất Backend + Frontend:**
   - Bước 1: Lấy `volumetricDivisor` từ rule đầu tiên khớp `(pricingModel, zoneType, vehicleType)` (mặc định `5000` cho `ZONE_WEIGHT`, `4000` cho xe tải), tính `volumetricWeightKg` và `chargeableWeightKg`.
   - Bước 2: Tìm rule `ZONE_WEIGHT` khớp `(zoneType, vehicleType)` thỏa `minUnit <= chargeableWeightKg && chargeableWeightKg < maxUnit` (nếu vượt trần `maxUnit` cao nhất trong nhóm thì chọn nấc cao nhất của nhóm đó; giữ thứ tự fallback ưu tiên khớp `minUnit..maxUnit`).
   - Bước 3: Tính `includedWeight = rule.minUnit > 0 ? rule.minUnit : rule.maxUnit`; `extraUnits = Math.ceil(Math.max(0, chargeableWeightKg - includedWeight) / stepUnit)`; `baseFreightFee = basePrice + extraUnits * stepPrice`.
   - Kiểm chứng số học GHN:
     - `5 kg` (< 20 kg), Hàng nhẹ liên miền `TRUCK_2T`: `includedWeight = 20`, `extraUnits = 0` → `baseFreightFee = 29.000 ₫`.
     - `20 kg` (≥ 20 kg), Hàng nặng `TRUCK_2T`: chọn `PR-22` (`20–2000 kg`), `includedWeight = 20`, `extraUnits = 0` → `baseFreightFee = 80.000 ₫` (`20 × 4.000 ₫`).
     - `25 kg` (≥ 20 kg), Hàng nặng `VAN`: `includedWeight = 20`, `extraUnits = 5` → `80.000 + 5 × 3.500 = 97.500 ₫`.

### 2.3. Bảo hiểm khai giá GHN
- Miễn phí khai giá với **`declaredValue <= 1.000.000 ₫`** (trừ hàng `HIGH_VALUE` luôn bật bảo hiểm).
- Khi **`declaredValue > 1.000.000 ₫`** hoặc `cargoType === 'HIGH_VALUE'`: thu `INSURANCE_PCT` (`0,5%`, tối thiểu `15.000 ₫`).

### 2.4. Đồng bộ UI, Seed Idempotent & AI
- `DataSeeder.java`: Nâng cấp idempotent không phá DB dev (`legacyPreGhnUpgradeMap` nâng cấp đúng các rule chưa bị Admin sửa tay sang GHN `/5000` + chèn thêm `PR-18..PR-24` và cập nhật nhãn `INSURANCE_PCT` sang `(>1tr)`). Không sửa Flyway `V1`–`V8`.
- `AdminPricingPage.tsx`: Thêm field `volumetricDivisor` vào modal Thêm/Sửa quy tắc giá để Admin không bị ghi đè `/5000` về `/4000`; cập nhật tab tham chiếu hiển thị cả **GHN Hàng nhẹ & Hàng nặng** lẫn **Vận Tải Lưu Lê**.
- `QuoteEstimatorPage.tsx`, `HomePage.tsx`, `CreateOrderPage.tsx`: Hiển thị badge **"Gói Hàng nhẹ (< 20 kg)"** / **"Gói Hàng nặng (≥ 20 kg)"**, công thức quy đổi động `/{volumetricDivisor}` (`5000` cho `ZONE_WEIGHT`), gợi ý giới hạn bưu kiện nhẹ `≤ 50 kg / ≤ 200 cm`, nhãn khai giá `(> 1tr)`, và bảng tham chiếu GHN + Lưu Lê trên `/uoc-tinh-cuoc`.
- `AiChatbotService.java` & `LogisticsAiToolService.java` & `aiLocalParser.ts`: Cập nhật thông tin nền `/5000`, Hàng nhẹ từ `15.500 ₫` (`< 20 kg`), Hàng nặng `4.000 ₫/kg` 20 kg đầu + `3.500 ₫/kg` từ kg 21, bảo hiểm miễn phí `≤ 1 triệu`.
