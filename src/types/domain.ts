export type Region = 'NORTH' | 'CENTRAL' | 'SOUTH';

export type UserRole = 'CUSTOMER' | 'OPERATIONS_STAFF' | 'DRIVER' | 'ADMIN';

export type AccountStatus = 'ACTIVE' | 'PENDING_APPROVAL' | 'LOCKED';

export type CustomerTier = 'INDIVIDUAL' | 'SHOP' | 'ENTERPRISE';

export type RoadVehicleType =
  | 'MOTORBIKE'
  | 'VAN'
  | 'TRUCK_2T'
  | 'TRUCK_5T'
  | 'TRUCK_CONTAINER';

export type ServiceSpeed = 'EXPRESS' | 'FAST' | 'STANDARD' | 'ECONOMY';

export type CargoType =
  | 'NORMAL'
  | 'FRAGILE'
  | 'HIGH_VALUE'
  | 'COLD_CHAIN'
  | 'BULKY'
  | 'SPECIAL';

export type DeliveryModel = 'DOOR_TO_DOOR' | 'DROP_OFF_TO_DOOR' | 'HUB_TO_HUB';

export type FeePayer = 'SENDER' | 'RECEIVER' | 'MONTHLY_DEBT';

export type PricingModel = 'ZONE_WEIGHT' | 'DISTANCE_TIER' | 'TRUCK_CHARTER';

export type ZoneType =
  | 'INTRA_PROVINCE'
  | 'INTRA_REGION'
  | 'INTER_REGION'
  | 'REMOTE';

export type HubType = 'POST_OFFICE' | 'PROVINCIAL_HUB';

export type OrderStatus =
  | 'CREATED'
  | 'PICKUP_REQUESTED'
  | 'PICKED_UP'
  | 'IN_ORIGIN_HUB'
  | 'LINEHAUL_IN_TRANSIT'
  | 'IN_TRANSIT_HUB'
  | 'IN_DEST_HUB'
  | 'OUT_FOR_DELIVERY'
  | 'DELIVERED'
  | 'DELIVERY_FAILED'
  | 'RETURNING'
  | 'RETURNED'
  | 'CANCELLED';

export type LegType = 'FIRST_MILE' | 'INTER_PROVINCE' | 'LAST_MILE';

export type LegStatus =
  | 'PENDING'
  | 'ASSIGNED'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'FAILED';

export type ManifestStatus = 'PACKING' | 'SEALED' | 'IN_TRANSIT' | 'ARRIVED';

export type RoutePoint = [number, number]; // [lng, lat]

export interface Province {
  id: string;
  code: string;
  name: string;
  region: Region;
  unitType?: 'CITY' | 'PROVINCE';
  centerLat: number;
  centerLng: number;
  isRemote: boolean;
  active: boolean;
}

export interface Hub {
  id: string;
  hubCode: string;
  name: string;
  provinceId: string;
  provinceName: string;
  district: string;
  address: string;
  hubType: HubType;
  lat: number;
  lng: number;
  workingHours: string;
  active: boolean;
  stockCount?: number;
}

export type AdminPermission =
  | 'MANAGE_DRIVERS'
  | 'MANAGE_STAFF'
  | 'MANAGE_HUBS'
  | 'MANAGE_PRICING'
  | 'MANAGE_COD'
  | 'VIEW_REPORTS';

export type ManagedRegion = 'ALL' | 'NORTH' | 'CENTRAL' | 'SOUTH';

export interface User {
  id: string;
  email: string;
  phone: string;
  fullName: string;
  passwordHash: string;
  role: UserRole;
  accountStatus: AccountStatus;
  assignedHubId?: string;
  isSuperAdmin?: boolean;
  permissions?: AdminPermission[];
  mustChangePassword?: boolean;
  managedRegion?: ManagedRegion;
  rejectionReason?: string;
}

export interface CustomerProfile {
  id: string;
  userId: string;
  tier: CustomerTier;
  companyName?: string;
  taxCode?: string;
  discountRate: number;
  creditLimit: number;
  currentDebt: number;
  bankName: string;
  bankAccountNumber: string;
  defaultAddressId?: string;
}

export interface DriverProfile {
  id: string;
  userId: string;
  homeProvinceId: string;
  homeHubId: string;
  vehicleType: RoadVehicleType;
  plateNumber: string;
  licenseNumber: string;
  maxWeightKg: number;
  maxVolumeCbm: number;
  isAvailable: boolean;
  gplxDocName?: string;
  vehicleDocName?: string;
  submittedAt: string;
}

export interface SavedAddress {
  id: string;
  customerId: string;
  label: string;
  contactName: string;
  phone: string;
  provinceId: string;
  ward: string;
  streetAddress: string;
  lat: number;
  lng: number;
  isDefault: boolean;
}

export interface Order {
  id: string;
  waybillCode: string;
  customerId: string;
  originProvinceId: string;
  destProvinceId: string;
  senderName: string;
  senderPhone: string;
  senderAddress: string;
  receiverName: string;
  receiverPhone: string;
  receiverAddress: string;
  receiverLat: number;
  receiverLng: number;
  lengthCm: number;
  widthCm: number;
  heightCm: number;
  actualWeightKg: number;
  chargeableWeightKg: number;
  cargoType: CargoType;
  serviceSpeed: ServiceSpeed;
  deliveryModel: DeliveryModel;
  feePayer: FeePayer;
  vehicleType: RoadVehicleType;
  pricingModel: PricingModel;
  zoneType: ZoneType;
  standardDistanceKm: number;
  declaredValue: number;
  codAmount: number;
  baseFreightFee: number;
  speedSurcharge: number;
  cargoSurcharge: number;
  fuelSurcharge: number;
  discountAmount: number;
  insuranceFee: number;
  codFee: number;
  totalShippingFee: number;
  status: OrderStatus;
  failedAttempts: number;
  failedReason?: string;
  failedNote?: string;
  failedPhotoUrl?: string;
  rescheduledDate?: string;
  rescheduledShift?: string;
  codSettlementId: string | null;
  note?: string;
  etaLabel: string;
  estimatedDeliveryAt?: string;
  originHubId?: string;
  destHubId?: string;
  b2b2cStage?: B2b2cStage;
  stampCode?: string;
  originStocked?: boolean;
  originInspectedAt?: string;
  originDeductedAt?: string;
  destStocked?: boolean;
  destInspectedAt?: string;
  destDeductedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export type B2b2cStage =
  | 'SUBMITTED_TO_ORIGIN_HUB'
  | 'ORIGIN_HUB_APPROVED'
  | 'LEG1_DRIVER_ACCEPTED'
  | 'LEG1_PICKED_UP_FROM_SHOP'
  | 'ORIGIN_HUB_INSPECTED_STAMPED'
  | 'ORIGIN_DISPATCHED_DEDUCTED'
  | 'LEG2_DRIVER_ACCEPTED'
  | 'LEG2_DELIVERED_TO_DEST_HUB'
  | 'DEST_HUB_INSPECTED_STOCKED'
  | 'DEST_DISPATCHED_TO_LAST_MILE'
  | 'LEG3_DRIVER_ACCEPTED_DELIVERING'
  | 'DELIVERED_TO_CUSTOMER';

export interface ShipmentLeg {
  id: string;
  orderId: string;
  waybillCode: string;
  legSequence: number;
  legType: LegType;
  fromProvinceId: string;
  toProvinceId: string;
  fromLabel: string;
  toLabel: string;
  district?: string;
  hubId?: string;
  driverId?: string;
  manifestId?: string;
  status: LegStatus;
  selectedRouteName?: string;
  selectedPolyline?: RoutePoint[];
  selectedDistanceKm?: number;
  selectedEtaMinutes?: number;
  acceptedAt?: string;
  customRouteNote?: string;
  podImageUrl?: string;
  podLat?: number;
  podLng?: number;
  podCapturedAt?: string;
  podNote?: string;
  codCollected?: boolean;
}

export interface OrderStatusHistory {
  id: string;
  orderId: string;
  status: OrderStatus;
  title: string;
  description: string;
  actorName: string;
  location: string;
  createdAt: string;
}

export interface Manifest {
  id: string;
  manifestCode: string;
  originHubId: string;
  destHubId: string;
  originProvinceId: string;
  destProvinceId: string;
  driverId: string;
  driverName: string;
  vehiclePlate: string;
  vehicleType: RoadVehicleType;
  maxWeightKg: number;
  maxVolumeCbm: number;
  orderIds: string[];
  status: ManifestStatus;
  sealedAt?: string;
  arrivedAt?: string;
  createdAt: string;
}

export interface PricingRule {
  id: string;
  code: string;
  pricingModel: PricingModel;
  zoneType: ZoneType;
  vehicleType: RoadVehicleType;
  minUnit: number;
  maxUnit: number;
  basePrice: number;
  stepUnit: number;
  stepPrice: number;
  volumetricDivisor: number;
  stopFee?: number;
  tollFee?: number;
  twoEndHandlingFee?: number;
  active: boolean;
}

export interface SurchargeConfig {
  id: string;
  key: string;
  label: string;
  category: 'SPEED' | 'CARGO' | 'FUEL' | 'DISCOUNT' | 'INSURANCE' | 'COD';
  value: number;
  minFee?: number;
  unit: 'MULTIPLIER' | 'VND' | 'PERCENT';
}

export interface CodSettlement {
  id: string;
  settlementCode: string;
  customerId: string;
  customerName: string;
  cutoffDate: string;
  orderIds: string[];
  grossCodAmount: number;
  totalFeeDeducted: number;
  netPayoutAmount: number;
  bankAccount: string;
  bankRef: string;
  status: 'PAID';
  settledBy: string;
  settledAt: string;
}

export interface Invoice {
  id: string;
  invoiceCode: string;
  customerId: string;
  periodLabel: string;
  amount: number;
  status: 'UNPAID' | 'PAID';
  paymentGateway?: 'VNPAY' | 'MOMO';
  paidAt?: string;
  hmacVerified?: boolean;
}

export interface AuditLog {
  id: string;
  actorName: string;
  actorRole: UserRole;
  action: string;
  entity: string;
  detail: string;
  category: 'PRICING' | 'SURCHARGE' | 'FLEET' | 'COD' | 'HUB' | 'STAFF' | 'ADMIN';
  createdAt: string;
}

export interface FailedCallLog {
  id: string;
  orderId: string;
  actorName: string;
  note: string;
  createdAt: string;
}

export interface RouteOption {
  id: string;
  name: string;
  tag: string;
  tagTone: 'green' | 'slate' | 'blue';
  distanceKm: number;
  etaMinutes: number;
  etaLabel: string;
  description: string;
  polyline: RoutePoint[];
}

export interface QuoteInput {
  originProvinceId: string;
  destProvinceId: string;
  lengthCm: number;
  widthCm: number;
  heightCm: number;
  actualWeightKg: number;
  cargoType: CargoType;
  serviceSpeed: ServiceSpeed;
  vehicleType: RoadVehicleType;
  pricingModel: PricingModel;
  customerTier: CustomerTier;
  declaredValue: number;
  codAmount: number;
  extraStops?: number;
  charterTrips?: number;
  deliveryDistanceKm?: number;
}

export interface QuoteBreakdown {
  zoneType: ZoneType;
  standardDistanceKm: number;
  chargeableWeightKg: number;
  volumetricWeightKg: number;
  volumetricDivisor?: number;
  parcelTier?: 'LIGHT' | 'HEAVY';
  parcelTierLabel?: string;
  baseFreightFee: number;
  speedMultiplier: number;
  speedSurcharge: number;
  cargoSurcharge: number;
  fuelSurcharge: number;
  discountRate: number;
  discountAmount: number;
  insuranceFee: number;
  codFee: number;
  totalShippingFee: number;
  etaLabel: string;
  vehicleCheck: {
    allowed: boolean;
    reason?: string;
  };
}

export interface HeroBanner {
  id: string;
  title: string;
  subtitle: string;
  imageUrl: string;
  occasionTag: string;
  ctaLabel: string;
  ctaLink: string;
  secondaryCtaLabel?: string | null;
  secondaryCtaLink?: string | null;
  displayOrder: number;
  active: boolean;
  updatedBy?: string | null;
  updatedAt?: string | null;
}

export interface NewsArticle {
  id: string;
  slug: string;
  title: string;
  summary: string;
  content: string;
  thumbnailUrl: string;
  category: string;
  publishedDate: string;
  featured: boolean;
  active: boolean;
}

