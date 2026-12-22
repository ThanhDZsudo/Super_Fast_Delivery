import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeftRight,
  ArrowRight,
  CheckCircle2,
  Clock,
  QrCode,
  Search,
  Truck,
} from 'lucide-react';
import type { CargoType, RoadVehicleType, ServiceSpeed } from '../../types/domain';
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
import { formatDateTimeVi, formatVnd, maskPhone } from '../../utils/format';
import { VietnamCorridorMap } from '../../components/maps/VietnamCorridorMap';
import { ToneBadge } from '../../components/ui/StatusBadge';

const VEHICLES: RoadVehicleType[] = [
  'MOTORBIKE',
  'VAN',
  'TRUCK_2T',
  'TRUCK_5T',
  'TRUCK_CONTAINER',
];

const SPEEDS: ServiceSpeed[] = ['EXPRESS', 'FAST', 'STANDARD', 'ECONOMY'];

const TRACKED_TRUCK_MARKER = {
  point: [105.545, 18.97] as [number, number],
  label: 'Diễn Châu, Nghệ An (CT01)',
};

export function HomePage() {
  const { state, currentUser } = useOmniLogiXStore();
  const navigate = useNavigate();

  const [waybillQuery, setWaybillQuery] = useState('SFD-2612-88412');
  const [trackError, setTrackError] = useState<string | null>(null);
  const [originId, setOriginId] = useState('prov-hn');
  const [destId, setDestId] = useState('prov-dn');
  const [weightKg, setWeightKg] = useState(12.5);
  const [dimText, setDimText] = useState('50 × 40 × 30');
  const [cargoType, setCargoType] = useState<CargoType>('FRAGILE');
  const [vehicleType, setVehicleType] = useState<RoadVehicleType>('TRUCK_2T');
  const [selectedSpeed, setSelectedSpeed] = useState<ServiceSpeed>('FAST');

  const parsedDims = useMemo(() => {
    const nums = dimText
      .split(/[x×*, ]+/)
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isFinite(n) && n > 0);
    return {
      l: nums[0] ?? 50,
      w: nums[1] ?? 40,
      h: nums[2] ?? 30,
    };
  }, [dimText]);

  const speedQuotes = useMemo(() => {
    return SPEEDS.map((speed) => ({
      speed,
      quote: calculatePricingQuote(
        {
          originProvinceId: originId,
          destProvinceId: destId,
          lengthCm: parsedDims.l,
          widthCm: parsedDims.w,
          heightCm: parsedDims.h,
          actualWeightKg: weightKg,
          cargoType,
          serviceSpeed: speed,
          vehicleType,
          pricingModel: 'ZONE_WEIGHT',
          customerTier: 'INDIVIDUAL',
          declaredValue: 0,
          codAmount: 0,
        },
        state.provinces,
        state.pricingRules,
        state.surchargeConfigs,
      ),
    }));
  }, [originId, destId, parsedDims, weightKg, cargoType, vehicleType, state.provinces, state.pricingRules, state.surchargeConfigs]);

  const activeQuote =
    speedQuotes.find((q) => q.speed === selectedSpeed)?.quote ??
    speedQuotes[1].quote;

  const trackedOrder = useMemo(() => {
    const clean = waybillQuery.trim().toUpperCase();
    return (
      state.orders.find((o) => o.waybillCode.toUpperCase() === clean) ??
      state.orders[0]
    );
  }, [waybillQuery, state.orders]);

  const trackedOrigin = useMemo(
    () =>
      state.provinces.find((p) => p.id === trackedOrder.originProvinceId) ??
      state.provinces[0],
    [state.provinces, trackedOrder.originProvinceId],
  );
  const trackedDest = useMemo(
    () =>
      state.provinces.find((p) => p.id === trackedOrder.destProvinceId) ??
      state.provinces[1],
    [state.provinces, trackedOrder.destProvinceId],
  );
  const trackedOriginPoint = useMemo<[number, number]>(
    () => [trackedOrigin.centerLng, trackedOrigin.centerLat],
    [trackedOrigin.centerLng, trackedOrigin.centerLat],
  );
  const trackedDestPoint = useMemo<[number, number]>(
    () => [trackedDest.centerLng, trackedDest.centerLat],
    [trackedDest.centerLng, trackedDest.centerLat],
  );
  const trackedLegs = useMemo(
    () => state.shipmentLegs.filter((l) => l.orderId === trackedOrder.id),
    [state.shipmentLegs, trackedOrder.id],
  );
  const driverChosenLeg = useMemo(
    () => trackedLegs.find((l) => l.selectedPolyline?.length),
    [trackedLegs],
  );
  const trackedHistory = useMemo(
    () =>
      state.statusHistories
        .filter((h) => h.orderId === trackedOrder.id)
        .slice(0, 4),
    [state.statusHistories, trackedOrder.id],
  );

  const handleTrackSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = waybillQuery.trim();
    if (cleaned.length < 3) {
      setTrackError('Vui lòng nhập mã vận đơn tối thiểu 3 ký tự (VD: SFD-2612-88412).');
      document.getElementById('home-waybill-query')?.focus();
      return;
    }
    setTrackError(null);
    navigate(`/tra-cuu/${encodeURIComponent(cleaned)}`);
  };

  return (
    <PublicLayout>
      <div className="mx-auto max-w-[1320px] space-y-6 px-6 py-6">
        {/* Hero Banner + Waybill Tracking Search Bar (Stitch 1A) */}
        <section className="rounded-2xl bg-gradient-to-br from-[#0F4C81] to-[#0B3A63] px-8 py-9 text-white shadow-sm">
          <div className="mx-auto max-w-4xl text-center">
            <h1 className="text-3xl font-extrabold tracking-tight lg:text-4xl">
              Vận tải Đường bộ Toàn quốc — Minh bạch từng chặng tuyến
            </h1>
            <p className="mt-2.5 text-sm text-slate-200">
              Kết nối 63 Tỉnh/Thành phố • Tính cước tự động theo mốc Tỉnh • Tài xế chủ động chọn tuyến trên Google Maps
            </p>

            <form
              noValidate
              onSubmit={handleTrackSubmit}
              className={`mt-6 flex items-center gap-2 rounded-xl bg-white p-2 shadow-lg border-2 ${
                trackError ? 'border-[#DC2626]' : 'border-transparent'
              }`}
            >
              <Search className="ml-3 h-5 w-5 shrink-0 text-[#64748B]" />
              <input
                id="home-waybill-query"
                type="text"
                value={waybillQuery}
                onChange={(e) => {
                  setWaybillQuery(e.target.value);
                  if (e.target.value.trim().length >= 3) setTrackError(null);
                }}
                onBlur={() => {
                  if (waybillQuery.trim().length < 3) {
                    setTrackError('Vui lòng nhập mã vận đơn tối thiểu 3 ký tự (VD: SFD-2612-88412).');
                  }
                }}
                placeholder="Nhập mã vận đơn (VD: SFD-2612-88412) hoặc quét mã QR..."
                className="h-10 flex-1 bg-transparent px-2 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-hidden"
              />
              <button
                type="button"
                onClick={() => {
                  setWaybillQuery('SFD-2612-88412');
                  setTrackError(null);
                }}
                title="Quét nhanh mã mẫu"
                className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-[#E2E8F0] px-3 text-xs font-semibold text-[#475569] hover:bg-slate-50"
              >
                <QrCode className="h-4 w-4 text-[#0F4C81]" />
                QR Mẫu
              </button>
              <button
                type="submit"
                className="h-10 rounded-lg bg-[#F97316] px-6 text-sm font-bold text-white hover:bg-[#EA580C]"
              >
                Tra cứu ngay
              </button>
            </form>
            {trackError && (
              <p role="alert" className="mt-2 text-xs font-semibold text-red-200">
                {trackError}
              </p>
            )}
          </div>
        </section>

        {/* Interactive 2-Column Quote & Live Tracking Preview */}
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* LEFT 45% (5 cols) — Quick Road Estimator */}
          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xs lg:col-span-5">
            <div className="flex items-start justify-between gap-2">
              <h2 className="text-lg font-bold text-[#0F172A]">
                Ước tính cước Đường bộ nhanh
              </h2>
              <ToneBadge tone="navy">
                {ZONE_LABELS[activeQuote.zoneType]} • ~{activeQuote.standardDistanceKm} km
              </ToneBadge>
            </div>

            {/* Origin -> Dest Province Milestones */}
            <div className="mt-4 grid grid-cols-[1fr_auto_1fr] items-end gap-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#475569]">
                  Mốc Tỉnh đi
                </label>
                <select
                  aria-label="Mốc Tỉnh đi"
                  value={originId}
                  onChange={(e) => setOriginId(e.target.value)}
                  className="h-10 w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 text-sm font-medium"
                >
                  {state.provinces.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                aria-label="Đảo mốc Tỉnh"
                onClick={() => {
                  setOriginId(destId);
                  setDestId(originId);
                }}
                className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#E2E8F0] text-[#475569] hover:bg-slate-50"
              >
                <ArrowLeftRight className="h-4 w-4" />
              </button>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#475569]">
                  Mốc Tỉnh đến
                </label>
                <select
                  aria-label="Mốc Tỉnh đến"
                  value={destId}
                  onChange={(e) => setDestId(e.target.value)}
                  className="h-10 w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 text-sm font-medium"
                >
                  {state.provinces.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Weight, Dimensions, Cargo */}
            <div className="mt-3.5 grid grid-cols-[88px_104px_minmax(0,1fr)] gap-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#475569]">
                  Khối lượng (kg)
                </label>
                <input
                  type="number"
                  step="0.5"
                  min="0.5"
                  value={weightKg}
                  onChange={(e) => setWeightKg(Number(e.target.value) || 1)}
                  className="h-10 w-full rounded-lg border border-[#CBD5E1] px-2.5 text-sm font-semibold tabular-nums"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#475569]">
                  D×R×C (cm)
                </label>
                <input
                  type="text"
                  value={dimText}
                  onChange={(e) => setDimText(e.target.value)}
                  className="h-10 w-full rounded-lg border border-[#CBD5E1] px-2.5 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#475569]">
                  Loại hàng hóa
                </label>
                <select
                  value={cargoType}
                  onChange={(e) => setCargoType(e.target.value as CargoType)}
                  className="h-10 w-full rounded-lg border border-[#CBD5E1] bg-white px-2 text-xs font-medium"
                >
                  {(Object.keys(CARGO_LABELS) as CargoType[]).map((c) => (
                    <option key={c} value={c}>
                      {CARGO_LABELS[c]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* 5 Road Vehicles */}
            <div className="mt-4">
              <div className="mb-1.5 text-xs font-medium text-[#475569]">
                Phương tiện vận tải đường bộ
              </div>
              <div className="flex flex-wrap gap-1.5">
                {VEHICLES.map((v) => {
                  const check = isVehicleAllowed(v, {
                    cargoType,
                    actualWeightKg: weightKg,
                    lengthCm: parsedDims.l,
                    widthCm: parsedDims.w,
                    heightCm: parsedDims.h,
                  });
                  const active = vehicleType === v && check.allowed;
                  return (
                    <button
                      key={v}
                      type="button"
                      disabled={!check.allowed}
                      title={check.reason}
                      onClick={() => setVehicleType(v)}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                        !check.allowed
                          ? 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400 line-through'
                          : active
                            ? 'border-[#0F4C81] bg-[#0F4C81] text-white'
                            : 'border-[#E2E8F0] bg-white text-[#334155] hover:border-[#0F4C81]'
                      }`}
                    >
                      {VEHICLE_LABELS[v]}
                      {!check.allowed && (
                        <span className="rounded bg-red-100 px-1.5 py-0.2 text-[10px] font-bold text-red-700 no-underline">
                          Chặn hàng lớn
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 4 Speed Tier Pricing Cards (2x2 Grid) */}
            <div className="mt-4 grid grid-cols-2 gap-2.5">
              {speedQuotes.map(({ speed, quote }) => {
                const active = selectedSpeed === speed;
                return (
                  <button
                    key={speed}
                    type="button"
                    onClick={() => setSelectedSpeed(speed)}
                    className={`relative rounded-xl border p-3 text-left transition ${
                      active
                        ? 'border-[#F97316] bg-[#FFF7ED]'
                        : 'border-[#E2E8F0] bg-white hover:border-[#CBD5E1]'
                    }`}
                  >
                    {speed === 'FAST' && (
                      <span className="absolute top-2 right-2 rounded-full bg-[#F97316] px-2 py-0.5 text-[10px] font-bold text-white">
                        Phổ biến
                      </span>
                    )}
                    <div className="text-xs font-semibold text-[#475569]">
                      {SPEED_LABELS[speed]}
                    </div>
                    <div className="mt-1 text-lg font-extrabold text-[#0F4C81] tabular-nums">
                      {formatVnd(quote.totalShippingFee)}
                    </div>
                    <div className="mt-0.5 flex items-center gap-1 text-[11px] text-[#64748B]">
                      <Clock className="h-3 w-3" />
                      {quote.etaLabel}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="mt-4 flex gap-2">
              <Link
                to={`/portal/orders/create?origin=${originId}&dest=${destId}&speed=${selectedSpeed}&vehicle=${vehicleType}&weight=${weightKg}`}
                className="flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-[#F97316] text-sm font-bold text-white hover:bg-[#EA580C]"
              >
                Tạo vận đơn với gói này
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/uoc-tinh-cuoc"
                className="flex h-11 items-center justify-center rounded-xl border border-[#CBD5E1] px-4 text-xs font-semibold text-[#0F4C81] hover:bg-slate-50"
              >
                3 Chiến lược FTL
              </Link>
            </div>
          </div>

          {/* RIGHT 55% (7 cols) — Live Waybill Journey Card */}
          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xs lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-bold text-[#0F172A]">
                Theo dõi hành trình thực tế — Mã: {trackedOrder.waybillCode}
              </h2>
              <div className="flex items-center gap-2 text-xs">
                <ToneBadge tone="navy">Đang vận chuyển liên tỉnh</ToneBadge>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-semibold text-[#334155]">
                  {trackedOrigin.name} → {trackedDest.name}
                </span>
              </div>
            </div>

            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-[#475569]">
              <span>
                Người nhận:{' '}
                <strong>
                  {trackedOrder.receiverName} •{' '}
                  {currentUser
                    ? trackedOrder.receiverPhone
                    : maskPhone(trackedOrder.receiverPhone)}
                </strong>
              </span>
              <Link
                to={`/tra-cuu/${trackedOrder.waybillCode}`}
                className="font-bold text-[#C2410C] hover:underline"
              >
                Xem chi tiết hành trình 3 chặng →
              </Link>
            </div>

            <div className="relative mt-3">
              <VietnamCorridorMap
                originName={trackedOrigin.name}
                destName={trackedDest.name}
                originPoint={trackedOriginPoint}
                destPoint={trackedDestPoint}
                activePolyline={driverChosenLeg?.selectedPolyline}
                truckMarker={TRACKED_TRUCK_MARKER}
                heightClass="h-72"
              />
              {driverChosenLeg?.selectedRouteName && (
                <div className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white/95 px-3 py-1.5 text-xs font-semibold text-[#0F172A] shadow-sm">
                  <Truck className="h-3.5 w-3.5 text-[#F97316]" />
                  Tuyến tài xế chọn: {driverChosenLeg.selectedRouteName} (
                  {driverChosenLeg.selectedDistanceKm} km)
                </div>
              )}
            </div>

            <div className="mt-4 space-y-2.5">
              {trackedHistory.map((ev, idx) => (
                <div
                  key={ev.id}
                  className="flex items-center justify-between gap-3 rounded-lg bg-[#F8FAFC] px-3 py-2 text-xs"
                >
                  <div className="flex items-center gap-2.5">
                    {idx === 0 ? (
                      <span className="h-2.5 w-2.5 rounded-full bg-[#F97316] ring-4 ring-[#F97316]/20" />
                    ) : (
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    )}
                    <span className="font-semibold text-[#0F172A]">
                      {ev.title}
                    </span>
                  </div>
                  <span className="shrink-0 text-[#64748B] tabular-nums">
                    {formatDateTimeVi(ev.createdAt)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>
    </PublicLayout>
  );
}
