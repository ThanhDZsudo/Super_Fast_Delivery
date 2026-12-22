import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  Lock,
  Plus,
  Printer,
  Trash2,
  Truck,
} from 'lucide-react';
import { OperationsLayout } from '../../layouts/OperationsLayout';
import { useOmniLogiXStore } from '../../store/OmniLogiXContext';
import { FieldError } from '../../components/ui/FieldError';
import { errorInputClass } from '../../validation/schemas';
import type { ManifestStatus } from '../../types/domain';
import { ToneBadge, OrderStatusBadge } from '../../components/ui/StatusBadge';
import { VEHICLE_LABELS } from '../../domain/pricing';
import { estimateOrderVolumeCbm } from '../../domain/dispatch';
import { formatDateTimeVi } from '../../utils/format';

export function ManifestsPage() {
  const {
    state,
    addOrderToManifest,
    removeOrderFromManifest,
    sealAndDepartManifest,
    arriveManifest,
  } = useOmniLogiXStore();

  const [statusFilter, setStatusFilter] = useState<'ALL' | ManifestStatus>('ALL');
  const [selectedId, setSelectedId] = useState<string>(
    state.manifests[0]?.id ?? '',
  );
  const [addCode, setAddCode] = useState('');
  const [addCodeError, setAddCodeError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const filtered = useMemo(() => {
    if (statusFilter === 'ALL') return state.manifests;
    return state.manifests.filter((m) => m.status === statusFilter);
  }, [state.manifests, statusFilter]);

  const activeManifest =
    state.manifests.find((m) => m.id === selectedId) ?? filtered[0];

  const manifestOrders = useMemo(
    () =>
      activeManifest
        ? state.orders.filter((o) => activeManifest.orderIds.includes(o.id))
        : [],
    [activeManifest, state.orders],
  );

  const totalWeightKg = manifestOrders.reduce(
    (s, o) => s + o.actualWeightKg,
    0,
  );
  const totalVolCbm = manifestOrders.reduce(
    (s, o) => s + estimateOrderVolumeCbm(o),
    0,
  );

  const weightPct = activeManifest
    ? Math.min(100, Math.round((totalWeightKg / activeManifest.maxWeightKg) * 100))
    : 0;
  const volPct = activeManifest
    ? Math.min(100, Math.round((totalVolCbm / activeManifest.maxVolumeCbm) * 100))
    : 0;

  const handleAddOrder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeManifest) return;
    const clean = addCode.trim();
    if (clean.length < 3) {
      setAddCodeError('Vui lòng nhập mã vận đơn hợp lệ (VD: SFD-2612-88620).');
      document.getElementById('manifest-add-code')?.focus();
      return;
    }
    setAddCodeError(null);
    const res = addOrderToManifest(activeManifest.id, clean);
    if (!res.ok) {
      setNotice({ ok: false, text: res.error || 'Không thể thêm đơn.' });
      return;
    }
    setNotice({
      ok: true,
      text: `Đã thêm vận đơn ${addCode.trim().toUpperCase()} vào ${activeManifest.manifestCode}.`,
    });
    setAddCode('');
  };

  const handleSeal = () => {
    if (!activeManifest) return;
    const res = sealAndDepartManifest(activeManifest.id);
    if (!res.ok) {
      setNotice({ ok: false, text: res.error || 'Không thể niêm phong.' });
      return;
    }
    setNotice({
      ok: true,
      text: `Đã niêm phong Manifest ${activeManifest.manifestCode} & cập nhật các đơn sang LINEHAUL_IN_TRANSIT.`,
    });
  };

  const handleArrive = () => {
    if (!activeManifest) return;
    const res = arriveManifest(activeManifest.id);
    if (res.ok) {
      setNotice({
        ok: true,
        text: `Xe tải ${activeManifest.vehiclePlate} đã cập bến Kho đích (ARRIVED).`,
      });
    }
  };

  const getProvinceName = (id: string) =>
    state.provinces.find((p) => p.id === id)?.name ?? id;

  return (
    <OperationsLayout>
      <div className="space-y-5 p-6">
        <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E2E8F0] bg-white px-6 py-4 shadow-xs">
          <div>
            <h1 className="text-xl font-extrabold text-[#0F172A]">
              Quản lý Bảng kê Chuyến xe tải Liên tỉnh (Manifest)
            </h1>
            <p className="mt-0.5 text-xs text-[#64748B]">
              Theo dõi trọng tải kg / thể tích m³ thùng xe, niêm phong xuất bến (LINEHAUL_IN_TRANSIT) và xác nhận đến Kho đích.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                ['ALL', 'Tất cả'],
                ['PACKING', 'Đang đóng (PACKING)'],
                ['IN_TRANSIT', 'Đang vận chuyển (IN_TRANSIT)'],
                ['ARRIVED', 'Đã tới Kho đích (ARRIVED)'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setStatusFilter(k)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                  statusFilter === k
                    ? 'bg-[#0B3A63] text-white'
                    : 'bg-slate-100 text-[#475569] hover:bg-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </header>

        {notice && (
          <div
            className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-xs font-bold ${
              notice.ok
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-red-200 bg-red-50 text-red-700'
            }`}
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{notice.text}</span>
          </div>
        )}

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* LEFT Master List */}
          <section className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-xs lg:col-span-6">
            <div className="border-b border-[#E2E8F0] bg-[#F8FAFC] px-5 py-3 text-xs font-bold text-[#0F172A]">
              Danh sách Manifest ({filtered.length})
            </div>
            <div className="divide-y divide-[#F1F5F9]">
              {filtered.map((m) => {
                const selected = activeManifest?.id === m.id;
                const mOrders = state.orders.filter((o) =>
                  m.orderIds.includes(o.id),
                );
                const mKg = mOrders.reduce((s, o) => s + o.actualWeightKg, 0);
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setSelectedId(m.id)}
                    className={`flex w-full items-center justify-between gap-3 px-5 py-4 text-left transition ${
                      selected ? 'bg-[#EFF6FF]' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div>
                      <div className="font-mono text-sm font-extrabold text-[#0F4C81]">
                        {m.manifestCode}
                      </div>
                      <div className="mt-0.5 text-xs font-semibold text-[#0F172A]">
                        {getProvinceName(m.originProvinceId)} →{' '}
                        {getProvinceName(m.destProvinceId)}
                      </div>
                      <div className="mt-0.5 text-[11px] text-[#64748B]">
                        {m.driverName} • {VEHICLE_LABELS[m.vehicleType]} ({m.vehiclePlate})
                      </div>
                    </div>
                    <div className="text-right">
                      <ToneBadge
                        tone={
                          m.status === 'PACKING'
                            ? 'orange'
                            : m.status === 'IN_TRANSIT'
                              ? 'navy'
                              : 'green'
                        }
                      >
                        {m.status === 'PACKING'
                          ? 'Đang đóng'
                          : m.status === 'IN_TRANSIT'
                            ? 'Đang vận chuyển'
                            : 'Đã tới Kho đích'}
                      </ToneBadge>
                      <div className="mt-1 text-[11px] font-semibold text-[#475569] tabular-nums">
                        {m.orderIds.length} kiện • {mKg.toFixed(1)} /{' '}
                        {m.maxWeightKg.toLocaleString('vi-VN')} kg
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* RIGHT Detail Panel + Printable Manifest */}
          <section className="space-y-4 lg:col-span-6">
            {activeManifest && (
              <div
                id="printable-area"
                className="rounded-2xl border border-[#CBD5E1] bg-white p-6 shadow-xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E2E8F0] pb-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-lg font-extrabold text-[#0F4C81]">
                        {activeManifest.manifestCode}
                      </span>
                      <ToneBadge
                        tone={
                          activeManifest.status === 'PACKING'
                            ? 'orange'
                            : activeManifest.status === 'IN_TRANSIT'
                              ? 'navy'
                              : 'green'
                        }
                      >
                        {activeManifest.status}
                      </ToneBadge>
                    </div>
                    <div className="mt-1 text-xs font-semibold text-[#0F172A]">
                      Tuyến Mốc Tỉnh:{' '}
                      {getProvinceName(activeManifest.originProvinceId)} →{' '}
                      {getProvinceName(activeManifest.destProvinceId)}
                    </div>
                    <div className="mt-0.5 text-xs text-[#64748B]">
                      Tài xế: <strong>{activeManifest.driverName}</strong> • Xe{' '}
                      {VEHICLE_LABELS[activeManifest.vehicleType]} (
                      {activeManifest.vehiclePlate})
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#CBD5E1] px-3 text-xs font-semibold text-[#334155] hover:bg-slate-50"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    In Bảng kê PDF
                  </button>
                </div>

                {/* Capacity Load Bars (kg & m³) */}
                <div className="mt-4 grid grid-cols-1 gap-4 rounded-xl bg-[#F8FAFC] p-4 sm:grid-cols-2">
                  <div>
                    <div className="flex justify-between text-xs font-semibold">
                      <span>Tải trọng (kg)</span>
                      <span className="tabular-nums text-[#0F4C81]">
                        {totalWeightKg.toFixed(1)} /{' '}
                        {activeManifest.maxWeightKg.toLocaleString('vi-VN')} kg
                      </span>
                    </div>
                    <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-slate-200">
                      <div
                        className="h-full rounded-full bg-[#0F4C81]"
                        style={{ width: `${Math.max(4, weightPct)}%` }}
                      />
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between text-xs font-semibold">
                      <span>Thể tích thùng xe (m³)</span>
                      <span className="tabular-nums text-[#F97316]">
                        {totalVolCbm.toFixed(2)} / {activeManifest.maxVolumeCbm}{' '}
                        m³
                      </span>
                    </div>
                    <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-slate-200">
                      <div
                        className="h-full rounded-full bg-[#F97316]"
                        style={{ width: `${Math.max(4, volPct)}%` }}
                      />
                    </div>
                  </div>
                </div>

                {/* Barcode add inside PACKING Manifest */}
                {activeManifest.status === 'PACKING' && (
                  <div className="mt-4">
                    <form noValidate onSubmit={handleAddOrder} className="flex gap-2">
                      <input
                        id="manifest-add-code"
                        type="text"
                        value={addCode}
                        onChange={(e) => {
                          setAddCode(e.target.value);
                          if (e.target.value.trim().length >= 3) setAddCodeError(null);
                        }}
                        placeholder="Nhập mã vận đơn để xếp xe (VD: SFD-2612-88620)"
                        className={`h-9 flex-1 rounded-lg border px-3 font-mono text-xs focus:outline-hidden ${errorInputClass(Boolean(addCodeError))}`}
                      />
                      <button
                        type="submit"
                        className="inline-flex h-9 items-center gap-1 rounded-lg border border-[#0F4C81] px-3 text-xs font-bold text-[#0F4C81] hover:bg-[#EFF6FF]"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Thêm kiện
                      </button>
                    </form>
                    <FieldError message={addCodeError ?? undefined} />
                  </div>
                )}

                {/* Orders in Manifest */}
                <div className="mt-4 space-y-2">
                  <div className="text-xs font-bold text-[#0F172A]">
                    Danh sách vận đơn trong xe ({manifestOrders.length} kiện)
                  </div>
                  <div className="divide-y divide-[#F1F5F9] rounded-xl border border-[#E2E8F0]">
                    {manifestOrders.map((ord) => (
                      <div
                        key={ord.id}
                        className="flex items-center justify-between px-3.5 py-2.5 text-xs"
                      >
                        <div>
                          <div className="font-mono font-bold text-[#0F4C81]">
                            {ord.waybillCode}
                          </div>
                          <div className="text-[11px] text-[#64748B]">
                            {ord.receiverName} • {ord.actualWeightKg} kg
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <OrderStatusBadge status={ord.status} short />
                          {activeManifest.status === 'PACKING' && (
                            <button
                              type="button"
                              aria-label={`Gỡ ${ord.waybillCode}`}
                              onClick={() =>
                                removeOrderFromManifest(activeManifest.id, ord.id)
                              }
                              className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Timestamps + Primary Seal / Arrive CTAs */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] pt-4">
                  <div className="text-[11px] text-[#64748B]">
                    Tạo lúc: {formatDateTimeVi(activeManifest.createdAt)}
                    {activeManifest.sealedAt &&
                      ` • Xuất bến: ${formatDateTimeVi(activeManifest.sealedAt)}`}
                  </div>
                  <div className="flex gap-2">
                    {activeManifest.status === 'PACKING' && (
                      <button
                        type="button"
                        onClick={handleSeal}
                        className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#F97316] px-5 text-xs font-bold text-white shadow-xs hover:bg-[#EA580C]"
                      >
                        <Lock className="h-4 w-4" />
                        Niêm phong &amp; Xuất bến Xe tải
                      </button>
                    )}
                    {activeManifest.status === 'IN_TRANSIT' && (
                      <button
                        type="button"
                        onClick={handleArrive}
                        className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#0F4C81] px-5 text-xs font-bold text-white shadow-xs hover:bg-[#0B3A63]"
                      >
                        <ClipboardCheck className="h-4 w-4" />
                        Xác nhận Đã tới Kho đích (ARRIVED)
                      </button>
                    )}
                    {activeManifest.status === 'ARRIVED' && (
                      <span className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 px-3.5 py-2 text-xs font-bold text-emerald-700">
                        <Truck className="h-4 w-4" />
                        Hoàn tất dỡ hàng nhập Kho đích
                      </span>
                    )}
                  </div>
                </div>
              </div>
            )}
          </section>
        </div>
      </div>
    </OperationsLayout>
  );
}
