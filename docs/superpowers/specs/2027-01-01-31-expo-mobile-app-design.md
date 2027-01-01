# Spec 31: Super Fast Delivery Mobile App (Expo React Native — Guest, Customer, Driver & Ops Staff)

**Ngày:** 2027-01-01  
**Trạng thái:** Đang chờ người dùng phê duyệt (đã rà soát Builder Check & cập nhật theo yêu cầu *"Admin chỉ để trên Web"*)  
**Phạm vi:** Ứng dụng di động [mobile/](file:///e:/BaiTap/Logistics/mobile) bằng **Expo React Native (TypeScript)** kết nối live tới Backend Spring Boot `:8080` (cộng các REST endpoint mở rộng không đổi schema Flyway V1–V9) + nâng cấp mã QR thật trên Web (`src/utils/barcodeSvg.ts`) để Camera iPhone quét được trực tiếp.

---

## 1. Mục tiêu & Phạm vi Vai trò (Đã chốt)

### Đối tượng phục vụ trên Mobile (4 đối tượng — Admin để trên Web)
1. **Khách công khai (Guest):**
   - Tra cứu vận đơn (`SFD-*`) bằng nhập mã hoặc **quét QR Camera**, bắt buộc 4 số cuối SĐT + CAPTCHA SVG (`SvgXml`), payload luôn được server che PII/COD.
   - Tra cứu mạng lưới **197 bưu cục thuộc 34 Tỉnh/TP** với bản đồ + lọc dấu `/` (`Tỉnh/TP / Phường/Xã`) + GPS *"Vị trí của tôi"*.
   - Công cụ **Ước tính cước 3 chiến lược** (`ZONE_WEIGHT`, `DISTANCE_TIER`, `TRUCK_CHARTER`), chặn `MOTORBIKE` khi `> 20 km`, `> 50 kg`, cạnh `> 80 cm`, `BULKY` hoặc `COLD_CHAIN`.
   - Tin tức logistics & Quản lý tùy chọn Cookie / Lưu trữ phiên (Opt-in).
2. **Khách hàng / Shop / Enterprise (`CUSTOMER`):**
   - Tạo đơn lẻ (kèm AI điền nhanh từ tin nhắn, GPS điểm lấy, ô tìm kiếm `/`, đồng bộ giá Backend), nhập hàng loạt qua CSV file picker / dán dữ liệu (`POST /api/orders/import`).
   - Quản lý vận đơn, xem nhãn **QR chuẩn ISO thật**, sửa người nhận / hủy đơn khi còn `CREATED` hoặc `PICKUP_REQUESTED` (`FR-09`).
   - Sổ địa chỉ CRUD thật trên DB, Ví COD / Hóa đơn / Hạn mức công nợ thật trên DB, Chatbot AI (Gemini 3.8 Flash / Smart NLP + lịch sử).
3. **Tài xế (`DRIVER`):**
   - Bảng việc cần nhận (chặng 1/2/3 B2B2C kèm tóm tắt người gửi/nhận/khối lượng/COD để quyết định nhận chặng).
   - Xác nhận lấy/giao chặng 1–3, chọn tuyến đường thực tế lưu lên Backend, bật/tắt trạng thái sẵn sàng.
   - Giao hàng thành công gắn **GPS (`expo-location`) + chụp ảnh chứng từ e-POD (`expo-camera`) + thu COD**, hoặc báo giao thất bại (`failedAttempts`).
4. **Nhân viên Kho (`OPERATIONS_STAFF`):**
   - **Quét mã vạch/QR bằng Expo Camera:** Quét nhập/xuất kho cho cả đơn thường lẫn luồng B2B2C 3 chặng (`+1 / -1` tồn kho theo thời gian thực).
   - Điều phối B2B2C: duyệt đơn, kiểm định & dán tem, gợi ý kho đích gần khách nhận, quét kiểm định tem kho đích, phát hành chặng cuối.
   - Đóng bảng kê **Manifest** (`SEALED`, `IN_TRANSIT`, `ARRIVED`), xử lý đơn giao thất bại (`< 3/3` hẹn giao lại hoặc kích hoạt hoàn hàng `RETURNING`).
5. **Tài khoản `ADMIN` / `SUPER_ADMIN`:**
   - **Giữ hoàn toàn trên cổng Web** theo yêu cầu người dùng. Nếu đăng nhập bằng tài khoản `ADMIN` / `SUPER_ADMIN` trên mobile, app hiển thị màn hình thông báo chuyển hướng sử dụng cổng Web quản trị (kèm nút sao chép địa chỉ Web & nút đăng xuất), không render chức năng quản trị trên di động.

### Không nằm trong phạm vi (Non-Goals)
- Không đưa màn hình Quản trị (duyệt nhân sự, Sub-Admin, cấu hình giá, CMS banner, AI Key Vault, xóa cache) vào Mobile.
- Không sửa các file migration Flyway `V1`–`V9` (tận dụng 100% bảng & cột DB đã có sẵn).
- Không gắn thư viện native ngoài Expo SDK khiến **Expo Go App Store trên iPhone** không chạy được.
- Không build phát hành binary lên App Store / Google Play trong giai đoạn này.

---

## 2. Các Phương án Kiến trúc đã xem xét (Approaches)

1. **Phương án 1 *(Được chọn)*: Project Expo Router TypeScript độc lập tại `mobile/` + `WebView` MapLibre + Backend REST mở rộng không đổi DB schema**
   - `mobile/` quản lý dependency & Jest TDD riêng (`jest-expo`), không đụng cấu hình Vite/Vitest của Web.
   - Bổ sung REST endpoints cho các bảng/cột vốn đã có trong Entity Java (`saved_addresses`, `cod_settlements`, `invoices`, `manifests`, `shipment_legs.selectedRouteName`, `orders.failedAttempts`) để iPhone và Web chia sẻ dữ liệu DB thật 100%.
   - Nâng cấp `src/utils/barcodeSvg.ts` sinh **QR chuẩn ISO/IEC 18004 thật** để Camera iPhone quét được trực tiếp nhãn trên màn hình Web.
2. **Phương án 2: Monorepo workspaces chia sẻ code qua symlink** — Loại vì dễ lỗi Metro trên Windows và ảnh hưởng cấu hình test Web.
3. **Phương án 3: WebView wrapper bọc URL Web** — Loại vì trải nghiệm web bóp nhỏ, mất Bottom Tabs native, mất Camera scan & `SecureStore`.

---

## 3. Quyết định Thiết kế do Builder Check làm rõ (Calls Made)

| Hạng mục | Quyết định chốt | Ghi chú |
|----------|-----------------|---------|
| **Chế độ Offline khi mất Backend** | Chỉ giữ **Bản đồ 197 bưu cục 34 tỉnh & Ước tính cước mặc định** chạy bằng dữ liệu tĩnh đi kèm bundle; hiển thị Offline Banner & nút Thử lại. Không port `seed.ts` đăng nhập/giả lập offline để bảo đảm Backend DB là nguồn chân lý duy nhất. | Đề xuất kỹ thuật mặc định |
| **API Backend mở rộng** | Thêm 2 controller không phá vỡ (`CustomerPortalController`, `OpsDriverWorkflowController`) và bổ sung `orderSummaries` vào `GET /api/b2b2c/sync`, tận dụng hoàn toàn Entity/Repository sẵn có (`V1–V9`). | Để iPhone & Web đồng bộ DB thật 100% |
| **Mã QR thật trên Web** | Dùng thư viện thuần JS `qrcode` (hoặc encoder chuẩn ISO/IEC 18004) trong `src/utils/barcodeSvg.ts` và Mobile, giữ nguyên signature `generateQrMatrix(code, size?)` để các test Web hiện có vẫn PASS. | Để Camera iPhone quét thật từ màn hình Web |
| **Chứng từ e-POD Camera** | Tài xế chụp ảnh bằng `expo-camera`, preview ngay trên UI và đính metadata tên/thời gian ảnh kèm tọa độ `expo-location` vào `DeliverRequest.podNote` (`[e-POD Camera ...]`), không đổi hợp đồng `DeliverRequest`. | Tránh sửa DB / Flyway |

---

## 4. Hợp đồng Backend Bổ sung (Không sửa Flyway V1–V9)

- **`CustomerPortalController` (`@PreAuthorize("hasRole('CUSTOMER')")`):**
  - `GET /api/customer/addresses`, `POST /api/customer/addresses`, `PUT /api/customer/addresses/{id}`, `PATCH /api/customer/addresses/{id}/default`, `DELETE /api/customer/addresses/{id}` (kiểm tra ownership `customerId == principal.getId()`, giới hạn quyền IDOR `403`).
  - `GET /api/customer/wallet` — trả thông tin `CustomerProfileEntity` (`tier`, `discountRate`, `creditLimit`, `currentDebt`, `bankName`, `maskedBankAccount`), danh sách `CodSettlementEntity` của chính khách đó, và danh sách `InvoiceEntity` B2B (kèm endpoint `POST /api/customer/invoices/{id}/pay-mock` để đóng hóa đơn công nợ B2B).
- **`OpsDriverWorkflowController`:**
  - `DRIVER`:
    - `PATCH /api/driver/availability` (`{ available: boolean }`)
    - `POST /api/driver/legs/{legId}/route` (`{ selectedRouteName, selectedDistanceKm, selectedEtaMinutes }`) — chỉ tài xế đang giữ chặng mới được cập nhật (`403` nếu không phải).
    - `POST /api/driver/orders/{orderId}/fail` (`{ reason, note }`) — tăng `failedAttempts` (`+1`), chuyển `status = DELIVERY_FAILED`, ghi `order_status_history`.
  - `OPERATIONS_STAFF` / `ADMIN`:
    - `POST /api/ops/scan` (`{ waybillCode, mode: 'INBOUND' | 'OUTBOUND' }`) — quét chuyển trạng thái kho chuẩn cho cả đơn thường chưa vào B2B2C.
    - `GET /api/ops/manifests`, `POST /api/ops/manifests` (từ các đơn đang sẵn sàng xuất bến tại kho, kiểm tra tải trọng/thể tích xe & loại trừ đơn đã hủy), `POST /api/ops/manifests/{id}/seal`, `POST /api/ops/manifests/{id}/arrive`.
    - `POST /api/ops/orders/{orderId}/reschedule` (chặn `400` nếu `failedAttempts >= 3`) và `POST /api/ops/orders/{orderId}/return` (chuyển `RETURNING`).
- **`B2b2cRelayService.syncSnapshot`:** Trả thêm map `orderSummaries` (ẩn bớt trường nhạy cảm không cần thiết cho tài xế chưa nhận đơn) gắn theo `orderId` của các `legs` trả về trong `/api/b2b2c/sync`.

---

## 5. Kiến trúc Mobile App (`mobile/` — Expo Go SDK Tương thích 100%)

- **Công nghệ cốt lõi:** `expo`, `expo-router`, `expo-camera`, `expo-location`, `expo-secure-store`, `@react-native-async-storage/async-storage`, `expo-document-picker`, `expo-clipboard`, `expo-haptics`, `react-native-svg` (`SvgXml` render SVG CAPTCHA + QR/Barcode), `react-native-webview` (MapLibre GL Google Bright/Night `apistyle` + SVG fallback), `lucide-react-native`, `react-hook-form`, `@hookform/resolvers`, `zod`, `qrcode`.
- **Kết nối đa mạng thông minh (`apiBaseUrlResolver.ts`):**
  1. Override người dùng nhập trong Cài đặt.
  2. Tự suy ra IP LAN của PC chạy Metro (`Constants.expoConfig?.hostUri` → `http://<LAN_IP>:8080`, trên `Pixel_4_API_30` dùng `http://10.0.2.2:8080`).
  3. Dự phòng Tailscale Funnel HTTPS (`https://msi.tail49f141.ts.net`).
  - Có nút **"Kiểm tra kết nối (`/api/public/ai-status`)"** báo trạng thái rõ ràng bằng tiếng Việt.
- **Quyền riêng tư Opt-in (`Spec 29`):**
  - `ESSENTIAL_ONLY` / `UNDECIDED`: JWT & user session giữ trong RAM (`memoryStore`), đóng hẳn app sẽ đăng xuất; Theme & lịch sử AI không lưu dài hạn.
  - `ACCEPTED_ALL` / `CUSTOM`: Lưu JWT trong `expo-secure-store`, tối ưu hóa (Dark Mode, lịch sử AI) lưu `AsyncStorage`. Rút lại bất kỳ lúc nào → xóa khóa dài hạn ngay lập tức.
- **UI/UX Tokens & Form (`Spec 27`, `Spec 28`, `Spec 30`):**
  - Light (`#F8FAFC` / `#FFFFFF` / `#0F4C81` / `#F97316`) & Midnight Dark (`#0B1120` / `#111827` / `#60A5FA` / `#FB923C`) đồng bộ WebWebView Google Night Mode (`apistyle`).
  - Nhãn trường bắt buộc luôn có dấu `*` đỏ (`FormLabel required`); tất cả form dùng React Hook Form + Zod (`onBlur`, `onSubmit`, `.trim()`, `applyBackendFieldErrors`), tuyệt đối không có nút Demo Login.
  - Bộ lọc địa điểm dùng `<ProvinceWardSlashInput />` hỗ trợ gõ `Tỉnh/TP / Phường/Xã` + alias 63 → 34 tỉnh.

---

## 6. Cấu trúc Route (`mobile/app/`)

- `_layout.tsx`: Root Providers (BackendUrl, Theme, CookieConsent, Auth/AppContext, Banner Opt-in).
- `(public)/_layout.tsx`: `index` (Trang chủ), `tracking` (Quét QR + 4 số SĐT + CAPTCHA), `hubs` (Bản đồ 197 bưu cục + GPS + tìm kiếm `/`), `quote` (3 chiến lược + chặn xe máy), `login` (chuyển sang `(auth)` hoặc tab Tài khoản), `news/[slug]`, `cookie-policy`.
- `(auth)/`: `login.tsx`, `register.tsx` (3 tab `CUSTOMER` / `DRIVER` / `OPERATIONS_STAFF`), `forgot-password.tsx` (OTP Gmail 2 bước).
- `(customer)/_layout.tsx`: `index`, `orders/index`, `orders/create`, `orders/import`, `addresses`, `cod`, `ai-chat`, `settings`.
- `(driver)/_layout.tsx`: `index` (Chặng chờ nhận & đang phụ trách), `active` (Chọn tuyến bản đồ + Check-in + e-POD Camera + GPS + Giao/Thất bại), `history`, `settings`.
- `(ops)/_layout.tsx`: `index` (Quét Camera & Kho B2B2C), `dispatch` (Đóng Manifest & Luồng 3 chặng), `failed-orders` (Hẹn giao lại / Hoàn hàng), `settings`.
- `admin-web-only.tsx`: Màn thông báo dành riêng khi tài khoản `ADMIN` / `SUPER_ADMIN` đăng nhập trên Mobile, hướng dẫn dùng cổng Web & cho phép đăng xuất / đổi tài khoản.
- `settings.tsx`: Cài đặt URL Backend (`Auto LAN` / `Tailscale` / `Emulator` / `Tùy chỉnh`), kiểm tra kết nối, đổi Sáng/Tối, Cài đặt Cookie, Đổi mật khẩu.

---

## 7. Tiêu chí Nghiệm thu (Acceptance Criteria)

1. Backend mở rộng pass toàn bộ test cũ (`53/53`) cộng bộ test mới cho `CustomerPortalController`, `OpsDriverWorkflowController`, `B2b2c sync orderSummaries` (đặc biệt test IDOR `403`, rate limit & rule `< 3/3` failed attempts).
2. Web nâng cấp `barcodeSvg.ts` sinh QR chuẩn ISO thật vẫn giữ Web `npm test` (116/116) và `npm run build` PASS 100%.
3. Mobile (`mobile/`) chạy `npm test` (Jest TDD) PASS toàn bộ (Domain parity, Auth, Opt-in storage RAM vs SecureStore, Red `*`, `/` search, Customer, Driver, Ops, Admin Web-only gate).
4. Chạy test thành công trên **Android Emulator `Pixel_4_API_30`** (chụp ảnh kiểm tra màn hình thực tế) và bật **Expo Dev Server (`npx expo start --lan`)** hiện mã QR cho **iPhone Expo Go** quét kết nối vào Backend!
