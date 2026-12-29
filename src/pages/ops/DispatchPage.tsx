import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  Lock,
  Navigation,
  ShieldAlert,
  Truck,
} from 'lucide-react';
import { OperationsLayout } from '../../layouts/OperationsLayout';
import { useOmniLogiXStore } from '../../store/OmniLogiXContext';
import type { CargoType, LegType } from '../../types/domain';
import { DispatchClusterMap } from '../../components/maps/DispatchClusterMap';
import {
  CARGO_LABELS,
  VEHICLE_LABELS,
} from '../../domain/pricing';
import {
  estimateOrderVolumeCbm,
  scoreAndCheckDriverForLegs,
} from '../../domain/dispatch';
import { ToneBadge } from '../../components/ui/StatusBadge';

export function DispatchPage() {
  const { state, assignLegsToDriver } = useOmniLogiXStore();

  const [legFilter, setLegFilter] = useState<'ALL' | LegType>('ALL');
  const [cargoFilter, setCargoFilter] = useState<'ALL' | CargoType>('ALL');
  const [districtFilter, setDistrictFilter] = useState<string>('');
  const [selectedLegIds, setSelectedLegIds] = useState<string[]>([]);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(
    null,
  );

  const pendingLegs = useMemo(() => {
    return state.shipmentLegs.filter((leg) => {
      if (leg.status !== 'PENDING') return false;
      const ord = state.orders.find((o) => o.id === leg.orderId);
      if (
        ord &&
        (ord.status === 'CANCELLED' ||
          ord.status === 'DELIVERED' ||
          ord.status === 'RETURNED')
      ) {
        return false;
      }
      if (legFilter !== 'ALL' && leg.legType !== legFilter) return false;
      if (districtFilter && leg.district !== districtFilter) return false;
      if (cargoFilter !== 'ALL') {
        if (!ord || ord.cargoType !== cargoFilter) return false;
      }
      return true;
    });
  }, [state.shipmentLegs, state.orders, legFilter, districtFilter, cargoFilter]);

  const selectedLegs = useMemo(
    () => state.shipmentLegs.filter((l) => selectedLegIds.includes(l.id)),
    [state.shipmentLegs, selectedLegIds],
  );

  const failedCount = state.orders.filter(
    (o) => o.status === 'DELIVERY_FAILED',
  ).length;

  const toggleLeg = (legId: string) => {
    setSelectedLegIds((prev) =>
      prev.includes(legId) ? prev.filter((id) => id !== legId) : [...prev, legId],
    );
  };

  const activeDriversWithScore = useMemo(() => {
    return state.driverProfiles
      .filter((drv) => {
        const user = state.users.find((u) => u.id === drv.userId);
        return user?.accountStatus === 'ACTIVE';
      })
      .map((drv) => {
        const user = state.users.find((u) => u.id === drv.userId)!;
        const eligibility = scoreAndCheckDriverForLegs(
          drv,
          selectedLegs,
          state.orders,
          state.shipmentLegs,
        );
        return { driver: drv, user, eligibility };
      });
  }, [state.driverProfiles, state.users, selectedLegs, state.orders, state.shipmentLegs]);

  const handleAssign = (driverId: string, driverName: string) => {
    setNotice(null);
    const res = assignLegsToDriver(driverId, selectedLegIds);
    if (!res.ok) {
      setNotice({
        ok: false,
        text: res.error || 'Lỗi xung đột khóa FOR UPDATE.',
      });
      return;
    }
    setNotice({
      ok: true,
      text: `Đã điều phối thành công ${selectedLegIds.length} chặng cho tài xế ${driverName} (ACID FOR UPDATE OK).`,
    });
    setSelectedLegIds([]);
  };

  return (
    <OperationsLayout>
      <div className="space-y-5 p-6">
        <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E2E8F0] bg-white px-6 py-4 shadow-xs">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-extrabold text-[#0F172A]">
                Điều phối Đội xe Đường bộ &amp; Gom đơn Chặng Đầu/Cuối
              </h1>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 border border-emerald-200">
                <Lock className="h-3 w-3" />
                ACID (FOR UPDATE)
              </span>
            </div>
            <p className="mt-0.5 text-xs text-[#64748B]">
              Chọn các chặng chờ giao trên cụm bản đồ khu vực, hệ thống tự động đối chiếu tải trọng kg / m³ và khóa xe máy với hàng cồng kềnh hoặc chuỗi lạnh.
            </p>
          </div>
          <Link
            to="/ops/failed-orders"
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 text-xs font-bold text-amber-800 hover:bg-amber-100"
          >
            <AlertTriangle className="h-4 w-4" />
            Xử lý {failedCount} đơn giao thất bại
          </Link>
        </header>

        {/* Orange Self-Routing Policy Notice */}
        <div className="flex items-center justify-between rounded-xl border border-[#FDBA74] bg-[#FFF7ED] px-4 py-2.5 text-xs font-semibold text-[#C2410C]">
          <span className="inline-flex items-center gap-2">
            <Navigation className="h-4 w-4 shrink-0" />
            Tài xế tự chủ chọn đường (QL1A / Cao tốc CT01 / Tỉnh lộ) trên Cổng Desktop — Cước vận tải đã báo khách không thay đổi.
          </span>
          {districtFilter && (
            <button
              type="button"
              onClick={() => setDistrictFilter('')}
              className="rounded-md bg-white px-2.5 py-1 text-[11px] font-bold text-[#0F4C81] border border-[#FDBA74]"
            >
              Đang lọc cụm: {districtFilter} ×
            </button>
          )}
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-[#E2E8F0] bg-white px-5 py-3 shadow-xs">
          <div className="flex items-center gap-1.5">
            {(
              [
                ['ALL', 'Tất cả chặng'],
                ['FIRST_MILE', 'Lấy hàng (FIRST_MILE)'],
                ['INTER_PROVINCE', 'Trung chuyển Tỉnh'],
                ['LAST_MILE', 'Giao cuối (LAST_MILE)'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setLegFilter(k)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                  legFilter === k
                    ? 'bg-[#0B3A63] text-white'
                    : 'bg-slate-100 text-[#475569]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <select
            aria-label="Lọc loại hàng hóa"
            value={cargoFilter}
            onChange={(e) => setCargoFilter(e.target.value as 'ALL' | CargoType)}
            className="h-8 rounded-lg border border-[#CBD5E1] px-2.5 text-xs font-medium"
          >
            <option value="ALL">Mọi loại hàng</option>
            {Object.entries(CARGO_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>

          <span className="ml-auto text-xs font-semibold text-[#0F4C81]">
            Đang chọn: {selectedLegIds.length} chặng
          </span>
        </div>

        {notice && (
          <div
            className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-xs font-bold ${
              notice.ok
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-red-300 bg-red-50 text-red-700'
            }`}
          >
            {notice.ok ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <ShieldAlert className="h-4 w-4 shrink-0" />
            )}
            <span>{notice.text}</span>
          </div>
        )}

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* LEFT 50%: Pending Legs Checklist */}
          <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs lg:col-span-6">
            <h2 className="text-sm font-bold text-[#0F172A]">
              Chặng chờ điều phối ({pendingLegs.length})
            </h2>
            <div className="mt-3 space-y-2.5">
              {pendingLegs.map((leg) => {
                const ord = state.orders.find((o) => o.id === leg.orderId);
                const checked = selectedLegIds.includes(leg.id);
                const cbm = ord ? estimateOrderVolumeCbm(ord) : 0.05;
                return (
                  <label
                    key={leg.id}
                    className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition ${
                      checked
                        ? 'border-[#0F4C81] bg-[#EFF6FF]'
                        : 'border-[#E2E8F0] bg-white hover:border-[#94A3B8]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      aria-label={`Chọn chặng ${leg.waybillCode}`}
                      checked={checked}
                      onChange={() => toggleLeg(leg.id)}
                      className="mt-1 h-4 w-4 rounded border-[#CBD5E1] text-[#0F4C81]"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono text-xs font-extrabold text-[#0F4C81]">
                          {leg.waybillCode}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <ToneBadge tone="slate">{leg.legType}</ToneBadge>
                          {ord && (
                            <ToneBadge
                              tone={
                                ord.cargoType === 'COLD_CHAIN' ||
                                ord.cargoType === 'BULKY'
                                  ? 'orange'
                                  : 'navy'
                              }
                            >
                              {CARGO_LABELS[ord.cargoType]}
                            </ToneBadge>
                          )}
                        </div>
                      </div>
                      <div className="mt-1 text-xs font-semibold text-[#0F172A]">
                        {leg.fromLabel} → {leg.toLabel}
                      </div>
                      <div className="mt-1 flex flex-wrap gap-3 text-[11px] text-[#64748B]">
                        <span>Cụm: {leg.district}</span>
                        {ord && (
                          <>
                            <span>
                              Nặng: <strong>{ord.actualWeightKg} kg</strong>
                            </span>
                            <span>
                              Thể tích: <strong>{cbm} m³</strong>
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </label>
                );
              })}

              {pendingLegs.length === 0 && (
                <div className="rounded-xl border border-dashed border-slate-300 py-10 text-center text-xs text-[#64748B]">
                  Tất cả chặng khớp bộ lọc đã được gán cho tài xế!
                </div>
              )}
            </div>
          </section>

          {/* RIGHT 50%: Cluster Map + Suggested Drivers */}
          <section className="space-y-4 lg:col-span-6">
            <DispatchClusterMap
              pendingLegs={state.shipmentLegs.filter((l) => {
                if (l.status !== 'PENDING') return false;
                const ord = state.orders.find((o) => o.id === l.orderId);
                return (
                  !ord ||
                  (ord.status !== 'CANCELLED' &&
                    ord.status !== 'DELIVERED' &&
                    ord.status !== 'RETURNED')
                );
              })}
              activeDistrictFilter={districtFilter}
              onSelectCluster={(d) =>
                setDistrictFilter((cur) => (cur === d ? '' : d))
              }
            />

            <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs">
              <h2 className="text-sm font-bold text-[#0F172A]">
                Đội xe gợi ý theo Tải trọng (kg / m³) &amp; Loại hàng
              </h2>
              <div className="mt-3 space-y-3">
                {activeDriversWithScore.map(({ driver, user, eligibility }) => {
                  const pct = Math.min(
                    100,
                    Math.round(
                      (eligibility.projectedWeightKg / driver.maxWeightKg) * 100,
                    ),
                  );
                  const blocked =
                    selectedLegIds.length === 0 || !eligibility.eligible;
                  return (
                    <div
                      key={driver.id}
                      className={`rounded-xl border p-3.5 ${
                        !eligibility.eligible
                          ? 'border-red-200 bg-red-50/40'
                          : 'border-[#E2E8F0] bg-[#F8FAFC]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-[#0F172A]">
                            <Truck className="h-3.5 w-3.5 shrink-0 text-[#0F4C81]" />
                            <span className="truncate">{user.fullName}</span>
                            <ToneBadge
                              tone={
                                driver.vehicleType === 'MOTORBIKE'
                                  ? 'amber'
                                  : 'navy'
                              }
                            >
                              {VEHICLE_LABELS[driver.vehicleType]}
                            </ToneBadge>
                          </div>
                          <div className="mt-0.5 text-[11px] text-[#64748B]">
                            Biển số: {driver.plateNumber} • Đang giữ{' '}
                            {eligibility.activeAssignedCount} chuyến • Dự kiến{' '}
                            <strong>{eligibility.projectedWeightKg}</strong> /{' '}
                            {driver.maxWeightKg} kg ({eligibility.projectedVolumeCbm} /{' '}
                            {driver.maxVolumeCbm} m³)
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={blocked}
                          onClick={() => handleAssign(driver.id, user.fullName)}
                          className="h-9 shrink-0 whitespace-nowrap rounded-lg bg-[#0F4C81] px-3.5 text-xs font-bold text-white hover:bg-[#0B3A63] disabled:cursor-not-allowed disabled:bg-slate-300"
                        >
                          Gán chuyến cho {user.fullName}
                        </button>
                      </div>

                      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-200">
                        <div
                          className={`h-full rounded-full ${
                            !eligibility.eligible ? 'bg-red-500' : 'bg-[#0F4C81]'
                          }`}
                          style={{ width: `${Math.max(4, pct)}%` }}
                        />
                      </div>

                      {!eligibility.eligible && eligibility.reason && (
                        <div className="mt-1.5 text-[11px] font-bold text-red-600">
                          {eligibility.reason}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        </div>
      </div>
    </OperationsLayout>
  );
}
