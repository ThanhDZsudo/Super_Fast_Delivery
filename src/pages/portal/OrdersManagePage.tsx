import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Edit3, Plus, Printer, Search, Trash2 } from 'lucide-react';
import type { OrderStatus } from '../../types/domain';
import { CustomerLayout } from '../../layouts/CustomerLayout';
import { useOmniLogiXStore } from '../../store/OmniLogiXContext';
import { FieldError } from '../../components/ui/FieldError';
import { RequiredMark } from '../../components/ui/FormLabel';
import { VN_PHONE_REGEX, VN_PHONE_MESSAGE, errorInputClass } from '../../validation/schemas';
import { canEditOrCancelOrder } from '../../domain/stateMachine';
import { formatVnd, matchesPhoneLast4, matchesSearchWithPhoneLast4, removeAccents } from '../../utils/format';
import {
  parseLocationSlashQuery,
  resolveSlashProvinceIds,
} from '../../utils/locationSlashSearch';
import { OrderStatusBadge, ToneBadge } from '../../components/ui/StatusBadge';
import { computeOrderArrivalAssessment } from '../../domain/trackingTelemetry';
import { WaybillLabelCard } from '../../components/portal/WaybillLabelCard';
import { Modal } from '../../components/ui/Modal';

export function OrdersManagePage() {
  const { id: routeOrderId } = useParams();
  const { state, currentUser, updateOrderReceiver, cancelOrder } = useOmniLogiXStore();

  const scopedOrders = useMemo(() => {
    if (!currentUser) return [];
    if (currentUser.role !== 'CUSTOMER') return state.orders;
    return state.orders.filter((o) => o.customerId === currentUser.id);
  }, [state.orders, currentUser]);

  const [query, setQuery] = useState('');
  const [phoneLast4Filter, setPhoneLast4Filter] = useState('');
  const [statusFilter, setStatusFilter] = useState<OrderStatus | 'ALL'>('ALL');
  const [selectedOrderId, setSelectedOrderId] = useState<string>(
    routeOrderId || '',
  );
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [printModalOpen, setPrintModalOpen] = useState(false);
  const [paperSize, setPaperSize] = useState<'A5' | 'A6'>('A6');
  const [editName, setEditName] = useState('');
  const [editFieldErrors, setEditFieldErrors] = useState<Record<string, string>>({});
  const [editSubmitted, setEditSubmitted] = useState(false);

  useEffect(() => {
    if (routeOrderId) {
      setSelectedOrderId(routeOrderId);
    }
  }, [routeOrderId]);
  const [editPhone, setEditPhone] = useState('');
  const [editAddr, setEditAddr] = useState('');
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  const filteredOrders = useMemo(() => {
    const last4 = phoneLast4Filter.trim();
    const slash = parseLocationSlashQuery(query);
    return scopedOrders.filter((o) => {
      if (statusFilter !== 'ALL' && o.status !== statusFilter) return false;
      if (last4.length > 0) {
        if (/^\d{4}$/.test(last4)) {
          if (!matchesPhoneLast4(last4, o.receiverPhone, o.senderPhone)) return false;
        } else if (
          !o.receiverPhone.endsWith(last4) &&
          !o.senderPhone.endsWith(last4)
        ) {
          return false;
        }
      }
      if (slash.hasSlash) {
        const provIds = slash.rawProvinceQuery
          ? new Set(resolveSlashProvinceIds(state.provinces, slash.rawProvinceQuery))
          : null;
        if (
          provIds &&
          !provIds.has(o.originProvinceId) &&
          !provIds.has(o.destProvinceId)
        ) {
          return false;
        }
        if (slash.rawWardQuery) {
          const wNorm = removeAccents(slash.rawWardQuery);
          const addrHay = removeAccents(
            `${o.senderAddress} ${o.receiverAddress}`,
          );
          if (!addrHay.includes(wNorm)) return false;
        }
        return true;
      }
      return matchesSearchWithPhoneLast4(
        query,
        [o.receiverPhone, o.senderPhone],
        [o.waybillCode, o.receiverName, o.senderName, o.senderAddress, o.receiverAddress],
      );
    });
  }, [scopedOrders, state.provinces, query, phoneLast4Filter, statusFilter]);

  const activeOrder =
    scopedOrders.find((o) => o.id === selectedOrderId) ??
    filteredOrders[0] ??
    null;

  const originProv = state.provinces.find((p) => p.id === activeOrder?.originProvinceId);
  const destProv = state.provinces.find((p) => p.id === activeOrder?.destProvinceId);
  const activeLegs = state.shipmentLegs.filter((l) => l.orderId === activeOrder?.id);
  const podLeg = activeLegs.find((l) => l.podImageUrl);
  const editable = activeOrder ? canEditOrCancelOrder(activeOrder.status) : false;

  const openEditModal = () => {
    if (!activeOrder) return;
    setEditName(activeOrder.receiverName);
    setEditPhone(activeOrder.receiverPhone);
    setEditAddr(activeOrder.receiverAddress);
    setEditFieldErrors({});
    setEditSubmitted(false);
    setEditModalOpen(true);
  };

  const validateEditFields = (name: string, phone: string, addr: string) => {
    const errs: Record<string, string> = {};
    if (name.trim().length < 2 || name.trim().length > 120) {
      errs.receiverName = 'Tên người nhận phải từ 2 đến 120 ký tự';
    }
    if (!VN_PHONE_REGEX.test(phone.trim())) {
      errs.receiverPhone = VN_PHONE_MESSAGE;
    }
    if (addr.trim().length < 5 || addr.trim().length > 255) {
      errs.receiverAddress = 'Địa chỉ nhận hàng tối thiểu 5 ký tự';
    }
    return errs;
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrder) return;
    setEditSubmitted(true);
    const errs = validateEditFields(editName, editPhone, editAddr);
    setEditFieldErrors(errs);
    if (Object.keys(errs).length > 0) {
      const firstKey = Object.keys(errs)[0];
      document.getElementById(`edit-${firstKey}`)?.focus();
      return;
    }
    const res = updateOrderReceiver(activeOrder.id, {
      receiverName: editName.trim(),
      receiverPhone: editPhone.trim(),
      receiverAddress: editAddr.trim(),
    });
    setFeedback({
      ok: res.ok,
      msg: res.ok ? 'Đã cập nhật thông tin người nhận.' : res.error || 'Lỗi',
    });
    if (res.ok) setEditModalOpen(false);
  };

  const handleCancelOrder = () => {
    if (!activeOrder) return;
    const res = cancelOrder(activeOrder.id);
    setFeedback({
      ok: res.ok,
      msg: res.ok
        ? `Đã hủy vận đơn #${activeOrder.waybillCode}.`
        : res.error || 'Không thể hủy đơn.',
    });
  };

  return (
    <CustomerLayout>
      <div className="space-y-4 p-6">
        <header className="space-y-3 rounded-2xl border border-[#E2E8F0] bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h1 className="text-xl font-extrabold text-[#0F172A]">
              Quản lý vận đơn Đường bộ
            </h1>
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative w-64">
                <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-[#64748B]" />
                <input
                  id="portal-orders-query"
                  name="query"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Tìm mã vận đơn, SĐT hoặc Tỉnh/TP / Phường/Xã..."
                  className="h-9 w-full rounded-xl border border-[#CBD5E1] pr-3 pl-9 text-xs"
                />
              </div>
              <input
                id="portal-orders-phone-last4"
                name="phoneLast4"
                type="text"
                inputMode="numeric"
                maxLength={4}
                value={phoneLast4Filter}
                onChange={(e) =>
                  setPhoneLast4Filter(e.target.value.replace(/\D/g, '').slice(0, 4))
                }
                placeholder="4 số cuối SĐT"
                aria-label="Lọc theo 4 số cuối số điện thoại"
                className="h-9 w-32 rounded-xl border border-[#CBD5E1] px-3 text-center text-xs font-bold tracking-widest placeholder:tracking-normal placeholder:font-normal"
              />
              <Link
                to="/portal/orders/create"
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#F97316] px-4 text-xs font-bold text-white hover:bg-[#EA580C]"
              >
                <Plus className="h-4 w-4" />
                Tạo vận đơn lẻ
              </Link>
            </div>
          </div>

          <div className="thin-scroll flex items-center gap-1.5 overflow-x-auto pb-1">
            {(
              [
                ['ALL', 'Tất cả'],
                ['CREATED', 'Mới tạo'],
                ['PICKUP_REQUESTED', 'Chờ lấy hàng'],
                ['PICKED_UP', 'Đã lấy'],
                ['IN_ORIGIN_HUB', 'Tại Kho đi'],
                ['LINEHAUL_IN_TRANSIT', 'Xe tải liên tỉnh'],
                ['IN_DEST_HUB', 'Tại Kho đích'],
                ['OUT_FOR_DELIVERY', 'Đang giao'],
                ['DELIVERED', 'Giao thành công'],
                ['DELIVERY_FAILED', 'Giao thất bại'],
                ['RETURNING', 'Đang hoàn'],
                ['CANCELLED', 'Đã hủy'],
              ] as const
            ).map(([code, label]) => (
              <button
                key={code}
                type="button"
                onClick={() => setStatusFilter(code as OrderStatus | 'ALL')}
                className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${
                  statusFilter === code
                    ? 'bg-[#0F4C81] text-white'
                    : 'bg-slate-100 text-[#475569] hover:bg-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </header>

        {feedback && (
          <div
            className={`rounded-xl border px-4 py-2.5 text-xs font-semibold ${
              feedback.ok
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                : 'border-red-200 bg-red-50 text-red-700'
            }`}
          >
            {feedback.msg}
          </div>
        )}

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* LEFT 58% Table */}
          <div className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-xs lg:col-span-7">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F8FAFC] text-[#475569]">
                <tr className="border-b border-[#E2E8F0]">
                  <th className="py-3 pl-4 pr-2">Mã vận đơn</th>
                  <th className="px-2 py-3">Mốc Tỉnh đi → đến</th>
                  <th className="px-2 py-3">KL &amp; COD</th>
                  <th className="px-2 py-3">Trạng thái</th>
                  <th className="py-3 pr-4 pl-2 text-right">Cước</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {filteredOrders.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-12 text-center text-xs text-[#64748B]">
                      {scopedOrders.length === 0
                        ? 'Bạn chưa có vận đơn nào. Bấm "Tạo vận đơn lẻ" để tạo đơn đầu tiên.'
                        : 'Không tìm thấy vận đơn khớp bộ lọc hiện tại.'}
                    </td>
                  </tr>
                ) : (
                  filteredOrders.map((ord) => {
                  const oName = state.provinces.find((p) => p.id === ord.originProvinceId)?.name ?? '';
                  const dName = state.provinces.find((p) => p.id === ord.destProvinceId)?.name ?? '';
                  const arrival = computeOrderArrivalAssessment(ord);
                  const active = ord.id === activeOrder?.id;
                  return (
                    <tr
                      key={ord.id}
                      onClick={() => setSelectedOrderId(ord.id)}
                      className={`cursor-pointer transition ${
                        active ? 'bg-[#EFF6FF]' : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="py-3 pl-4 pr-2 font-mono font-bold text-[#0F4C81]">
                        <div>{ord.waybillCode}</div>
                        <span className="font-sans text-[10px] font-semibold text-[#64748B]">
                          {arrival.routeTierLabel} • {arrival.slaDurationLabel}
                        </span>
                      </td>
                      <td className="px-2 py-3 font-medium text-[#0F172A]">
                        <div>{oName} → {dName}</div>
                        <div className="text-[11px] font-normal text-[#64748B]">
                          {arrival.arrived ? 'Hàng đã đến nơi' : `Dự kiến: ${arrival.estimatedDeliveryFormatted}`}
                        </div>
                      </td>
                      <td className="px-2 py-3">
                        <div className="font-semibold">{ord.chargeableWeightKg} kg</div>
                        <div className="text-[11px] text-[#64748B]">
                          COD: {formatVnd(ord.codAmount)}
                        </div>
                      </td>
                      <td className="px-2 py-3">
                        <OrderStatusBadge status={ord.status} short />
                      </td>
                      <td className="py-3 pr-4 pl-2 text-right font-bold tabular-nums">
                        {formatVnd(ord.totalShippingFee)}
                      </td>
                    </tr>
                  );
                })
                )}
              </tbody>
            </table>
          </div>

          {/* RIGHT 42% Sticky Detail + A5/A6 Thermal Label */}
          {activeOrder ? (
            <div className="space-y-4 rounded-2xl border border-[#CBD5E1] bg-white p-5 shadow-sm lg:col-span-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-extrabold text-[#0F4C81]">
                    Chi tiết đơn #{activeOrder.waybillCode}
                  </h2>
                  <p className="text-[11px] text-[#64748B]">
                    Cho phép Sửa/Hủy khi ở CREATED / PICKUP_REQUESTED (FR-09)
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={!editable}
                    onClick={openEditModal}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#0F4C81] px-2.5 text-xs font-semibold text-[#0F4C81] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    Sửa địa chỉ
                  </button>
                  <button
                    type="button"
                    disabled={!editable}
                    onClick={handleCancelOrder}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-red-600 px-2.5 text-xs font-semibold text-red-600 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Hủy đơn
                  </button>
                </div>
              </div>

              <div className="rounded-xl bg-[#F8FAFC] p-3 text-xs text-[#334155]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-semibold text-[#0F172A]">
                    Hành trình chặng đường bộ ({activeLegs.length} chặng)
                  </div>
                  <ToneBadge tone={computeOrderArrivalAssessment(activeOrder).routeTier === 'SHORT' ? 'navy' : 'orange'}>
                    {computeOrderArrivalAssessment(activeOrder).routeTierLabel} •{' '}
                    {computeOrderArrivalAssessment(activeOrder).slaDurationLabel}
                  </ToneBadge>
                </div>
                <div className="mt-1">
                  {originProv?.name} → {destProv?.name} •{' '}
                  <strong>{computeOrderArrivalAssessment(activeOrder).headline}</strong>
                </div>
                <div className="mt-1 text-[11px] text-[#64748B]">
                  Ngày tạo: {computeOrderArrivalAssessment(activeOrder).createdAtFormatted} • Dự kiến đến:{' '}
                  {computeOrderArrivalAssessment(activeOrder).estimatedDeliveryFormatted}
                </div>
              </div>

              <div className="rounded-xl border border-[#E2E8F0] bg-[#F0FDF4] p-3 text-xs">
                {podLeg?.podImageUrl ? (
                  <div className="flex items-center gap-3">
                    <img
                      src={podLeg.podImageUrl}
                      alt="e-POD"
                      className="h-12 w-16 rounded border object-cover"
                    />
                    <div>
                      <div className="font-bold text-emerald-700">
                        Chứng từ e-POD đã lưu ✓
                      </div>
                      <div className="text-[11px] text-[#475569]">
                        GPS: {podLeg.podLat?.toFixed(4)}, {podLeg.podLng?.toFixed(4)}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="text-[#475569]">
                    Chứng từ e-POD: Chưa giao (hiển thị ảnh + GPS ngay khi tài xế hoàn tất giao hàng).
                  </div>
                )}
              </div>

              {/* A5/A6 Thermal Label Card */}
              <WaybillLabelCard
                order={activeOrder}
                originProvince={originProv}
                destProvince={destProv}
                onPrint={() => setPrintModalOpen(true)}
              />
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#CBD5E1] bg-white p-8 text-center lg:col-span-5">
              <p className="text-xs font-medium text-[#64748B]">
                Chưa có vận đơn nào được chọn để xem chi tiết &amp; in nhãn A5/A6.
              </p>
              <Link
                to="/portal/orders/create"
                className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#F97316] px-4 text-xs font-bold text-white hover:bg-[#EA580C]"
              >
                <Plus className="h-4 w-4" />
                Tạo vận đơn mới ngay
              </Link>
            </div>
          )}
        </div>
      </div>

      <Modal
        open={editModalOpen}
        onClose={() => setEditModalOpen(false)}
        title="Chỉnh sửa thông tin người nhận (FR-09)"
      >
        <form noValidate onSubmit={handleSaveEdit} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium">
              Tên người nhận
              <RequiredMark />
            </label>
            <input
              id="edit-receiverName"
              value={editName}
              onBlur={() => {
                const errs = validateEditFields(editName, editPhone, editAddr);
                setEditFieldErrors((p) => ({ ...p, receiverName: errs.receiverName ?? '' }));
              }}
              onChange={(e) => {
                const v = e.target.value;
                setEditName(v);
                if (editSubmitted) {
                  const errs = validateEditFields(v, editPhone, editAddr);
                  setEditFieldErrors(errs);
                }
              }}
              className={`h-10 w-full rounded-lg border px-3 text-sm focus:outline-hidden ${errorInputClass(Boolean(editFieldErrors.receiverName))}`}
            />
            <FieldError message={editFieldErrors.receiverName || undefined} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">
              Số điện thoại
              <RequiredMark />
            </label>
            <input
              id="edit-receiverPhone"
              value={editPhone}
              onBlur={() => {
                const errs = validateEditFields(editName, editPhone, editAddr);
                setEditFieldErrors((p) => ({ ...p, receiverPhone: errs.receiverPhone ?? '' }));
              }}
              onChange={(e) => {
                const v = e.target.value;
                setEditPhone(v);
                if (editSubmitted) {
                  const errs = validateEditFields(editName, v, editAddr);
                  setEditFieldErrors(errs);
                }
              }}
              className={`h-10 w-full rounded-lg border px-3 text-sm focus:outline-hidden ${errorInputClass(Boolean(editFieldErrors.receiverPhone))}`}
            />
            <FieldError message={editFieldErrors.receiverPhone || undefined} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">
              Địa chỉ nhận hàng
              <RequiredMark />
            </label>
            <input
              id="edit-receiverAddress"
              value={editAddr}
              onBlur={() => {
                const errs = validateEditFields(editName, editPhone, editAddr);
                setEditFieldErrors((p) => ({ ...p, receiverAddress: errs.receiverAddress ?? '' }));
              }}
              onChange={(e) => {
                const v = e.target.value;
                setEditAddr(v);
                if (editSubmitted) {
                  const errs = validateEditFields(editName, editPhone, v);
                  setEditFieldErrors(errs);
                }
              }}
              className={`h-10 w-full rounded-lg border px-3 text-sm focus:outline-hidden ${errorInputClass(Boolean(editFieldErrors.receiverAddress))}`}
            />
            <FieldError message={editFieldErrors.receiverAddress || undefined} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditModalOpen(false)}
              className="rounded-lg border px-4 py-2 text-xs font-semibold"
            >
              Hủy
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[#0F4C81] px-4 py-2 text-xs font-bold text-white"
            >
              Lưu thay đổi
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={printModalOpen}
        onClose={() => setPrintModalOpen(false)}
        title="Xem trước & In Phiếu gửi hàng chuẩn A5 / A6"
        subtitle="Định dạng nhãn nhiệt vận tải đường bộ kèm Barcode 1D & QR tra cứu nhanh."
      >
        {activeOrder && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex rounded-xl bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setPaperSize('A6')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold ${
                    paperSize === 'A6'
                      ? 'bg-[#0F4C81] text-white'
                      : 'text-[#475569]'
                  }`}
                >
                  Khổ A6 nhiệt (100×150mm)
                </button>
                <button
                  type="button"
                  onClick={() => setPaperSize('A5')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold ${
                    paperSize === 'A5'
                      ? 'bg-[#0F4C81] text-white'
                      : 'text-[#475569]'
                  }`}
                >
                  Khổ A5 tiêu chuẩn (148×210mm)
                </button>
              </div>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#F97316] px-4 text-xs font-bold text-white hover:bg-[#EA580C]"
              >
                <Printer className="h-3.5 w-3.5" />
                In nhãn ngay (Ctrl+P)
              </button>
            </div>

            <div
              className={`mx-auto transition-all ${
                paperSize === 'A6' ? 'max-w-[340px]' : 'max-w-[520px]'
              }`}
            >
              <WaybillLabelCard
                order={activeOrder}
                originProvince={originProv}
                destProvince={destProv}
              />
            </div>
          </div>
        )}
      </Modal>
    </CustomerLayout>
  );
}
