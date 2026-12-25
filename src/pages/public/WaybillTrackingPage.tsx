import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  CheckCircle2,
  Copy,
  Lock,
  QrCode,
  Search,
  Truck,
} from 'lucide-react';
import { PublicLayout } from '../../layouts/PublicLayout';
import { useOmniLogiXStore } from '../../store/OmniLogiXContext';
import {
  formatDateTimeVi,
  formatVnd,
  maskAddress,
  maskPhone,
} from '../../utils/format';
import { CARGO_LABELS, SPEED_LABELS } from '../../domain/pricing';
import { OrderStatusBadge, ToneBadge } from '../../components/ui/StatusBadge';
import { VietnamCorridorMap } from '../../components/maps/VietnamCorridorMap';

export function WaybillTrackingPage() {
  const { waybillCode } = useParams();
  const navigate = useNavigate();
  const { state, currentUser } = useOmniLogiXStore();

  const [searchInput, setSearchInput] = useState(waybillCode ?? '');
  const [searchError, setSearchError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setSearchInput(waybillCode ?? '');
  }, [waybillCode]);

  const activeOrder = useMemo(() => {
    const target = (waybillCode || 'SFD-2612-88412').trim().toUpperCase();
    return (
      state.orders.find((o) => o.waybillCode.toUpperCase() === target) ??
      state.orders[0]
    );
  }, [waybillCode, state.orders]);

  const originProv =
    state.provinces.find((p) => p.id === activeOrder.originProvinceId) ??
    state.provinces[0];
  const destProv =
    state.provinces.find((p) => p.id === activeOrder.destProvinceId) ??
    state.provinces[1];

  const legs = state.shipmentLegs.filter((l) => l.orderId === activeOrder.id);
  const driverChosenLeg =
    legs.find((l) => l.selectedPolyline?.length) ??
    legs.find((l) => l.selectedRouteName);
  const epodLeg = legs.find((l) => l.podImageUrl);

  const isLocalOrder = originProv.id === destProv.id;
  const poly = driverChosenLeg?.selectedPolyline;
  const mapOriginPoint: [number, number] =
    poly && poly.length >= 2
      ? poly[0]
      : [originProv.centerLng, originProv.centerLat];
  const mapDestPoint: [number, number] =
    poly && poly.length >= 2
      ? poly[poly.length - 1]
      : isLocalOrder
        ? [activeOrder.receiverLng, activeOrder.receiverLat]
        : [destProv.centerLng, destProv.centerLat];

  const mapOriginName = isLocalOrder
    ? (driverChosenLeg?.fromLabel.split('—')[0].trim() || `Điểm gửi (${originProv.name})`)
    : originProv.name;
  const mapDestName = isLocalOrder
    ? (driverChosenLeg?.district || activeOrder.receiverAddress.split(',').slice(-2, -1)[0]?.trim() || destProv.name)
    : destProv.name;

  const localMidPoint =
    poly && poly.length >= 2
      ? poly[Math.floor(poly.length / 2)]
      : null;

  const histories = useMemo(() => {
    const list = state.statusHistories
      .filter((h) => h.orderId === activeOrder.id)
      .sort(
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
  }, [state.statusHistories, activeOrder, originProv.name, destProv.name]);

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
            {['SFD-2612-88412', 'SFD-2612-90124', 'SFD-2612-88390', 'SFD-2612-85210'].map(
              (code) => (
                <button
                  key={code}
                  type="button"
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
              ),
            )}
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
            </div>
            <div className="text-right text-xs">
              <div className="font-bold text-emerald-700">
                Dự kiến giao (ETA): {activeOrder.etaLabel}
              </div>
              <div className="text-[#64748B]">
                Cước đã chốt: <strong className="text-[#0F172A]">{formatVnd(activeOrder.totalShippingFee)}</strong>
              </div>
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
                {driverChosenLeg?.selectedRouteName ?? 'Đang chờ tài xế nhận tuyến'}
              </ToneBadge>
            </div>

            <VietnamCorridorMap
              originName={mapOriginName}
              destName={mapDestName}
              originPoint={mapOriginPoint}
              destPoint={mapDestPoint}
              activePolyline={driverChosenLeg?.selectedPolyline}
              truckMarker={
                activeOrder.status === 'LINEHAUL_IN_TRANSIT'
                  ? { point: [105.545, 18.97], label: 'Diễn Châu, Nghệ An (CT01)' }
                  : activeOrder.status === 'OUT_FOR_DELIVERY' && localMidPoint
                    ? { point: localMidPoint, label: `Đang giao (${driverChosenLeg?.district || destProv.name})` }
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
                      id: 'd1',
                      legSequence: 1,
                      legType: 'FIRST_MILE' as const,
                      status: 'PENDING' as const,
                      fromLabel: originProv.name,
                      toLabel: `Kho ${originProv.name}`,
                    },
                  ]
              ).map((leg, i) => {
                const done = leg.status === 'COMPLETED';
                const running = leg.status === 'IN_PROGRESS';
                return (
                  <div
                    key={leg.id}
                    className={`rounded-xl border p-3 text-xs ${
                      done
                        ? 'border-emerald-200 bg-emerald-50/70'
                        : running
                          ? 'border-[#FDBA74] bg-[#FFF7ED]'
                          : 'border-[#E2E8F0] bg-[#F8FAFC]'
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
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-[#0F172A]">
                  Chi tiết lịch sử hành trình
                </h2>
                <span className="text-xs text-[#64748B]">Cập nhật thời gian thực</span>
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
