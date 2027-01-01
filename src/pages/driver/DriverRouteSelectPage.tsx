import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  ExternalLink,
  Lock,
  Navigation,
  Route as RouteIcon,
} from 'lucide-react';
import { DriverDesktopLayout } from '../../layouts/DriverDesktopLayout';
import { useOmniLogiXStore } from '../../store/OmniLogiXContext';
import { generateAlternativeRoutes } from '../../domain/routeOptions';
import { VEHICLE_LABELS } from '../../domain/pricing';
import { formatVnd } from '../../utils/format';
import { VietnamCorridorMap } from '../../components/maps/VietnamCorridorMap';
import { useRealRoadRouteOptions } from '../../hooks/useRealRoadRoutes';
import { ToneBadge } from '../../components/ui/StatusBadge';

export function DriverRouteSelectPage() {
  const { legId } = useParams();
  const { state, selectDriverRoute } = useOmniLogiXStore();

  const leg =
    state.shipmentLegs.find((l) => l.id === legId) ??
    state.shipmentLegs.find((l) => l.id === 'leg-hn-hcm-assign') ??
    state.shipmentLegs[1];

  const order = state.orders.find((o) => o.id === leg?.orderId);
  const originProv =
    state.provinces.find((p) => p.id === (leg?.fromProvinceId ?? 'prov-hn')) ??
    state.provinces[0];
  const destProv =
    state.provinces.find((p) => p.id === (leg?.toProvinceId ?? 'prov-dn')) ??
    state.provinces[2];

  const baseRoutes = useMemo(() => {
    const isLocal = originProv.id === destProv.id;
    return generateAlternativeRoutes(originProv, destProv, isLocal);
  }, [originProv, destProv]);

  const routes = useRealRoadRouteOptions(baseRoutes);

  const googleMapsUrl = useMemo(() => {
    const originQuery = encodeURIComponent(leg?.fromLabel || originProv.name);
    const destQuery = encodeURIComponent(leg?.toLabel || destProv.name);
    return `https://www.google.com/maps/dir/?api=1&origin=${originQuery}&destination=${destQuery}&travelmode=driving`;
  }, [leg?.fromLabel, leg?.toLabel, originProv.name, destProv.name]);

  const [selectedRouteId, setSelectedRouteId] = useState<string>(
    routes[0]?.id ?? 'rt-1',
  );
  const [customNote, setCustomNote] = useState('');
  const [confirmedMsg, setConfirmedMsg] = useState<string | null>(null);

  const chosenRoute =
    routes.find((r) => r.id === selectedRouteId) ?? routes[0];

  const handleConfirm = () => {
    if (!leg || !chosenRoute) return;
    const res = selectDriverRoute(leg.id, {
      routeName: chosenRoute.name,
      distanceKm: chosenRoute.distanceKm,
      etaMinutes: chosenRoute.etaMinutes,
      polyline: chosenRoute.polyline,
      customNote: customNote.trim() || undefined,
    });
    if (res.ok) {
      setConfirmedMsg(
        `Đã khóa tuyến tự chọn: ${chosenRoute.name} (${chosenRoute.distanceKm} km) • Đồng bộ lên trang tra cứu công khai. Cước khách hàng giữ nguyên ${formatVnd(order?.totalShippingFee ?? 0)}.`,
      );
    }
  };

  if (!leg || !order) {
    return (
      <DriverDesktopLayout>
        <div className="p-8 text-sm text-[#64748B]">
          Không tìm thấy chặng vận chuyển.
        </div>
      </DriverDesktopLayout>
    );
  }

  return (
    <DriverDesktopLayout>
      <div className="flex h-[calc(100vh-44px)] flex-col gap-4 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              to="/driver/tasks"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#334155] hover:bg-slate-50"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Danh sách chuyến
            </Link>
            <div>
              <h1 className="text-lg font-extrabold text-[#0F172A]">
                Tự chủ Chọn tuyến Đường bộ — {leg.waybillCode}
              </h1>
              <p className="text-xs text-[#64748B]">
                {leg.fromLabel} → {leg.toLabel} • {VEHICLE_LABELS[order.vehicleType]}
              </p>
            </div>
          </div>

          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3.5 py-1.5 text-xs font-bold text-emerald-800">
            <Lock className="h-3.5 w-3.5" />
            Cước khách hàng đã khóa: {formatVnd(order.totalShippingFee)} (Không đổi)
          </div>
        </div>

        {confirmedMsg && (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-800">
            <span className="inline-flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              {confirmedMsg}
            </span>
            <Link
              to="/driver/tasks"
              className="rounded-lg bg-emerald-700 px-3 py-1 text-[11px] font-bold text-white"
            >
              Quay về thao tác e-POD →
            </Link>
          </div>
        )}

        <div className="grid flex-1 grid-cols-1 gap-6 lg:grid-cols-12">
          {/* LEFT 38%: Route Options & Confirm */}
          <aside className="flex flex-col justify-between space-y-4 rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs lg:col-span-5">
            <div className="space-y-4">
              <div className="rounded-xl bg-[#F8FAFC] p-3.5 text-xs">
                <div className="flex items-center justify-between font-bold text-[#0F172A]">
                  <span>
                    Mốc Tỉnh: {originProv.name} → {destProv.name}
                  </span>
                  <ToneBadge tone="navy">{order.chargeableWeightKg} kg</ToneBadge>
                </div>
                <div className="mt-1 text-[11px] text-[#64748B]">
                  Loại hàng: {order.cargoType} • Tốc độ: {order.serviceSpeed}
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#0F172A]">
                  <RouteIcon className="h-4 w-4 text-[#F97316]" />
                  Chọn 1 trong 3 Phương án Tuyến Đường bộ
                </div>

                {routes.map((rt, idx) => {
                  const active = chosenRoute?.id === rt.id;
                  return (
                    <button
                      key={rt.id}
                      type="button"
                      onClick={() => setSelectedRouteId(rt.id)}
                      className={`w-full rounded-xl border p-4 text-left transition ${
                        active
                          ? 'border-2 border-[#F97316] bg-[#FFF7F3] shadow-xs'
                          : 'border-[#E2E8F0] bg-white hover:border-[#0F4C81]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-sm font-extrabold text-[#0F172A]">
                            {rt.name}
                          </div>
                          <div className="mt-1 text-xs text-[#64748B]">
                            {rt.description}
                          </div>
                        </div>
                        <ToneBadge tone={idx === 0 ? 'orange' : 'slate'}>
                          {rt.tag}
                        </ToneBadge>
                      </div>
                      <div className="mt-3 flex items-center gap-4 text-xs font-semibold text-[#334155]">
                        <span className="inline-flex items-center gap-1">
                          <Navigation className="h-3.5 w-3.5 text-[#0F4C81]" />
                          {rt.distanceKm} km
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5 text-[#F97316]" />
                          ~{Math.floor(rt.etaMinutes / 60)}h {rt.etaMinutes % 60}p
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#475569]">
                  Ghi chú đường tránh / Link Google Maps thực tế (nếu đổi)
                </label>
                <input
                  type="text"
                  value={customNote}
                  onChange={(e) => setCustomNote(e.target.value)}
                  placeholder="VD: Né trạm cân / Sửa đường đoạn Nghệ An..."
                  className="h-10 w-full rounded-lg border border-[#CBD5E1] px-3 text-xs"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={handleConfirm}
              className="h-12 w-full rounded-xl bg-[#F97316] text-sm font-bold text-white shadow-sm hover:bg-[#EA580C]"
            >
              Xác nhận tuyến &amp; Bắt đầu chạy
            </button>
          </aside>

          {/* RIGHT 62%: Stylized Progress Track + External Google Maps Freedom */}
          <section className="relative flex flex-col gap-3 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#FDBA74] bg-[#FFF7ED] px-4 py-2.5 text-xs font-bold text-[#C2410C]">
              <span>
                Tự chọn tuyến phù hợp mặt đường — Cước khách không đổi
              </span>
              <a
                href={googleMapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F4C81] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#0B3A63]"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Mở chỉ đường Google Maps
              </a>
            </div>
            <div className="flex-1">
              <VietnamCorridorMap
                originName={
                  originProv.id === destProv.id
                    ? leg.fromLabel.split('—')[0].trim()
                    : originProv.name
                }
                destName={
                  originProv.id === destProv.id
                    ? leg.district || destProv.name
                    : destProv.name
                }
                originPoint={
                  originProv.id === destProv.id && chosenRoute?.polyline.length
                    ? chosenRoute.polyline[0]
                    : [originProv.centerLng, originProv.centerLat]
                }
                destPoint={
                  originProv.id === destProv.id && chosenRoute?.polyline.length
                    ? chosenRoute.polyline[chosenRoute.polyline.length - 1]
                    : [destProv.centerLng, destProv.centerLat]
                }
                routes={routes}
                selectedRouteId={selectedRouteId}
                onSelectRoute={setSelectedRouteId}
                heightClass="h-[540px]"
              />
            </div>
          </section>
        </div>
      </div>
    </DriverDesktopLayout>
  );
}
