# Spec 26 — Chuẩn hóa 34 Đơn vị Hành chính Cấp tỉnh (2026), Bản đồ Google Maps Tươi Sáng & Dữ liệu Bưu cục Thực tế

**Ngày:** 2026-12-31  
**Trạng thái:** Approved (User chọn Phương án A + cơ cấu mới nhất 2026 + bản đồ tươi sáng chuẩn Google Maps + cấm bịa địa chỉ bưu cục)  
**Áp dụng cho:** Toàn hệ thống Super Fast Delivery (Backend Spring Boot + Flyway V9, Frontend React 19, MapLibre GL Maps, AI Copilot & MCP, Bộ kiểm thử).

---

## 1. Bối cảnh & Mục tiêu
Theo **Nghị quyết 202/2025/QH15** (hiệu lực 12/06/2025, vận hành từ 01/07/2025) và cập nhật nâng cấp đô thị năm **2026**, hệ thống hành chính Việt Nam chuyển đổi sang:
1. **34 đơn vị hành chính cấp tỉnh** gồm **9 Thành phố trực thuộc Trung ương** (`Hà Nội`, `Hải Phòng`, `Quảng Ninh`, `Bắc Ninh`, `Huế`, `Đà Nẵng`, `TP. Hồ Chí Minh`, `Đồng Nai`, `Cần Thơ`) và **25 Tỉnh** (`Tuyên Quang`, `Cao Bằng`, `Lai Châu`, `Lào Cai`, `Thái Nguyên`, `Điện Biên`, `Lạng Sơn`, `Sơn La`, `Phú Thọ`, `Hưng Yên`, `Ninh Bình`, `Thanh Hóa`, `Nghệ An`, `Hà Tĩnh`, `Quảng Trị`, `Quảng Ngãi`, `Gia Lai`, `Khánh Hòa`, `Đắk Lắk`, `Lâm Đồng`, `Tây Ninh`, `Đồng Tháp`, `Vĩnh Long`, `An Giang`, `Cà Mau`).
2. **Mô hình chính quyền 2 cấp (bỏ cấp huyện):** Cấp dưới tỉnh thống nhất dùng **Phường/Xã / Đặc khu / Khu vực**, loại bỏ hoàn toàn nhãn lọc `Quận/Huyện` và loại bỏ toàn bộ địa chỉ tổng hợp giả kiểu `"Số X Đường Trung tâm"` / `"Bưu cục Khu vực #k"` / tọa độ `Math.cos`.
3. **Bản đồ phong cách Google Maps tươi sáng & chính xác:** Light Mode sử dụng nguồn Google Maps Roadmap tiếng Việt (`hl=vi&gl=VN` — xanh công viên tươi, sông xanh dương, quốc lộ/cao tốc vàng `CT01`/`CT03`, ranh giới 34 tỉnh mới, hỗ trợ fallback OpenFreeMap Bright & SVG); Dark Mode giữ Carto Dark Matter; luôn giữ lớp chủ quyền **Quần đảo Hoàng Sa (Việt Nam)** & **Quần đảo Trường Sa (Việt Nam)**.

---

## 2. Phương pháp tiếp cận (Phương án A — Chuyển đổi giữ tương thích ngược)
- **Không sửa trực tiếp Flyway `V1`–`V8`.** Thêm migration `V9__migrate_to_34_provinces.sql` bổ sung cột `unit_type VARCHAR(32) NOT NULL DEFAULT 'PROVINCE'` trên `provinces`.
- **Remap an toàn khóa ngoại trước khi dọn 29 tỉnh cũ:** Trong `DataSeeder.java`, ánh xạ toàn bộ bản ghi cũ (`orders`, `driver_profiles`, `saved_addresses`, `shipment_legs`, `manifests`, `hubs`, `users`) từ 29 `province_id` đã sáp nhập sang 34 `province_id` chuẩn mới, đảm bảo không đứt gãy FK trên `backend/.h2data/superfast_dev` hay PostgreSQL 16; sau đó giữ đúng **34 bản ghi** trong bảng `provinces`.
- **Alias tên tỉnh/địa danh cũ (`63 → 34`):** Giữ đầy đủ ánh xạ trong `ProvinceAliasMatcher.java` (BE) và `provinceAliases.ts` / `provinces34.ts` (FE) để các truy vấn cũ như `"Bình Dương"`, `"Vũng Tàu"`, `"Bình Thuận"`, `"Phan Thiết"`, `"Quảng Nam"`, `"Hội An"`, `"Quy Nhơn"`, `"Phú Quốc"` tự động phân giải về đúng đơn vị mới (`TP. Hồ Chí Minh`, `Lâm Đồng`, `Đà Nẵng`, `Gia Lai`, `An Giang`, v.v.).

---

## 3. Dữ liệu Bưu cục Thực tế (Zero Fabrication Policy)
- Sử dụng **nguồn duy nhất** (`src/data/realHubs34.json` đồng bộ `backend/src/main/resources/data/real-hubs-34.json`) xây dựng từ:
  - Điểm bưu cục/bưu điện/chuyển phát thực tế từ **OpenStreetMap (`amenity=post_office`, `office=courier`)** tại Việt Nam.
  - Địa chỉ trụ sở Bưu điện tỉnh / Viettel Post xác minh thực tế từ cổng thông tin chính thức (Lạng Sơn, Sơn La, Điện Biên, Lai Châu, Cao Bằng, Thanh Hóa, Nghệ An, Hà Tĩnh, Quảng Trị...).
  - Làm giàu đường/phường/tỉnh chuẩn qua Nominatim & Photon reverse-geocoding; kiểm tra tọa độ nằm gọn trong đất liền Việt Nam.
- Mỗi đơn vị trong 34 Tỉnh/TP đều có tối thiểu `1` `PROVINCIAL_HUB` (`Kho tổng ...`) và các `POST_OFFICE` thực tế; các bản ghi cũ không còn hợp lệ được chuyển về hub chuẩn tương ứng trước khi deactivate/dọn dẹp để `assigned_hub_id` và `shipment_legs` luôn hợp lệ.

---

## 4. Kiến trúc Bản đồ Google Maps Tươi sáng
- Thay `CARTO_VOYAGER_STYLE` xỉn màu ở `!isDark` trong `VietnamHubMap.tsx` và `VietnamCorridorMap.tsx` bằng **Google Maps Roadmap (`https://mt0..mt3.google.com/vt/lyrs=m&hl=vi&gl=VN&x={x}&y={y}&z={z}`)** chạy qua MapLibre GL raster source + glyph chữ số cluster (`tiles.basemaps.cartocdn.com/fonts/...`), kèm fallback sang `https://tiles.openfreemap.org/styles/bright` và SVG vector khi offline/headless (Vitest `jsdom`).
- Cập nhật `DispatchClusterMap.tsx` chuyển nhãn mẫu từ `Q. CẦU GIẤY` / `Q. ĐỐNG ĐA` sang tên Phường/khu vực thực tế (`P. Cầu Giấy`, `P. Đống Đa`, `P. Hải Châu`, `P. Gia Thụy`…).

---

## 5. Phạm vi Không làm (Non-Goals) & Ràng buộc
- Không thay đổi công thức cước GHN (Spec 25) hay bảng giá Lưu Lê (Spec 24).
- Không xóa/sửa Flyway `V1`–`V8`; không hardcode thông tin `.env` thật trong mã nguồn hay test.
- Mọi địa chỉ bưu cục mới/cập nhật phải có thật trên bản đồ/nguồn công khai; cấm sinh địa chỉ giả `"Số X Đường Trung tâm"`.
