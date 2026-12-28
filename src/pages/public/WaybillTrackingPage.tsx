import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  CalendarClock,
  CheckCircle2,
  Clock,
  Copy,
  Lock,
  QrCode,
  RefreshCw,
  Search,
  Truck,
} from 'lucide-react';
import type {
  CargoType,
  OrderStatus,
  RoadVehicleType,
  ServiceSpeed,
} from '../../types/domain';
import { PublicLayout } from '../../layouts/PublicLayout';
import { useOmniLogiXStore } from '../../store/OmniLogiXContext';
import {
  formatDateTimeVi,
  formatVnd,
  maskAddress,
  maskPhone,
} from '../../utils/format';
import { CARGO_LABELS, SPEED_LABELS } from '../../domain/pricing';
import {
  computeLiveTrackingTelemetry,
  computeOrderArrivalAssessment,
  formatLiveClockVi,
  formatRelativeSyncVi,
} from '../../domain/trackingTelemetry';
import { buildVietnamCorridorPolyline } from '../../data/vietnamMapGeo';
import { OrderStatusBadge, ToneBadge } from '../../components/ui/StatusBadge';
import { VietnamCorridorMap } from '../../components/maps/VietnamCorridorMap';
import { useRealRoadPolyline } from '../../hooks/useRealRoadRoutes';
import {
  backendApi,
  type PublicTrackingResponseDto,
} from '../../services/apiClient';

export function WaybillTrackingPage() {
  const { waybillCode } = useParams();
  const navigate = useNavigate();
  const { state, currentUser } = useOmniLogiXStore();

  const mode = (import.meta as unknown as { env?: { MODE?: string } }).env?.MODE;
  const isTest = mode === 'test';

  const [searchInput, setSearchInput] = useState(waybillCode ?? '');
  const [searchError, setSearchError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [lastSyncedMs, setLastSyncedMs] = useState(() => Date.now());
  const [syncSource, setSyncSource] = useState<'BACKEND' | 'LOCAL'>('LOCAL');
  const [isSyncingRemote, setIsSyncingRemote] = useState(false);
  const [remotePayload, setRemotePayload] = useState<PublicTrackingResponseDto | null>(null);
  const backendMissingCodeRef = useRef<string | null>(null);

  useEffect(() => {
    setSearchInput(waybillCode ?? '');
  }, [waybillCode]);

  const localOrder = useMemo(() => {
    const target = (waybillCode || 'SFD-2612-88412').trim().toUpperCase();
    return (
      state.orders.find((o) => o.waybillCode.toUpperCase() === target) ??
      state.orders[0]
    );
  }, [waybillCode, state.orders]);

  const queriedCode = (waybillCode || localOrder.waybillCode).trim().toUpperCase();

  const syncFromBackend = useCallback(
    async (manual = false) => {
      if (isTest) return;
      if (!manual && backendMissingCodeRef.current === queriedCode) return;
      if (manual) setIsSyncingRemote(true);
      try {
        const res = await backendApi.trackWaybill(queriedCode);
        backendMissingCodeRef.current = null;
        setRemotePayload(res);
        setSyncSource('BACKEND');
        setLastSyncedMs(Date.now());
      } catch {
        backendMissingCodeRef.current = queriedCode;
        setRemotePayload((prev) =>
          prev?.waybillCode.toUpperCase() === queriedCode ? prev : null,
        );
        setSyncSource('LOCAL');
        if (manual) {
          setLastSyncedMs(Date.now());
        }
      } finally {
        if (manual) setIsSyncingRemote(false);
      }
    },
    [isTest, queriedCode],
  );

  // Real-time 1s wall clock & SLA status progression ticker
  useEffect(() => {
    if (isTest) return;
    const tickTimer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(tickTimer);
  }, [isTest]);

  // Poll live backend tracking endpoint every 8s when running outside Vitest
  useEffect(() => {
    if (isTest) return;
    void syncFromBackend(false);
    const pollTimer = window.setInterval(() => {
      void syncFromBackend(false);
    }, 8000);
    return () => window.clearInterval(pollTimer);
  }, [isTest, syncFromBackend]);

  // Update sync timestamp instantaneously whenever cross-tab local state mutates
  useEffect(() => {
    setLastSyncedMs(Date.now());
  }, [localOrder.updatedAt, localOrder.status, state.statusHistories.length]);

  const matchingRemote =
    remotePayload && remotePayload.waybillCode.toUpperCase() === queriedCode
      ? remotePayload
      : null;

  const activeOrder = useMemo(() => {
    if (!matchingRemote) return localOrder;
    return {
      ...localOrder,
      waybillCode: matchingRemote.waybillCode,
      status: matchingRemote.status as OrderStatus,
      originProvinceId: matchingRemote.originProvinceId ?? localOrder.originProvinceId,
      destProvinceId: matchingRemote.destProvinceId ?? localOrder.destProvinceId,
      senderName: matchingRemote.senderName,
      receiverName: matchingRemote.receiverName,
      cargoType: (matchingRemote.cargoType as CargoType) ?? localOrder.cargoType,
      serviceSpeed: (matchingRemote.serviceSpeed as ServiceSpeed) ?? localOrder.serviceSpeed,
      vehicleType: (matchingRemote.vehicleType as RoadVehicleType) ?? localOrder.vehicleType,
      standardDistanceKm: matchingRemote.standardDistanceKm ?? localOrder.standardDistanceKm,
      chargeableWeightKg: matchingRemote.chargeableWeightKg ?? localOrder.chargeableWeightKg,
      codAmount: matchingRemote.codAmount ?? localOrder.codAmount,
      totalShippingFee: matchingRemote.totalShippingFee ?? localOrder.totalShippingFee,
      etaLabel: matchingRemote.etaLabel,
      createdAt: matchingRemote.createdAt ?? localOrder.createdAt,
      estimatedDeliveryAt: matchingRemote.estimatedDeliveryAt ?? localOrder.estimatedDeliveryAt,
      updatedAt: matchingRemote.updatedAt ?? localOrder.updatedAt,
    };
  }, [localOrder, matchingRemote]);

  const originProv =
    state.provinces.find((p) => p.id === activeOrder.originProvinceId) ??
    state.provinces[0];
  const destProv =
    state.provinces.find((p) => p.id === activeOrder.destProvinceId) ??
    state.provinces[1];

  const legs = useMemo(() => {
    if (matchingRemote?.legs?.length) {
      return matchingRemote.legs.map((l) => ({
        id: l.id,
        orderId: l.orderId,
        waybillCode: l.waybillCode,
        legSequence: l.legSequence,
        legType: l.legType,
        fromProvinceId: l.fromProvinceId,
        toProvinceId: l.toProvinceId,
        fromLabel: l.fromLabel,
        toLabel: l.toLabel,
        district: l.district ?? undefined,
        status: l.status,
        selectedRouteName: l.selectedRouteName ?? undefined,
        selectedDistanceKm: l.selectedDistanceKm ?? undefined,
        selectedEtaMinutes: l.selectedEtaMinutes ?? undefined,
        selectedPolyline: state.shipmentLegs.find((x) => x.id === l.id)?.selectedPolyline,
        podImageUrl: state.shipmentLegs.find((x) => x.id === l.id)?.podImageUrl,
        podLat: state.shipmentLegs.find((x) => x.id === l.id)?.podLat,
        podLng: state.shipmentLegs.find((x) => x.id === l.id)?.podLng,
      }));
    }
    return state.shipmentLegs.filter((l) => l.orderId === activeOrder.id);
  }, [matchingRemote, state.shipmentLegs, activeOrder.id]);

  const driverChosenLeg =
    legs.find((l) => l.selectedPolyline?.length) ??
    legs.find((l) => l.selectedRouteName);
  const epodLeg = legs.find((l) => l.podImageUrl);

  const isLocalOrder = originProv.id === destProv.id;
  const poly = driverChosenLeg?.selectedPolyline;
  const rawOriginLng =
    poly && poly.length >= 2 ? poly[0][0] : originProv.centerLng;
  const rawOriginLat =
    poly && poly.length >= 2 ? poly[0][1] : originProv.centerLat;
  const rawDestLng =
    poly && poly.length >= 2
      ? poly[poly.length - 1][0]
      : isLocalOrder
        ? activeOrder.receiverLng
        : destProv.centerLng;
  const rawDestLat =
    poly && poly.length >= 2
      ? poly[poly.length - 1][1]
      : isLocalOrder
        ? activeOrder.receiverLat
        : destProv.centerLat;

  const mapOriginPoint = useMemo<[number, number]>(
    () => [rawOriginLng, rawOriginLat],
    [rawOriginLng, rawOriginLat],
  );
  const mapDestPoint = useMemo<[number, number]>(
    () => [rawDestLng, rawDestLat],
    [rawDestLng, rawDestLat],
  );

  const mapOriginName = isLocalOrder
    ? (driverChosenLeg?.fromLabel.split('—')[0].trim() || `Điểm gửi (${originProv.name})`)
    : originProv.name;
  const mapDestName = isLocalOrder
    ? (driverChosenLeg?.district || activeOrder.receiverAddress.split(',').slice(-2, -1)[0]?.trim() || destProv.name)
    : destProv.name;

  const baseCorridorPolyline = useMemo(() => {
    if (poly && poly.length >= 2) return poly;
    if (isLocalOrder) {
      return [mapOriginPoint, mapDestPoint];
    }
    return buildVietnamCorridorPolyline(mapOriginPoint, mapDestPoint, 'CT01');
  }, [poly, isLocalOrder, mapOriginPoint, mapDestPoint]);

  const activeCorridorPolyline = useRealRoadPolyline(
    mapOriginPoint,
    mapDestPoint,
    baseCorridorPolyline,
    'CT01',
  );

  const liveTelemetry = useMemo(
    () => computeLiveTrackingTelemetry(activeOrder, activeCorridorPolyline, nowMs),
    [activeOrder, activeCorridorPolyline, nowMs],
  );

  const arrivalAssessment = useMemo(
    () => computeOrderArrivalAssessment(activeOrder, nowMs),
    [activeOrder, nowMs],
  );

  const histories = useMemo(() => {
    const baseList =
      matchingRemote?.histories?.length
        ? matchingRemote.histories
        : state.statusHistories.filter((h) => h.orderId === activeOrder.id);

    const list = [...baseList].sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
    if (list.length > 0) return list;
    return [
      {
        id: `synth-${activeOrder.id}`,
        orderId: activeOrder.id,
        status: activeOrder.status,
        title: `Trạng thái hiện tại: ${activeOrder.status}`,
        description: `${originProv.name} → ${destProv.name} • ${activeOrder.etaLabel}`,
        actorName: 'Hệ thống Super Fast Delivery',
        location: destProv.name,
        createdAt: activeOrder.updatedAt || activeOrder.createdAt,
      },
    ];
  }, [matchingRemote, state.statusHistories, activeOrder, originProv.name, destProv.name]);

  const canViewPrivate = Boolean(currentUser);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = searchInput.trim().toUpperCase();
    if (clean.length < 3) {
      setSearchError('Vui lòng nhập mã vận đơn tối thiểu 3 ký tự (VD: SFD-2612-88412).');
      document.getElementById('tracking-search-input')?.focus();
      return;
    }
    setSearchError(null);
    navigate(`/tra-cuu/${encodeURIComponent(clean)}`);
  };

  return (
    <PublicLayout>
      {/* Top Search Strip */}
      <div className="border-b border-[#DBEAFE] bg-[#EFF6FF] px-6 py-4">
        <div className="mx-auto flex max-w-[1320px] flex-wrap items-center justify-between gap-3">
          <div className="flex-1 max-w-2xl">
            <form noValidate onSubmit={handleSearch} className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-[#64748B]" />
                <input
                  id="tracking-search-input"
                  type="text"
                  value={searchInput}
                  onChange={(e) => {
                    setSearchInput(e.target.value);
                    if (e.target.value.trim().length >= 3) setSearchError(null);
                  }}
                  onBlur={() => {
                    if (searchInput.trim().length > 0 && searchInput.trim().length < 3) {
                      setSearchError('Vui lòng nhập mã vận đơn tối thiểu 3 ký tự (VD: SFD-2612-88412).');
                    }
                  }}
                  placeholder="Nhập mã vận đơn để tra cứu..."
                  className={`h-10 w-full rounded-xl border bg-white pr-3 pl-10 text-sm font-semibold text-[#0F172A] focus:outline-hidden ${
                    searchError ? 'border-[#DC2626]' : 'border-[#CBD5E1]'
                  }`}
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  setSearchInput('SFD-2612-88412');
                  setSearchError(null);
                  navigate('/tra-cuu/SFD-2612-88412');
                }}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3.5 text-xs font-semibold text-[#334155]"
              >
                <QrCode className="h-4 w-4 text-[#0F4C81]" />
                Quét mã QR
              </button>
              <button
                type="submit"
                className="h-10 rounded-xl bg-[#F97316] px-5 text-sm font-bold text-white hover:bg-[#EA580C]"
              >
                Tra cứu
              </button>
            </form>
            {searchError && (
              <p role="alert" className="mt-1 text-xs font-medium text-[#DC2626]">
                {searchError}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-[#475569]">Mã mẫu:</span>
            {[
              { code: 'SFD-2612-88412', hint: 'Đơn dài đang chạy' },
              { code: 'SFD-2612-90124', hint: 'Đơn ngắn hôm nay' },
              { code: 'SFD-2612-88390', hint: 'Đơn dài đã đến' },
              { code: 'SFD-2612-89001', hint: 'Đơn ngắn đã đến' },
              { code: 'SFD-2612-85210', hint: 'Giao thất bại' },
            ].map(({ code, hint }) => (
              <button
                key={code}
                type="button"
                title={hint}
                onClick={() => {
                  setSearchInput(code);
                  navigate(`/tra-cuu/${code}`);
                }}
                className={`rounded-full px-2.5 py-1 font-mono text-[11px] font-semibold ${
                  activeOrder.waybillCode === code
                    ? 'bg-[#0F4C81] text-white'
                    : 'bg-white text-[#0F4C81] hover:bg-slate-100'
                }`}
              >
                {code}
              </button>
            ))}
          </div>
        </div>
      </div>

      <main className="mx-auto max-w-[1320px] space-y-5 px-6 py-5">
        {/* Status Summary Header Card (Stitch 1C) */}
        <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-xl font-extrabold text-[#0F4C81]">
                Mã vận đơn: {activeOrder.waybillCode}
              </h1>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(activeOrder.waybillCode);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                }}
                aria-label="Sao chép mã vận đơn"
                className="rounded-lg border border-[#E2E8F0] p-1.5 text-[#64748B] hover:bg-slate-50"
              >
                <Copy className="h-3.5 w-3.5" />
              </button>
              {copied && <span className="text-xs font-semibold text-emerald-700">Đã chép!</span>}
              <OrderStatusBadge status={activeOrder.status} />
              <ToneBadge tone="slate">{SPEED_LABELS[activeOrder.serviceSpeed]}</ToneBadge>
              <ToneBadge tone={arrivalAssessment.routeTier === 'SHORT' ? 'navy' : 'orange'}>
                {arrivalAssessment.routeTierLabel} • {arrivalAssessment.slaDurationLabel}
              </ToneBadge>
            </div>
            <div className="text-right text-xs">
              <div
                data-testid="tracking-arrival-summary"
                className={`font-bold ${
                  arrivalAssessment.arrived
                    ? 'text-emerald-700 dark:text-emerald-300'
                    : arrivalAssessment.isException
                      ? 'text-red-600 dark:text-red-400'
                      : 'text-[#0F4C81] dark:text-sky-300'
                }`}
              >
                {arrivalAssessment.arrived
                  ? `Đã đến • ${arrivalAssessment.remainingLabel.replace('Đã đến lúc ', '')}`
                  : `Dự kiến giao (ETA): ${arrivalAssessment.estimatedDeliveryFormatted}`}
              </div>
              <div className="text-[#64748B]">
                Cước đã chốt: <strong className="text-[#0F172A]">{formatVnd(activeOrder.totalShippingFee)}</strong>
              </div>
            </div>
          </div>

          {/* Arrival Status Strip — directly answers "Hàng đã đến hay chưa?" */}
          <div
            className={`mt-4 rounded-xl border p-4 text-xs ${
              arrivalAssessment.arrived
                ? 'border-emerald-200 bg-emerald-50/75 dark:border-emerald-800/70 dark:bg-emerald-950/45'
                : arrivalAssessment.arrivedAtDestHub
                  ? 'border-[#BFDBFE] bg-[#EFF6FF] dark:border-sky-800/70 dark:bg-sky-950/45'
                  : arrivalAssessment.isException
                    ? 'border-red-200 bg-red-50/75 dark:border-red-800/70 dark:bg-red-950/40'
                    : 'border-[#FDBA74] bg-[#FFF7ED] dark:border-orange-800/70 dark:bg-orange-950/35'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-extrabold text-[#0F172A] dark:text-slate-100">
                {arrivalAssessment.arrived ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <CalendarClock className="h-4 w-4 text-[#0F4C81] dark:text-sky-400" />
                )}
                <span>{arrivalAssessment.headline}</span>
              </div>
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#334155] tabular-nums dark:text-slate-300">
                <Clock className="h-3.5 w-3.5" />
                {arrivalAssessment.remainingLabel} • Tiến độ lịch trình: {arrivalAssessment.progressPct}%
              </span>
            </div>
            <p className="mt-1.5 text-[#334155] dark:text-slate-300">{arrivalAssessment.subDetail}</p>
            <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-white/80 dark:bg-slate-800">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  arrivalAssessment.arrived
                    ? 'bg-emerald-600'
                    : arrivalAssessment.isException
                      ? 'bg-red-500'
                      : 'bg-[#0F4C81] dark:bg-sky-500'
                }`}
                style={{ width: `${arrivalAssessment.progressPct}%` }}
              />
            </div>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#475569] tabular-nums dark:text-slate-400">
              <span>
                Khởi tạo: <strong>{arrivalAssessment.createdAtFormatted}</strong> ({arrivalAssessment.elapsedLabel})
              </span>
              <span>
                Ngày dự kiến đến: <strong>{arrivalAssessment.estimatedDeliveryFormatted}</strong>
              </span>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 border-t border-[#F1F5F9] pt-4 text-xs md:grid-cols-4">
            <div>
              <div className="text-[#64748B]">Tuyến Mốc Tỉnh</div>
              <div className="mt-1 font-bold text-[#0F172A]">
                {originProv.name} → {destProv.name}
              </div>
              <div className="text-[#475569]">
                {activeOrder.standardDistanceKm} km chuẩn
              </div>
            </div>
            <div>
              <div className="text-[#64748B]">Người gửi</div>
              <div className="mt-1 font-bold text-[#0F172A]">
                {activeOrder.senderName} •{' '}
                {canViewPrivate
                  ? activeOrder.senderPhone
                  : maskPhone(activeOrder.senderPhone)}
              </div>
              <div className="text-[#475569]">
                {canViewPrivate
                  ? activeOrder.senderAddress
                  : maskAddress(activeOrder.senderAddress)}
              </div>
            </div>
            <div>
              <div className="flex items-center gap-1 text-[#64748B]">
                Người nhận {!canViewPrivate && <Lock className="h-3 w-3 text-[#F97316]" />}
              </div>
              <div className="mt-1 font-bold text-[#0F172A]">
                {activeOrder.receiverName} •{' '}
                {canViewPrivate
                  ? activeOrder.receiverPhone
                  : maskPhone(activeOrder.receiverPhone)}
              </div>
              <div className="text-[#475569]">
                {canViewPrivate
                  ? activeOrder.receiverAddress
                  : maskAddress(activeOrder.receiverAddress)}
              </div>
            </div>
            <div>
              <div className="text-[#64748B]">Thông số kiện hàng</div>
              <div className="mt-1 font-bold text-[#0F172A]">
                {activeOrder.chargeableWeightKg} kg • {CARGO_LABELS[activeOrder.cargoType]}
              </div>
              <div className="font-semibold text-[#C2410C]">
                Thu hộ COD: {formatVnd(activeOrder.codAmount)}
              </div>
            </div>
          </div>
        </section>

        {/* Two-column Map + Timeline */}
        <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="flex flex-col rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs lg:col-span-7">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-[#0F172A]">
                Bản đồ tuyến đường bộ thực tế
              </h2>
              <ToneBadge tone="orange">
                <Truck className="h-3.5 w-3.5" />
                Tuyến tài xế tự chọn:{' '}
                {driverChosenLeg?.selectedRouteName ??
                  (arrivalAssessment.arrived
                    ? 'Hoàn tất giao toàn trình'
                    : activeOrder.status === 'DELIVERY_FAILED'
                      ? 'Tuyến giao chặng cuối'
                      : 'Đang chờ tài xế nhận tuyến')}
              </ToneBadge>
            </div>

            <VietnamCorridorMap
              originName={mapOriginName}
              destName={mapDestName}
              originPoint={mapOriginPoint}
              destPoint={mapDestPoint}
              activePolyline={activeCorridorPolyline}
              truckMarker={
                liveTelemetry && !arrivalAssessment.arrived
                  ? {
                      point: liveTelemetry.point,
                      label:
                        activeOrder.status === 'LINEHAUL_IN_TRANSIT'
                          ? `CT01 • ${arrivalAssessment.progressPct}% lịch trình`
                          : activeOrder.status === 'OUT_FOR_DELIVERY'
                            ? `Đang giao (${driverChosenLeg?.district || destProv.name}) • ${arrivalAssessment.progressPct}%`
                            : activeOrder.status === 'RETURNING'
                              ? `Đang hoàn hàng`
                              : `${arrivalAssessment.routeTierLabel} • ${arrivalAssessment.progressPct}%`,
                    }
                  : null
              }
              heightClass="h-[340px]"
            />

            {/* 3-Leg Horizontal Stepper */}
            <div className="mt-4 grid grid-cols-1 gap-2.5 md:grid-cols-3">
              {(legs.length > 0
                ? legs
                : [
                    {
                      id: `d-${activeOrder.id}`,
                      legSequence: 1,
                      legType: isLocalOrder ? ('LAST_MILE' as const) : ('INTER_PROVINCE' as const),
                      status:
                        activeOrder.status === 'DELIVERED'
                          ? ('COMPLETED' as const)
                          : activeOrder.status === 'DELIVERY_FAILED'
                            ? ('FAILED' as const)
                            : ('PENDING' as const),
                      fromLabel: originProv.name,
                      toLabel: destProv.name,
                    },
                  ]
              ).map((leg, i) => {
                const done = leg.status === 'COMPLETED';
                const failed = leg.status === 'FAILED';
                const running = leg.status === 'IN_PROGRESS';
                return (
                  <div
                    key={leg.id}
                    className={`rounded-xl border p-3 text-xs ${
                      done
                        ? 'border-emerald-200 bg-emerald-50/70 dark:border-emerald-800/70 dark:bg-emerald-950/45'
                        : failed
                          ? 'border-red-200 bg-red-50/75 dark:border-red-800/70 dark:bg-red-950/40'
                          : running
                            ? 'border-[#FDBA74] bg-[#FFF7ED] dark:border-orange-700/60 dark:bg-orange-950/35'
                            : 'border-[#E2E8F0] bg-[#F8FAFC] dark:border-slate-700 dark:bg-slate-800/70'
                    }`}
                  >
                    <div className="font-bold text-[#0F172A]">
                      Chặng {i + 1}:{' '}
                      {leg.legType === 'FIRST_MILE'
                        ? 'Lấy hàng'
                        : leg.legType === 'INTER_PROVINCE'
                          ? 'Liên tỉnh'
                          : 'Giao chặng cuối'}
                    </div>
                    <div className="mt-1 truncate text-[#475569]">
                      {leg.fromLabel} → {leg.toLabel}
                    </div>
                    <div className="mt-1 font-semibold text-[#0F4C81]">
                      {done
                        ? 'Hoàn tất ✓'
                        : failed
                          ? 'Giao thất bại — Chờ hẹn lại'
                          : running
                            ? leg.selectedRouteName || 'Đang chạy'
                            : 'Chờ điều phối'}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right 42% Timeline */}
          <div className="flex flex-col justify-between rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs lg:col-span-5">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-bold text-[#0F172A]">
                  Chi tiết lịch sử hành trình
                </h2>
                <div className="flex items-center gap-2">
                  <span
                    data-testid="tracking-live-badge"
                    className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300"
                  >
                    <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
                    LIVE • {syncSource === 'BACKEND' ? 'Máy chủ Redis' : 'Thời gian thực'}
                  </span>
                  <button
                    type="button"
                    onClick={() => void syncFromBackend(true)}
                    disabled={isSyncingRemote}
                    aria-label="Làm mới trạng thái vận đơn"
                    className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-2 py-1 text-[11px] font-semibold text-[#334155] hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    <RefreshCw className={`h-3 w-3 ${isSyncingRemote ? 'animate-spin' : ''}`} />
                    Làm mới
                  </button>
                </div>
              </div>
              <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#64748B] tabular-nums dark:text-slate-400">
                <span>Giờ hệ thống: {formatLiveClockVi(nowMs)}</span>
                <span>{formatRelativeSyncVi(lastSyncedMs, nowMs)}</span>
              </div>

              <div className="mt-4 space-y-3">
                {histories.map((h, idx) => (
                  <div
                    key={h.id}
                    className={`rounded-xl border p-3 text-xs ${
                      idx === 0
                        ? 'border-[#FDBA74] bg-[#FFF7ED]'
                        : 'border-[#E2E8F0] bg-[#F8FAFC]'
                    }`}
                  >
                    <div className="flex items-center justify-between font-bold text-[#0F172A]">
                      <span className="inline-flex items-center gap-1.5">
                        {idx === 0 ? (
                          <span className="h-2.5 w-2.5 rounded-full bg-[#F97316]" />
                        ) : (
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                        )}
                        {h.title}
                      </span>
                      <span className="font-normal text-[#64748B] tabular-nums">
                        {formatDateTimeVi(h.createdAt)}
                      </span>
                    </div>
                    <p className="mt-1 text-[#475569]">{h.description}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-4 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs">
              {canViewPrivate && epodLeg?.podImageUrl ? (
                <div className="flex items-center gap-3">
                  <img
                    src={epodLeg.podImageUrl}
                    alt="Chứng từ giao hàng e-POD"
                    className="h-14 w-20 rounded-lg border border-[#CBD5E1] object-cover"
                  />
                  <div>
                    <div className="font-bold text-emerald-700">
                      Chứng từ e-POD đã xác thực
                    </div>
                    <div className="text-[#475569]">
                      GPS: {epodLeg.podLat?.toFixed(4)}, {epodLeg.podLng?.toFixed(4)}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#475569]">
                    Bạn là chủ đơn hàng? Đăng nhập để xem ảnh chứng từ e-POD đầy đủ.
                  </span>
                  {!canViewPrivate && (
                    <Link
                      to="/login"
                      className="shrink-0 font-bold text-[#0F4C81] hover:underline"
                    >
                      Đăng nhập →
                    </Link>
                  )}
                </div>
              )}
            </div>
          </div>
        </section>
      </main>
    </PublicLayout>
  );
}
