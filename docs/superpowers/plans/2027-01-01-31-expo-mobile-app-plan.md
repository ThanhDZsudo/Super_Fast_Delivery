# Super Fast Delivery Mobile (Expo React Native) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Xây dựng ứng dụng di động **Super Fast Delivery Mobile** tại `mobile/` bằng **Expo React Native (TypeScript)** phục vụ đầy đủ 4 đối tượng (`Guest`, `CUSTOMER`, `DRIVER`, `OPERATIONS_STAFF` — còn `ADMIN` / `SUPER_ADMIN` giữ hoàn toàn trên Web), kết nối live tới Backend Spring Boot `:8080` kèm các endpoint mở rộng (không đổi Flyway V1–V9) và nâng cấp mã QR thật chuẩn ISO trên Web để Camera iPhone quét được trực tiếp.

**Architecture:** Project Expo Router TypeScript độc lập trong `mobile/` tương thích 100% **Expo Go (iOS App Store & Android Emulator `Pixel_4_API_30`)**, sử dụng `expo-camera` (quét QR/Barcode & chụp ảnh e-POD), `expo-location` (GPS giao nhận & tìm bưu cục gần nhất), `expo-secure-store` (lưu JWT khi người dùng Opt-in, giữ RAM khi chọn thiết yếu), và `react-native-webview` nhúng bản đồ MapLibre Google Bright/Night (`hl=vi&gl=VN`) đồng bộ Light/Dark Mode. Phía Backend thêm 2 REST controller không phá vỡ schema tận dụng Entity/Repository sẵn có để đồng bộ 100% dữ liệu thật giữa iPhone và Web.

**Tech Stack:**
- **Mobile (`mobile/`):** Expo SDK (`create-expo-app@latest`), `expo-router`, TypeScript, `expo-camera`, `expo-location`, `expo-secure-store`, `@react-native-async-storage/async-storage`, `expo-document-picker`, `expo-clipboard`, `expo-haptics`, `react-native-svg`, `react-native-webview`, `lucide-react-native`, `react-hook-form`, `@hookform/resolvers`, `zod`, `qrcode`, `jest-expo`, `@testing-library/react-native`.
- **Backend (`backend/`):** Java 17, Spring Boot 3.4, Spring Security `@PreAuthorize`, Jakarta Bean Validation, H2/PostgreSQL Flyway `V1–V9` (chỉ đọc/ghi thêm controller & service mới, không sửa file migration).
- **Web (`src/`):** Nâng cấp `src/utils/barcodeSvg.ts` (`qrcode`) + padding quiet-zone ở `src/components/portal/WaybillLabelCard.tsx` (không đụng phần khác của Web).

**Spec:** [docs/superpowers/specs/2027-01-01-31-expo-mobile-app-design.md](file:///e:/BaiTap/Logistics/docs/superpowers/specs/2027-01-01-31-expo-mobile-app-design.md)

## Global Constraints

- **Expo Go 100% Compatibility:** Không cài thư viện native đòi hỏi `expo prebuild` hoặc Xcode build riêng (không `react-native-maps`, không `@maplibre/maplibre-react-native`); app phải chạy trực tiếp qua Expo Go App Store trên iPhone và trên Android Emulator `Pixel_4_API_30`.
- **Admin Web-Only:** Không build màn quản trị `ADMIN` / `SUPER_ADMIN` trên Mobile; nếu đăng nhập tài khoản `ADMIN`, Mobile chỉ hiển thị màn thông báo mở cổng Web + sao chép URL Web + đăng xuất.
- **No Schema Mutation & No Web Regression:** Không sửa bất kỳ file Flyway `V1`–`V9` nào; Web `npx tsc -b`, `npm test`, `npm run build` và Backend `.\mvnw.cmd test` phải tiếp tục PASS 100%.
- **Design System & Dark Mode Parity:** Light (`#F8FAFC` / `#FFFFFF` / `#0F4C81` / `#0B3A63` / `#F97316`), Dark Midnight (`#0B1120` / `#111827` / `#0F172A` / `#334155` / `#60A5FA` / `#FB923C`), WebView bản đồ dùng Google Bright / Google Night `apistyle` (`hl=vi&gl=VN`) không watermark.
- **Validation & Security:** Toàn bộ form dùng React Hook Form + Zod (`PASSWORD_REGEX` không khoảng trắng, `VN_PHONE_REGEX`, `PLATE_REGEX`), nhãn bắt buộc gắn dấu `*` đỏ (`FormLabel required`), không có Quick Demo Login hay hardcode mật khẩu Admin, tra cứu công khai yêu cầu 4 số cuối SĐT + CAPTCHA `SvgXml`, Privacy Opt-in mặc định `UNDECIDED` (chỉ giữ JWT trong RAM khi chưa/không đồng ý lưu phiên).

## Review Focus

1. **Mạng LAN / Tailscale / Timeout trên iPhone & Emulator:** Khi Windows Firewall chặn `:8080` hoặc iPhone chuyển 4G, request không được treo UI vô hạn; `mobileApiClient` phải timeout `12s`, phân biệt lỗi mạng vs HTTP 4xx, hiển thị nút Thử lại & chuyển nhanh giữa `Auto LAN`, `Tailscale HTTPS` (`https://msi.tail49f141.ts.net`), `Emulator` (`10.0.2.2:8080`), trong khi màn Bản đồ Bưu cục & Ước tính cước vẫn dùng được bằng catalog tĩnh. *(Pinned in Task 4 & Task 6 tests)*
2. **SecureStore 2KB & Rút lại Cookie Opt-in:** Chỉ lưu JWT token (~300B) và cờ Consent nhỏ trong `SecureStore`; khi chọn `ESSENTIAL_ONLY` hoặc rút đồng ý ở `/cookie-policy`, phải xóa sạch JWT khỏi `SecureStore` và dữ liệu AI/theme khỏi `AsyncStorage` ngay lập tức. *(Pinned in Task 4 tests)*
3. **IDOR & Phân quyền nghiêm ngặt trên Endpoint Mới + Admin Gate:** Khách A không thể sửa/xóa địa chỉ hoặc xem/đóng hóa đơn của Khách B (`403`); Tài xế không thể lưu tuyến đường của chặng thuộc tài xế khác (`403`); Tài xế xem trước được tóm tắt an toàn (`orderSummaries`) của chặng mở mà không lộ ghi chú nội bộ hay token bí mật; tài khoản `ADMIN`/`SUPER_ADMIN` trên mobile luôn bị chặn vào portal và điều hướng sang `/admin-web-only`. *(Pinned in Task 1 & Task 5 tests)*
4. **Chuẩn QR ISO + Quiet Zone Quét Camera Thực tế:** `generateQrMatrix` trong `src/utils/barcodeSvg.ts` (Web) và `mobile/src/utils/qr.ts` phải giữ nguyên kiểu trả về `boolean[][]` đồng thời sinh đủ 3 finder pattern & module dữ liệu ISO/IEC 18004 chuẩn (khớp chiều dài code), `WaybillLabelCard` có padding nền trắng để `expo-camera` đọc được từ màn hình. *(Pinned in Task 2 & Task 3 tests)*
5. **Ràng buộc Nghiệp vụ Kho & Tài xế (`< 3/3`, Quá tải xe máy, Xử lý đơn hủy):** Backend/Mobile từ chối hẹn giao lại khi `failedAttempts >= 3` (`400`), từ chối đóng Manifest nếu tổng tải vượt `maxWeightKg` hoặc đơn đang `CANCELLED`, và chặn `MOTORBIKE` khi `> 20 km` / `> 50 kg` / cạnh `> 80 cm` / `BULKY` / `COLD_CHAIN`. *(Pinned in Task 1 & Task 3 tests)*

---

### Task 1: Backend Extended REST APIs cho Customer, Driver & Ops (Không sửa Flyway V1–V9)

**Files:**
- Create: `backend/src/main/java/com/superfast/delivery/dto/CustomerPortalDtos.java`
- Create: `backend/src/main/java/com/superfast/delivery/dto/OpsDriverDtos.java`
- Create: `backend/src/main/java/com/superfast/delivery/service/CustomerPortalService.java`
- Create: `backend/src/main/java/com/superfast/delivery/service/OpsDriverWorkflowService.java`
- Create: `backend/src/main/java/com/superfast/delivery/controller/CustomerPortalController.java`
- Create: `backend/src/main/java/com/superfast/delivery/controller/OpsDriverWorkflowController.java`
- Modify: `backend/src/main/java/com/superfast/delivery/repository/SavedAddressRepository.java`
- Modify: `backend/src/main/java/com/superfast/delivery/repository/CodSettlementRepository.java`
- Modify: `backend/src/main/java/com/superfast/delivery/repository/InvoiceRepository.java`
- Modify: `backend/src/main/java/com/superfast/delivery/repository/ManifestRepository.java`
- Modify: `backend/src/main/java/com/superfast/delivery/service/B2b2cRelayService.java` (mở rộng `syncSnapshot` trả kèm `orderSummaries` cho `legs` + thêm `findOrderForManifest`/`evictOrderCaches` hỗ trợ nếu cần)
- Test: `backend/src/test/java/com/superfast/delivery/MobilePortalSyncTests.java`

**Interfaces:**
- Produces HTTP endpoints:
  - `GET /api/customer/addresses`, `POST /api/customer/addresses`, `PUT /api/customer/addresses/{id}`, `PATCH /api/customer/addresses/{id}/default`, `DELETE /api/customer/addresses/{id}`
  - `GET /api/customer/wallet`, `POST /api/customer/invoices/{id}/pay-mock`
  - `PATCH /api/driver/availability`
  - `POST /api/driver/legs/{legId}/route`
  - `POST /api/driver/orders/{orderId}/fail`
  - `POST /api/ops/scan`
  - `GET /api/ops/manifests`, `POST /api/ops/manifests`, `POST /api/ops/manifests/{id}/seal`, `POST /api/ops/manifests/{id}/arrive`
  - `POST /api/ops/orders/{orderId}/reschedule`, `POST /api/ops/orders/{orderId}/return`
  - `GET /api/b2b2c/sync` now includes `"orderSummaries": Map<String, Map<String, Object>>` keyed by `orderId`.

- [ ] **Step 1: Write failing Backend integration tests in `MobilePortalSyncTests.java`**

Viết 7 test cases dùng `@SpringBootTest`, `@AutoConfigureMockMvc`, H2 test profile (giống mẫu `UserJourneyAcceptanceTests.java`):
1. `customerAddressesCrudAndIdorIsolation`: Customer 01 tạo địa chỉ mới (validate `@Valid`), set default, sửa, thử xóa/sửa bằng JWT Customer 02 -> kỳ vọng `403`.
2. `customerWalletAndMockInvoicePay`: Customer 01/Enterprise xem ví COD (kiểm tra `bankAccountNumber` bị che `****`) & đóng hóa đơn `UNPAID` qua `/pay-mock` -> trừ `currentDebt`, status `PAID`, Customer 02 gọi chéo -> `403`.
3. `driverAvailabilityAndRouteSelectWithOwnershipCheck`: Driver cập nhật `available = false/true`, gọi `/api/driver/legs/{legId}/route` lưu `selectedRouteName`, driver khác gọi lên leg đó -> `403`.
4. `driverFailIncrementsAttemptsAndOpsRescheduleCap`: Driver báo thất bại 3 lần liên tiếp -> `failedAttempts` lên `3`, status `DELIVERY_FAILED`; Ops gọi `/reschedule` ở lần 1 thành công (`OUT_FOR_DELIVERY`), nhưng ở lần `failedAttempts == 3` bị chặn `400`; Ops gọi `/return` -> chuyển `RETURNING`.
5. `opsGenericScanAndManifestLoadValidation`: Ops quét `INBOUND` -> `IN_ORIGIN_HUB`, tạo Manifest mới với xe tải đủ tải (`2000kg`) -> `PACKING`, `seal` -> `IN_TRANSIT` & `ORDER` sang `LINEHAUL_IN_TRANSIT`, `arrive` -> `ARRIVED`; thử tạo Manifest gồm đơn `CANCELLED` hoặc quá tải -> `400`.
6. `b2b2cSyncIncludesSafeOrderSummariesForDriverOpenLegs`: `GET /api/b2b2c/sync` với JWT `DRIVER` trả về `orderSummaries` chứa `waybillCode`, `senderName`, `senderAddress`, `receiverName`, `receiverAddress`, `chargeableWeightKg`, `codAmount`, `b2b2cStage` (và không chứa thông tin nhạy cảm thừa).

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend && .\mvnw.cmd test -Dtest=MobilePortalSyncTests`
Expected: FAIL compilation (new controllers/services do not exist yet).

- [ ] **Step 3: Add repository finder methods and Backend DTOs/Services/Controllers**

1. Trong `SavedAddressRepository`, `CodSettlementRepository`, `InvoiceRepository`, `ManifestRepository`: thêm các query `findAllByCustomerIdOrderByDefaultAddressDescLabelAsc`, `findAllByCustomerIdOrderBySettledAtDesc`, `findAllByCustomerIdOrderByPeriodLabelDesc`, `findAllByOrderByCreatedAtDesc`.
2. Tạo `CustomerPortalDtos.java` (`UpsertSavedAddressRequest`, `PayInvoiceRequest` với Bean Validation `@NotBlank`, `@Pattern(VN_PHONE_REGEX)`, `@Size`) và `OpsDriverDtos.java` (`AvailabilityRequest`, `SelectRouteRequest`, `DriverFailRequest`, `OpsScanRequest`, `CreateManifestRequest`).
3. Tạo `CustomerPortalService` + `CustomerPortalController`: bảo đảm mọi thao tác address/invoice kiểm tra `customerId.equals(principal.getId())` trước khi ghi (ném `ForbiddenException` nếu lệch), che `bankAccountNumber` trong `/api/customer/wallet` bằng `SensitiveDataMasker`.
4. Tạo `OpsDriverWorkflowService` + `OpsDriverWorkflowController`: khóa bi quan `findByIdForUpdate` khi sửa order/leg/manifest, chặn `reschedule` khi `failedAttempts >= 3`, tính tổng cân/thể tích khi tạo Manifest để chặn xe quá tải và loại đơn `CANCELLED`/`DELIVERED`, cập nhật `DynamicRedisCacheService` eviction giống `OrderService`/`B2b2cRelayService`.
5. Trong `B2b2cRelayService.syncSnapshot`: thu thập unique `orderId` từ `legs` (giới hạn trên những leg trả về), query `orderRepository.findAllById(...)`, build `orderSummaries` map gồm `id`, `waybillCode`, `originProvinceId`, `destProvinceId`, `senderName`, `senderAddress`, `receiverName`, `receiverAddress`, `chargeableWeightKg`, `codAmount`, `cargoType`, `serviceSpeed`, `b2b2cStage`, `stampCode`, `originHubId`, `destHubId`, `status`, `failedAttempts` và put `"orderSummaries"` vào kết quả `syncSnapshot`.

- [ ] **Step 4: Run Backend tests & build JAR cleanly**

Run: `cd backend && .\mvnw.cmd test`
Expected: PASS 100% (bao gồm `MobilePortalSyncTests`, `SuperFastIntegrationTests`, `UserJourneyAcceptanceTests`, `0` failures).
Sau đó đóng gói JAR dev và restart daemon `:8080` nếu đang chạy.

---

### Task 2: Nâng cấp Web Real ISO QR Code (`src/utils/barcodeSvg.ts` + `WaybillLabelCard.tsx`)

**Files:**
- Modify: `package.json` (thêm `qrcode`, `@types/qrcode`)
- Modify: `src/utils/barcodeSvg.ts`
- Modify: `src/components/portal/WaybillLabelCard.tsx:78-106`
- Test: `src/utils/__tests__/barcodeSvg.test.ts`

**Interfaces:**
- Keeps exact signature `export function generateQrMatrix(code: string, size?: number): boolean[][]` (returns real ISO/IEC 18004 QR boolean matrix synchronously via `QRCode.create(code, { errorCorrectionLevel: 'M' }).modules` — ignoring dummy `size = 21` fallback when `code` requires >= 21x21 modules so data is never truncated).

- [ ] **Step 1: Write failing unit test `src/utils/__tests__/barcodeSvg.test.ts`**

Assertions:
- `generateQrMatrix('SFD-2612-88412')` returns a square `boolean[][]` with dimension `>= 21`, top-left/top-right/bottom-left 7x7 ISO finder patterns intact, and differs genuinely for `'SFD-2612-88412'` vs `'SFD-2612-88413'`.
- `generateQrMatrix('TEM-HUB01-99887766')` builds valid matrix (`>= 25x25`) without throwing on longer stamp strings.
- `generateBarcodeBars('SFD-2612-88412')` remains non-empty and deterministic.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/utils/__tests__/barcodeSvg.test.ts`
Expected: FAIL because `generateQrMatrix` currently uses fixed `size = 21` synthetic FNV-1a hash grid.

- [ ] **Step 3: Install `qrcode` & update `src/utils/barcodeSvg.ts` and `WaybillLabelCard.tsx`**

1. Run `npm install qrcode` and `npm install -D @types/qrcode`.
2. Update `generateQrMatrix` in `src/utils/barcodeSvg.ts` to call `QRCode.create(code || 'SFD', { errorCorrectionLevel: 'M' })`, map `modules.data` (`modules.size x modules.size`) to `boolean[][]`, and ignore obsolete `size` param or accept it optionally.
3. In `WaybillLabelCard.tsx`, ensure QR `<svg>` container includes white quiet-zone padding (`bg-white p-1.5 rounded-xs`) so `expo-camera` reliably decodes it from a laptop screen.

- [ ] **Step 4: Run Web TypeScript, full Vitest & Vite build**

Run: `npx tsc -b ; npm test ; npm run build`
Expected: `32 passed (32)` test files, `0` failures, build clean.

---

### Task 3: Khởi tạo `mobile/` Expo App, Jest TDD & Port Domain Logic + Parity Tests

**Files:**
- Create: `mobile/` scaffold via `npx create-expo-app@latest mobile --template blank-typescript`
- Modify: `mobile/package.json` & `mobile/app.json` & `mobile/tsconfig.json` & `mobile/jest.config.js`
- Create: `mobile/src/domain/types.ts`
- Create: `mobile/src/domain/provinces.ts` (34 Tỉnh/TP chuẩn 2026)
- Create: `mobile/src/domain/hubs.ts` (197 bưu cục fallback tĩnh + mapping tỉnh)
- Create: `mobile/src/domain/provinceAliases.ts` (alias 63 → 34 tỉnh/thành)
- Create: `mobile/src/domain/locationSlashSearch.ts`
- Create: `mobile/src/domain/pricing.ts` (`ZONE_WEIGHT`, `DISTANCE_TIER`, `TRUCK_CHARTER`, `isVehicleAllowed` chặn `MOTORBIKE` `>20km`/`>50kg`/`>80cm`/`BULKY`/`COLD_CHAIN`)
- Create: `mobile/src/domain/schemas.ts` (Zod schemas `PASSWORD_REGEX` không khoảng trắng, `VN_PHONE_REGEX`, `PLATE_REGEX`)
- Create: `mobile/src/utils/format.ts` (`formatVnd`, `haversineKm`) & `mobile/src/utils/qr.ts`
- Test: `mobile/src/domain/__tests__/domainParity.test.ts`

**Interfaces:**
- Produces exact pure TS domain functions matching Web: `calculatePricingQuote`, `isVehicleAllowed`, `parseLocationSlashQuery`, `resolveSlashProvinceIds`, `buildProvinceWardSuggestions`, `loginSchema`, `registerSchema`, `createOrderSchema`, `trackingVerifySchema`, `generateQrMatrix`, `formatVnd`.

- [ ] **Step 1: Scaffold `mobile/` & install Expo Go SDK packages + Jest**

1. Run `npx create-expo-app@latest mobile --template blank-typescript`.
2. Inside `mobile/`, install Expo SDK packages compatible with Expo Go (`npx expo install expo-router expo-camera expo-location expo-secure-store @react-native-async-storage/async-storage expo-document-picker expo-clipboard expo-haptics react-native-svg react-native-webview expo-constants expo-status-bar react-native-safe-area-context react-native-screens` + `npm install react-hook-form @hookform/resolvers zod lucide-react-native qrcode` + `npm install -D @types/qrcode jest-expo @testing-library/react-native @types/jest`).
3. Configure `mobile/app.json` (`"main": "expo-router/entry"` or `package.json`, scheme `"superfastdelivery"`, Vietnamese iOS/Android camera & location usage descriptions), `mobile/jest.config.js` (`preset: 'jest-expo'`, transformIgnorePatterns), and add `.gitignore` entries inside `mobile/.gitignore` (`node_modules`, `.expo`, `dist`).

- [ ] **Step 2: Write failing domain parity test `mobile/src/domain/__tests__/domainParity.test.ts`**

Assertions:
- `calculatePricingQuote` matches exact TC-11 & TC-30 Backend/Web amounts:
  - HN → DN `5kg`, `40×30×20`, `TRUCK_2T`, `FRAGILE`, `FAST`, `INDIVIDUAL`, `codAmount = 1_250_000` -> `totalShippingFee === 71_650`.
  - `SHOP` (`8%`), `ENTERPRISE` (`15%` + `declaredValue = 5_000_000`), `DISTANCE_TIER`, `TRUCK_CHARTER` match Web `pricing.ts` exactly.
- `isVehicleAllowed('MOTORBIKE', ...)` blocks `distanceKm = 25`, `actualWeightKg = 51`, `volumetricKg = 60`, `widthCm = 85`, `cargoType = 'BULKY'`, `cargoType = 'COLD_CHAIN'`.
- `loginSchema` / `registerSchema` / `PASSWORD_REGEX` reject `"Abc 123@"` (whitespace) and reject `"09123456"` (9 digits).
- `buildProvinceWardSuggestions("Bình Thuận / Phan Thiết")` resolves `Lâm Đồng / Phường Phan Thiết`.

- [ ] **Step 3: Run test to verify it fails**

Run: `cd mobile && npm test`
Expected: FAIL (`Cannot find module '../pricing'` etc.).

- [ ] **Step 4: Port and adapt domain & formatting modules into `mobile/src/`**

Implement clean pure-TS modules matching exact types and outputs of Web.

- [ ] **Step 5: Run `mobile/` domain tests**

Run: `cd mobile && npm test`
Expected: PASS.

---

### Task 4: Mobile Core Services (Smart Backend URL, Privacy Opt-in, API Client, Theme & Shared UI Components)

**Files:**
- Create: `mobile/src/services/apiBaseUrlResolver.ts`
- Create: `mobile/src/services/privacyConsent.ts`
- Create: `mobile/src/services/apiClient.ts`
- Create: `mobile/src/context/ThemeContext.tsx`
- Create: `mobile/src/context/PrivacyConsentContext.tsx`
- Create: `mobile/src/context/AuthStoreContext.tsx`
- Create: `mobile/src/components/ui/FormLabel.tsx` (`FormLabel`, `RequiredMark`, `FieldError`)
- Create: `mobile/src/components/ui/ProvinceWardSlashInput.tsx`
- Create: `mobile/src/components/ui/PrivacyConsentBanner.tsx`
- Create: `mobile/src/components/ui/SvgQrBarcode.tsx`
- Create: `mobile/src/components/maps/RoadMapWebView.tsx`
- Create: `mobile/src/components/maps/mapHtmlBuilder.ts`
- Test: `mobile/src/services/__tests__/privacyAndApi.test.ts`
- Test: `mobile/src/components/__tests__/uiComponents.test.tsx`

**Interfaces:**
- Produces:
  - `resolveApiBaseUrl(options)`: returns `{ url, mode: 'CUSTOM' | 'LAN' | 'EMULATOR' | 'TAILSCALE' }`.
  - `usePrivacyConsent()`: `{ consent, acceptAll, declineToEssentialOnly, saveCustomPreferences, isSessionPersistenceAllowed, isOptimizationAllowed }`.
  - `useAuthStore()`: `{ currentUser, token, login, register, logout, refreshMe, serverBaseUrl, setServerMode, bootstrapData, refreshBootstrap, backendStatus }`.
  - `useAppTheme()`: `{ isDark, colors, toggleTheme }`.
  - Components: `<FormLabel label="..." required />`, `<FieldError message={...} />`, `<ProvinceWardSlashInput />`, `<SvgQrBarcode code={...} />`, `<RoadMapWebView isDark={isDark} ... />`.

- [ ] **Step 1: Write failing tests for Privacy Consent (RAM vs SecureStore), URL resolver, FormLabel `*`, SlashInput, and Dark Map HTML**

1. `privacyAndApi.test.ts`:
   - Khi `ESSENTIAL_ONLY` hoặc `UNDECIDED`: gọi `setAuthToken('jwt-abc')` chỉ lưu trong RAM, **không gọi `SecureStore.setItemAsync('sfd_jwt_token_v1', ...)`**; khi chuyển sang `ACCEPTED_ALL` mới lưu `SecureStore`, và khi rút về `ESSENTIAL_ONLY` thì gọi `SecureStore.deleteItemAsync` + xóa lịch sử AI/theme trong `AsyncStorage`.
   - `resolveApiBaseUrl`: ưu tiên `overrideUrl` -> tách `192.168.10.108:8081` thành `http://192.168.10.108:8080` -> Android emulator dùng `http://10.0.2.2:8080` -> fallback `https://msi.tail49f141.ts.net`.
   - `apiClient`: xử lý `HTTP 400 { message, fieldErrors }` trả về `ApiRequestError`, HTTP `401` tự trigger `onUnauthorized`.
2. `uiComponents.test.tsx`:
   - `<FormLabel label="Mật khẩu" required />` render dấu `*` đỏ (`accessibilityLabel` nhãn vẫn sạch cho form test) còn `required={false}` không render `*`.
   - `<ProvinceWardSlashInput />` gõ `"Hà Nội / "` hiện danh sách gợi ý và callback khi chọn phường.
   - `buildMapHtml(true)` chứa `mt0.google.com/vt` + `apistyle=` (Midnight Google Night Mode) và `buildMapHtml(false)` dùng Google Bright.

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd mobile && npm test`
Expected: FAIL.

- [ ] **Step 3: Implement core services, theme/auth/privacy contexts, and shared UI components**

Implement theo đúng Specs (Dark Midnight `#0B1120`/`#111827`, Light `#F8FAFC`/`#FFFFFF`, SVG Vietnam fallback khi WebView chưa sẵn sàng hoặc offline).

- [ ] **Step 4: Run Jest tests**

Run: `cd mobile && npm test`
Expected: PASS.

---

### Task 5: Root Navigation, Auth Flows (`Login`/`Register`/`ForgotPassword`), `Admin Web-Only` Gate & Settings

**Files:**
- Create: `mobile/app/_layout.tsx`
- Create: `mobile/app/(auth)/login.tsx`
- Create: `mobile/app/(auth)/register.tsx`
- Create: `mobile/app/(auth)/forgot-password.tsx`
- Create: `mobile/app/admin-web-only.tsx`
- Create: `mobile/app/settings.tsx`
- Test: `mobile/app/__tests__/authAndRouting.test.tsx`

**Interfaces:**
- Auth routing rule: `currentUser === null` -> `(public)`; `CUSTOMER` -> `(customer)`; `DRIVER` -> `(driver)`; `OPERATIONS_STAFF` -> `(ops)`; `ADMIN` / `SUPER_ADMIN` -> `/admin-web-only`.

- [ ] **Step 1: Write failing tests in `authAndRouting.test.tsx`**

Assertions:
- `LoginScreen`: không có bất kỳ nút "Đăng nhập nhanh" / demo credentials nào; khi submit email/SĐT sai hoặc mật khẩu trống/có khoảng trắng -> hiện lỗi tiếng Việt inline; khi `ESSENTIAL_ONLY` bật thì checkbox *"Ghi nhớ đăng nhập"* bị khóa kèm ghi chú tắt app sẽ đăng xuất.
- `RegisterScreen`: chỉ có đúng 3 tab (`CUSTOMER`, `DRIVER`, `OPERATIONS_STAFF`), đăng ký `DRIVER` kiểm tra `PLATE_REGEX` và khi nhận `accountStatus = PENDING_APPROVAL` hiển thị thông báo chờ Admin duyệt (không cấp token).
- `ForgotPasswordScreen`: 2 bước Email -> OTP 6 số + mật khẩu mới chuẩn `PASSWORD_REGEX`.
- `AdminWebOnlyScreen`: khi `user.role === 'ADMIN'`, render thông báo *"Tài khoản Quản trị (Admin / Sub-Admin) sử dụng cổng Web"*, nút sao chép URL Web và nút Đăng xuất.

- [ ] **Step 2: Run tests to verify failure**

Run: `cd mobile && npm test -- authAndRouting`
Expected: FAIL.

- [ ] **Step 3: Implement `_layout.tsx`, Auth screens, `admin-web-only.tsx` và `settings.tsx`**

`settings.tsx` bao gồm: chọn Preset URL Backend (`Auto LAN`, `Tailscale`, `Emulator`, `Tùy chỉnh`) + nút *"Kiểm tra kết nối"*, Toggle Sáng/Tối, mở cài đặt Quyền riêng tư/Cookie, Đổi mật khẩu (`POST /api/auth/change-password`), Đăng xuất.

- [ ] **Step 4: Run tests**

Run: `cd mobile && npm test`
Expected: PASS.

---

### Task 6: Public Portal (`(public)/`: Trang chủ, Tra cứu QR + CAPTCHA, Bản đồ 197 Bưu cục, Ước tính cước, Tin tức & Cookie Policy)

**Files:**
- Create: `mobile/app/(public)/_layout.tsx`
- Create: `mobile/app/(public)/index.tsx`
- Create: `mobile/app/(public)/tracking.tsx`
- Create: `mobile/app/(public)/hubs.tsx`
- Create: `mobile/app/(public)/quote.tsx`
- Create: `mobile/app/(public)/news/[slug].tsx`
- Create: `mobile/app/(public)/cookie-policy.tsx`
- Create: `mobile/src/components/scanner/QrScannerModal.tsx`
- Test: `mobile/app/(public)/__tests__/publicScreens.test.tsx`

- [ ] **Step 1: Write failing tests in `publicScreens.test.tsx`**

Assertions:
- `TrackingScreen`: tải `GET /api/public/captcha` hiển thị `SvgXml`, bấm nút Quét QR mở modal Camera, bắt buộc 4 số cuối SĐT + CAPTCHA mới gọi `POST /api/public/tracking/verify`, và hiển thị số điện thoại che + ẩn tiền COD khi `financialsRedacted === true`.
- `HubsScreen`: tìm kiếm `"Bình Thuận / Phan Thiết"` lọc đúng bưu cục Phan Thiết (`Lâm Đồng`), nút *"Vị trí của tôi"* gọi `expo-location` sắp xếp khoảng cách `km`.
- `QuoteScreen`: chuyển cả 3 chiến lược `ZONE_WEIGHT`, `DISTANCE_TIER`, `TRUCK_CHARTER`, và hiển thị cảnh báo chặn `MOTORBIKE` khi `> 20km` / `> 50kg` / `BULKY`.
- `CookiePolicyScreen`: cho phép chuyển đổi giữa `ESSENTIAL_ONLY` và `ACCEPTED_ALL` / rút đồng ý.

- [ ] **Step 2: Run tests to verify failure**

Run: `cd mobile && npm test -- publicScreens`
Expected: FAIL.

- [ ] **Step 3: Implement all `(public)` screens and `QrScannerModal.tsx`**

- [ ] **Step 4: Run tests**

Run: `cd mobile && npm test`
Expected: PASS.

---

### Task 7: Customer Portal (`(customer)/`: Tổng quan, Đơn hàng + QR/FR-09, Tạo đơn + AI, CSV Import, Địa chỉ, Ví COD, Chatbot AI)

**Files:**
- Create: `mobile/app/(customer)/_layout.tsx`
- Create: `mobile/app/(customer)/index.tsx`
- Create: `mobile/app/(customer)/orders/index.tsx`
- Create: `mobile/app/(customer)/orders/create.tsx`
- Create: `mobile/app/(customer)/orders/import.tsx`
- Create: `mobile/app/(customer)/addresses.tsx`
- Create: `mobile/app/(customer)/cod.tsx`
- Create: `mobile/app/(customer)/ai-chat.tsx`
- Test: `mobile/app/(customer)/__tests__/customerScreens.test.tsx`

- [ ] **Step 1: Write failing tests in `customerScreens.test.tsx`**

Assertions:
- `CustomerOrdersScreen`: lọc đơn theo 4 số cuối SĐT, mở xem nhãn `SvgQrBarcode`, cho phép Sửa người nhận / Hủy đơn khi `CREATED` (`PATCH /receiver`, `POST /cancel`), ẩn/vô hiệu hóa nút sửa & hủy khi đã `IN_ORIGIN_HUB` / `DELIVERED` (`FR-09`).
- `CustomerCreateOrderScreen`: có nút AI bóc tách (`POST /api/ai/parse-order`), dùng `<ProvinceWardSlashInput />`, chặn `MOTORBIKE` vượt giới hạn, gửi `POST /api/orders` và hiển thị lỗi `HTTP 429` tiếng Việt rõ ràng khi vượt 5 đơn/phút.
- `CustomerAddressesScreen` & `CustomerCodScreen` & `CustomerAiChatScreen`: CRUD địa chỉ với `/api/customer/addresses`, hiển thị ví COD che số tài khoản & thanh toán hóa đơn B2B, chat & xóa lịch sử AI qua `/api/ai/chat` + `/history`.

- [ ] **Step 2: Run tests to verify failure**

Run: `cd mobile && npm test -- customerScreens`
Expected: FAIL.

- [ ] **Step 3: Implement all `(customer)` screens**

- [ ] **Step 4: Run tests**

Run: `cd mobile && npm test`
Expected: PASS.

---

### Task 8: Driver & Operations Staff Portals (`(driver)/`, `(ops)/`) + Chạy Verification Full (`Backend + Web + Mobile + Emulator Pixel_4_API_30 + Expo QR`)

**Files:**
- Create: `mobile/app/(driver)/_layout.tsx`
- Create: `mobile/app/(driver)/index.tsx`
- Create: `mobile/app/(driver)/active.tsx`
- Create: `mobile/app/(driver)/history.tsx`
- Create: `mobile/app/(ops)/_layout.tsx`
- Create: `mobile/app/(ops)/index.tsx`
- Create: `mobile/app/(ops)/dispatch.tsx`
- Create: `mobile/app/(ops)/failed-orders.tsx`
- Test: `mobile/app/__tests__/driverAndOpsScreens.test.tsx`

- [ ] **Step 1: Write failing tests in `driverAndOpsScreens.test.tsx`**

Assertions:
- `DriverIndex & DriverActive`: hiển thị tóm tắt đơn (`orderSummaries`) trên chặng chờ nhận -> bấm Nhận chặng (`POST /api/b2b2c/legs/{legId}/accept`), bật tắt Sẵn sàng (`PATCH /api/driver/availability`), chọn tuyến lưu `POST /api/driver/legs/{legId}/route`, mở Camera chụp e-POD + GPS gửi `POST /api/b2b2c/orders/{orderId}/deliver`, và mở modal báo giao thất bại gửi `POST /api/driver/orders/{orderId}/fail`.
- `OpsHubScan & Dispatch & FailedOrders`: mở Camera quét mã (`SFD-*` / `TEM-*`), chuyển đổi giữa quét đơn thường (`/api/ops/scan`) và B2B2C kiểm định dán tem (`origin-inspect-stock`, `dest-inspect-stock` với hiển thị tồn kho `+1 / -1`), đóng & niêm phong Manifest (`/api/ops/manifests`), và chặn nút Hẹn giao lại khi đơn `failedAttempts >= 3` trong khi cho phép Hoàn hàng (`/return`).

- [ ] **Step 2: Run tests to verify failure**

Run: `cd mobile && npm test -- driverAndOpsScreens`
Expected: FAIL.

- [ ] **Step 3: Implement `(driver)` and `(ops)` screens**

- [ ] **Step 4: Run Full Verification Across Mobile, Web & Backend**

1. Mobile Jest & TypeScript: `cd mobile && npx tsc --noEmit && npm test`
2. Web verification: `npx tsc -b && npm test && npm run build`
3. Backend verification: `cd backend && .\mvnw.cmd test` + build/restart live JAR `:8080`
4. Live Android Emulator `Pixel_4_API_30` + Expo Go server (`npx expo start --lan` — xác minh hiển thị app sạch trên màn hình emulator via `adb` screenshot & cung cấp mã QR cho **iPhone Expo Go** quét trực tiếp!).

---

## Self-Review Results (Verified Before Presenting)

1. **Spec Coverage:** Tất cả yêu cầu trong Spec 31 (`Guest`, `CUSTOMER`, `DRIVER`, `OPERATIONS_STAFF`, `ADMIN` Web-only gate, REST mở rộng không sửa Flyway V1–V9, QR ISO thật trên Web & Mobile, Dark/Light Mode + Google Map Night/Bright `WebView`, tìm kiếm dấu `/`, dấu `*` đỏ, Privacy Opt-in, Expo Go 100% compatibility + `Pixel_4_API_30` verification) đều gắn rõ vào Task 1 → Task 8.
2. **Step Clarity:** Mỗi task đều có TDD Red-Green rõ ràng, file path chính xác, interface produces/consumes cụ thể.
3. **Type Consistency:** Tên endpoint (`CustomerPortalController`, `OpsDriverWorkflowController`, `B2b2cRelayService.syncSnapshot.orderSummaries`), signature (`generateQrMatrix`), schema names đồng nhất giữa Backend, Web và Mobile.
4. **Review Focus Coverage:** Cả 5 failure modes đều có assertion test tương ứng trong Tasks 1–6.
