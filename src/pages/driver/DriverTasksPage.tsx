import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertOctagon,
  Camera,
  CheckCircle2,
  MapPin,
  Navigation,
  Power,
  Truck,
  Upload,
} from 'lucide-react';
import { DriverDesktopLayout } from '../../layouts/DriverDesktopLayout';
import { useOmniLogiXStore } from '../../store/OmniLogiXContext';
import { FieldError } from '../../components/ui/FieldError';
import { RequiredMark } from '../../components/ui/FormLabel';
import { errorInputClass } from '../../validation/schemas';
import type { LegStatus } from '../../types/domain';
import { SAMPLE_EPOD_SVG, SAMPLE_FAILED_PHOTO_SVG } from '../../data/seed';
import { formatVnd } from '../../utils/format';
import { KpiCard } from '../../components/ui/KpiCard';
import { OrderStatusBadge, ToneBadge } from '../../components/ui/StatusBadge';
import { Modal } from '../../components/ui/Modal';

import { B2b2cDriverActionsCard } from '../../components/b2b2c/B2b2cDriverActionsCard';

export function DriverTasksPage() {
  const {
    state,
    currentUser,
    currentDriverProfile,
    toggleDriverAvailability,
    completeLegDelivery,
    reportLegFailure,
  } = useOmniLogiXStore();

  const activeDriver =
    currentDriverProfile ??
    state.driverProfiles.find((d) => d.id === 'drv-2') ??
    state.driverProfiles[0];

  const driverUser = state.users.find((u) => u.id === activeDriver.userId);

  const driverLegs = useMemo(() => {
    const mine = state.shipmentLegs.filter((l) => l.driverId === activeDriver.id);
    // Prioritize ASSIGNED & IN_PROGRESS at top
    const rank: Record<LegStatus, number> = {
      ASSIGNED: 0,
      IN_PROGRESS: 1,
      PENDING: 2,
      FAILED: 3,
      COMPLETED: 4,
    };
    return [...mine].sort((a, b) => rank[a.status] - rank[b.status]);
  }, [state.shipmentLegs, activeDriver.id]);

  const [tab, setTab] = useState<'ALL' | LegStatus>('ALL');
  const [selectedLegId, setSelectedLegId] = useState<string>(
    driverLegs[0]?.id ?? '',
  );

  const [podImageUrl, setPodImageUrl] = useState<string>('');
  const [podNote, setPodNote] = useState('');
  const [codCollected, setCodCollected] = useState(false);
  const [gpsCoords, setGpsCoords] = useState<{ lat: number; lng: number }>({
    lat: 21.0368,
    lng: 105.7824,
  });

  const [failModalOpen, setFailModalOpen] = useState(false);
  const [failReason, setFailReason] = useState('Khách không nghe máy');
  const [failNote, setFailNote] = useState('');
  const [failNoteError, setFailNoteError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(
    null,
  );

  const visibleLegs = useMemo(() => {
    if (tab === 'ALL') return driverLegs;
    return driverLegs.filter((l) => l.status === tab);
  }, [driverLegs, tab]);

  const selectedLeg =
    state.shipmentLegs.find((l) => l.id === selectedLegId) ??
    visibleLegs[0] ??
    driverLegs[0];
  const selectedOrder = selectedLeg
    ? state.orders.find((o) => o.id === selectedLeg.orderId)
    : undefined;

  const assignedCount = driverLegs.filter((l) => l.status === 'ASSIGNED').length;
  const inProgressCount = driverLegs.filter(
    (l) => l.status === 'IN_PROGRESS',
  ).length;
  const completedCount = driverLegs.filter(
    (l) => l.status === 'COMPLETED',
  ).length;
  const codHolding = driverLegs
    .filter((l) => l.status === 'COMPLETED' && l.codCollected)
    .reduce((sum, l) => {
      const o = state.orders.find((ord) => ord.id === l.orderId);
      return sum + (o?.codAmount ?? 0);
    }, 0);

  const needsCodCheck = Boolean(
    selectedOrder &&
      selectedOrder.codAmount > 0 &&
      selectedLeg?.legType === 'LAST_MILE',
  );

  const canComplete = Boolean(
    selectedLeg &&
      selectedLeg.status !== 'COMPLETED' &&
      podImageUrl &&
      (!needsCodCheck || codCollected),
  );

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPodImageUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleCaptureSample = () => {
    setPodImageUrl(SAMPLE_EPOD_SVG);
    setGpsCoords({
      lat: selectedOrder?.receiverLat ?? 21.0368,
      lng: selectedOrder?.receiverLng ?? 105.7824,
    });
  };

  const handleCompleteDelivery = () => {
    if (!selectedLeg) return;
    setNotice(null);
    const res = completeLegDelivery(selectedLeg.id, {
      podImageUrl,
      lat: gpsCoords.lat,
      lng: gpsCoords.lng,
      note: podNote,
      codCollected: needsCodCheck ? codCollected : true,
    });
    if (!res.ok) {
      setNotice({ ok: false, text: res.error || 'Chưa đủ điều kiện e-POD.' });
      return;
    }
    setNotice({
      ok: true,
      text: `Đã lưu e-POD & cập nhật vận đơn ${selectedLeg.waybillCode} thành công!`,
    });
    setPodImageUrl('');
    setPodNote('');
    setCodCollected(false);
  };

  const handleSubmitFailure = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLeg) return;
    if (failNote.trim().length > 255) {
      setFailNoteError('Ghi chú hiện trường tối đa 255 ký tự.');
      document.getElementById('fail-note')?.focus();
      return;
    }
    setFailNoteError(null);
    const res = reportLegFailure(selectedLeg.id, {
      reason: failReason,
      note: failNote.trim(),
      photoUrl: SAMPLE_FAILED_PHOTO_SVG,
    });
    if (!res.ok) {
      setNotice({ ok: false, text: res.error || 'Lỗi ghi nhận thất bại.' });
      return;
    }
    setFailModalOpen(false);
    setFailNote('');
    setNotice({
      ok: true,
      text: `Đã ghi nhận thất bại (DELIVERY_FAILED) cho đơn ${selectedLeg.waybillCode}. Chuyển về Điều phối xử lý.`,
    });
  };

  return (
    <DriverDesktopLayout>
      <div className="space-y-5 p-6">
        <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E2E8F0] bg-white px-6 py-4 shadow-xs">
          <div>
            <h1 className="text-xl font-extrabold text-[#0F172A]">
              Bảng Điều hành Chuyến xe &amp; Xác nhận e-POD — Desktop
            </h1>
            <p className="mt-0.5 text-xs text-[#64748B]">
              Tài xế: <strong>{currentUser?.fullName ?? driverUser?.fullName}</strong> • Biển số{' '}
              <span className="font-mono font-bold text-[#0F4C81]">
                {activeDriver.plateNumber}
              </span>{' '}
              • Sức chở {activeDriver.maxWeightKg.toLocaleString('vi-VN')} kg
            </p>
          </div>
          <button
            type="button"
            onClick={() => toggleDriverAvailability(activeDriver.id)}
            className={`inline-flex h-10 items-center gap-2 rounded-full border px-4 text-xs font-bold transition ${
              activeDriver.isAvailable
                ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                : 'border-slate-300 bg-slate-100 text-slate-600'
            }`}
          >
            <Power className="h-4 w-4" />
            Sẵn sàng nhận chuyến:{' '}
            {activeDriver.isAvailable ? 'ĐANG BẬT' : 'TẠM TẮT'}
          </button>
        </header>

        {/* Top KPI Strip */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
          <KpiCard
            title="Chuyến chờ chạy (ASSIGNED)"
            value={String(assignedCount)}
            subtitle="Cần chọn tuyến đường bộ"
            accent="orange"
            icon={<Truck className="h-4 w-4 text-[#F97316]" />}
          />
          <KpiCard
            title="Đang di chuyển (IN_PROGRESS)"
            value={String(inProgressCount)}
            subtitle="Đang đồng bộ vị trí GPS"
            accent="navy"
            icon={<Navigation className="h-4 w-4 text-[#0F4C81]" />}
          />
          <KpiCard
            title="Đã hoàn tất hôm nay"
            value={String(completedCount)}
            subtitle="Đã đính kèm chứng từ e-POD"
            accent="green"
            icon={<CheckCircle2 className="h-4 w-4 text-emerald-600" />}
          />
          <KpiCard
            title="Tiền thu hộ COD đang giữ"
            value={formatVnd(codHolding)}
            subtitle="Bàn giao về Kho cuối ca"
            accent="orange"
          />
        </div>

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
          {/* LEFT 60%: 5-Tab Assigned Legs Table */}
          <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs lg:col-span-7">
            <div className="flex flex-wrap items-center gap-1.5 border-b border-[#E2E8F0] pb-3">
              {(
                [
                  ['ALL', `Tất cả (${driverLegs.length})`],
                  ['ASSIGNED', `Chờ nhận (${assignedCount})`],
                  ['IN_PROGRESS', `Đang chạy (${inProgressCount})`],
                  ['COMPLETED', `Đã giao (${completedCount})`],
                  ['FAILED', 'Thất bại'],
                ] as const
              ).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setTab(k)}
                  className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
                    tab === k
                      ? 'bg-[#0F4C81] text-white'
                      : 'bg-slate-100 text-[#475569] hover:bg-slate-200'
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
                    <th className="py-2 pr-2">Mã vận đơn / Chặng</th>
                    <th className="px-2 py-2">Điểm nhận → Điểm giao</th>
                    <th className="px-2 py-2">Tuyến đường tự chọn</th>
                    <th className="px-2 py-2">Trạng thái</th>
                    <th className="pl-2 py-2 text-right">Bản đồ tuyến</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {visibleLegs.map((leg) => {
                    const selected = selectedLeg?.id === leg.id;
                    const ord = state.orders.find((o) => o.id === leg.orderId);
                    return (
                      <tr
                        key={leg.id}
                        onClick={() => {
                          setSelectedLegId(leg.id);
                          setPodImageUrl(leg.podImageUrl ?? '');
                          setCodCollected(Boolean(leg.codCollected));
                          setNotice(null);
                        }}
                        className={`cursor-pointer transition ${
                          selected ? 'bg-[#EFF6FF]' : 'hover:bg-slate-50'
                        }`}
                      >
                        <td className="py-3 pr-2">
                          <div className="font-mono font-bold text-[#0F4C81]">
                            {leg.waybillCode}
                          </div>
                          <div className="text-[11px] text-[#64748B]">
                            {leg.legType} • {ord?.chargeableWeightKg ?? 1} kg
                          </div>
                        </td>
                        <td className="px-2 py-3">
                          <div className="font-semibold text-[#0F172A]">
                            {leg.fromLabel}
                          </div>
                          <div className="text-[11px] text-[#475569]">
                            → {leg.toLabel}
                          </div>
                        </td>
                        <td className="px-2 py-3">
                          {leg.selectedRouteName ? (
                            <span className="font-semibold text-[#0F4C81]">
                              {leg.selectedRouteName} ({leg.selectedDistanceKm} km)
                            </span>
                          ) : (
                            <span className="text-[#94A3B8]">Chưa chọn tuyến</span>
                          )}
                        </td>
                        <td className="px-2 py-3">
                          <ToneBadge
                            tone={
                              leg.status === 'COMPLETED'
                                ? 'green'
                                : leg.status === 'IN_PROGRESS'
                                  ? 'orange'
                                  : leg.status === 'FAILED'
                                    ? 'red'
                                    : 'navy'
                            }
                          >
                            {leg.status}
                          </ToneBadge>
                        </td>
                        <td className="pl-2 py-3 text-right">
                          <Link
                            to={`/driver/tasks/${leg.id}`}
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-[#0F4C81] px-2.5 py-1 text-[11px] font-bold text-[#0F4C81] hover:bg-[#0F4C81] hover:text-white"
                          >
                            Chọn đường (4A)
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* RIGHT 40%: 2-Tap e-POD Completion Desk */}
          <aside className="rounded-2xl border border-[#CBD5E1] bg-white p-6 shadow-xs lg:col-span-5">
            {selectedLeg && selectedOrder ? (
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-2 border-b border-[#E2E8F0] pb-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-base font-extrabold text-[#0F4C81]">
                        {selectedLeg.waybillCode}
                      </span>
                      <OrderStatusBadge status={selectedOrder.status} short />
                    </div>
                    <div className="mt-1 text-xs text-[#475569]">
                      Người nhận: <strong>{selectedOrder.receiverName}</strong> (
                      {selectedOrder.receiverPhone})
                    </div>
                    <div className="text-[11px] text-[#64748B]">
                      {selectedLeg.toLabel}
                    </div>
                  </div>
                  <Link
                    to={`/driver/tasks/${selectedLeg.id}`}
                    className="rounded-lg bg-[#FFF7ED] px-2.5 py-1.5 text-[11px] font-bold text-[#C2410C] border border-[#FDBA74]"
                  >
                    Bản đồ 4A →
                  </Link>
                </div>

                <B2b2cDriverActionsCard leg={selectedLeg} order={selectedOrder} />

                {/* Upload / Sample e-POD Image */}
                <div className="space-y-2">
                  <div className="text-xs font-bold text-[#0F172A]">
                    1. Ảnh chứng từ Giao nhận Điện tử (e-POD — Bắt buộc)
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={handleCaptureSample}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#0F4C81] bg-[#EFF6FF] px-3 text-xs font-bold text-[#0F4C81] hover:bg-[#DBEAFE]"
                    >
                      <Camera className="h-3.5 w-3.5" />
                      Chụp nhanh e-POD mẫu
                    </button>
                    <label className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 text-xs font-semibold text-[#334155] hover:bg-slate-50">
                      <Upload className="h-3.5 w-3.5" />
                      Tải ảnh từ máy
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleFileUpload}
                        className="sr-only"
                      />
                    </label>
                  </div>

                  {podImageUrl ? (
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-2.5">
                      <img
                        src={podImageUrl}
                        alt="Ảnh chứng từ e-POD"
                        className="h-36 w-full rounded-lg bg-white object-contain"
                      />
                      <div className="mt-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700">
                        <MapPin className="h-3.5 w-3.5" />
                        GPS đã ghim: {gpsCoords.lat.toFixed(5)},{' '}
                        {gpsCoords.lng.toFixed(5)}
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-xl border border-dashed border-slate-300 bg-[#F8FAFC] py-8 text-center text-xs text-[#64748B]">
                      Chưa có ảnh e-POD. Vui lòng chụp hoặc tải ảnh trước khi xác nhận DELIVERED.
                    </div>
                  )}
                </div>

                {/* COD Checkbox if applicable */}
                {needsCodCheck && (
                  <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-[#FDBA74] bg-[#FFF7ED] px-3.5 py-3 text-xs font-bold text-[#9A3412]">
                    <input
                      type="checkbox"
                      checked={codCollected}
                      onChange={(e) => setCodCollected(e.target.checked)}
                      className="h-4 w-4 rounded border-[#F97316] text-[#F97316]"
                    />
                    <span>
                      Đã thu đủ tiền COD: {formatVnd(selectedOrder.codAmount)}
                    </span>
                  </label>
                )}

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#475569]">
                    Ghi chú người nhận (tùy chọn)
                  </label>
                  <input
                    type="text"
                    value={podNote}
                    onChange={(e) => setPodNote(e.target.value)}
                    placeholder="VD: Đã giao tận tay lễ tân tòa nhà..."
                    className="h-9 w-full rounded-lg border border-[#CBD5E1] px-3 text-xs"
                  />
                </div>

                {/* Primary CTAs */}
                <div className="flex flex-col gap-2.5 pt-1">
                  <button
                    type="button"
                    disabled={!canComplete}
                    onClick={handleCompleteDelivery}
                    className="h-11 w-full rounded-xl bg-emerald-600 text-xs font-bold text-white shadow-xs hover:bg-emerald-700 disabled:cursor-not-allowed disabled:bg-slate-300"
                  >
                    Hoàn tất giao hàng (DELIVERED)
                  </button>
                  <button
                    type="button"
                    disabled={selectedLeg.status === 'COMPLETED'}
                    onClick={() => setFailModalOpen(true)}
                    className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-red-300 bg-white text-xs font-bold text-red-600 hover:bg-red-50 disabled:opacity-40"
                  >
                    <AlertOctagon className="h-4 w-4" />
                    Báo giao thất bại
                  </button>
                </div>
              </div>
            ) : (
              <div className="py-16 text-center text-xs text-[#64748B]">
                Chọn một chuyến xe bên trái để thao tác e-POD.
              </div>
            )}
          </aside>
        </div>

        {/* Report Failure Modal */}
        <Modal
          open={failModalOpen}
          onClose={() => setFailModalOpen(false)}
          title="Báo cáo Giao hàng Thất bại"
          subtitle="Hệ thống tự động lưu ảnh hiện trường & chuyển đơn về Hàng đợi Điều phối (tối đa 3 lượt giao)."
        >
          <form noValidate onSubmit={handleSubmitFailure} className="space-y-4">
            <div>
              <label
                htmlFor="fail-reason"
                className="mb-1 block text-xs font-semibold text-[#0F172A]"
              >
                Lý do thất bại
                <RequiredMark />
              </label>
              <select
                id="fail-reason"
                value={failReason}
                onChange={(e) => setFailReason(e.target.value)}
                className="h-10 w-full rounded-lg border border-[#CBD5E1] px-3 text-sm"
              >
                <option value="Khách không nghe máy">Khách không nghe máy</option>
                <option value="Khách hẹn lại ngày khác">Khách hẹn lại ngày khác</option>
                <option value="Khách từ chối nhận hàng">Khách từ chối nhận hàng</option>
                <option value="Sai địa chỉ / Đường cấm tải">Sai địa chỉ / Đường cấm tải</option>
              </select>
            </div>
            <div>
              <label
                htmlFor="fail-note"
                className="mb-1 block text-xs font-semibold text-[#0F172A]"
              >
                Ghi chú chi tiết hiện trường
                <RequiredMark />
              </label>
              <textarea
                id="fail-note"
                rows={3}
                value={failNote}
                onChange={(e) => {
                  setFailNote(e.target.value);
                  if (e.target.value.trim().length <= 255) setFailNoteError(null);
                }}
                placeholder="VD: Đã gọi 3 lần không phản hồi, cửa hàng đóng..."
                className={`w-full rounded-lg border p-3 text-xs focus:outline-hidden ${errorInputClass(Boolean(failNoteError))}`}
              />
              <FieldError message={failNoteError ?? undefined} />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setFailModalOpen(false)}
                className="h-10 rounded-lg border border-[#CBD5E1] px-4 text-xs font-semibold text-[#475569]"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="h-10 rounded-lg bg-red-600 px-5 text-xs font-bold text-white hover:bg-red-700"
              >
                Xác nhận báo thất bại
              </button>
            </div>
          </form>
        </Modal>
      </div>
    </DriverDesktopLayout>
  );
}
