import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  FileCheck2,
  Lock,
  ShieldCheck,
  Truck,
  Unlock,
} from 'lucide-react';
import { AdminLayout } from '../../layouts/AdminLayout';
import { useOmniLogiXStore } from '../../store/OmniLogiXContext';
import type { AccountStatus, RoadVehicleType } from '../../types/domain';
import { VEHICLE_LABELS } from '../../domain/pricing';
import { ToneBadge } from '../../components/ui/StatusBadge';
import { KpiCard } from '../../components/ui/KpiCard';

const VEHICLE_TYPES: RoadVehicleType[] = [
  'MOTORBIKE',
  'VAN',
  'TRUCK_2T',
  'TRUCK_5T',
  'TRUCK_CONTAINER',
];

export function AdminFleetDriversPage() {
  const { state, approveDriver, toggleDriverLock } = useOmniLogiXStore();

  const [statusTab, setStatusTab] = useState<'ALL' | AccountStatus>(
    'PENDING_APPROVAL',
  );
  const [selectedDriverId, setSelectedDriverId] = useState<string>(() => {
    const pendingUser = state.users.find(
      (u) => u.role === 'DRIVER' && u.accountStatus === 'PENDING_APPROVAL',
    );
    const pendingDrv = state.driverProfiles.find(
      (d) => d.userId === pendingUser?.id,
    );
    return pendingDrv?.id ?? state.driverProfiles[0]?.id ?? '';
  });
  const [inspectNote, setInspectNote] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  const enrichedDrivers = useMemo(() => {
    return state.driverProfiles
      .map((drv) => {
        const usr = state.users.find((u) => u.id === drv.userId);
        const prov = state.provinces.find((p) => p.id === drv.homeProvinceId);
        return { drv, usr, prov };
      })
      .filter((item) => Boolean(item.usr));
  }, [state.driverProfiles, state.users, state.provinces]);

  const filtered = useMemo(() => {
    if (statusTab === 'ALL') return enrichedDrivers;
    return enrichedDrivers.filter((d) => d.usr?.accountStatus === statusTab);
  }, [enrichedDrivers, statusTab]);

  const selectedItem =
    enrichedDrivers.find((d) => d.drv.id === selectedDriverId) ??
    filtered[0] ??
    enrichedDrivers[0];

  const handleApprove = () => {
    if (!selectedItem || !selectedItem.usr) return;
    approveDriver(selectedItem.drv.id, inspectNote);
    setNotice(
      `Đã duyệt hồ sơ tài xế ${selectedItem.usr.fullName} — Tài khoản chuyển sang ACTIVE và được phép đăng nhập.`,
    );
    setInspectNote('');
  };

  const handleToggleLock = () => {
    if (!selectedItem || !selectedItem.usr) return;
    const isLocked = selectedItem.usr.accountStatus === 'LOCKED';
    toggleDriverLock(selectedItem.drv.id, inspectNote);
    setNotice(
      `${isLocked ? 'Đã mở khóa' : 'Đã khóa'} tài khoản tài xế ${selectedItem.usr.fullName} (Ghi AuditLog).`,
    );
  };

  return (
    <AdminLayout>
      <div className="space-y-5 p-6">
        <header className="rounded-2xl border border-[#E2E8F0] bg-white px-6 py-4 shadow-xs">
          <h1 className="text-xl font-extrabold text-[#0F172A]">
            Quản lý Đội xe Đường bộ &amp; Phê duyệt Hồ sơ Tài xế (5 Loại xe)
          </h1>
          <p className="mt-0.5 text-xs text-[#64748B]">
            Kiểm tra GPLX, Giấy đăng kiểm xe &amp; trọng tải khai báo trước khi mở quyền đăng nhập (PENDING_APPROVAL → ACTIVE).
          </p>
        </header>

        {/* 5 Vehicle Fleet KPI Cards */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          {VEHICLE_TYPES.map((vt) => {
            const count = enrichedDrivers.filter(
              (d) => d.drv.vehicleType === vt,
            ).length;
            return (
              <KpiCard
                key={vt}
                title={VEHICLE_LABELS[vt]}
                value={`${count} xe`}
                subtitle="Đội xe đường bộ"
                accent={vt === 'MOTORBIKE' ? 'orange' : 'navy'}
                icon={<Truck className="h-4 w-4 text-[#0F4C81]" />}
              />
            );
          })}
        </div>

        {notice && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{notice}</span>
          </div>
        )}

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* LEFT 60%: Driver Roster */}
          <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs lg:col-span-7">
            <div className="flex flex-wrap items-center gap-2 border-b border-[#E2E8F0] pb-3">
              {(
                [
                  [
                    'PENDING_APPROVAL',
                    `Chờ duyệt (${enrichedDrivers.filter((d) => d.usr?.accountStatus === 'PENDING_APPROVAL').length})`,
                  ],
                  [
                    'ACTIVE',
                    `Đang hoạt động (${enrichedDrivers.filter((d) => d.usr?.accountStatus === 'ACTIVE').length})`,
                  ],
                  [
                    'LOCKED',
                    `Đã khóa (${enrichedDrivers.filter((d) => d.usr?.accountStatus === 'LOCKED').length})`,
                  ],
                  ['ALL', `Tất cả (${enrichedDrivers.length})`],
                ] as const
              ).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setStatusTab(k)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-bold ${
                    statusTab === k
                      ? 'bg-[#0B3A63] text-white'
                      : 'bg-slate-100 text-[#475569]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#E2E8F0] text-[#64748B]">
                  <tr>
                    <th className="py-2 pr-2">Họ tên &amp; SĐT</th>
                    <th className="px-2 py-2">Loại xe / Biển số</th>
                    <th className="px-2 py-2">Trọng tải</th>
                    <th className="px-2 py-2">Trạm gốc</th>
                    <th className="pl-2 py-2">Trạng thái</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {filtered.map(({ drv, usr, prov }) => {
                    const selected = selectedItem?.drv.id === drv.id;
                    return (
                      <tr
                        key={drv.id}
                        onClick={() => setSelectedDriverId(drv.id)}
                        className={`cursor-pointer ${
                          selected ? 'bg-[#EFF6FF]' : 'hover:bg-slate-50'
                        }`}
                      >
                        <td className="py-3 pr-2">
                          <div className="font-bold text-[#0F172A]">
                            {usr!.fullName}
                          </div>
                          <div className="text-[11px] text-[#64748B]">
                            {usr!.phone} • {usr!.email}
                          </div>
                        </td>
                        <td className="px-2 py-3">
                          <div className="font-semibold text-[#0F4C81]">
                            {VEHICLE_LABELS[drv.vehicleType]}
                          </div>
                          <div className="font-mono text-[11px] text-[#334155]">
                            {drv.plateNumber}
                          </div>
                        </td>
                        <td className="px-2 py-3 tabular-nums">
                          {drv.maxWeightKg.toLocaleString('vi-VN')} kg •{' '}
                          {drv.maxVolumeCbm} m³
                        </td>
                        <td className="px-2 py-3">{prov?.name}</td>
                        <td className="pl-2 py-3">
                          <ToneBadge
                            tone={
                              usr!.accountStatus === 'ACTIVE'
                                ? 'green'
                                : usr!.accountStatus === 'PENDING_APPROVAL'
                                  ? 'orange'
                                  : 'red'
                            }
                          >
                            {usr!.accountStatus}
                          </ToneBadge>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* RIGHT 40%: Document Inspection Card */}
          <aside className="rounded-2xl border border-[#CBD5E1] bg-white p-6 shadow-xs lg:col-span-5">
            {selectedItem && selectedItem.usr ? (
              <div className="space-y-4">
                <div className="flex items-start justify-between border-b border-[#E2E8F0] pb-3">
                  <div>
                    <h2 className="text-base font-extrabold text-[#0F172A]">
                      {selectedItem.usr.fullName}
                    </h2>
                    <p className="text-xs text-[#64748B]">
                      {selectedItem.usr.email} • {selectedItem.usr.phone}
                    </p>
                  </div>
                  <ToneBadge
                    tone={
                      selectedItem.usr.accountStatus === 'ACTIVE'
                        ? 'green'
                        : selectedItem.usr.accountStatus === 'PENDING_APPROVAL'
                          ? 'orange'
                          : 'red'
                    }
                  >
                    {selectedItem.usr.accountStatus}
                  </ToneBadge>
                </div>

                <div className="grid grid-cols-2 gap-3 rounded-xl bg-[#F8FAFC] p-4 text-xs">
                  <div>
                    <div className="text-[#64748B]">Loại phương tiện</div>
                    <div className="font-bold text-[#0F4C81]">
                      {VEHICLE_LABELS[selectedItem.drv.vehicleType]}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#64748B]">Biển số &amp; GPLX</div>
                    <div className="font-mono font-bold text-[#0F172A]">
                      {selectedItem.drv.plateNumber} •{' '}
                      {selectedItem.drv.licenseNumber}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#64748B]">Giấy phép lái xe</div>
                    <div className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                      <FileCheck2 className="h-3.5 w-3.5" />
                      {selectedItem.drv.gplxDocName}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#64748B]">Đăng kiểm / Cavet</div>
                    <div className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                      <FileCheck2 className="h-3.5 w-3.5" />
                      {selectedItem.drv.vehicleDocName}
                    </div>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#475569]">
                    Ghi chú thẩm định của Admin (ghi vào Audit Log)
                  </label>
                  <input
                    type="text"
                    value={inspectNote}
                    onChange={(e) => setInspectNote(e.target.value)}
                    placeholder="VD: Đã đối chiếu GPLX hạng C & đăng kiểm hợp lệ..."
                    className="h-10 w-full rounded-lg border border-[#CBD5E1] px-3 text-xs"
                  />
                </div>

                <div className="flex flex-col gap-2.5 pt-1">
                  {selectedItem.usr.accountStatus === 'PENDING_APPROVAL' && (
                    <button
                      type="button"
                      onClick={handleApprove}
                      className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 text-xs font-bold text-white shadow-xs hover:bg-emerald-700"
                    >
                      <ShieldCheck className="h-4 w-4" />
                      Duyệt hồ sơ (Approve)
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleToggleLock}
                    className={`inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border text-xs font-bold ${
                      selectedItem.usr.accountStatus === 'LOCKED'
                        ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                        : 'border-red-300 bg-white text-red-600 hover:bg-red-50'
                    }`}
                  >
                    {selectedItem.usr.accountStatus === 'LOCKED' ? (
                      <>
                        <Unlock className="h-4 w-4" />
                        Mở khóa tài khoản
                      </>
                    ) : (
                      <>
                        <Lock className="h-4 w-4" />
                        Khóa tài khoản
                      </>
                    )}
                  </button>
                </div>
              </div>
            ) : null}
          </aside>
        </div>
      </div>
    </AdminLayout>
  );
}
