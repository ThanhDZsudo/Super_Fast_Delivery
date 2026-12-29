import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Boxes,
  CheckCircle2,
  MapPin,
  PackageCheck,
  ShieldCheck,
  Tag,
  Truck,
} from 'lucide-react';
import { useOmniLogiXStore } from '../../store/OmniLogiXContext';
import {
  B2B2C_STAGE_LABELS,
  buildDefaultStampCode,
  recommendDestHubCandidates,
} from '../../domain/b2b2c';
import { ToneBadge } from '../ui/StatusBadge';
import { FieldError } from '../ui/FieldError';
import { errorInputClass } from '../../validation/schemas';

export function B2b2cHubRelayPanel() {
  const {
    state,
    approveB2b2cOriginOrder,
    inspectAndStockOriginHub,
    dispatchB2b2cOriginToDest,
    inspectAndStockDestHub,
    publishB2b2cLastMile,
  } = useOmniLogiXStore();

  const b2b2cOrders = useMemo(
    () => state.orders.filter((o) => Boolean(o.b2b2cStage)),
    [state.orders],
  );

  const [selectedOrderId, setSelectedOrderId] = useState<string>('');
  const [driver1Id, setDriver1Id] = useState<string>('');
  const [driver2Id, setDriver2Id] = useState<string>('');
  const [driver3Id, setDriver3Id] = useState<string>('');

  const [stampCodeInput, setStampCodeInput] = useState<string>('');
  const [originPassed, setOriginPassed] = useState<boolean>(true);
  const [inspectNote, setInspectNote] = useState<string>('');
  const [stampError, setStampError] = useState<string | null>(null);

  const [chosenDestHubId, setChosenDestHubId] = useState<string>('');

  const [destScannedStamp, setDestScannedStamp] = useState<string>('');
  const [destConditionOk, setDestConditionOk] = useState<boolean>(true);
  const [destNote, setDestNote] = useState<string>('');
  const [destScanError, setDestScanError] = useState<string | null>(null);

  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const activeDrivers = useMemo(
    () =>
      state.driverProfiles
        .map((profile) => {
          const user = state.users.find((u) => u.id === profile.userId);
          return {
            id: profile.id,
            fullName: user?.fullName ?? profile.id,
            status: user?.accountStatus ?? 'ACTIVE',
            vehicleType: profile.vehicleType,
            plateNumber: profile.plateNumber,
          };
        })
        .filter((d) => d.status === 'ACTIVE'),
    [state.driverProfiles, state.users],
  );

  const selectedOrder = useMemo(() => {
    const found = b2b2cOrders.find((o) => o.id === selectedOrderId);
    if (found) return found;
    return (
      b2b2cOrders.find((o) => o.b2b2cStage !== 'DELIVERED_TO_CUSTOMER') ??
      b2b2cOrders[0]
    );
  }, [b2b2cOrders, selectedOrderId]);

  const originHub = useMemo(
    () => state.hubs.find((h) => h.id === selectedOrder?.originHubId),
    [state.hubs, selectedOrder?.originHubId],
  );

  const destHub = useMemo(
    () => state.hubs.find((h) => h.id === selectedOrder?.destHubId),
    [state.hubs, selectedOrder?.destHubId],
  );

  const destCandidates = useMemo(() => {
    if (!selectedOrder) return [];
    return recommendDestHubCandidates(
      selectedOrder.destProvinceId,
      state.hubs,
      state.provinces,
      selectedOrder.receiverLat,
      selectedOrder.receiverLng,
      3,
    );
  }, [selectedOrder, state.hubs, state.provinces]);

  useEffect(() => {
    if (!selectedOrder) return;
    if (originHub) {
      setStampCodeInput(buildDefaultStampCode(originHub.hubCode, selectedOrder.waybillCode));
    }
    setChosenDestHubId(
      selectedOrder.destHubId ?? destCandidates[0]?.hub.id ?? '',
    );
    setDestScannedStamp(selectedOrder.stampCode ?? '');
    setStampError(null);
    setDestScanError(null);
  }, [selectedOrder?.id, originHub?.hubCode]);

  useEffect(() => {
    if (activeDrivers.length === 0) return;
    if (!activeDrivers.some((d) => d.id === driver1Id)) {
      setDriver1Id(activeDrivers[0].id);
    }
    if (!activeDrivers.some((d) => d.id === driver2Id)) {
      setDriver2Id(activeDrivers[0].id);
    }
    if (!activeDrivers.some((d) => d.id === driver3Id)) {
      setDriver3Id(activeDrivers[Math.min(3, activeDrivers.length - 1)].id);
    }
  }, [activeDrivers, driver1Id, driver2Id, driver3Id]);

  const handleOriginInspectSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrder) return;
    const trimmedStamp = stampCodeInput.trim();
    const trimmedNote = inspectNote.trim();
    if (originPassed && trimmedStamp.length < 4) {
      setStampError('Vui lòng nhập mã tem hợp lệ (tối thiểu 4 ký tự)');
      return;
    }
    if (!originPassed && trimmedNote.length < 4) {
      setStampError('Vui lòng ghi rõ lý do không đạt kiểm định');
      return;
    }
    setStampError(null);
    const res = inspectAndStockOriginHub(selectedOrder.id, {
      passed: originPassed,
      stampCode: trimmedStamp || undefined,
      note: trimmedNote || undefined,
    });
    setFeedback({
      ok: res.ok,
      text: res.ok
        ? `Đã kiểm tra, dán tem ${res.data?.stampCode} & nhập Kho gốc (+1 tồn kho).`
        : res.error ?? 'Không thể nhập Kho gốc',
    });
  };

  const handleDestInspectSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrder) return;
    const trimmedScan = destScannedStamp.trim();
    if (destConditionOk && trimmedScan.length < 4) {
      setDestScanError('Vui lòng quét hoặc nhập đúng mã tem đã dán');
      return;
    }
    setDestScanError(null);
    const res = inspectAndStockDestHub(selectedOrder.id, {
      scannedStampCode: trimmedScan,
      conditionOk: destConditionOk,
      note: destNote.trim() || undefined,
    });
    setFeedback({
      ok: res.ok,
      text: res.ok
        ? `Đã đối chiếu tem ${trimmedScan} & nhập Kho đích (+1 tồn kho).`
        : res.error ?? 'Kiểm tra tem Kho đích thất bại',
    });
  };

  return (
    <section className="rounded-2xl border border-[#CBD5E1] bg-white p-5 shadow-xs dark:border-slate-700 dark:bg-[#111827]">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E2E8F0] pb-4 dark:border-slate-800">
        <div>
          <div className="flex items-center gap-2">
            <Boxes className="h-5 w-5 text-[#0F4C81] dark:text-sky-400" />
            <h2 className="text-base font-extrabold text-[#0F172A] dark:text-slate-100">
              Điều phối Trung chuyển B2B2C &amp; Tồn kho Bưu cục
            </h2>
          </div>
          <p className="mt-1 text-xs text-[#64748B] dark:text-slate-400">
            Luồng 3 chặng: Duyệt Kho gốc → Kiểm tra, Dán tem &amp; Nhập kho (+1) → Chọn Kho đích gợi ý &amp; Trừ kho (-1) → Soi tem Kho đích (+1) → Giao Khách
          </p>
        </div>

        {b2b2cOrders.length > 0 && selectedOrder && (
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Chọn vận đơn B2B2C"
              value={selectedOrder.id}
              onChange={(e) => {
                setSelectedOrderId(e.target.value);
                setFeedback(null);
              }}
              className="rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-1.5 text-xs font-bold text-[#0F4C81] dark:border-slate-700 dark:bg-slate-800 dark:text-sky-300"
            >
              {b2b2cOrders.map((ord) => (
                <option key={ord.id} value={ord.id}>
                  {ord.waybillCode} — {ord.receiverName}
                </option>
              ))}
            </select>
            {selectedOrder.stampCode && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 font-mono text-[11px] font-bold text-amber-800 border border-amber-200">
                <Tag className="h-3 w-3" />
                {selectedOrder.stampCode}
              </span>
            )}
          </div>
        )}
      </div>

      {!selectedOrder ? (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-4 text-xs text-[#475569] dark:border-slate-700 dark:bg-slate-800/50 dark:text-slate-300">
          <span>
            Chưa có đơn hàng B2B2C mới trong phiên. Shop tạo đơn ở Cổng Khách hàng sẽ tự động đẩy lên Kho gốc gần nhất tại đây.
          </span>
          <Link
            to="/portal/orders/create"
            className="rounded-lg bg-[#0F4C81] px-3 py-1.5 font-bold text-white hover:bg-[#0B3A63]"
          >
            Đi tới Tạo đơn Shop →
          </Link>
        </div>
      ) : (
        <div className="mt-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#F8FAFC] px-4 py-3 border border-[#E2E8F0] dark:bg-slate-800/60 dark:border-slate-700">
            <div className="space-y-0.5">
              <div className="text-xs font-bold text-[#0F172A] dark:text-slate-100">
                Đơn <span className="font-mono text-[#0F4C81] dark:text-sky-400">{selectedOrder.waybillCode}</span> •{' '}
                {selectedOrder.senderName} → {selectedOrder.receiverName} ({selectedOrder.receiverAddress})
              </div>
              <div className="text-[11px] text-[#64748B] dark:text-slate-400">
                Trạng thái lõi: <strong>{selectedOrder.status}</strong>
              </div>
            </div>
            {selectedOrder.b2b2cStage && (
              <ToneBadge tone={selectedOrder.b2b2cStage === 'DELIVERED_TO_CUSTOMER' ? 'green' : 'navy'}>
                {B2B2C_STAGE_LABELS[selectedOrder.b2b2cStage]}
              </ToneBadge>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div className="rounded-xl border border-[#CBD5E1] bg-sky-50/50 p-3.5 dark:border-slate-700 dark:bg-sky-950/20">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#0F4C81] dark:text-sky-400">
                  Kho gốc tiếp nhận (Origin Hub)
                </span>
                <span className="rounded-full bg-[#0F4C81] px-2.5 py-0.5 text-[11px] font-bold text-white">
                  Tồn kho Kho gốc: {originHub?.stockCount ?? 0} kiện
                </span>
              </div>
              <div className="mt-1.5 text-sm font-bold text-[#0F172A] dark:text-slate-100">
                {originHub ? `${originHub.name} (${originHub.hubCode})` : selectedOrder.originHubId ?? 'Chưa gán'}
              </div>
            </div>

            <div className="rounded-xl border border-[#CBD5E1] bg-emerald-50/50 p-3.5 dark:border-slate-700 dark:bg-emerald-950/20">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                  Kho đích gợi ý gần Khách (Dest Hub)
                </span>
                <span className="rounded-full bg-emerald-700 px-2.5 py-0.5 text-[11px] font-bold text-white">
                  Tồn kho Kho đích: {destHub?.stockCount ?? 0} kiện
                </span>
              </div>
              <div className="mt-1.5 text-sm font-bold text-[#0F172A] dark:text-slate-100">
                {destHub ? `${destHub.name} (${destHub.hubCode})` : 'Chờ Kho gốc chốt Kho đích'}
              </div>
            </div>
          </div>

          {selectedOrder.b2b2cStage === 'SUBMITTED_TO_ORIGIN_HUB' && (
            <div className="rounded-xl border border-[#FDBA74] bg-[#FFF7ED] p-4 space-y-3 dark:border-orange-900/50 dark:bg-orange-950/20">
              <div className="text-xs font-extrabold text-[#C2410C] dark:text-orange-300">
                Bước 2: Kho gốc duyệt đơn &amp; gán Tài xế Chặng 1 tới lấy hàng tại Shop
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <select
                  aria-label="Chọn Tài xế Chặng 1"
                  value={driver1Id}
                  onChange={(e) => setDriver1Id(e.target.value)}
                  className="rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                >
                  {activeDrivers.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.fullName} — {d.vehicleType} ({d.plateNumber})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => {
                    const res = approveB2b2cOriginOrder(selectedOrder.id, driver1Id);
                    setFeedback({
                      ok: res.ok,
                      text: res.ok
                        ? 'Đã duyệt đơn và đẩy Chặng 1 (FIRST_MILE) lên hệ thống cho Tài xế 1.'
                        : res.error ?? 'Không thể duyệt đơn',
                    });
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#F97316] px-4 py-2 text-xs font-bold text-white hover:bg-[#EA580C]"
                >
                  <Truck className="h-4 w-4" />
                  Duyệt &amp; Mở Chặng 1 (Tài xế lấy từ Shop)
                </button>
              </div>
            </div>
          )}

          {(selectedOrder.b2b2cStage === 'ORIGIN_HUB_APPROVED' ||
            selectedOrder.b2b2cStage === 'LEG1_DRIVER_ACCEPTED') && (
            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-xs text-[#475569] dark:border-slate-700 dark:bg-slate-800/50 dark:text-slate-300">
              Đang chờ Tài xế 1 xác nhận đơn &amp; lấy hàng từ Shop về Kho gốc tại Cổng Tài xế (<Link to="/driver/tasks" className="font-bold text-[#0F4C81] underline">/driver/tasks</Link>).
            </div>
          )}

          {selectedOrder.b2b2cStage === 'LEG1_PICKED_UP_FROM_SHOP' && (
            <form
              noValidate
              onSubmit={handleOriginInspectSubmit}
              className="rounded-xl border border-[#0F4C81]/30 bg-sky-50/40 p-4 space-y-3 dark:border-sky-900/50 dark:bg-sky-950/20"
            >
              <div className="text-xs font-extrabold text-[#0F4C81] dark:text-sky-300">
                Bước 4: Kho gốc kiểm tra kiện hàng từ Tài xế 1, dán tem &amp; nhập kho (+1 tồn kho)
              </div>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[#334155] dark:text-slate-300">
                    Mã tem niêm phong Kho gốc
                  </label>
                  <input
                    type="text"
                    value={stampCodeInput}
                    onChange={(e) => setStampCodeInput(e.target.value)}
                    placeholder="VD: TEM-HN-88412"
                    className={`w-full rounded-xl border px-3 py-2 font-mono text-xs font-bold dark:bg-slate-900 dark:text-slate-100 ${
                      stampError
                        ? errorInputClass
                        : 'border-[#CBD5E1] bg-white text-[#0F172A] dark:border-slate-700'
                    }`}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[#334155] dark:text-slate-300">
                    Kết quả kiểm định
                  </label>
                  <select
                    aria-label="Kết quả kiểm định Kho gốc"
                    value={originPassed ? 'PASS' : 'FAIL'}
                    onChange={(e) => setOriginPassed(e.target.value === 'PASS')}
                    className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  >
                    <option value="PASS">Đạt chuẩn — Đủ điều kiện nhập kho</option>
                    <option value="FAIL">Không đạt — Từ chối nhập kho</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[#334155] dark:text-slate-300">
                    Ghi chú kiểm tra
                  </label>
                  <input
                    type="text"
                    value={inspectNote}
                    onChange={(e) => setInspectNote(e.target.value)}
                    placeholder="Kiện nguyên vẹn, đủ số kg..."
                    className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>
              <FieldError message={stampError ?? undefined} />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F4C81] px-4 py-2 text-xs font-bold text-white hover:bg-[#0B3A63]"
              >
                <PackageCheck className="h-4 w-4" />
                Kiểm tra, Dán tem &amp; Nhập Kho gốc (+1)
              </button>
            </form>
          )}

          {selectedOrder.b2b2cStage === 'ORIGIN_HUB_INSPECTED_STAMPED' && (
            <div className="rounded-xl border border-emerald-300 bg-emerald-50/40 p-4 space-y-3 dark:border-emerald-900/50 dark:bg-emerald-950/20">
              <div className="text-xs font-extrabold text-emerald-800 dark:text-emerald-300">
                Bước 5: Chọn Kho đích hợp lý gần Khách hàng, kiểm tra hệ thống, trừ Kho gốc (-1) &amp; phát Chặng 2
              </div>
              <div className="grid grid-cols-1 gap-2 md:grid-cols-3">
                {destCandidates.map((cand) => {
                  const selected = chosenDestHubId === cand.hub.id;
                  return (
                    <button
                      key={cand.hub.id}
                      type="button"
                      onClick={() => setChosenDestHubId(cand.hub.id)}
                      className={`rounded-xl border p-2.5 text-left transition ${
                        selected
                          ? 'border-[#0F4C81] bg-[#EFF6FF] dark:bg-sky-950/40'
                          : 'border-[#E2E8F0] bg-white dark:border-slate-700 dark:bg-slate-900'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 text-xs font-bold text-[#0F172A] dark:text-slate-100">
                        <MapPin className="h-3.5 w-3.5 text-[#F97316]" />
                        {cand.hub.name}
                      </div>
                      <div className="mt-1 text-[11px] text-[#64748B] dark:text-slate-400">
                        {cand.hub.hubCode} • Cách điểm giao ~<strong>{cand.distanceKm} km</strong>
                      </div>
                    </button>
                  );
                })}
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <select
                  aria-label="Chọn Tài xế Chặng 2"
                  value={driver2Id}
                  onChange={(e) => setDriver2Id(e.target.value)}
                  className="rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                >
                  {activeDrivers.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.fullName} — {d.vehicleType} ({d.plateNumber})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => {
                    const res = dispatchB2b2cOriginToDest(selectedOrder.id, {
                      destHubId: chosenDestHubId,
                      driver2Id,
                    });
                    setFeedback({
                      ok: res.ok,
                      text: res.ok
                        ? 'Đã trừ Kho gốc (-1), chốt Kho đích & phát Chặng 2 (INTER_PROVINCE).'
                        : res.error ?? 'Không thể trừ kho & điều xe Chặng 2',
                    });
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#F97316] px-4 py-2 text-xs font-bold text-white hover:bg-[#EA580C]"
                >
                  <Truck className="h-4 w-4" />
                  Chọn Kho đích, Trừ Kho gốc (-1) &amp; Phát Chặng 2
                </button>
              </div>
            </div>
          )}

          {(selectedOrder.b2b2cStage === 'ORIGIN_DISPATCHED_DEDUCTED' ||
            selectedOrder.b2b2cStage === 'LEG2_DRIVER_ACCEPTED') && (
            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-xs text-[#475569] dark:border-slate-700 dark:bg-slate-800/50 dark:text-slate-300">
              Đang chờ Tài xế 2 lấy hàng tại Kho gốc và bàn giao tới Kho đích (<Link to="/driver/tasks" className="font-bold text-[#0F4C81] underline">/driver/tasks</Link>).
            </div>
          )}

          {selectedOrder.b2b2cStage === 'LEG2_DELIVERED_TO_DEST_HUB' && (
            <form
              noValidate
              onSubmit={handleDestInspectSubmit}
              className="rounded-xl border border-emerald-300 bg-emerald-50/40 p-4 space-y-3 dark:border-emerald-900/50 dark:bg-emerald-950/20"
            >
              <div className="text-xs font-extrabold text-emerald-800 dark:text-emerald-300">
                Bước 7: Kho đích tiếp nhận từ Tài xế 2, soi khớp tem ({selectedOrder.stampCode}) &amp; nhập Kho đích (+1)
              </div>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[#334155] dark:text-slate-300">
                    Quét / Nhập mã tem
                  </label>
                  <input
                    type="text"
                    value={destScannedStamp}
                    onChange={(e) => setDestScannedStamp(e.target.value)}
                    placeholder={selectedOrder.stampCode ?? 'TEM-...'}
                    className={`w-full rounded-xl border px-3 py-2 font-mono text-xs font-bold dark:bg-slate-900 dark:text-slate-100 ${
                      destScanError
                        ? errorInputClass
                        : 'border-[#CBD5E1] bg-white text-[#0F172A] dark:border-slate-700'
                    }`}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[#334155] dark:text-slate-300">
                    Tình trạng bao bì &amp; tem
                  </label>
                  <select
                    aria-label="Tình trạng kiểm tra Kho đích"
                    value={destConditionOk ? 'OK' : 'BAD'}
                    onChange={(e) => setDestConditionOk(e.target.value === 'OK')}
                    className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  >
                    <option value="OK">Nguyên vẹn, đúng tem</option>
                    <option value="BAD">Rách tem / Hư hỏng</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[#334155] dark:text-slate-300">
                    Ghi chú Kho đích
                  </label>
                  <input
                    type="text"
                    value={destNote}
                    onChange={(e) => setDestNote(e.target.value)}
                    placeholder="Đối chiếu đủ niêm phong..."
                    className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>
              <FieldError message={destScanError ?? undefined} />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700"
              >
                <ShieldCheck className="h-4 w-4" />
                Kiểm tra tem &amp; Nhập Kho đích (+1)
              </button>
            </form>
          )}

          {selectedOrder.b2b2cStage === 'DEST_HUB_INSPECTED_STOCKED' && (
            <div className="rounded-xl border border-[#0F4C81]/30 bg-sky-50/40 p-4 space-y-3 dark:border-sky-900/50 dark:bg-sky-950/20">
              <div className="text-xs font-extrabold text-[#0F4C81] dark:text-sky-300">
                Bước 8a: Kho đích đẩy đơn giao chặng cuối (LAST_MILE) lên hệ thống cho Tài xế 3
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <select
                  aria-label="Chọn Tài xế Chặng 3"
                  value={driver3Id}
                  onChange={(e) => setDriver3Id(e.target.value)}
                  className="rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                >
                  {activeDrivers.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.fullName} — {d.vehicleType} ({d.plateNumber})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => {
                    const res = publishB2b2cLastMile(selectedOrder.id, driver3Id);
                    setFeedback({
                      ok: res.ok,
                      text: res.ok
                        ? 'Đã đẩy đơn chặng cuối (LAST_MILE) cho Tài xế 3.'
                        : res.error ?? 'Không thể đẩy đơn chặng cuối',
                    });
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F4C81] px-4 py-2 text-xs font-bold text-white hover:bg-[#0B3A63]"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Đẩy Chặng 3 cho Tài xế giao Khách
                </button>
              </div>
            </div>
          )}

          {feedback && (
            <div
              className={`rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
                feedback.ok
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-300'
                  : 'border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300'
              }`}
            >
              {feedback.text}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
