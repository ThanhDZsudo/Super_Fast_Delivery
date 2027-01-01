import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeftRight, Calculator, Lock } from 'lucide-react';
import type {
  CargoType,
  CustomerTier,
  PricingModel,
  RoadVehicleType,
  ServiceSpeed,
} from '../../types/domain';
import { PublicLayout } from '../../layouts/PublicLayout';
import { useOmniLogiXStore } from '../../store/OmniLogiXContext';
import {
  calculatePricingQuote,
  CARGO_LABELS,
  GHN_PARCEL_TARIFF,
  GHN_SOURCE_URL,
  isSpeedAllowedForVehicle,
  isVehicleAllowed,
  LUU_LE_LONG_CORRIDOR_TARIFF,
  LUU_LE_SHORT_DISTANCE_TARIFF,
  LUU_LE_SOURCE_URL,
  MOTORBIKE_MAX_DISTANCE_KM,
  SPEED_LABELS,
  VEHICLE_LABELS,
  ZONE_LABELS,
} from '../../domain/pricing';
import { formatVnd } from '../../utils/format';
import { MoneyInput } from '../../components/ui/MoneyInput';
import { RequiredMark } from '../../components/ui/FormLabel';
import { VietnamCorridorMap } from '../../components/maps/VietnamCorridorMap';
import { ProvinceWardSlashInput } from '../../components/shared/ProvinceWardSlashInput';

const STRATEGIES: { model: PricingModel; label: string }[] = [
  { model: 'ZONE_WEIGHT', label: '1. Bưu kiện theo Vùng Tỉnh & Nấc kg (ZONE_WEIGHT)' },
  { model: 'DISTANCE_TIER', label: '2. Xe tải cự ly ngắn ≤ 300 km (DISTANCE_TIER)' },
  { model: 'TRUCK_CHARTER', label: '3. Thuê nguyên chuyến cố định Liên tỉnh (TRUCK_CHARTER)' },
];

const VEHICLES: RoadVehicleType[] = [
  'MOTORBIKE',
  'VAN',
  'TRUCK_2T',
  'TRUCK_5T',
  'TRUCK_CONTAINER',
];

const SPEEDS: ServiceSpeed[] = ['EXPRESS', 'FAST', 'STANDARD', 'ECONOMY'];

export function QuoteEstimatorPage() {
  const { state } = useOmniLogiXStore();

  const [pricingModel, setPricingModel] = useState<PricingModel>('ZONE_WEIGHT');
  const [originId, setOriginId] = useState('prov-hn');
  const [destId, setDestId] = useState('prov-hcm');
  const [originSlashQuery, setOriginSlashQuery] = useState('');
  const [destSlashQuery, setDestSlashQuery] = useState('');
  const [lengthCm, setLengthCm] = useState(80);
  const [widthCm, setWidthCm] = useState(60);
  const [heightCm, setHeightCm] = useState(50);
  const [actualWeightKg, setActualWeightKg] = useState(45);
  const [cargoType, setCargoType] = useState<CargoType>('BULKY');
  const [customerTier, setCustomerTier] = useState<CustomerTier>('SHOP');
  const [declaredValue, setDeclaredValue] = useState(12_000_000);
  const [codAmount, setCodAmount] = useState(3_500_000);
  const [vehicleType, setVehicleType] = useState<RoadVehicleType>('TRUCK_2T');
  const [selectedSpeed, setSelectedSpeed] = useState<ServiceSpeed>('FAST');
  const [extraStops, setExtraStops] = useState(1);
  const [charterTrips, setCharterTrips] = useState(1);
  const [deliveryDistanceKm, setDeliveryDistanceKm] = useState(12);
  const [tariffTab, setTariffTab] = useState<'SHORT' | 'NS' | 'SN'>('NS');

  const isSameProvince = originId === destId;

  const originProv =
    state.provinces.find((p) => p.id === originId) ?? state.provinces[0];
  const destProv =
    state.provinces.find((p) => p.id === destId) ?? state.provinces[1];

  const speedQuotes = useMemo(() => {
    return SPEEDS.map((speed) => ({
      speed,
      quote: calculatePricingQuote(
        {
          originProvinceId: originId,
          destProvinceId: destId,
          lengthCm,
          widthCm,
          heightCm,
          actualWeightKg,
          cargoType,
          serviceSpeed: speed,
          vehicleType,
          pricingModel,
          customerTier,
          declaredValue,
          codAmount,
          extraStops,
          charterTrips,
          deliveryDistanceKm: isSameProvince ? deliveryDistanceKm : undefined,
        },
        state.provinces,
        state.pricingRules,
        state.surchargeConfigs,
      ),
    }));
  }, [
    originId,
    destId,
    lengthCm,
    widthCm,
    heightCm,
    actualWeightKg,
    cargoType,
    vehicleType,
    pricingModel,
    customerTier,
    declaredValue,
    codAmount,
    extraStops,
    charterTrips,
    isSameProvince,
    deliveryDistanceKm,
    state.provinces,
    state.pricingRules,
    state.surchargeConfigs,
  ]);

  const activeQuote =
    speedQuotes.find((q) => q.speed === selectedSpeed)?.quote ??
    speedQuotes[1].quote;

  return (
    <PublicLayout>
      <div className="mx-auto max-w-[1340px] space-y-5 px-6 py-6">
        <div className="space-y-3">
          <h1 className="text-2xl font-extrabold text-[#0F172A]">
            Công cụ Ước tính Cước Vận tải Đường bộ Toàn quốc
          </h1>

          {/* 3-Strategy Switcher Tabs */}
          <div className="grid grid-cols-1 gap-2 rounded-2xl border border-[#E2E8F0] bg-white p-2 shadow-xs md:grid-cols-3">
            {STRATEGIES.map((s) => {
              const active = pricingModel === s.model;
              return (
                <button
                  key={s.model}
                  type="button"
                  onClick={() => {
                    setPricingModel(s.model);
                    if (s.model === 'TRUCK_CHARTER' && vehicleType === 'MOTORBIKE') {
                      setVehicleType('TRUCK_2T');
                    }
                  }}
                  className={`rounded-xl px-4 py-2.5 text-left text-xs font-bold transition ${
                    active
                      ? 'bg-[#0F4C81] text-white shadow-xs'
                      : 'text-[#475569] hover:bg-slate-50'
                  }`}
                >
                  {s.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* LEFT 48% Inputs */}
          <div className="space-y-4 rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xs lg:col-span-6">
            <div>
              <h2 className="text-sm font-bold text-[#0F172A]">
                Mốc Tỉnh/Thành phố đi – đến
              </h2>
              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                <ProvinceWardSlashInput
                  provinces={state.provinces}
                  hubs={state.hubs}
                  value={originSlashQuery}
                  onChange={setOriginSlashQuery}
                  onSelectSuggestion={(sug) => setOriginId(sug.provinceId)}
                  placeholder="Tìm nơi gửi: Tỉnh/TP / Phường/Xã..."
                  ariaLabel="Tìm nhanh Tỉnh/TP và Phường/Xã điểm đi"
                  inputClassName="h-9"
                />
                <ProvinceWardSlashInput
                  provinces={state.provinces}
                  hubs={state.hubs}
                  value={destSlashQuery}
                  onChange={setDestSlashQuery}
                  onSelectSuggestion={(sug) => setDestId(sug.provinceId)}
                  placeholder="Tìm nơi nhận: Tỉnh/TP / Phường/Xã..."
                  ariaLabel="Tìm nhanh Tỉnh/TP và Phường/Xã điểm đến"
                  inputClassName="h-9"
                />
              </div>
              <div className="mt-2.5 grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                <select
                  aria-label="Mốc Tỉnh đi"
                  value={originId}
                  onChange={(e) => setOriginId(e.target.value)}
                  className="h-10 rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm font-medium"
                >
                  {state.provinces.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  aria-label="Đổi chiều Tỉnh"
                  onClick={() => {
                    setOriginId(destId);
                    setDestId(originId);
                  }}
                  className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#E2E8F0] text-[#475569] hover:bg-slate-50"
                >
                  <ArrowLeftRight className="h-4 w-4" />
                </button>
                <select
                  aria-label="Mốc Tỉnh đến"
                  value={destId}
                  onChange={(e) => setDestId(e.target.value)}
                  className="h-10 rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm font-medium"
                >
                  {state.provinces.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="mt-2.5 rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] px-3.5 py-2 text-xs font-semibold text-[#0F4C81]">
                Vùng cước: {ZONE_LABELS[activeQuote.zoneType]} ({activeQuote.zoneType}) • Khoảng cách tính cước:{' '}
                {activeQuote.standardDistanceKm.toLocaleString('vi-VN')} km
                {pricingModel === 'TRUCK_CHARTER'
                  ? ' • Áp dụng bảng giá cố định tuyến liên tỉnh (Vận Tải Lưu Lê)'
                  : ''}
              </div>
              {isSameProvince && (
                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-orange-200 bg-[#FFF7ED] px-3.5 py-2 text-xs">
                  <div>
                    <label
                      htmlFor="quote-intra-distance"
                      className="font-bold text-[#9A3412]"
                    >
                      Khoảng cách lấy → giao / bưu cục (km)
                      <RequiredMark />
                    </label>
                    <p className="text-[11px] text-[#C2410C]">
                      Xe máy chỉ áp dụng bán kính ≤ {MOTORBIKE_MAX_DISTANCE_KM} km (3 gói: Chuẩn / Nhanh / Hỏa tốc).
                    </p>
                  </div>
                  <input
                    id="quote-intra-distance"
                    type="number"
                    min="1"
                    max="100"
                    step="0.5"
                    value={deliveryDistanceKm}
                    onChange={(e) =>
                      setDeliveryDistanceKm(Math.max(1, Number(e.target.value) || 1))
                    }
                    className="h-9 w-24 rounded-lg border border-orange-300 bg-white px-2.5 text-sm font-bold text-[#0F172A] tabular-nums"
                  />
                </div>
              )}
            </div>

            <div>
              <h2 className="text-sm font-bold text-[#0F172A]">
                Kích thước, Khối lượng &amp; Quy đổi Đường bộ
              </h2>
              <div className="mt-2 grid grid-cols-4 gap-2.5">
                {[
                  { label: 'Dài (cm)', val: lengthCm, set: setLengthCm },
                  { label: 'Rộng (cm)', val: widthCm, set: setWidthCm },
                  { label: 'Cao (cm)', val: heightCm, set: setHeightCm },
                  { label: 'KL thực (kg)', val: actualWeightKg, set: setActualWeightKg },
                ].map((f) => (
                  <div key={f.label}>
                    <label className="mb-1 block text-[11px] font-medium text-[#475569]">
                      {f.label}
                      <RequiredMark />
                    </label>
                    <input
                      type="number"
                      min="1"
                      value={f.val}
                      onChange={(e) => f.set(Number(e.target.value) || 1)}
                      className="h-10 w-full rounded-lg border border-[#CBD5E1] px-2.5 text-sm font-semibold tabular-nums"
                    />
                  </div>
                ))}
              </div>
              <div className="mt-2 space-y-1.5 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 font-mono text-xs text-[#334155]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span>
                    W_quy_đổi = ({lengthCm}×{widthCm}×{heightCm}) / {activeQuote.volumetricDivisor ?? 5000} ={' '}
                    <strong>{activeQuote.volumetricWeightKg} kg</strong> → Tính cước:{' '}
                    <strong className="text-[#0F4C81]">{activeQuote.chargeableWeightKg} kg</strong>
                  </span>
                  {activeQuote.parcelTierLabel && (
                    <span
                      className={`rounded-full px-2 py-0.5 font-sans text-[10px] font-bold ${
                        activeQuote.parcelTier === 'LIGHT'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-orange-100 text-[#C2410C]'
                      }`}
                    >
                      {activeQuote.parcelTierLabel}
                    </span>
                  )}
                </div>
                {pricingModel === 'ZONE_WEIGHT' && Math.max(lengthCm, widthCm, heightCm) > GHN_PARCEL_TARIFF.maxSingleDimensionCm && (
                  <p className="font-sans text-[11px] font-semibold text-amber-700">
                    Lưu ý GHN: Bưu kiện nhẹ chuẩn ≤ {GHN_PARCEL_TARIFF.maxSingleDimensionCm} cm/chiều (hiện {Math.max(lengthCm, widthCm, heightCm)} cm — cân nhắc chuyển Xe tải theo km hoặc Thuê nguyên chuyến).
                  </p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#475569]">
                  Loại hàng hóa
                  <RequiredMark />
                </label>
                <select
                  value={cargoType}
                  onChange={(e) => setCargoType(e.target.value as CargoType)}
                  className="h-10 w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 text-xs font-medium"
                >
                  {(Object.keys(CARGO_LABELS) as CargoType[]).map((c) => (
                    <option key={c} value={c}>
                      {CARGO_LABELS[c]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#475569]">
                  Hạng khách hàng
                </label>
                <select
                  value={customerTier}
                  onChange={(e) => setCustomerTier(e.target.value as CustomerTier)}
                  className="h-10 w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 text-xs font-medium"
                >
                  <option value="INDIVIDUAL">Khách lẻ B2C (0%)</option>
                  <option value="SHOP">Chủ Shop TMĐT (Chiết khấu 8%)</option>
                  <option value="ENTERPRISE">Doanh nghiệp B2B (Chiết khấu 15%)</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#475569]">
                  Giá trị khai báo (VNĐ)
                  {cargoType === 'HIGH_VALUE' && <RequiredMark />}
                </label>
                <MoneyInput
                  aria-label="Giá trị khai báo (VNĐ)"
                  value={declaredValue}
                  onValueChange={setDeclaredValue}
                  className="h-10 w-full rounded-lg border border-[#CBD5E1] px-2.5 text-sm font-semibold tabular-nums focus:outline-hidden"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#475569]">
                  Tiền thu hộ COD (VNĐ)
                </label>
                <MoneyInput
                  aria-label="Tiền thu hộ COD (VNĐ)"
                  value={codAmount}
                  onValueChange={setCodAmount}
                  className="h-10 w-full rounded-lg border border-[#CBD5E1] px-2.5 text-sm font-semibold tabular-nums focus:outline-hidden"
                />
              </div>
            </div>

            {pricingModel === 'DISTANCE_TIER' && (
              <div>
                <label className="mb-1 block text-xs font-medium text-[#475569]">
                  Số điểm dừng trả hàng thêm (DISTANCE_TIER)
                </label>
                <input
                  type="number"
                  min="0"
                  max="10"
                  value={extraStops}
                  onChange={(e) => setExtraStops(Number(e.target.value) || 0)}
                  className="h-10 w-32 rounded-lg border border-[#CBD5E1] px-3 text-sm font-semibold"
                />
              </div>
            )}

            {pricingModel === 'TRUCK_CHARTER' && (
              <div>
                <label className="mb-1 block text-xs font-medium text-[#475569]">
                  Số chuyến thuê nguyên xe FTL (TRUCK_CHARTER)
                </label>
                <input
                  type="number"
                  min="1"
                  max="20"
                  value={charterTrips}
                  onChange={(e) => setCharterTrips(Number(e.target.value) || 1)}
                  className="h-10 w-32 rounded-lg border border-[#CBD5E1] px-3 text-sm font-semibold"
                />
              </div>
            )}

            <div>
              <div className="mb-1.5 flex items-center justify-between text-xs font-semibold text-[#0F172A]">
                <span>Lọc 5 loại phương tiện Đường bộ</span>
                <span className="text-[11px] font-medium text-[#64748B]">
                  Xe máy: nội tỉnh ≤ {MOTORBIKE_MAX_DISTANCE_KM} km
                </span>
              </div>
              <div className="grid grid-cols-5 gap-2">
                {VEHICLES.map((v) => {
                  const check = isVehicleAllowed(v, {
                    cargoType,
                    actualWeightKg,
                    lengthCm,
                    widthCm,
                    heightCm,
                    originProvinceId: originId,
                    destProvinceId: destId,
                    distanceKm: activeQuote.standardDistanceKm,
                    pricingModel,
                  });
                  const active = vehicleType === v && check.allowed;
                  return (
                    <button
                      key={v}
                      type="button"
                      disabled={!check.allowed}
                      title={check.reason}
                      onClick={() => {
                        setVehicleType(v);
                        if (v === 'MOTORBIKE' && selectedSpeed === 'ECONOMY') {
                          setSelectedSpeed('STANDARD');
                        }
                      }}
                      className={`flex flex-col items-center justify-center rounded-xl border p-2 text-center text-xs font-semibold ${
                        !check.allowed
                          ? 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400'
                          : active
                            ? 'border-[#F97316] bg-[#FFF7ED] text-[#C2410C]'
                            : 'border-[#E2E8F0] bg-white text-[#334155] hover:border-[#0F4C81]'
                      }`}
                    >
                      <span>{VEHICLE_LABELS[v]}</span>
                      {!check.allowed && (
                        <span className="mt-1 inline-flex items-center gap-0.5 text-[10px] font-bold text-red-600">
                          <Lock className="h-2.5 w-2.5" />
                          Chặn
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* RIGHT 52% Output Breakdown + Stylized Track Preview */}
          <div className="space-y-4 lg:col-span-6">
            <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-[#0F172A]">
                  {vehicleType === 'MOTORBIKE'
                    ? 'So sánh 3 Gói tốc độ Xe máy (≤ 20 km)'
                    : 'So sánh 4 Gói tốc độ Đường bộ'}
                </h2>
                {vehicleType === 'MOTORBIKE' && (
                  <span className="rounded-full bg-orange-50 px-2.5 py-0.5 text-[11px] font-semibold text-[#C2410C]">
                    Xe máy chỉ áp dụng Chuẩn / Nhanh / Hỏa tốc
                  </span>
                )}
              </div>
              <div className="mt-3 grid grid-cols-4 gap-2.5">
                {speedQuotes.map(({ speed, quote }) => {
                  const speedCheck = isSpeedAllowedForVehicle(vehicleType, speed);
                  const active = selectedSpeed === speed && speedCheck.allowed;
                  return (
                    <button
                      key={speed}
                      type="button"
                      disabled={!speedCheck.allowed}
                      title={speedCheck.reason}
                      onClick={() => setSelectedSpeed(speed)}
                      className={`rounded-xl border p-3 text-left transition ${
                        !speedCheck.allowed
                          ? 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400 opacity-60'
                          : active
                            ? 'border-[#F97316] bg-[#FFF7ED]'
                            : 'border-[#E2E8F0] bg-white hover:border-[#CBD5E1]'
                      }`}
                    >
                      <div className="text-[11px] font-bold text-[#475569]">
                        {SPEED_LABELS[speed].split(' ')[0]} (×{quote.speedMultiplier})
                      </div>
                      <div className="mt-1 text-base font-extrabold text-[#0F4C81] tabular-nums">
                        {speedCheck.allowed ? formatVnd(quote.totalShippingFee) : 'Khóa'}
                      </div>
                      <div className="mt-0.5 text-[11px] text-[#64748B]">
                        {speedCheck.allowed ? quote.etaLabel : 'Chỉ xe tải/van'}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs md:grid-cols-12">
              <div className="space-y-3 md:col-span-7">
                <div className="flex items-center gap-2 text-sm font-bold text-[#0F172A]">
                  <Calculator className="h-4 w-4 text-[#0F4C81]" />
                  Bảng phân rã công thức cước (P_final)
                </div>
                <div className="rounded-lg bg-[#F8FAFC] p-2 font-mono text-[10.5px] text-[#334155]">
                  P_final = ((P_base × M_speed) + F_cargo + F_fuel) × (1 - D_khách) + F_BH + F_COD
                </div>

                <dl className="space-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <dt className="text-[#475569]">
                      Cước cơ bản (P_base • {activeQuote.chargeableWeightKg}kg):
                    </dt>
                    <dd className="font-semibold tabular-nums">
                      {formatVnd(activeQuote.baseFreightFee)}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-[#475569]">
                      Điều chỉnh tốc độ (×{activeQuote.speedMultiplier}):
                    </dt>
                    <dd className="font-semibold tabular-nums">
                      {activeQuote.speedSurcharge >= 0 ? '+' : ''}
                      {formatVnd(activeQuote.speedSurcharge)}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-[#475569]">Phụ phí loại hàng (F_cargo):</dt>
                    <dd className="font-semibold tabular-nums">
                      +{formatVnd(activeQuote.cargoSurcharge)}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-[#475569]">Phụ phí nhiên liệu (F_fuel):</dt>
                    <dd className="font-semibold tabular-nums">
                      +{formatVnd(activeQuote.fuelSurcharge)}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-emerald-700">
                      Chiết khấu Hạng {customerTier} (-{activeQuote.discountRate}%):
                    </dt>
                    <dd className="font-semibold text-emerald-700 tabular-nums">
                      -{formatVnd(activeQuote.discountAmount)}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-[#475569]">Phí bảo hiểm khai giá (&gt;1tr):</dt>
                    <dd className="font-semibold tabular-nums">
                      +{formatVnd(activeQuote.insuranceFee)}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-[#475569]">Phí thu hộ COD:</dt>
                    <dd className="font-semibold tabular-nums">
                      +{formatVnd(activeQuote.codFee)}
                    </dd>
                  </div>
                </dl>

                <div className="flex items-center justify-between border-t border-[#E2E8F0] pt-3">
                  <span className="text-sm font-bold text-[#0F172A]">Tổng cước dự kiến</span>
                  <span className="text-xl font-extrabold text-[#EA580C] tabular-nums">
                    {formatVnd(activeQuote.totalShippingFee)}
                  </span>
                </div>

                <Link
                  to={`/portal/orders/create?origin=${originId}&dest=${destId}&speed=${selectedSpeed}&vehicle=${vehicleType}&weight=${actualWeightKg}`}
                  className="flex h-10 w-full items-center justify-center rounded-xl bg-[#F97316] text-xs font-bold text-white hover:bg-[#EA580C]"
                >
                  Tạo đơn với báo giá này →
                </Link>
              </div>

              <div className="flex flex-col justify-between md:col-span-5">
                <VietnamCorridorMap
                  originName={originProv.name}
                  destName={destProv.name}
                  originPoint={[originProv.centerLng, originProv.centerLat]}
                  destPoint={[destProv.centerLng, destProv.centerLat]}
                  heightClass="h-80"
                />
                <p className="mt-2 text-center text-[11px] text-[#64748B]">
                  {pricingModel === 'TRUCK_CHARTER'
                    ? 'Cước cố định tuyến liên tỉnh — Tài xế tự chủ đường đi'
                    : `Cước chuẩn theo cặp Tỉnh (${activeQuote.standardDistanceKm} km)`}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* GHN Light & Heavy Parcel Tariff Reference Table (Read-only for Public) */}
        <section className="rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-3">
            <div>
              <h2 className="text-base font-bold text-[#0F172A]">
                Bảng giá Vận chuyển Hàng nhẹ (&lt; 20 kg) &amp; Hàng nặng (≥ 20 kg) — Tham chiếu GHN
              </h2>
              <p className="mt-0.5 text-xs text-[#64748B]">
                Nguồn tham chiếu:{' '}
                <a
                  href={GHN_SOURCE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-[#0F4C81] hover:underline"
                >
                  ghn.vn/blogs/thong-tin-giao-hang/gia-dich-vu-van-chuyen-hang-nhe-hang-nang
                </a>{' '}
                • Quy đổi thể tích <strong>(D×R×C)/5.000</strong> • Miễn phí khai giá <strong>≤ 1.000.000 ₫</strong>.
              </p>
            </div>
            <span className="rounded-full bg-[#EFF6FF] px-3 py-1 text-[11px] font-bold text-[#0F4C81]">
              Tối đa bưu kiện nhẹ: 50 kg • 200 cm/chiều
            </span>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="overflow-x-auto rounded-xl border border-[#E2E8F0] p-4">
              <h3 className="mb-2 text-xs font-bold text-emerald-700">
                1. Gói Hàng nhẹ (&lt; 20 kg) — Đồng giá theo vùng từ 15.500 ₫/đơn
              </h3>
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]">
                  <tr>
                    <th className="py-2 pl-2">Mã QT</th>
                    <th className="px-2 py-2">Phạm vi / Loại xe</th>
                    <th className="py-2 pr-2 text-right">Đơn giá nền (0–20 kg)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {GHN_PARCEL_TARIFF.lightTiers.map((row) => (
                    <tr key={row.code}>
                      <td className="py-2 pl-2 font-mono font-bold text-[#0F4C81]">{row.code}</td>
                      <td className="px-2 py-2 text-[#334155]">{row.zoneLabel}</td>
                      <td className="py-2 pr-2 text-right font-extrabold text-[#EA580C] tabular-nums">
                        {formatVnd(row.basePrice)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="space-y-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-xs">
              <h3 className="font-bold text-[#0F4C81]">
                2. Gói Hàng nặng / Cồng kềnh (≥ 20 kg) &amp; Chính sách tối ưu
              </h3>
              <ul className="space-y-2 text-[#334155]">
                <li>
                  • <strong>20 kg đầu tiên:</strong>{' '}
                  <span className="font-bold text-[#EA580C]">4.000 ₫/kg</span> (= 80.000 ₫) trên tuyến nội tỉnh, nội miền &amp; liên miền.
                </li>
                <li>
                  • <strong>Từ kg thứ 21 trở đi:</strong> Cộng thêm{' '}
                  <span className="font-bold text-[#EA580C]">3.500 ₫/kg</span> (vùng xa/hải đảo: 95.000 ₫ + 4.000 ₫/kg).
                </li>
                <li>
                  • <strong>Khối lượng quy đổi thể tích:</strong>{' '}
                  <code>(Dài × Rộng × Cao) / 5.000</code>, tính cước theo giá trị lớn hơn giữa thực tế và quy đổi.
                </li>
                <li>
                  • <strong>Khai giá &amp; Hoàn hàng:</strong> Miễn phí bảo hiểm hàng giá trị <strong>≤ 1.000.000 ₫</strong>; giao lại tối đa 3 lần trước khi hoàn.
                </li>
              </ul>
            </div>
          </div>
        </section>

        {/* Vận Tải Lưu Lê Inter-Provincial Fixed Truck Reference Table (Read-only for Public) */}
        <section className="rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-3">
            <div>
              <h2 className="text-base font-bold text-[#0F172A]">
                Bảng giá Cố định Xe tải Liên tỉnh &amp; Cự ly ngắn (Tham chiếu Vận Tải Lưu Lê)
              </h2>
              <p className="mt-0.5 text-xs text-[#64748B]">
                Nguồn tham chiếu:{' '}
                <a
                  href={LUU_LE_SOURCE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-[#0F4C81] hover:underline"
                >
                  vantailuule.vn/blogs/gia-cuoc-xe-tai-cho-hang
                </a>{' '}
                • Chỉ Admin tổng &amp; Admin phụ (quyền MANAGE_PRICING) được chỉnh sửa đơn giá.
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ['NS', 'Tuyến Bắc → Nam'],
                  ['SN', 'Tuyến Nam → Bắc'],
                  ['SHORT', 'Xe tải cự ly ngắn (≤ 300 km)'],
                ] as const
              ).map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setTariffTab(k)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-bold ${
                    tariffTab === k
                      ? 'bg-[#0F4C81] text-white'
                      : 'bg-slate-100 text-[#475569] hover:bg-slate-200'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          {tariffTab === 'SHORT' ? (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]">
                  <tr>
                    <th className="py-2.5 pl-3">Loại xe tải</th>
                    <th className="px-2 py-2.5">Trọng tải</th>
                    <th className="px-2 py-2.5 text-right">Phí mở cửa</th>
                    <th className="px-2 py-2.5 text-right">≤ 10 km</th>
                    <th className="px-2 py-2.5 text-right">11–25 km</th>
                    <th className="px-2 py-2.5 text-right">26–50 km</th>
                    <th className="px-2 py-2.5 text-right">51–100 km</th>
                    <th className="px-2 py-2.5 text-right">101–150 km</th>
                    <th className="px-2 py-2.5 text-right">151–200 km</th>
                    <th className="py-2.5 pr-3 text-right">201–300 km</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {LUU_LE_SHORT_DISTANCE_TARIFF.map((row) => (
                    <tr key={row.vehicleType} className="hover:bg-slate-50">
                      <td className="py-2.5 pl-3 font-bold text-[#0F172A]">{row.vehicleLabel}</td>
                      <td className="px-2 py-2.5 text-[#475569]">{row.capacityLabel}</td>
                      <td className="px-2 py-2.5 text-right font-bold text-[#0F4C81] tabular-nums">
                        {formatVnd(row.openFee)}
                      </td>
                      <td className="px-2 py-2.5 text-right tabular-nums">{formatVnd(row.under10Km)}/km</td>
                      <td className="px-2 py-2.5 text-right tabular-nums">{formatVnd(row.km11To25)}/km</td>
                      <td className="px-2 py-2.5 text-right tabular-nums">{formatVnd(row.km26To50)}/km</td>
                      <td className="px-2 py-2.5 text-right tabular-nums">{formatVnd(row.km51To100)}/km</td>
                      <td className="px-2 py-2.5 text-right tabular-nums">{formatVnd(row.km101To150)}/km</td>
                      <td className="px-2 py-2.5 text-right tabular-nums">{formatVnd(row.km151To200)}/km</td>
                      <td className="py-2.5 pr-3 text-right font-semibold text-[#EA580C] tabular-nums">
                        {formatVnd(row.km201To300)}/km
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]">
                  <tr>
                    <th className="py-2.5 pl-3">Loại xe tải</th>
                    <th className="px-2 py-2.5">Phân khúc tải trọng</th>
                    <th className="px-2 py-2.5 text-right">Cước bao nguyên chuyến cố định</th>
                    <th className="px-2 py-2.5 text-right">Hàng ghép nặng (VNĐ/kg)</th>
                    <th className="py-2.5 pr-3 text-right">Hàng ghép nhẹ (VNĐ/m³)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {(tariffTab === 'NS'
                    ? LUU_LE_LONG_CORRIDOR_TARIFF.northToSouth
                    : LUU_LE_LONG_CORRIDOR_TARIFF.southToNorth
                  ).map((row) => (
                    <tr key={row.vehicleType} className="hover:bg-slate-50">
                      <td className="py-3 pl-3 font-bold text-[#0F172A]">{row.vehicleLabel}</td>
                      <td className="px-2 py-3 text-[#475569]">{row.weightRange}</td>
                      <td className="px-2 py-3 text-right text-sm font-extrabold text-[#EA580C] tabular-nums">
                        {formatVnd(row.charterPrice)}
                      </td>
                      <td className="px-2 py-3 text-right font-semibold text-[#0F4C81] tabular-nums">
                        {formatVnd(row.consolidatedPerKg)} / kg
                      </td>
                      <td className="py-3 pr-3 text-right font-semibold text-[#0F4C81] tabular-nums">
                        {formatVnd(row.consolidatedPerCbm)} / m³
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-2.5 text-[11px] text-[#64748B]">
                Lưu ý: Tuyến Bắc ↔ Trung hoặc Nam ↔ Trung áp dụng 60% giá cố định hành lang Bắc–Nam; vùng xa/hải đảo cộng 10%.
              </p>
            </div>
          )}
        </section>
      </div>
    </PublicLayout>
  );
}
