export type Region = 'NORTH' | 'CENTRAL' | 'SOUTH';
export type UserRole = 'CUSTOMER' | 'OPERATIONS_STAFF' | 'DRIVER' | 'ADMIN';
export type AccountStatus = 'ACTIVE' | 'PENDING_APPROVAL' | 'LOCKED';
export type CustomerTier = 'INDIVIDUAL' | 'SHOP' | 'ENTERPRISE';
export type RoadVehicleType = 'MOTORBIKE' | 'VAN' | 'TRUCK_2T' | 'TRUCK_5T' | 'TRUCK_CONTAINER';
export type ServiceSpeed = 'EXPRESS' | 'FAST' | 'STANDARD' | 'ECONOMY';
export type CargoType = 'NORMAL' | 'FRAGILE' | 'HIGH_VALUE' | 'COLD_CHAIN' | 'BULKY' | 'SPECIAL';
export type DeliveryModel = 'DOOR_TO_DOOR' | 'DROP_OFF_TO_DOOR' | 'HUB_TO_HUB';
export type FeePayer = 'SENDER' | 'RECEIVER';
export type PricingModel = 'ZONE_WEIGHT' | 'DISTANCE_TIER' | 'TRUCK_CHARTER';
export type ZoneType = 'INTRA_PROVINCE' | 'INTRA_REGION' | 'INTER_REGION' | 'REMOTE';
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

export interface AuthUser {
  id: string;
  email: string;
  phone: string;
  fullName: string;
  role: UserRole;
  accountStatus: AccountStatus;
  isSuperAdmin: boolean;
  permissions: string[];
  mustChangePassword: boolean;
  assignedHubId?: string | null;
  managedRegion?: string | null;
  customerTier?: CustomerTier | null;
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
  deliveryModel: string;
  feePayer: string;
  vehicleType: RoadVehicleType;
  pricingModel: PricingModel;
  zoneType: ZoneType;
  standardDistanceKm: number;
  declaredValue: number;
  codAmount: number;
  totalShippingFee: number;
  status: OrderStatus;
  failedAttempts: number;
  codSettlementId?: string | null;
  etaLabel?: string | null;
  estimatedDeliveryAt?: string | null;
  originHubId?: string | null;
  destHubId?: string | null;
  b2b2cStage?: B2b2cStage | null;
  stampCode?: string | null;
  originStocked?: boolean;
  destStocked?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ShipmentLeg {
  id: string;
  orderId: string;
  waybillCode: string;
  legSequence: number;
  legType: 'FIRST_MILE' | 'INTER_PROVINCE' | 'LAST_MILE';
  fromProvinceId: string;
  toProvinceId: string;
  fromLabel: string;
  toLabel: string;
  district?: string | null;
  hubId?: string | null;
  driverId?: string | null;
  manifestId?: string | null;
  status: 'PENDING' | 'ASSIGNED' | 'IN_PROGRESS' | 'COMPLETED' | 'FAILED';
  selectedRouteName?: string | null;
  selectedDistanceKm?: number | null;
  selectedEtaMinutes?: number | null;
  acceptedAt?: string | null;
}

export interface OrderSummaryDto {
  id: string;
  waybillCode: string;
  originProvinceId: string;
  destProvinceId: string;
  senderName: string;
  senderAddress: string;
  receiverName: string;
  receiverAddress: string;
  chargeableWeightKg: number;
  codAmount: number;
  cargoType: CargoType;
  serviceSpeed: ServiceSpeed;
  status: OrderStatus;
  b2b2cStage?: B2b2cStage | null;
  stampCode?: string | null;
  originHubId?: string | null;
  destHubId?: string | null;
  failedAttempts: number;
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
  defaultAddress: boolean;
}

export interface ManifestDto {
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
  status: 'PACKING' | 'SEALED' | 'IN_TRANSIT' | 'ARRIVED';
  sealedAt?: string | null;
  arrivedAt?: string | null;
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
  displayOrder: number;
  active: boolean;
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
