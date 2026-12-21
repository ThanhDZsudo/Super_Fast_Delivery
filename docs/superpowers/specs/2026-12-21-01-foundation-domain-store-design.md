# Design Spec 01: Core Foundation, 15-Entity Domain Model, State Machine & 3-Strategy Road Pricing Engine

**Date:** 2026-12-21  
**Module:** `src/types/`, `src/data/`, `src/domain/`, `src/store/`, `src/styles/`  
**SRS Traceability:** Sections 1.3, 1.4, 2.1, 2.5, 3.3, 3.4, 3.5, 4.1, 4.2, `FR-04`, `FR-07`, `FR-09`, `FR-12`, `FR-18`, `Bảng 3.1`, `Bảng 5.1`

---

## 1. Intent & Why

OmniLogiX Web Platform models a **100% Vietnam domestic road freight & logistics system** (no air, rail, or sea legs). Before building the 23 Desktop (`1440×900`) UI screens from Google Stitch, we need a shared, strongly typed foundation so every workspace (`Public`, `Customer`, `Operations`, `Driver`, `Admin`) operates on a single source of truth rather than disconnected mock stubs. Updating a status or picking a route in one workspace (e.g., Driver choosing `Cao tốc Bắc – Nam` and uploading `e-POD`) must immediately reflect on Customer tracking (`/tra-cuu/:waybillCode`) and Admin COD settlement (`/admin/cod-settlements`).

## 2. Goals, Non-Goals & Anti-Goals

### Goals
- Provide a unified React 19 + TypeScript + Tailwind CSS v4 visual token layer (`#0F4C81` Transport Navy, `#0B3A63` Dark Navy Sidebar, `#F97316` Delivery Orange, `#C2410C` WCAG ink orange, `#F8FAFC` Canvas, `Inter` + `JetBrains Mono`).
- Define strict TypeScript interfaces aligned with all **15 SRS v2.0 database tables** (`Province`, `Hub`, `User`, `CustomerProfile`, `DriverProfile`, `SavedAddress`, `Order`, `ShipmentLeg`, `OrderStatusHistory`, `Manifest`, `PricingRule`, `SurchargeConfig`, `CodSettlement`, `Invoice`, `AuditLog`).
- Seed authentic Vietnam logistics data covering **all 63 Provinces/Municipalities** across 3 regions (`NORTH`, `CENTRAL`, `SOUTH`, `isRemote`), realistic hubs (`POST_OFFICE` and `PROVINCIAL_HUB` across major provinces with dense Hà Nội/TP.HCM/Đà Nẵng/Hải Phòng/Cần Thơ coordinates matching GHN clustering UX), 5 road vehicles (`MOTORBIKE`, `VAN`, `TRUCK_2T`, `TRUCK_5T`, `TRUCK_CONTAINER`), sample users across all 4 roles + 3 customer tiers, sample manifests, settlements, and audit logs.
- Implement deterministic, unit-tested domain logic for:
  - Road Zone & Reference Distance lookup (`INTRA_PROVINCE`, `INTRA_REGION`, `INTER_REGION`, `REMOTE`).
  - **3-Strategy Pricing Engine** (`ZONE_WEIGHT` with `k=4000`, `DISTANCE_TIER`, `TRUCK_CHARTER - FTL`) + final formula `P_final`, including auto-blocking `MOTORBIKE` on `BULKY` or excessive dimensions/weight.
  - **13-State Order Machine** validator + `FR-09` edit/cancel lock enforcement + `FIRST_MILE` / `INTER_PROVINCE` / `LAST_MILE` leg decomposition (`FR-07`).
  - `localStorage`-backed reactive React store with a one-click `"Khôi phục dữ liệu mẫu"` reset utility.

### Non-Goals
- No Spring Boot / MySQL / Redis backend server process or real VNPay/MoMo/Google Maps paid network billing in this standalone frontend build.
- No mobile-only (`390×844`) responsive shells (Desktop `1440×900` first, clean desktop responsiveness).

### Anti-Goals
- Never allow disconnected static arrays per page (cross-portal mutations must propagate).
- Never allow customer shipping fees to change when a driver picks an alternative road route (`SRS 2.5 #2`).
- Never skip overlap validation on pricing rules or double-payout guards on COD settlements.

## 3. Constraints

- **100% Road Transport Only:** Only `MOTORBIKE`, `VAN`, `TRUCK_2T`, `TRUCK_5T`, `TRUCK_CONTAINER`; block `MOTORBIKE` when `cargoType === 'BULKY'` or weight > `50 kg` or dimension thresholds exceeded.
- **UC-01 Validation Bounds (`Bảng 5.1`):** phone `^0\d{9}$`, dimensions `> 0 && <= 600 cm`, weight `> 0 && <= 30000 kg`, `codAmount >= 0 && <= 100_000_000`, `declaredValue > 0` required if `HIGH_VALUE` (`mandatory insurance` when `> 3_000_000`).
- **Concurrency/Integrity Semantics (in-memory simulation):** `SELECT ... FOR UPDATE` guards simulated synchronously on driver assignment (prevent re-assigning non-`PENDING` legs with 409 conflict message) and COD settlement (reject orders where `codSettlementId !== null` or `status !== 'DELIVERED'` or `codAmount <= 0`).
- **Design Tokens (`hub-network-map.md`):** Override generic tokens from `MASTER.md` with SRS v2.0 `#0F4C81` Navy, `#F97316` Orange, `#C2410C` readable orange ink, `Inter` typography, and `JetBrains Mono` for codes/coordinates.

## 4. Approaches Considered & Selected

1. **Per-Page Static Mock State (Rejected):** Quick initially, fails cross-portal workflows (creating an order never appears in `/ops/hub-scan` or `/driver/tasks`).
2. **External Redux Toolkit + MSW Mock Server (Rejected):** Adds boilerplate/ceremony for a solo frontend codebase without real backend endpoints yet.
3. **Centralized Typed Domain Services + `React Context/useReducer` Store + `localStorage` Sync (Selected):** Pure TypeScript domain calculators/validators cleanly unit-tested via Vitest, wrapped in a reactive `OmniLogiXStoreProvider` with cross-tab/in-memory sync and demo reset. Easily swappable with REST API calls later.

## 5. Architecture & Component Contracts

### Module Breakdown
- `src/types/domain.ts`: Enums (`UserRole`, `CustomerTier`, `RoadVehicleType`, `ServiceSpeed`, `CargoType`, `DeliveryModel`, `FeePayer`, `PricingModel`, `ZoneType`, `OrderStatus`, `HubType`, `ManifestStatus`, `Region`) & 15 entity interfaces + `QuoteInput`, `QuoteBreakdown`.
- `src/domain/pricing.ts`:
  - `resolveZoneType(origin: Province, dest: Province): ZoneType`
  - `computeStandardDistanceKm(origin: Province, dest: Province): number` (Haversine × road winding factor `1.28`, deterministic)
  - `isVehicleAllowed(vehicle: RoadVehicleType, spec: { cargoType: CargoType; actualWeightKg: number; lengthCm: number; widthCm: number; heightCm: number }): { allowed: boolean; reason?: string }`
  - `calculatePricingQuote(input: QuoteInput, provinces: Province[], rules: PricingRule[], surcharges: SurchargeConfig[]): QuoteBreakdown`
  - `validatePricingRuleOverlap(candidate: PricingRule, existing: PricingRule[]): { valid: boolean; conflictRuleId?: string }`
- `src/domain/stateMachine.ts`:
  - `canTransitionOrder(from: OrderStatus, to: OrderStatus): boolean` (strict 13-state transition graph matching `Sơ đồ 3.3`)
  - `canEditOrCancelOrder(status: OrderStatus): boolean` (`CREATED` or `PICKUP_REQUESTED`)
  - `decomposeRoadLegs(order: Order, originHub: Hub, destHub: Hub): ShipmentLeg[]`
- `src/data/provinces63.ts`: Complete 63 Vietnam provinces (`HN`, `HCM`, `DN`, `HP`, `CT`, ... through all 63 with region & center coordinates + `isRemote`).
- `src/data/hubs.ts`: 70+ realistic `Hub` records distributed across Vietnam (dense clusters in Hà Nội, Hải Phòng, Đà Nẵng, TP.HCM, Cần Thơ plus provincial hubs in every province so every province satisfies SRS `"tối thiểu 1 Kho tổng cấp tỉnh"`!).
- `src/data/seed.ts`: Seeded users (4 roles + pending drivers), customer profiles, saved addresses, orders across lifecycle states, manifests, pricing rules across all 3 strategies, surcharge configs, COD settlements, invoices, and audit logs.
- `src/store/OmniLogiXContext.tsx`: React Provider exposing `state`, `currentUser`, and typed action dispatchers (`login`, `loginDemoRole`, `registerCustomer`, `registerDriver`, `createOrder`, `updateOrderDetails`, `cancelOrder`, `bulkCreateOrders`, `scanHubOrder`, `createOrSealManifest`, `arriveManifest`, `assignLegsToDriver`, `selectDriverRoute`, `completeLegDelivery`, `reportLegFailure`, `rescheduleFailedOrder`, `triggerReturnOrder`, `createPricingRule`, `updatePricingRule`, `updateSurchargeConfig`, `approveDriver`, `toggleDriverLock`, `upsertHub`, `updateProvince`, `confirmCodSettlement`, `payInvoiceOnline`, `saveAddress`, `deleteAddress`, `setDefaultAddress`, `resetDemoData`).
- `src/components/ui/`: Shared primitives (`StatusBadge`, `KpiCard`, `DataTable`, `ProvinceBadge`, `Modal`, `BrandLogo`, `RouteGuard`).
- `src/utils/format.ts`: Currency (`195.970 ₫`), Vietnamese accent normalization (`removeAccents`), date/time formatting, receiver phone/address masking (`098***4321`), deterministic mock Haversine distance.

## 6. Test Cases (TDD Baseline)

- `pricing.test.ts`:
  - `W_charge = max(W_thuc, (D*R*C)/4000)` verified (`5.5` vs `40*30*20/4000 = 6.0 -> 6.0`).
  - `ZONE_WEIGHT`, `DISTANCE_TIER`, `TRUCK_CHARTER` `P_base` and `P_final` accuracy across all 4 `M_speed` (`1.8, 1.3, 1.0, 0.8`), `D_customer`, mandatory insurance `declaredValue > 3_000_000`, and `F_cod`.
  - Auto-blocking `MOTORBIKE` for `BULKY` or weight > `50 kg`.
  - Interval overlap validator catching overlapping `(minUnit, maxUnit)` within matching `(pricingModel, zoneType, vehicleType)`.
- `stateMachine.test.ts`:
  - Allowed vs disallowed 13-state transitions (`CREATED -> CANCELLED`, `PICKUP_REQUESTED -> CANCELLED`, `IN_ORIGIN_HUB -> CANCELLED` rejected).
  - `decomposeRoadLegs` produces 3 legs (`FIRST_MILE`, `INTER_PROVINCE`, `LAST_MILE`) for inter-province orders and `1–2` legs for intra-province `HUB_TO_HUB` / `DOOR_TO_DOOR`.

## 7. What's Left to Builder

- Build exact domain utilities first under TDD (`RED -> GREEN`), then connect UI modules (Specs 02–07).
- Use `Map` / lookup indexes in `provinces63` and `hubs` for fast accent-insensitive search & filtering.
