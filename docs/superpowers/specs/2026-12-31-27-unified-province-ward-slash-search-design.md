# Spec 27: Unified `Tỉnh/Thành phố / Phường/Xã/Thị xã` Slash Search & Real Hub Filtering

**Date:** 2026-12-31  
**Status:** Auto-Approved per User Instruction (#3, #27)  
**Scope:** Frontend Search Utilities, Hub Filtering, Combobox UX across Public, Portal, Ops, and Admin Portals  

---

## 1. Goal & User Requirement
Allow users to type a Province/City followed immediately by a slash `/` and a Ward/Commune/Town (`Phường / Xã / Thị xã`) in search and lookup inputs (e.g., `Hà Nội / Gia Thụy`, `TP. Hồ Chí Minh / Sài Gòn`, `Lâm Đồng / Phan Thiết`) so that hub suggestions, post office filtering, address selection, order creation, and dispatch searches are faster and more intuitive on Vietnam's 2-tier 34-province administrative model.

## 2. Architecture & Design
1. **Shared Slash Query Parser & Suggester (`src/utils/locationSlashSearch.ts`):**
   - `parseLocationSlashQuery(raw: string): { hasSlash: boolean; rawProvinceQuery: string; rawWardQuery: string }`: splits on the first `/`, trimming both parts safely.
   - `resolveProvinceMatches(provinces, rawQuery)`: resolves canonical `34` province names AND `63 -> 34` merged aliases (via `provinceAliases.ts` / `resolveProvinceId`) using Vietnamese diacritic-insensitive matching (`removeAccents`).
   - `buildProvinceWardSuggestions(provinces, hubs, rawQuery, limit = 12)`:
     - When `hasSlash === true`: matches the resolved province(s) from the prefix before `/` and immediately lists matching real `Phường/Xã / Thị xã` entries (`hub.district` or verified ward names) along with hub counts inside that ward (e.g., `Hà Nội / Phường Gia Thụy • 1 bưu cục`).
     - When `hasSlash === false` and query matches a province or alias (or hub district/name): offers quick actions to both filter that province directly AND append ` / ` to pick a ward (`Gợi ý chọn Phường/Xã: gõ Hà Nội / ...`).
2. **Enhanced Hub Filtering (`src/components/maps/hubFilter.ts`):**
   - Update `filterHubs(hubs, criteria)` so if `criteria.query` contains `/`:
     - Both `provincePart` (must match `hub.provinceName` or alias-resolved `hub.provinceId`) AND `wardPart` (must match `hub.district` / `hub.address` / `hub.name`) are evaluated cleanly together!
3. **Reusable Input Component (`src/components/shared/ProvinceWardSlashInput.tsx`):**
   - Supports direct typing (`value` / `onChange`), `/` live suggestion dropdown (Light + Dark Mode styled), keyboard navigation (`ArrowDown`, `ArrowUp`, `Enter`, `Escape`), quick hint `"Nhập Tỉnh/TP / Phường/Xã..."`, and callback `onSelectSuggestion({ provinceId, provinceName, ward, formattedValue })`.
4. **Integration Touchpoints:**
   - [HubNetworkPage.tsx](file:///e:/BaiTap/Logistics/src/pages/public/HubNetworkPage.tsx): Main search box upgraded with `ProvinceWardSlashInput` — selecting a suggestion sets `provinceId`, `district` (when ward chosen), `query`, and smoothly pans map + filters the 197 real hubs.
   - [HomePage.tsx](file:///e:/BaiTap/Logistics/src/pages/public/HomePage.tsx): Embedded `Tra cứu bưu cục` search box upgraded identically.
   - [CreateOrderPage.tsx](file:///e:/BaiTap/Logistics/src/pages/portal/CreateOrderPage.tsx): Add quick `"Tìm nhanh Tỉnh/TP / Phường/Xã"` filter bar / autocomplete in Sender & Receiver address cards to auto-fill `originProvinceId` / `destProvinceId` and surface matching `Phường/Xã` + nearest recommended hub cleanly.
   - [QuoteEstimatorPage.tsx](file:///e:/BaiTap/Logistics/src/pages/public/QuoteEstimatorPage.tsx) & [AddressesPage.tsx](file:///e:/BaiTap/Logistics/src/pages/portal/AddressesPage.tsx): Quick `"Tìm Tỉnh/TP / Phường/Xã"` slash input for fast origin/dest & ward selection.
   - [AdminProvincesHubsPage.tsx](file:///e:/BaiTap/Logistics/src/pages/admin/AdminProvincesHubsPage.tsx), [OrdersManagePage.tsx](file:///e:/BaiTap/Logistics/src/pages/portal/OrdersManagePage.tsx), [DispatchPage.tsx](file:///e:/BaiTap/Logistics/src/pages/ops/DispatchPage.tsx): Support `Tỉnh / Phường` slash queries inside existing search inputs.

## 3. Acceptance Criteria
- Typing `"Hà Nội / "` shows real Hanoi wards/communes (`Phường Gia Thụy`, `Phường Cầu Giấy`, ...) with hub counts; typing `"Hà Nội / Gia"` narrows immediately to `Phường Gia Thụy`.
- Typing legacy alias `"Bình Thuận / Phan Thiết"` or `"Lâm Đồng / Phan Thiết"` matches `prov-ld` and Phan Thiết hubs accurately.
- Selecting a suggestion filters hubs both in the side list and on `VietnamHubMap`.
- Zero regressions to existing `filterHubs` callers and Vitest tests.
