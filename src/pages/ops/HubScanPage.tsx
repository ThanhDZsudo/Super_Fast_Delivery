import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Barcode,
  CheckCircle2,
  PackagePlus,
  ScanBarcode,
  Truck,
} from 'lucide-react';
import { OperationsLayout } from '../../layouts/OperationsLayout';
import { useOmniLogiXStore } from '../../store/OmniLogiXContext';
import { FieldError } from '../../components/ui/FieldError';
import { OrderStatusBadge, ToneBadge } from '../../components/ui/StatusBadge';
import { VEHICLE_LABELS } from '../../domain/pricing';
import { formatDateTimeVi } from '../../utils/format';

import { B2b2cHubRelayPanel } from '../../components/b2b2c/B2b2cHubRelayPanel';

export function HubScanPage() {
  const { state, scanHubOrder, createManifest, addOrderToManifest } =
    useOmniLogiXStore();
  const inputRef = useRef<HTMLInputElement>(null);

  const [mode, setMode] = useState<'INBOUND' | 'OUTBOUND'>('INBOUND');
  const [barcodeInput, setBarcodeInput] = useState('');
  const [scanError, setScanError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    ok: boolean;
    text: string;
    destProvinceName?: string;
  } | null>(null);
  const [recentScannedOrderIds, setRecentScannedOrderIds] = useState<string[]>([
    'ord-5',
    'ord-10',
  ]);

  const [destProvId, setDestProvId] = useState('prov-dn');
  const [driverId, setDriverId] = useState('drv-1');
  const [manifestNotice, setManifestNotice] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F2') {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const activeHub =
    state.hubs.find((h) => h.id === state.activeOpsHubId) ?? state.hubs[0];

  const eligibleTruckDrivers = useMemo(
    () =>
      state.driverProfiles.filter(
        (d) =>
          d.vehicleType === 'TRUCK_2T' ||
          d.vehicleType === 'TRUCK_5T' ||
          d.vehicleType === 'TRUCK_CONTAINER',
      ),
    [state.driverProfiles],
  );

  const destinationBuckets = useMemo(() => {
    const inHubOrders = state.orders.filter(
      (o) =>
        o.status === 'IN_ORIGIN_HUB' ||
        recentScannedOrderIds.includes(o.id),
    );
    const map = new Map<string, { provinceId: string; name: string; count: number }>();
    for (const o of inHubOrders) {
      const p = state.provinces.find((pr) => pr.id === o.destProvinceId);
      const key = o.destProvinceId;
      const cur = map.get(key) ?? {
        provinceId: key,
        name: p?.name ?? 'Khác',
        count: 0,
      };
      map.set(key, { ...cur, count: cur.count + 1 });
    }
    return Array.from(map.values());
  }, [state.orders, state.provinces, recentScannedOrderIds]);

  const recentScannedOrders = useMemo(
    () =>
      recentScannedOrderIds
        .map((id) => state.orders.find((o) => o.id === id))
        .filter((o): o is NonNullable<typeof o> => Boolean(o)),
    [recentScannedOrderIds, state.orders],
  );

  const handleScanSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = barcodeInput.trim();
    if (clean.length < 3) {
      setScanError('Vui lòng nhập hoặc quét mã vận đơn tối thiểu 3 ký tự.');
      inputRef.current?.focus();
      return;
    }
    setScanError(null);
    const res = scanHubOrder(clean, mode);
    if (!res.ok) {
      setFeedback({ ok: false, text: res.error || 'Lỗi quét mã.' });
      return;
    }
    const ord = res.data!.order;
    const destProv = state.provinces.find((p) => p.id === ord.destProvinceId);
    setFeedback({
      ok: true,
      text: res.data!.message,
      destProvinceName: destProv?.name,
    });
    setRecentScannedOrderIds((prev) =>
      [ord.id, ...prev.filter((id) => id !== ord.id)].slice(0, 12),
    );
    setBarcodeInput('');
  };

  const handleCreateManifest = () => {
    setManifestNotice(null);
    const candidateOrders = recentScannedOrders
      .filter((o) => o.destProvinceId === destProvId)
      .map((o) => o.id);
    const res = createManifest({
      destProvinceId: destProvId,
      driverId,
      orderIds: candidateOrders.length > 0 ? candidateOrders : ['ord-5'],
    });
    if (!res.ok) {
      setManifestNotice(res.error || 'Không thể tạo Manifest.');
      return;
    }
    setManifestNotice(
      `Đã lập Bảng kê ${res.data!.manifestCode} với ${res.data!.orderIds.length} kiện chờ niêm phong xe tải.`,
    );
  };

  const packingManifest = state.manifests.find((m) => m.status === 'PACKING');

  return (
    <OperationsLayout>
      <div className="space-y-5 p-6">
        <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E2E8F0] bg-white px-6 py-4 shadow-xs">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-extrabold text-[#0F172A]">
                Quét Nhập/Xuất Kho &amp; Đóng Manifest Đường bộ
              </h1>
              <ToneBadge tone="navy">{activeHub.hubCode}</ToneBadge>
            </div>
            <p className="mt-0.5 text-xs text-[#64748B]">
              {activeHub.name} • Nhấn phím{' '}
              <kbd className="rounded border border-slate-300 bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-bold">
                F2
              </kbd>{' '}
              để nhảy nhanh con trỏ vào ô máy quét mã vạch USB.
            </p>
          </div>
          <Link
            to="/ops/manifests"
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#0B3A63] px-4 text-xs font-bold text-white hover:bg-[#0F4C81]"
          >
            Xem tất cả Bảng kê Manifest ({state.manifests.length})
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </header>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* LEFT 55%: Barcode Scanner & Auto-sort Queue */}
          <section className="space-y-4 lg:col-span-7">
            <div className="rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex rounded-xl bg-slate-100 p-1">
                  <button
                    type="button"
                    onClick={() => setMode('INBOUND')}
                    className={`rounded-lg px-4 py-2 text-xs font-bold transition ${
                      mode === 'INBOUND'
                        ? 'bg-[#0B3A63] text-white shadow-xs'
                        : 'text-[#475569]'
                    }`}
                  >
                    Quét Nhập kho (INBOUND)
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode('OUTBOUND')}
                    className={`rounded-lg px-4 py-2 text-xs font-bold transition ${
                      mode === 'OUTBOUND'
                        ? 'bg-[#F97316] text-white shadow-xs'
                        : 'text-[#475569]'
                    }`}
                  >
                    Quét Xuất kho (OUTBOUND)
                  </button>
                </div>
                <span className="text-xs font-medium text-[#64748B]">
                  Máy quét HID USB: <strong className="text-emerald-600">Sẵn sàng</strong>
                </span>
              </div>

              <form noValidate onSubmit={handleScanSubmit} className="mt-4 flex gap-2.5">
                <div className="relative flex-1">
                  <ScanBarcode className="pointer-events-none absolute top-3.5 left-3.5 h-5 w-5 text-[#0F4C81]" />
                  <input
                    ref={inputRef}
                    type="text"
                    value={barcodeInput}
                    onChange={(e) => {
                      setBarcodeInput(e.target.value);
                      if (e.target.value.trim().length >= 3) setScanError(null);
                    }}
                    placeholder="Quét mã vạch bằng máy quét USB hoặc gõ SFD-2612-88501..."
                    className={`h-12 w-full rounded-xl border-2 bg-[#F8FAFC] pr-4 pl-11 font-mono text-sm font-bold text-[#0F172A] focus:bg-white focus:outline-hidden ${
                      scanError
                        ? 'border-[#DC2626]'
                        : 'border-[#0F4C81]/30 focus:border-[#F97316]'
                    }`}
                  />
                </div>
                <button
                  type="submit"
                  className="h-12 rounded-xl bg-[#F97316] px-6 text-sm font-bold text-white shadow-xs hover:bg-[#EA580C]"
                >
                  Quét xử lý
                </button>
              </form>
              <FieldError message={scanError ?? undefined} />

              <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs">
                <span className="text-[#64748B]">Quét nhanh thử:</span>
                {['SFD-2612-88501', 'SFD-2612-88419', 'SFD-2612-88412', 'SFD-2612-88620'].map(
                  (code) => (
                    <button
                      key={code}
                      type="button"
                      onClick={() => {
                        setBarcodeInput(code);
                        setScanError(null);
                      }}
                      className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 font-mono text-[11px] font-semibold text-[#0F4C81] hover:border-[#0F4C81]"
                    >
                      {code}
                    </button>
                  ),
                )}
              </div>

              {feedback && (
                <div
                  className={`mt-4 flex items-center gap-2.5 rounded-xl border px-4 py-3 text-xs font-bold ${
                    feedback.ok
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                      : 'border-red-300 bg-red-50 text-red-700'
                  }`}
                >
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>{feedback.text}</span>
                </div>
              )}

              {/* Destination Province Chips */}
              <div className="mt-5">
                <div className="text-xs font-bold text-[#0F172A]">
                  Phân luồng rổ hàng theo Mốc Tỉnh đến
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  {destinationBuckets.map((b) => (
                    <button
                      key={b.provinceId}
                      type="button"
                      onClick={() => setDestProvId(b.provinceId)}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition ${
                        destProvId === b.provinceId
                          ? 'border-[#0F4C81] bg-[#EFF6FF] text-[#0F4C81]'
                          : 'border-[#E2E8F0] bg-white text-[#475569]'
                      }`}
                    >
                      <span>Tuyến {b.name}</span>
                      <span className="rounded-full bg-[#0F4C81] px-1.5 py-0.5 text-[10px] text-white">
                        {b.count}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Scanned Items Log */}
            <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-[#0F172A]">
                  Danh sách Kiện vừa quét tại Kho ({recentScannedOrders.length})
                </h2>
                <span className="text-[11px] text-[#64748B]">
                  Tự động đồng bộ Trạng thái 13-Step
                </span>
              </div>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#E2E8F0] text-[#64748B]">
                    <tr>
                      <th className="py-2 pr-2">Mã vận đơn</th>
                      <th className="px-2 py-2">Mốc Tỉnh đích</th>
                      <th className="px-2 py-2">Khối lượng</th>
                      <th className="px-2 py-2">Trạng thái mới</th>
                      <th className="pl-2 py-2 text-right">Đưa vào Manifest</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F5F9]">
                    {recentScannedOrders.map((ord) => {
                      const dProv = state.provinces.find(
                        (p) => p.id === ord.destProvinceId,
                      );
                      return (
                        <tr key={ord.id} className="hover:bg-slate-50">
                          <td className="py-2.5 pr-2 font-mono font-bold text-[#0F4C81]">
                            {ord.waybillCode}
                          </td>
                          <td className="px-2 py-2.5 font-semibold text-[#0F172A]">
                            {dProv?.name}
                          </td>
                          <td className="px-2 py-2.5 tabular-nums">
                            {ord.chargeableWeightKg} kg
                          </td>
                          <td className="px-2 py-2.5">
                            <OrderStatusBadge status={ord.status} short />
                          </td>
                          <td className="pl-2 py-2.5 text-right">
                            {packingManifest && (
                              <button
                                type="button"
                                onClick={() =>
                                  addOrderToManifest(
                                    packingManifest.id,
                                    ord.waybillCode,
                                  )
                                }
                                className="rounded-lg border border-[#CBD5E1] px-2.5 py-1 text-[11px] font-semibold text-[#0F4C81] hover:bg-[#EFF6FF]"
                              >
                                + {packingManifest.manifestCode}
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </section>

          {/* RIGHT 45%: Quick Manifest Builder */}
          <aside className="space-y-4 lg:col-span-5">
            <div className="rounded-2xl border border-[#CBD5E1] bg-white p-6 shadow-xs">
              <div className="flex items-center gap-2">
                <PackagePlus className="h-5 w-5 text-[#F97316]" />
                <h2 className="text-base font-extrabold text-[#0F172A]">
                  Đóng Bảng kê Xe tải (Manifest Builder)
                </h2>
              </div>
              <p className="mt-1 text-xs text-[#64748B]">
                Gom các kiện vừa quét phân luồng thành 1 chuyến xe tải liên tỉnh để tài xế xuất bến.
              </p>

              <div className="mt-4 space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#0F172A]">
                    Mốc Tỉnh Kho Đích
                  </label>
                  <select
                    value={destProvId}
                    onChange={(e) => setDestProvId(e.target.value)}
                    className="h-10 w-full rounded-lg border border-[#CBD5E1] px-3 text-xs font-semibold"
                  >
                    {state.provinces.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.code})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#0F172A]">
                    Xe tải &amp; Tài xế Đường dài Phụ trách
                  </label>
                  <select
                    value={driverId}
                    onChange={(e) => setDriverId(e.target.value)}
                    className="h-10 w-full rounded-lg border border-[#CBD5E1] px-3 text-xs font-semibold"
                  >
                    {eligibleTruckDrivers.map((d) => {
                      const u = state.users.find((usr) => usr.id === d.userId);
                      return (
                        <option key={d.id} value={d.id}>
                          {u?.fullName} • {VEHICLE_LABELS[d.vehicleType]} ({d.plateNumber} • {d.maxWeightKg.toLocaleString('vi-VN')}kg)
                        </option>
                      );
                    })}
                  </select>
                </div>

                {manifestNotice && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-800">
                    {manifestNotice}
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleCreateManifest}
                  className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#0F4C81] text-xs font-bold text-white hover:bg-[#0B3A63]"
                >
                  <Truck className="h-4 w-4" />
                  Tạo Bảng kê Manifest mới
                </button>
              </div>
            </div>

            <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs">
              <h3 className="text-xs font-bold tracking-wider text-[#64748B] uppercase">
                Manifest đang đóng tại {activeHub.hubCode}
              </h3>
              <div className="mt-3 space-y-2.5">
                {state.manifests.slice(0, 3).map((m) => (
                  <div
                    key={m.id}
                    className="flex items-center justify-between rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs"
                  >
                    <div>
                      <div className="flex items-center gap-1.5 font-mono font-bold text-[#0F4C81]">
                        <Barcode className="h-3.5 w-3.5" />
                        {m.manifestCode}
                      </div>
                      <div className="mt-0.5 text-[11px] text-[#475569]">
                        {m.driverName} • {m.vehiclePlate} • {m.orderIds.length} kiện
                      </div>
                      <div className="text-[10px] text-[#94A3B8]">
                        {formatDateTimeVi(m.createdAt)}
                      </div>
                    </div>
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
                          ? 'Đang chạy'
                          : 'Đã tới kho'}
                    </ToneBadge>
                  </div>
                ))}
              </div>
            </div>
          </aside>
        </div>

        <B2b2cHubRelayPanel />
      </div>
    </OperationsLayout>
  );
}
