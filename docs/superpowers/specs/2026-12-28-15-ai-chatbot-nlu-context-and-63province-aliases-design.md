# Design Spec 15: Vietnamese AI Chatbot NLU Accuracy, 63-Province City/Typo Aliases & Multi-Turn Correction Context

**Date:** 2026-12-28  
**Modules:** `backend/src/main/java/com/superfast/delivery/service/ProvinceAliasMatcher.java`, `LogisticsAiToolService.java`, `AiChatbotService.java`, `src/utils/aiLocalParser.ts`, `src/components/shared/AiChatbotWidget.tsx`, `src/pages/portal/CreateOrderPage.tsx`

---

## 1. Intent & Why

Real-world Vietnamese logistics chat messages are often multi-line, contain provincial cities rather than official province names (e.g., `Phan Thiết` instead of `Bình Thuận`), include minor spelling/diacritic typos (`Phan Thiến`, `gia hàng chuẩn`, `tạo đon`), use labels like `số điện thoại` or landmark addresses without house numbers (`địa chỉ nhận là trung tâm bưu cục của Phan Thiết`), and make short conversational corrections (`Phan thiết cơ mà`). Meanwhile, vague questions (`t muốn tạo đon ư`) must ask for missing details without fabricating a fake order from stale chat history.

## 2. Goals & Architecture

- **63-Province City/District & Typo Resolution (`ProvinceAliasMatcher` + `aiLocalParser.ts`):**
  - Map unambiguous major cities, towns, and hubs across all 63 Vietnam provinces (`Phan Thiết`/`La Gi`/`Mũi Né` -> `Bình Thuận`, `Nha Trang` -> `Khánh Hòa`, `Đà Lạt` -> `Lâm Đồng`, `Vinh` -> `Nghệ An`, `Quy Nhơn` -> `Bình Định`, `Buôn Ma Thuột` -> `Đắk Lắk`, `Pleiku` -> `Gia Lai`, `Biên Hòa` -> `Đồng Nai`, `Thủ Dầu Một` -> `Bình Dương`, `Hạ Long`/`Móng Cái` -> `Quảng Ninh`, `Phú Quốc`/`Rạch Giá` -> `Kiên Giang`, etc.).
  - Support longest-phrase/whole-word matching and safe multi-word fuzzy typo tolerance (Levenshtein edit distance `<= 1` for >= 7-char multi-word geographic aliases such as `Phan Thiến` -> `Phan Thiết`, excluding non-geographic stopwords).
  - Resolve `searchHubs` by resolved province/city so queries like `Phan Thiết` return all L1 RAM hubs in `Bình Thuận` rather than `0 điểm phù hợp`.
- **Multiline Order Extraction (`LogisticsAiToolService` & `aiLocalParser.ts`):**
  - Replace single-line `.matches(".*0\\d{9}.*")` with multiline-safe `Pattern.find()` so multi-line messages trigger `parse_order_from_text` consistently.
  - Guard `HIGH_VALUE` keyword `điện thoại` against phone labels (`số điện thoại`, `sđt`).
  - Extract both numbered street addresses and explicit labeled hub/landmark addresses (`địa chỉ nhận là ...`, `giao tại ...`, `nhận tại ...`).
  - Distinguish advance deposits (`cọc trước 2 triệu`) from COD cash-on-delivery (`cod`/`thu hộ`) so deposits are surfaced clearly without inflating COD or cargo type falsely.
  - Align vehicle selection (`selectVehicleForOrder`) with domain `isVehicleAllowed` (`MOTORBIKE`, `VAN`, `TRUCK_2T`, `TRUCK_5T`, `TRUCK_CONTAINER`).
  - Trigger `Tìm bưu cục` only on genuine hub-lookup intent, never merely because an order delivery address mentions the word `bưu cục`.
- **Zero-Hallucination & Multi-Turn Correction Context (`AiChatbotService` & `AiChatbotWidget`):**
  - Reject vague order-intent phrases with zero concrete slots (`t muốn tạo đon ư`, `tạo đơn nhanh t tao`) into `Hướng dẫn tạo đơn` (`needOrderDetails = true`, `extractedOrder = null`), never injecting stale routes from earlier messages.
  - Handle short follow-up corrections/refinements (`Phan thiết cơ mà`, `đến Nha Trang nhé`, `đổi sang hỏa tốc`, `100kg`) by merging against the most recent concrete *user* order/route turn (ignoring earlier erroneous bot replies) and updating the targeted origin/destination or package slot.
  - Ensure `CreateOrderPage` responds reactively when `searchParams` update while already mounted.

## 3. Verification

- Frontend unit/component tests (`src/utils/__tests__/aiParser.test.ts`, `src/components/shared/__tests__/AiChatbotWidget.test.tsx`).
- Backend integration tests (`SuperFastIntegrationTests.java`).
- Live verification via Tailscale Funnel (`https://msi.tail49f141.ts.net/`).
