# Implementation Plan 15: Vietnamese AI Chatbot NLU, 63-Province City/Typo Aliases & Multi-Turn Context

**Design Spec:** [Spec 15](file:///e:/BaiTap/Logistics/docs/superpowers/specs/2026-12-28-15-ai-chatbot-nlu-context-and-63province-aliases-design.md)

## Tasks

1. **Create shared backend `ProvinceAliasMatcher` helper (`backend/src/main/java/com/superfast/delivery/service/ProvinceAliasMatcher.java`):**
   - Index all 63 province names, abbreviations (`HN`, `HCM`, `TPHCM`, `ĐN`, `HP`, `CT`, `BMT`, `SG`), and unambiguous cities/towns/hubs (including `Phan Thiết`, `La Gi`, `Mũi Né`, `Nha Trang`, `Đà Lạt`, `Vinh`, `Quy Nhơn`, `Buôn Ma Thuột`, `Pleiku`, `Biên Hòa`, `Vũng Tàu`, `Thủ Dầu Một`, `Hạ Long`, `Phú Quốc`, etc.).
   - Match exact longest-first word-bounded phrases and bounded multi-word typo matches (total Levenshtein distance `<= 1`, stopword-guarded, length >= 7 chars).

2. **Upgrade `LogisticsAiToolService.java` and `AiChatbotService.java`:**
   - Route `detectMentionedProvinces`, `findBestProvince`, and `searchHubs` through `ProvinceAliasMatcher`.
   - Fix multiline regex phone matching (`Pattern.find()`), `"số điện thoại"` false positive on `HIGH_VALUE`, labeled/landmark address parsing (`địa chỉ nhận là ...`), `cọc trước X` vs `COD`, and vehicle alignment (`VAN` for 51–800kg).
   - Suppress vague order hallucination (`t muốn tạo đon ư`), avoid false `Tìm bưu cục` inside delivery addresses, and add multi-turn correction/refinement slot merging over recent user turns (`Phan thiết cơ mà`, `đến ...`, `từ ...`, `100kg`).

3. **Upgrade Frontend (`src/utils/provinceAliases.ts`, `src/utils/aiLocalParser.ts`, `src/components/shared/AiChatbotWidget.tsx`, `src/pages/portal/CreateOrderPage.tsx`):**
   - Mirror the 63-province alias/typo matcher, multiline extraction, `số điện thoại` guard, `cọc` vs `COD`, and multi-turn history resolution in `runOfflineAiChatFallback` (`AiChatbotWidget` passes `priorTurns` cleanly to offline fallback too).
   - Prevent placeholder `0987654321` / `Khách nhận hàng` prefill leaks when absent, and sync `CreateOrderPage` query params on navigation changes.

4. **Tests & Deployment Verification:**
   - Add automated tests for the exact reported 3-message transcript (`t muốn tạo đon ư`, multi-line Hà Nội → Phan Thiến/Phan Thiết `200kg` order + `"cọc trước 2 triệu"`, and `"Phan thiết cơ mà"`) plus other city/typo scenarios (`Nha Trang`, `Đà Lạt`, `Buôn Ma Thuột`, `Vinh`).
   - Run `npx vitest run`, `npx tsc -b`, `npm run build`, and `.\backend\mvnw.cmd -f backend\pom.xml test package`.
   - Restart Spring Boot + Vite daemons cleanly and verify live over `https://msi.tail49f141.ts.net/`.
