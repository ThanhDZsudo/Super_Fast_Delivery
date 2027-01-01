# Báo cáo Kiểm thử Chấp nhận Mở rộng 35 Test Case (TC-01 → TC-35) — Super Fast Delivery

- **Ngày cập nhật:** 2026-12-30 (GMT+7)
- **Phạm vi:**
  - **Đợt 1:** Khắc phục `TC-11` (đồng bộ công thức tính cước BE/FE & biên `MOTORBIKE`), `TC-03` (chặn khoảng trắng trong `PASSWORD_REGEX` BE/FE), bổ sung `TC-26 → TC-35`.
  - **Đợt 2 (mới nhất):** Khắc phục dứt điểm bug concurrency `TC-34` bằng **Pessimistic Locking (`@Lock(LockModeType.PESSIMISTIC_WRITE)` / `SELECT ... FOR UPDATE`)** không đụng Flyway `V1`–`V8`, siết chặt assertion kiểm tra trùng Chặng 2 (`interProvinceLeg2Count == 1`), và dọn sạch 100% credential Admin tổng thật khỏi bộ test & seed (`SuperFastIntegrationTests.java` và `src/data/seed.ts`).
- **Đối chiếu lịch sử:** File báo cáo gốc [`TEST_REPORT_25_TC.md`](file:///e:/BaiTap/Logistics/TEST_REPORT_25_TC.md) được giữ nguyên.
- **Môi trường cách ly:** Backend chạy trên H2 In-Memory riêng (`superfast_acceptance_25` & `superfast_test`), `@MockitoBean JavaMailSender`, không chạm vào DB dev (`backend/.h2data/superfast_dev`), không sửa Flyway `V1`–`V8`.

---

## 1. Tóm tắt các thay đổi đã thực hiện (Đợt 1 & Đợt 2)

### 1.1. Đợt 1 — Fix `TC-11`, `TC-03` & đồng bộ bảng giá / biên `MOTORBIKE`
| File | Diff (`git diff --stat`) | Nội dung |
|---|---|---|
| [`DataSeeder.java`](file:///e:/BaiTap/Logistics/backend/src/main/java/com/superfast/delivery/config/DataSeeder.java#L299-L382) | `+64 / -26` | Seed idempotent theo từng khóa cho đủ 13 `pricing_rules` (`PR-01..PR-13`) và 16 `surcharge_configs` (`SPEED_*`, `CARGO_*`, `FUEL_PCT`, `DISCOUNT_*`, `INSURANCE_PCT`, `COD_PCT`). |
| [`OrderService.java`](file:///e:/BaiTap/Logistics/backend/src/main/java/com/superfast/delivery/service/OrderService.java#L186-L445) | `+222 / -30` | Thay công thức hardcode bằng `computeTotalShippingFee()` đọc từ DB/RAM, hỗ trợ đủ **3 chiến lược** (`ZONE_WEIGHT`, `DISTANCE_TIER`, `TRUCK_CHARTER`) & **3 hạng khách** (`INDIVIDUAL`/`SHOP`/`ENTERPRISE`), khoảng cách `1.28`, và `validateMotorbikeEligibility()` chặn đủ `BULKY`, `COLD_CHAIN`, `actualWeightKg > 50`, `volumetricKg > 50`, `length/width/height > 80cm`. |
| [`ValidationRules.java`](file:///e:/BaiTap/Logistics/backend/src/main/java/com/superfast/delivery/dto/ValidationRules.java#L6-L10) & [`schemas.ts`](file:///e:/BaiTap/Logistics/src/validation/schemas.ts#L3-L6) | `+2 / -2` mỗi file | Chặn khoảng trắng trong `PASSWORD_REGEX` (`\S{8,72}$`, `[^A-Za-z0-9\s]`) và đồng bộ `PASSWORD_MESSAGE`. |

### 1.2. Đợt 2 — Fix concurrency `TC-34` (`PESSIMISTIC_WRITE`) & dọn credential Admin tổng thật
| File | Diff (`git diff --stat`) | Nội dung |
|---|---|---|
| [`ShipmentLegRepository.java`](file:///e:/BaiTap/Logistics/backend/src/main/java/com/superfast/delivery/repository/ShipmentLegRepository.java#L1-L22) | `+12 / -0` | Thêm `findByIdForUpdate` (`@Lock(LockModeType.PESSIMISTIC_WRITE)`) và scalar projection `findOrderIdById` (không nạp entity vào Hibernate L1 cache trước khi khóa). |
| [`OrderRepository.java`](file:///e:/BaiTap/Logistics/backend/src/main/java/com/superfast/delivery/repository/OrderRepository.java#L1-L23) | `+11 / -0` | Thêm `findByIdForUpdate` (`PESSIMISTIC_WRITE`) và scalar projection `findIdByWaybillCodeIgnoreCase`. |
| [`HubRepository.java`](file:///e:/BaiTap/Logistics/backend/src/main/java/com/superfast/delivery/repository/HubRepository.java#L1-L20) | `+9 / -0` | Thêm `findByIdForUpdate` (`PESSIMISTIC_WRITE`). |
| [`B2b2cRelayService.java`](file:///e:/BaiTap/Logistics/backend/src/main/java/com/superfast/delivery/service/B2b2cRelayService.java#L110-L670) | `+124 / -66` | Áp dụng khóa bi quan theo thứ tự cố định **`Order` → `ShipmentLeg` → `Hub`** (chống deadlock AB-BA) cho toàn bộ 10 hàm ghi B2B2C (`originApprove`, `acceptLeg`, `pickupFromShop`, `originInspectAndStock`, `originDispatchToDestHub`, `pickupAtOriginHub`, `dropoffAtDestHub`, `destInspectAndStock`, `destPublishLastMile`, `lastMilePickupFromDestHub`, `deliverToCustomer`) kèm `saveAndFlush`. Chặn cứng `acceptLeg` đã nhận/đang chạy/hoàn thành bằng `ConflictException` (`409`) và chặn `originDispatchToDestHub` đã trừ kho (`originDeductedAt != null` / `!originStocked`). |
| [`GlobalExceptionHandler.java`](file:///e:/BaiTap/Logistics/backend/src/main/java/com/superfast/delivery/exception/GlobalExceptionHandler.java#L66-L85) | `+20 / -0` | Bắt `PessimisticLockingFailureException`, `CannotAcquireLockException`, `ObjectOptimisticLockingFailureException`, `PessimisticLockException`, `LockTimeoutException` → trả `HTTP 409 Conflict` thông báo tiếng Việt thân thiện, không văng `HTTP 500`. |
| [`SuperFastIntegrationTests.java`](file:///e:/BaiTap/Logistics/backend/src/test/java/com/superfast/delivery/SuperFastIntegrationTests.java#L49-L65) | `+15 / -13` | Xóa sạch toàn bộ email/mật khẩu Admin tổng thật ở 8 vị trí, thay bằng hằng số test độc lập `test-superadmin@superfast.vn` / `TestSuperAdmin@2026!` qua `@SpringBootTest(properties = ...)`. |
| [`seed.ts`](file:///e:/BaiTap/Logistics/src/data/seed.ts#L179-L184) | `+1 / -1` | Đổi email seed hiển thị local của `user-super-admin` sang `admin@superfast.vn`. |
| [`UserJourneyAcceptanceTests.java`](file:///e:/BaiTap/Logistics/backend/src/test/java/com/superfast/delivery/UserJourneyAcceptanceTests.java#L1699-L1785) | `+15 / -1` | Giữ nguyên và siết chặt `TC-34`: kiểm tra thêm `dispatchRejected == 4` (`400/409`) và xác minh `legRepository` chỉ có **đúng 1 bản ghi Chặng 2 (`INTER_PROVINCE`)** sau 5 thread đua nhau. |

### 1.3. Kết quả quét bí mật (Secret Scan) & `.gitignore`
- Lệnh quét toàn bộ `backend/src` và `src/` cho chuỗi email/mật khẩu Admin tổng thật:
  ```text
  SECRET_SCAN_CLEAN: 0 matches in backend/src and src/
  ```
- [`.gitignore`](file:///e:/BaiTap/Logistics/.gitignore#L1-L13) xác nhận vẫn chặn `.env`, `.env.*`, `!.env.example`, `docs/SEED_ACCOUNTS.md`, `backend/.h2data/`.

---

## 2. Tổng hợp kết quả 35 Test Case (TC-01 → TC-35)

| Trạng thái | Số lượng | Danh sách TC |
|---|---:|---|
| **PASS** | **34** | **TC-01 → TC-34** (đạt **100%** mọi kịch bản khả dụng không cần Docker, bao gồm `TC-03`, `TC-11`, `TC-30` và `TC-34` concurrency 5 threads) |
| **FAIL** | **0** | Không còn test fail |
| **WARN** | **0** | Không còn cảnh báo bảo mật / credential |
| **SKIPPED** | **1** | **TC-35** — Docker Desktop chưa bật (`Docker offline`) |
| **Tổng cộng** | **35** | — |

---

## 3. Bảng chi tiết kết quả TC-01 → TC-35

| Mã TC | Kịch bản | File / Method test | Kỳ vọng | Thực tế | Trạng thái | Ghi chú |
|---|---|---|---|---|---|---|
| **TC-01** | Khách hàng đăng ký `SHOP` dùng ngay & gọi `/api/auth/me` | BE: [`UserJourneyAcceptanceTests.tc01_customerRegistersShopUsesImmediatelyAndFetchesProfile`](file:///e:/BaiTap/Logistics/backend/src/test/java/com/superfast/delivery/UserJourneyAcceptanceTests.java#L164-L188)<br>FE: [`userScenarios25.test.tsx`](file:///e:/BaiTap/Logistics/src/flows/__tests__/userScenarios25.test.tsx#L81-L114) | `201 Created`, `accountStatus=ACTIVE`, `customerTier=SHOP`, có JWT, `GET /api/auth/me` trả `200`; FE điều hướng `/portal/dashboard` | Đạt đủ cả BE & FE | **PASS** | — |
| **TC-02** | Tài xế & Nhân viên kho tự đăng ký chờ duyệt `PENDING_APPROVAL` | BE: [`UserJourneyAcceptanceTests.tc02_driverAndOpsStaffRegisterPendingApprovalAndLoginBlocked403`](file:///e:/BaiTap/Logistics/backend/src/test/java/com/superfast/delivery/UserJourneyAcceptanceTests.java#L191-L231)<br>FE: [`userScenarios25.test.tsx`](file:///e:/BaiTap/Logistics/src/flows/__tests__/userScenarios25.test.tsx#L116-L199) | `accountStatus=PENDING_APPROVAL`, `token=null`; login trả `403` kèm *"chờ Admin thẩm định và kích hoạt"* | Đạt đủ cả BE & FE | **PASS** | — |
| **TC-03** | Validate custom `noValidate` FE + BE `{ message, fieldErrors }` + chặn cứng `"Abc 123@"` | BE: [`UserJourneyAcceptanceTests.tc03_backendDtoValidationReturnsFieldErrorsAndProbesWhitespacePasswordBoundary`](file:///e:/BaiTap/Logistics/backend/src/test/java/com/superfast/delivery/UserJourneyAcceptanceTests.java#L234-L266)<br>FE: [`userScenarios25.test.tsx`](file:///e:/BaiTap/Logistics/src/flows/__tests__/userScenarios25.test.tsx#L116-L214) | Form có `noValidate`, lỗi Zod inline, BE trả `400` + `fieldErrors`; `"Abc 123@"` bị chặn cứng (`400` BE, `false` FE) | `"Abc 123@"` trả `400` (`fieldErrors.password`) ở BE và `false` ở FE (`PASSWORD_REGEX` & `registerSchema`) | **PASS** | Đã fix Đợt 1 |
| **TC-04** | Quên mật khẩu OTP Gmail, khóa sau 5 lần nhập sai & rate limit 5 req/phút | BE: [`UserJourneyAcceptanceTests.tc04_forgotPasswordOtpLocksAfter5WrongAttemptsAndEnforcesRateLimit`](file:///e:/BaiTap/Logistics/backend/src/test/java/com/superfast/delivery/UserJourneyAcceptanceTests.java#L269-L336) | Mock `JavaMailSender` bắt OTP 6 số; sai 5 lần → lần 6 kể cả đúng OTP vẫn `400`; `forgot-password` lần 6/phút → `429` | Đạt 100% | **PASS** | — |
| **TC-05** | Admin phụ Miền Bắc thao tác vượt quyền Super Admin | BE: [`UserJourneyAcceptanceTests.tc05_northSubAdminBlocked403FromSuperAdminAndCrossScopeEndpoints`](file:///e:/BaiTap/Logistics/backend/src/test/java/com/superfast/delivery/UserJourneyAcceptanceTests.java#L339-L374)<br>FE: [`userScenarios25.test.tsx`](file:///e:/BaiTap/Logistics/src/flows/__tests__/userScenarios25.test.tsx#L216-L240) | `subadmin.north` gọi `/sub-admins`, `/ai-config`, `/cache/clear`, khóa Super Admin → `403` | Tất cả trả `403 Forbidden`; FE store trả `ok: false` | **PASS** | — |
| **TC-06** | Chặn tự đăng ký role `ADMIN` qua endpoint/form công khai | BE: [`UserJourneyAcceptanceTests.tc06_publicRegisterBlocksAdminRoleAndDoesNotCreateAdminInDb`](file:///e:/BaiTap/Logistics/backend/src/test/java/com/superfast/delivery/UserJourneyAcceptanceTests.java#L377-L395)<br>FE: [`userScenarios25.test.tsx`](file:///e:/BaiTap/Logistics/src/flows/__tests__/userScenarios25.test.tsx#L216-L226) | `role="ADMIN"` bị chặn `400/403`, không tạo bản ghi mới trong DB | BE `400` (`fieldErrors.role`), DB không đổi; FE `registerSchema` trả `false` | **PASS** | — |
| **TC-07** | Tra cứu công khai đúng mã + 4 số cuối SĐT + CAPTCHA & che PII/tài chính | BE: [`UserJourneyAcceptanceTests.tc07_publicTrackingVerifiesCaptchaAndPhoneLast4MasksPiiAndRedactsFinancials`](file:///e:/BaiTap/Logistics/backend/src/test/java/com/superfast/delivery/UserJourneyAcceptanceTests.java#L398-L429)<br>FE: [`userScenarios25.test.tsx`](file:///e:/BaiTap/Logistics/src/flows/__tests__/userScenarios25.test.tsx#L266-L289) | `200`, `trackingToken` (900s), `financialsRedacted=true`, `codAmount=null`, `totalShippingFee=null`, `098***4321` | Đạt đủ cả BE & FE | **PASS** | — |
| **TC-08** | Dò sai 4 số cuối SĐT & chống dùng lại CAPTCHA | BE: [`UserJourneyAcceptanceTests.tc08_wrongPhoneLast4ConsumesCaptchaPreventingReplay`](file:///e:/BaiTap/Logistics/backend/src/test/java/com/superfast/delivery/UserJourneyAcceptanceTests.java#L432-L457)<br>FE: [`userScenarios25.test.tsx`](file:///e:/BaiTap/Logistics/src/flows/__tests__/userScenarios25.test.tsx#L266-L285) | Sai 4 số cuối → `400`; replay CAPTCHA cũ với 4 số đúng → `400` | Đạt đủ cả BE & FE | **PASS** | — |
| **TC-09** | Chống spam tra cứu vận đơn (20 req/phút/IP) | BE: [`UserJourneyAcceptanceTests.tc09_publicTrackingVerifyEnforces20RequestsPerMinuteRateLimit`](file:///e:/BaiTap/Logistics/backend/src/test/java/com/superfast/delivery/UserJourneyAcceptanceTests.java#L460-L487) | 20 lần đầu `200`, lần 21 trả `429 Too Many Requests` | Đạt 100% | **PASS** | — |
| **TC-10** | Chặn Xe máy cho `BULKY`, `60kg`, `lengthCm = 100` | BE: [`UserJourneyAcceptanceTests.tc10_blocksMotorbikeForBulkyHeavyAndOversizedCargo`](file:///e:/BaiTap/Logistics/backend/src/test/java/com/superfast/delivery/UserJourneyAcceptanceTests.java#L490-L506)<br>FE: [`userScenarios25.test.tsx`](file:///e:/BaiTap/Logistics/src/flows/__tests__/userScenarios25.test.tsx#L291-L368) | `400` + `fieldErrors.vehicleType` ở BE; `isVehicleAllowed` `false` & nút Xe máy disabled ở FE | Đạt đủ cả BE & FE | **PASS** | — |
| **TC-11** | Tạo đơn lẻ & đối chiếu cước BE (`OrderService`) vs FE (`pricing.ts`) | BE: [`UserJourneyAcceptanceTests.tc11_singleOrderQuoteMatchesFrontendPricingEngine`](file:///e:/BaiTap/Logistics/backend/src/test/java/com/superfast/delivery/UserJourneyAcceptanceTests.java#L509-L528)<br>FE: [`userScenarios25.test.tsx`](file:///e:/BaiTap/Logistics/src/flows/__tests__/userScenarios25.test.tsx#L370-L391) | Đơn HN→ĐN (`TRUCK_2T`, `5kg`, `40×30×20`, `FRAGILE`, `FAST`, `INDIVIDUAL`, `COD 1.250.000`) khớp **`131.725 ₫`** | `backend=131725 \| frontend(pricing.ts)=131725` (khớp từng đồng) | **PASS** | Đã fix Đợt 1 |
| **TC-12** | Rate limit tạo đơn lẻ 5 đơn/phút/tài khoản | BE: [`UserJourneyAcceptanceTests.tc12_singleOrderCreationBlocks6thOrderWithin60Seconds`](file:///e:/BaiTap/Logistics/backend/src/test/java/com/superfast/delivery/UserJourneyAcceptanceTests.java#L531-L550)<br>FE: [`userScenarios25.test.tsx`](file:///e:/BaiTap/Logistics/src/flows/__tests__/userScenarios25.test.tsx#L547-L555) | 5 đơn đầu `201`, đơn 6 trả `429` | Đạt đủ cả BE & FE | **PASS** | — |
| **TC-13** | Import Excel/CSV bucket riêng (2 lần/phút) & parser FE | BE: [`UserJourneyAcceptanceTests.tc13_bulkImportUsesSeparateBucketFromSingleOrdersAndEnforces2PerMinLimit`](file:///e:/BaiTap/Logistics/backend/src/test/java/com/superfast/delivery/UserJourneyAcceptanceTests.java#L553-L590)<br>FE: [`userScenarios25.test.tsx`](file:///e:/BaiTap/Logistics/src/flows/__tests__/userScenarios25.test.tsx#L483-L568) | Import vẫn `201` sau khi chạm trần đơn lẻ, lượt 3 `429`; FE tách đúng dòng hợp lệ / lỗi | Đạt đủ cả BE & FE | **PASS** | — |
| **TC-14** | Import vượt 500 dòng bị từ chối | BE: [`UserJourneyAcceptanceTests.tc14_bulkImportExceeding500RowsRejected400`](file:///e:/BaiTap/Logistics/backend/src/test/java/com/superfast/delivery/UserJourneyAcceptanceTests.java#L593-L608)<br>FE: [`userScenarios25.test.tsx`](file:///e:/BaiTap/Logistics/src/flows/__tests__/userScenarios25.test.tsx#L526-L545) | 501 dòng trả `400` (`fieldErrors.orders`); FE throw lỗi `500` | Đạt đủ cả BE & FE | **PASS** | — |
| **TC-15** | Sửa người nhận & Hủy đơn còn `CREATED` + ghi history | BE: [`UserJourneyAcceptanceTests.tc15_customerUpdatesReceiverAndCancelsCreatedOrderRecordingHistory`](file:///e:/BaiTap/Logistics/backend/src/test/java/com/superfast/delivery/UserJourneyAcceptanceTests.java#L611-L644)<br>FE: [`userScenarios25.test.tsx`](file:///e:/BaiTap/Logistics/src/flows/__tests__/userScenarios25.test.tsx#L242-L256) | `PATCH /receiver` `200`, `POST /cancel` `200`, `CANCELLED` + thêm +1 `order_status_history` | Đạt đủ cả BE & FE | **PASS** | — |
| **TC-16** | Chặn hủy đơn khi đã lấy / đang trung chuyển (FR-09) | BE: [`UserJourneyAcceptanceTests.tc16_customerBlockedFromCancellingOrderAfterLinehaulOrPickup`](file:///e:/BaiTap/Logistics/backend/src/test/java/com/superfast/delivery/UserJourneyAcceptanceTests.java#L647-L654)<br>FE: [`userScenarios25.test.tsx`](file:///e:/BaiTap/Logistics/src/flows/__tests__/userScenarios25.test.tsx#L258-L264) | `POST /api/orders/SFD-2612-88412/cancel` → `400` | Đạt đủ cả BE & FE | **PASS** | — |
| **TC-17** | Chống IDOR giữa 2 khách hàng | BE: [`UserJourneyAcceptanceTests.tc17_blocksIdorEditAndCancelBetweenCustomers`](file:///e:/BaiTap/Logistics/backend/src/test/java/com/superfast/delivery/UserJourneyAcceptanceTests.java#L657-L684)<br>FE: [`userScenarios25.test.tsx`](file:///e:/BaiTap/Logistics/src/flows/__tests__/userScenarios25.test.tsx#L258-L264) | `khachhang01` sửa/hủy đơn của `khachhang02` → `403 Forbidden` | Đạt đủ cả BE & FE | **PASS** | — |
| **TC-18** | Happy Path 12 bước B2B2C 3 chặng, mã tem & tồn kho `+1/-1` | BE: [`UserJourneyAcceptanceTests.tc18_b2b2cFull12StepRelayPreservesOriginAndDestHubStockInvariants`](file:///e:/BaiTap/Logistics/backend/src/test/java/com/superfast/delivery/UserJourneyAcceptanceTests.java#L687-L817) | Trọn 12 bước → `DELIVERED_TO_CUSTOMER`, `DELIVERED`, tồn kho gốc/đích trở về giá trị ban đầu | Đạt 100% (chạy qua khóa bi quan `FOR UPDATE`) | **PASS** | — |
| **TC-19** | Kho đích quét sai mã tem (`TEM-SAI-000`) | BE: [`UserJourneyAcceptanceTests.tc19_destHubRejectsWrongStampAndLeavesDestStockUnchanged`](file:///e:/BaiTap/Logistics/backend/src/test/java/com/superfast/delivery/UserJourneyAcceptanceTests.java#L820-L857) | `400`, `destHub.stockCount` không tăng, `destStocked=false` | Đạt 100% | **PASS** | — |
| **TC-20** | Tài xế lấy hàng khi chưa nhận chặng (`accept`) cả 3 chặng | BE: [`UserJourneyAcceptanceTests.tc20_driverBlockedFromPickingUpBeforeAcceptingLegForAllThreeLegs`](file:///e:/BaiTap/Logistics/backend/src/test/java/com/superfast/delivery/UserJourneyAcceptanceTests.java#L860-L930) | Cả 3 điểm `pickup-from-shop`, `pickup-origin-hub`, `lastmile-pickup` trả `400` | Đạt 100% | **PASS** | — |
| **TC-21** | Chặn trừ kho gốc 2 lần trên `origin-dispatch-dest` | BE: [`UserJourneyAcceptanceTests.tc21_blocksDuplicateOriginStockDeductionOnSecondDispatchCall`](file:///e:/BaiTap/Logistics/backend/src/test/java/com/superfast/delivery/UserJourneyAcceptanceTests.java#L933-L959) | Lần 2 trả `400`, tồn kho không trừ thêm | Đạt 100% | **PASS** | — |
| **TC-22** | Chặn Tài xế B nhận chặng đã gán cho Tài xế A | BE: [`UserJourneyAcceptanceTests.tc22_blocksDriverBFromAcceptingLegAssignedToDriverA`](file:///e:/BaiTap/Logistics/backend/src/test/java/com/superfast/delivery/UserJourneyAcceptanceTests.java#L962-L989) | `taixe02` gọi `accept` chặng của `drv-01` → `403 Forbidden` | Đạt 100% | **PASS** | — |
| **TC-23** | Định tuyến đường bộ `CT01` / `QL1A`, Mock HTTP stub, `CORRIDOR_FALLBACK` & Cache | BE: [`UserJourneyAcceptanceTests.tc23_roadRoutingSupportsCt01Ql1aMockStubDomesticFallbackAndCaches`](file:///e:/BaiTap/Logistics/backend/src/test/java/com/superfast/delivery/UserJourneyAcceptanceTests.java#L992-L1073)<br>FE: [`userScenarios25.test.tsx`](file:///e:/BaiTap/Logistics/src/flows/__tests__/userScenarios25.test.tsx#L570-L584) | Trả tọa độ VN hợp lệ, hit `road_routes_ram`, stub `MOCKED` và `CORRIDOR_FALLBACK` đều hoạt động | `publicEndpointSource=OSRM_OSM (LIVE) \| mockedStubSource=OSRM_OSM \| fallbackSource=CORRIDOR_FALLBACK` | **PASS** | — |
| **TC-24** | AI Copilot bóc tách đa lượt (`HN`, `Phan thiết cơ mà`) & `DELETE /api/ai/history` | BE: [`UserJourneyAcceptanceTests.tc24_aiCopilotMultiTurnExtractionAliasesAndHistoryDelete`](file:///e:/BaiTap/Logistics/backend/src/test/java/com/superfast/delivery/UserJourneyAcceptanceTests.java#L1076-L1121)<br>FE: [`userScenarios25.test.tsx`](file:///e:/BaiTap/Logistics/src/flows/__tests__/userScenarios25.test.tsx#L585-L609) | `HN→Hà Nội`, `Phan thiết→Bình Thuận`, giữ nguyên `5kg/0987654321/COD 1.2M`, `AI_GROUNDED`, `DELETE` dọn sạch | Đạt đủ cả BE & FE | **PASS** | — |
| **TC-25** | CMS bật banner Tết, xóa Cache L1+L2, AI Key Vault che plaintext & Audit Log | BE: [`UserJourneyAcceptanceTests.tc25_superAdminTogglesTetBannerClearsCachesMasksAiKeyAndAudits`](file:///e:/BaiTap/Logistics/backend/src/test/java/com/superfast/delivery/UserJourneyAcceptanceTests.java#L1124-L1171)<br>FE: [`userScenarios25.test.tsx`](file:///e:/BaiTap/Logistics/src/flows/__tests__/userScenarios25.test.tsx#L611-L621) | Banner hiện công khai, AI key chỉ trả masked, `audit-logs` ghi đủ 3 sự kiện không lộ key | Đạt đủ cả BE & FE | **PASS** | — |
| **TC-26** | Admin phụ khác miền & ranh giới ngang (`subadmin.north`) | BE: [`UserJourneyAcceptanceTests.tc26_northSubAdminBlockedAcrossRegionsHorizontalSubAdminAndCustomers`](file:///e:/BaiTap/Logistics/backend/src/test/java/com/superfast/delivery/UserJourneyAcceptanceTests.java#L1174-L1247) | Duyệt/khóa `DRIVER` Miền Trung (`prov-dn`), `OPERATIONS_STAFF` Miền Nam (`hub-hcm-01`), khóa `subadmin.finance`, và `GET /api/admin/customers` → `403` | Tất cả 6 lời gọi đều trả `403 Forbidden` | **PASS** | — |
| **TC-27** | Thu hồi JWT cũ ngay khi tài khoản bị khóa + tra cứu chéo khách hàng | BE: [`UserJourneyAcceptanceTests.tc27_lockedAccountInvalidatesOldJwtAndBlocksCrossCustomerPublicTracking`](file:///e:/BaiTap/Logistics/backend/src/test/java/com/superfast/delivery/UserJourneyAcceptanceTests.java#L1250-L1303) | JWT cũ gọi `/api/auth/me` & `POST /api/orders` sau khi khóa → `401/403`; `khachhang02` tra đơn `khachhang01` không token → `403` | Đạt 100% | **PASS** | — |
| **TC-28** | Đăng ký trùng Email / SĐT / Biển số xe | BE: [`UserJourneyAcceptanceTests.tc28_duplicateEmailPhoneAndDriverPlateReturn400FieldErrorsWithout500`](file:///e:/BaiTap/Logistics/backend/src/test/java/com/superfast/delivery/UserJourneyAcceptanceTests.java#L1306-L1356) | Trả `400` kèm đúng `fieldErrors.email`, `fieldErrors.phone`, `fieldErrors.plateNumber`, không `500` | Đạt 100% | **PASS** | — |
| **TC-29** | Biên `MOTORBIKE` đầy đủ BE vs FE (`width=85`, `height=85`, `40×40×150` `vol=60kg`, `COLD_CHAIN`) | BE: [`UserJourneyAcceptanceTests.tc29_blocksMotorbikeForWidthHeightVolumetricWeightAndColdChain`](file:///e:/BaiTap/Logistics/backend/src/test/java/com/superfast/delivery/UserJourneyAcceptanceTests.java#L1359-L1376)<br>FE: [`userScenarios25.test.tsx`](file:///e:/BaiTap/Logistics/src/flows/__tests__/userScenarios25.test.tsx#L322-L368) | Cả 4 ca bị chặn `400` + `fieldErrors.vehicleType` ở BE và `allowed=false` ở FE | Đạt 4/4 cả BE & FE | **PASS** | — |
| **TC-30** | Đối chiếu cước đủ 3 hạng (`SHOP`, `ENTERPRISE+HIGH_VALUE`) & 3 chiến lược | BE: [`UserJourneyAcceptanceTests.tc30_matchesFrontendPricingAcrossThreeTiersAndThreeStrategies`](file:///e:/BaiTap/Logistics/backend/src/test/java/com/superfast/delivery/UserJourneyAcceptanceTests.java#L1379-L1448)<br>FE: [`userScenarios25.test.tsx`](file:///e:/BaiTap/Logistics/src/flows/__tests__/userScenarios25.test.tsx#L393-L481) | Khớp từng đồng BE vs FE (`SHOP`, `ENTERPRISE+HIGH_VALUE`, `DISTANCE_TIER`, `TRUCK_CHARTER`) | Khớp 100%: `SHOP=122.187 ₫`, `ENTERPRISE_HV=151.591 ₫`, `DISTANCE_TIER=11.493.300 ₫`, `TRUCK_CHARTER=13.821.255 ₫` | **PASS** | — |
| **TC-31** | B2B2C lỗi kiểm định (`passed=false`, `conditionOk=false`) & hết tồn kho (`stockCount=0`) | BE: [`UserJourneyAcceptanceTests.tc31_b2b2cRejectsFailedInspectionAndZeroOriginStockWithoutNegativeCount`](file:///e:/BaiTap/Logistics/backend/src/test/java/com/superfast/delivery/UserJourneyAcceptanceTests.java#L1451-L1539) | Cả 3 điểm chặn trả `400`, tồn kho không tăng sai hoặc âm | Đạt 100% | **PASS** | — |
| **TC-32** | Tự động evict cache Banner **KHÔNG** gọi `/api/admin/cache/clear` | BE: [`UserJourneyAcceptanceTests.tc32_bannerToggleAutoEvictsPublicBannerCacheWithoutManualCacheClear`](file:///e:/BaiTap/Logistics/backend/src/test/java/com/superfast/delivery/UserJourneyAcceptanceTests.java#L1542-L1575) | `GET /api/public/banners` phản ánh trạng thái mới tức thì sau `PATCH /toggle` | Đạt cả 2 chiều ẩn & bật lại | **PASS** | — |
| **TC-33** | Bảo mật `/api/ai/**`, `/api/mcp` & OTP hết hạn | BE: [`UserJourneyAcceptanceTests.tc33_aiHeaderOverrideBlockedMcpDisabledBlockedGuestPiiRedactedAndExpiredOtpRejected`](file:///e:/BaiTap/Logistics/backend/src/test/java/com/superfast/delivery/UserJourneyAcceptanceTests.java#L1578-L1696) | (1) `X-Gemini-Api-Key` của `CUSTOMER` → `403`; (2) `mcpEnabled=false` → `403`; (3) Khách vãng lai hỏi AI không lộ PII/COD/cước; (4) OTP quá hạn → `400` | Đạt 4/4 nhánh | **PASS** | — |
| **TC-34** | Tranh chấp đồng thời 5 threads (`acceptLeg` & `origin-dispatch-dest`) + không trùng Chặng 2 | BE: [`UserJourneyAcceptanceTests.tc34_concurrentLegAcceptAndOriginDispatchPreventDoubleAcceptAndDoubleStockDeduct`](file:///e:/BaiTap/Logistics/backend/src/test/java/com/superfast/delivery/UserJourneyAcceptanceTests.java#L1699-L1785) | (1) `acceptLeg`: đúng **1** thread `200`, **4** thread bị từ chối (`400/403/409`); (2) `origin-dispatch-dest`: đúng **1** thread `200`, **4** thread `400/409`, tồn kho giảm đúng `1`, bảng `shipment_legs` chỉ có **đúng 1** dòng Chặng 2 (`INTER_PROVINCE`) | **Đã fix dứt điểm Đợt 2:**<br>• `acceptStatuses=[409, 409, 409, 409, 200]` (`200s=1, rejected=4`)<br>• `dispatchStatuses=[400, 400, 400, 400, 200]` (`200s=1, rejected=4`, `stockBefore=1, stockAfter=0`, `interProvinceLeg2Count=1`) | **PASS** | Tăng từ `FAIL` → `PASS` (0 lỗi `500`, 0 deadlock) |
| **TC-35** | Smoke test hạ tầng thật Docker PostgreSQL 16 + Redis 7 (`sfd-postgres` / `sfd-redis`) | Kiểm tra lệnh `docker ps` | Flyway `V1`–`V8` migrate sạch trên PostgreSQL 16, `redisConnected: true`, rate limit bằng Redis thật, bền vững sau restart | `docker ps` báo `failed to connect to the docker API at npipe:////./pipe/dockerDesktopLinuxEngine` — Docker Desktop vẫn đang tắt | **SKIPPED** | `SKIPPED (Docker offline)` — xem lệnh chạy lại Mục 4 |

---

## 4. Hướng dẫn chạy lại `TC-35` khi bật Docker Desktop

Khi mở Docker Desktop trên Windows, chạy các lệnh sau tại `E:\BaiTap\Logistics`:

```powershell
# 1. Khởi chạy PostgreSQL 16 (sfd-postgres) và Redis 7 (sfd-redis)
docker compose up -d
docker ps --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}"

# 2. Tạo database test riêng trên PostgreSQL (không đụng DB dev/prod)
docker exec -it sfd-postgres psql -U postgres -c "CREATE DATABASE superfast_smoke_test;"

# 3. Chạy kiểm chứng Flyway V1-V8 + kết nối Redis thật
Set-Location backend
.\mvnw.cmd test -Dtest=SuperFastIntegrationTests `
  "-Dspring.profiles.active=default" `
  "-Dspring.datasource.url=jdbc:postgresql://localhost:5432/superfast_smoke_test" `
  "-Dspring.datasource.username=postgres" `
  "-Dspring.datasource.password=postgres" `
  "-Dspring.data.redis.host=localhost" `
  "-Dspring.data.redis.port=6379"

# 4. Kiểm tra persistence sau restart container & Redis PING
docker compose restart postgres redis
docker exec -it sfd-postgres psql -U postgres -d superfast_smoke_test -c "SELECT version, description, success FROM flyway_schema_history ORDER BY installed_rank;"
docker exec -it sfd-redis redis-cli PING
```

---

## 5. Kết quả chạy toàn bộ 5 lệnh kiểm thử & Build (lần cuối)

| Lệnh kiểm tra | Phạm vi | Kết quả thực tế | Thời gian | Trạng thái |
|---|---|---|---|---|
| `cd backend; .\mvnw.cmd test -Dtest=UserJourneyAcceptanceTests` | 34 test chấp nhận Backend (`tc01`..`tc34`) | `Tests run: 34, Failures: 0, Errors: 0, Skipped: 0` | 82.79 s (test) / 01:31 min (Maven) | **PASS (`BUILD SUCCESS`)** |
| `cd backend; .\mvnw.cmd test -Dtest=SuperFastIntegrationTests` | 14 Integration test hồi quy Backend (không hardcode mật khẩu thật) | `Tests run: 14, Failures: 0, Errors: 0, Skipped: 0` | 57.86 s (test) / 01:07 min (Maven) | **PASS (`BUILD SUCCESS`)** |
| `npx vitest run src/flows/__tests__/userScenarios25.test.tsx` | 7 test block FE (`TC-01..TC-30`) | `Test Files 1 passed (1) \| Tests 7 passed (7)` | 10.46 s | **PASS** |
| `npm test` | Toàn bộ Vitest Frontend | `Test Files 27 passed (27) \| Tests 98 passed (98)` | 28.14 s | **PASS** |
| `npm run build` | TypeScript `tsc -b` + Vite production bundle | `FE25_EXIT=0 FETEST_EXIT=0 FEBUILD_EXIT=0` (`1834 modules transformed`) | 23.57 s | **PASS** |
