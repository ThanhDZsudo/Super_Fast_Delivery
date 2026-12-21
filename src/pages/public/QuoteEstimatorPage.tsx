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
  isVehicleAllowed,
  SPEED_LABELS,
  VEHICLE_LABELS,
  ZONE_LABELS,
} from '../../domain/pricing';
import { formatVnd } from '../../utils/format';
import { VietnamCorridorMap } from '../../components/maps/VietnamCorridorMap';

const STRATEGIES: { model: PricingModel; label: string }[] = [
  { model: 'ZONE_WEIGHT', label: '1. Bưu kiện theo Vùng Tỉnh & Nấc kg (ZONE_WEIGHT)' },
  { model: 'DISTANCE_TIER', label: '2. Theo Quãng đường chuẩn Google Maps (DISTANCE_TIER)' },
  { model: 'TRUCK_CHARTER', label: '3. Thuê nguyên chuyến Xe tải / Container FTL (TRUCK_CHARTER)' },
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
                  onClick={() => setPricingModel(s.model)}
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
                Vùng cước: {ZONE_LABELS[activeQuote.zoneType]} ({activeQuote.zoneType}) • Quãng đường chuẩn Google Routes:{' '}
                {activeQuote.standardDistanceKm.toLocaleString('vi-VN')} km (Cache Redis 24h)
              </div>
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
              <div className="mt-2 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-1.5 font-mono text-xs text-[#334155]">
                W_quy_đổi = ({lengthCm}×{widthCm}×{heightCm}) / 4000 ={' '}
                <strong>{activeQuote.volumetricWeightKg} kg</strong> → Khối lượng tính cước:{' '}
                <strong className="text-[#0F4C81]">{activeQuote.chargeableWeightKg} kg</strong>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#475569]">
                  Loại hàng hóa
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
                </label>
                <input
                  type="number"
                  step="100000"
                  min="0"
                  value={declaredValue}
                  onChange={(e) => setDeclaredValue(Number(e.target.value) || 0)}
                  className="h-10 w-full rounded-lg border border-[#CBD5E1] px-2.5 text-sm font-semibold tabular-nums"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#475569]">
                  Tiền thu hộ COD (VNĐ)
                </label>
                <input
                  type="number"
                  step="100000"
                  min="0"
                  max="100000000"
                  value={codAmount}
                  onChange={(e) => setCodAmount(Number(e.target.value) || 0)}
                  className="h-10 w-full rounded-lg border border-[#CBD5E1] px-2.5 text-sm font-semibold tabular-nums"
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
              <div className="mb-1.5 text-xs font-semibold text-[#0F172A]">
                Lọc 5 loại phương tiện Đường bộ
              </div>
              <div className="grid grid-cols-5 gap-2">
                {VEHICLES.map((v) => {
                  const check = isVehicleAllowed(v, {
                    cargoType,
                    actualWeightKg,
                    lengthCm,
                    widthCm,
                    heightCm,
                  });
                  const active = vehicleType === v && check.allowed;
                  return (
                    <button
                      key={v}
                      type="button"
                      disabled={!check.allowed}
                      onClick={() => setVehicleType(v)}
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

          {/* RIGHT 52% Output Breakdown + Reference Map */}
          <div className="space-y-4 lg:col-span-6">
            <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs">
              <h2 className="text-sm font-bold text-[#0F172A]">
                So sánh 4 Gói tốc độ Đường bộ
              </h2>
              <div className="mt-3 grid grid-cols-4 gap-2.5">
                {speedQuotes.map(({ speed, quote }) => {
                  const active = selectedSpeed === speed;
                  return (
                    <button
                      key={speed}
                      type="button"
                      onClick={() => setSelectedSpeed(speed)}
                      className={`rounded-xl border p-3 text-left transition ${
                        active
                          ? 'border-[#F97316] bg-[#FFF7ED]'
                          : 'border-[#E2E8F0] bg-white hover:border-[#CBD5E1]'
                      }`}
                    >
                      <div className="text-[11px] font-bold text-[#475569]">
                        {SPEED_LABELS[speed].split(' ')[0]} (×{quote.speedMultiplier})
                      </div>
                      <div className="mt-1 text-base font-extrabold text-[#0F4C81] tabular-nums">
                        {formatVnd(quote.totalShippingFee)}
                      </div>
                      <div className="mt-0.5 text-[11px] text-[#64748B]">
                        {quote.etaLabel}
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
                    <dt className="text-[#475569]">Phí bảo hiểm khai giá (&gt;3tr):</dt>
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
                  heightClass="h-64"
                />
                <p className="mt-2 text-center text-[11px] text-[#64748B]">
                  Cước cố định theo quãng đường chuẩn cặp Tỉnh ({activeQuote.standardDistanceKm} km)
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </PublicLayout>
  );
}
