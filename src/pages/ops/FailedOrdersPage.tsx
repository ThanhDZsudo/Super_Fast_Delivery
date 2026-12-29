import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  MessageSquarePlus,
  RotateCcw,
} from 'lucide-react';
import { OperationsLayout } from '../../layouts/OperationsLayout';
import { useOmniLogiXStore } from '../../store/OmniLogiXContext';
import { FieldError } from '../../components/ui/FieldError';
import { errorInputClass } from '../../validation/schemas';
import { canRescheduleFailedOrder } from '../../domain/stateMachine';
import { SAMPLE_FAILED_PHOTO_SVG } from '../../data/seed';
import { OrderStatusBadge, ToneBadge } from '../../components/ui/StatusBadge';
import { formatVnd, maskPhone } from '../../utils/format';

export function FailedOrdersPage() {
  const {
    state,
    addFailedCallNote,
    rescheduleFailedOrder,
    triggerReturnOrder,
  } = useOmniLogiXStore();

  const failedQueue = useMemo(
    () =>
      state.orders.filter(
        (o) => o.status === 'DELIVERY_FAILED' || o.status === 'RETURNING',
      ),
    [state.orders],
  );

  const [selectedOrderId, setSelectedOrderId] = useState<string>(
    failedQueue[0]?.id ?? '',
  );
  const [noteInput, setNoteInput] = useState('');
  const [noteError, setNoteError] = useState<string | null>(null);
  const [reschedDate, setReschedDate] = useState('2026-12-22');
  const [reschedShift, setReschedShift] = useState('Sáng (08:00 - 11:30)');
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(
    null,
  );

  const selectedOrder =
    state.orders.find((o) => o.id === selectedOrderId) ?? failedQueue[0];

  const callLogs = useMemo(
    () =>
      selectedOrder
        ? state.failedCallLogs.filter((c) => c.orderId === selectedOrder.id)
        : [],
    [selectedOrder, state.failedCallLogs],
  );

  const canResched = selectedOrder
    ? canRescheduleFailedOrder(selectedOrder) &&
      selectedOrder.status === 'DELIVERY_FAILED'
    : false;

  const handleSaveNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrder) return;
    const clean = noteInput.trim();
    if (clean.length < 3) {
      setNoteError('Vui lòng nhập nội dung ghi chú tối thiểu 3 ký tự.');
      document.getElementById('failed-note-input')?.focus();
      return;
    }
    setNoteError(null);
    addFailedCallNote(selectedOrder.id, clean);
    setNoteInput('');
  };

  const handleReschedule = () => {
    if (!selectedOrder) return;
    setNotice(null);
    const res = rescheduleFailedOrder(
      selectedOrder.id,
      reschedDate,
      reschedShift,
    );
    if (!res.ok) {
      setNotice({ ok: false, text: res.error || 'Không thể hẹn giao lại.' });
      return;
    }
    setNotice({
      ok: true,
      text: `Đã hẹn giao lại đơn ${selectedOrder.waybillCode} vào ngày ${reschedDate} (${reschedShift}).`,
    });
  };

  const handleTriggerReturn = () => {
    if (!selectedOrder) return;
    setNotice(null);
    const res = triggerReturnOrder(selectedOrder.id);
    if (res.ok) {
      setNotice({
        ok: true,
        text: `Đã kích hoạt hoàn hàng đường bộ (RETURNING) cho vận đơn ${selectedOrder.waybillCode} về Kho Tỉnh gửi.`,
      });
    }
  };

  return (
    <OperationsLayout>
      <div className="space-y-5 p-6">
        <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E2E8F0] bg-white px-6 py-4 shadow-xs">
          <div>
            <h1 className="text-xl font-extrabold text-[#0F172A]">
              Xử lý Đơn giao thất bại &amp; Kích hoạt Hoàn hàng (≤ 3 lượt giao)
            </h1>
            <p className="mt-0.5 text-xs text-[#64748B]">
              Ghi nhận Call Log với người nhận, hẹn lịch giao lại khi còn lượt (&lt; 3/3), hoặc kích hoạt hoàn trả (RETURNING) về Mốc Tỉnh gửi.
            </p>
          </div>
          <ToneBadge tone="amber">
            {failedQueue.filter((o) => o.status === 'DELIVERY_FAILED').length} đơn đang chờ xử lý
          </ToneBadge>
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
          {/* LEFT Queue */}
          <section className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-xs lg:col-span-5">
            <div className="border-b border-[#E2E8F0] bg-[#F8FAFC] px-5 py-3 text-xs font-bold text-[#0F172A]">
              Hàng đợi Đơn Thất bại / Hoàn ({failedQueue.length})
            </div>
            <div className="divide-y divide-[#F1F5F9]">
              {failedQueue.map((o) => {
                const active = selectedOrder?.id === o.id;
                const exhausted = o.failedAttempts >= 3;
                return (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => {
                      setSelectedOrderId(o.id);
                      setNotice(null);
                    }}
                    className={`flex w-full items-start justify-between gap-3 px-5 py-4 text-left transition ${
                      active ? 'bg-[#FFF7ED]' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-sm font-extrabold text-[#0F4C81]">
                          {o.waybillCode}
                        </span>
                        <ToneBadge tone={exhausted ? 'red' : 'amber'}>
                          {o.failedAttempts}/3 lượt
                        </ToneBadge>
                      </div>
                      <div className="mt-1 text-xs font-semibold text-[#0F172A]">
                        {o.receiverName} • {maskPhone(o.receiverPhone)}
                      </div>
                      <div className="mt-0.5 text-[11px] text-[#64748B]">
                        Lý do: {o.failedReason || 'Không liên hệ được'}
                      </div>
                    </div>
                    <OrderStatusBadge status={o.status} short />
                  </button>
                );
              })}
            </div>
          </section>

          {/* RIGHT Detail Panel */}
          <section className="space-y-4 lg:col-span-7">
            {selectedOrder && (
              <div className="space-y-5 rounded-2xl border border-[#CBD5E1] bg-white p-6 shadow-xs">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E2E8F0] pb-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="font-mono text-lg font-extrabold text-[#0F4C81]">
                        {selectedOrder.waybillCode}
                      </h2>
                      <OrderStatusBadge status={selectedOrder.status} />
                      <ToneBadge
                        tone={selectedOrder.failedAttempts >= 3 ? 'red' : 'amber'}
                      >
                        Số lần thất bại: {selectedOrder.failedAttempts}/3
                      </ToneBadge>
                    </div>
                    <p className="mt-1 text-xs text-[#475569]">
                      Người nhận: <strong>{selectedOrder.receiverName}</strong> (
                      {selectedOrder.receiverPhone}) •{' '}
                      {selectedOrder.receiverAddress}
                    </p>
                    <p className="mt-0.5 text-xs text-[#475569]">
                      COD cần thu: <strong>{formatVnd(selectedOrder.codAmount)}</strong>
                    </p>
                  </div>
                </div>

                {/* Scene Photo + Failed Note */}
                <div className="grid grid-cols-1 gap-4 rounded-xl bg-[#F8FAFC] p-4 sm:grid-cols-12">
                  <div className="sm:col-span-5">
                    <div className="mb-1.5 text-[11px] font-bold text-[#64748B] uppercase">
                      Ảnh hiện trường Tài xế chụp
                    </div>
                    <img
                      src={
                        selectedOrder.failedPhotoUrl ?? SAMPLE_FAILED_PHOTO_SVG
                      }
                      alt="Ảnh hiện trường giao thất bại"
                      className="h-32 w-full rounded-lg border border-[#CBD5E1] bg-white object-contain"
                    />
                  </div>
                  <div className="space-y-2 sm:col-span-7">
                    <div className="text-xs font-bold text-[#0F172A]">
                      Lịch sử Cuộc gọi CSKH &amp; Hiện trường ({callLogs.length})
                    </div>
                    <div className="max-h-28 space-y-1.5 overflow-y-auto pr-1 text-xs">
                      {callLogs.map((log) => (
                        <div
                          key={log.id}
                          className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5"
                        >
                          <div className="font-semibold text-[#0F4C81]">
                            {log.actorName} •{' '}
                            <span className="font-normal text-[#64748B]">
                              {log.createdAt}
                            </span>
                          </div>
                          <div className="text-[#334155]">{log.note}</div>
                        </div>
                      ))}
                    </div>
                    <form noValidate onSubmit={handleSaveNote} className="flex gap-2 pt-1">
                      <input
                        id="failed-note-input"
                        type="text"
                        value={noteInput}
                        onChange={(e) => {
                          setNoteInput(e.target.value);
                          if (e.target.value.trim().length >= 3) setNoteError(null);
                        }}
                        placeholder="Ghi chú nhanh sau khi gọi người nhận..."
                        className={`h-9 flex-1 rounded-lg border bg-white px-3 text-xs focus:outline-hidden ${errorInputClass(Boolean(noteError))}`}
                      />
                      <button
                        type="submit"
                        className="inline-flex h-9 items-center gap-1 rounded-lg bg-[#0B3A63] px-3 text-xs font-bold text-white"
                      >
                        <MessageSquarePlus className="h-3.5 w-3.5" />
                        Lưu log
                      </button>
                    </form>
                    <FieldError message={noteError ?? undefined} />
                  </div>
                </div>

                {/* Rule Alert if >= 3 attempts */}
                {selectedOrder.failedAttempts >= 3 && (
                  <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                    <div>
                      <strong>Đã đạt ngưỡng tối đa 3/3 lần giao thất bại:</strong>{' '}
                      Theo quy tắc hệ thống, không thể hẹn giao tiếp. Vui lòng kích hoạt Hoàn hàng về Mốc Tỉnh gửi (<code>RETURNING</code>).
                    </div>
                  </div>
                )}

                {/* Action Grid: Reschedule vs Return */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-3 rounded-xl border border-[#E2E8F0] p-4">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-[#0F4C81]">
                      <CalendarClock className="h-4 w-4" />
                      Hẹn giao lại (khi &lt; 3 lượt)
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="date"
                        value={reschedDate}
                        onChange={(e) => setReschedDate(e.target.value)}
                        className="h-9 rounded-lg border border-[#CBD5E1] px-2 text-xs"
                      />
                      <select
                        value={reschedShift}
                        onChange={(e) => setReschedShift(e.target.value)}
                        className="h-9 rounded-lg border border-[#CBD5E1] px-2 text-xs"
                      >
                        <option>Sáng (08:00 - 11:30)</option>
                        <option>Chiều (13:30 - 17:30)</option>
                      </select>
                    </div>
                    <button
                      type="button"
                      disabled={!canResched}
                      onClick={handleReschedule}
                      className="h-10 w-full rounded-xl bg-[#0F4C81] text-xs font-bold text-white hover:bg-[#0B3A63] disabled:cursor-not-allowed disabled:bg-slate-300"
                    >
                      Lưu lịch &amp; Mở giao lại
                    </button>
                  </div>

                  <div className="flex flex-col justify-between space-y-3 rounded-xl border border-red-200 bg-red-50/30 p-4">
                    <div>
                      <div className="flex items-center gap-1.5 text-xs font-bold text-red-700">
                        <RotateCcw className="h-4 w-4" />
                        Hoàn trả về Kho Tỉnh gửi
                      </div>
                      <p className="mt-1 text-[11px] text-[#64748B]">
                        Chuyển vận đơn sang trạng thái <strong>RETURNING</strong> và khởi tạo chặng đường bộ hoàn trả về địa chỉ Shop gửi.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={selectedOrder.status === 'RETURNING'}
                      onClick={handleTriggerReturn}
                      className="h-10 w-full rounded-xl bg-red-600 text-xs font-bold text-white hover:bg-red-700 disabled:opacity-40"
                    >
                      Hoàn hàng về Mốc Tỉnh gửi (RETURNING)
                    </button>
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
