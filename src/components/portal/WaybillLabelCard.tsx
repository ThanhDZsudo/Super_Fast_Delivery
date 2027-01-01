import { AlertTriangle, Printer, Snowflake } from 'lucide-react';
import type { Order, Province } from '../../types/domain';
import {
  generateBarcodeBars,
  generateQrMatrix,
} from '../../utils/barcodeSvg';
import { formatVnd } from '../../utils/format';

export function WaybillLabelCard({
  order,
  originProvince,
  destProvince,
  onPrint,
}: {
  order: Order;
  originProvince?: Province;
  destProvince?: Province;
  onPrint?: () => void;
}) {
  const bars = generateBarcodeBars(order.waybillCode);
  const qr = generateQrMatrix(order.waybillCode, 21);

  return (
    <div className="space-y-3">
      <div
        id="printable-area"
        className="dark-preserve rounded-md border-2 border-[#0F172A] bg-white p-3.5 text-[#0F172A]"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b-2 border-[#0F172A] pb-2">
          <div>
            <div className="text-xs font-extrabold tracking-wide">
              SUPER FAST DELIVERY
            </div>
            <div className="text-[10px] text-[#475569]">
              {originProvince?.code ?? 'HN'} → {destProvince?.code ?? 'DN'} •{' '}
              {order.chargeableWeightKg} kg • {order.serviceSpeed}
            </div>
          </div>
          <div className="rounded bg-[#0F172A] px-2.5 py-1 font-mono text-xs font-extrabold text-white">
            {destProvince?.code ?? 'DN'} - HUB01
          </div>
        </div>

        {/* 1D Barcode */}
        <div className="border-b border-dashed border-[#94A3B8] py-2 text-center">
          <svg
            viewBox="0 0 210 38"
            className="mx-auto h-9 w-48"
            aria-label={`Barcode ${order.waybillCode}`}
          >
            {bars.map((b, i) => (
              <rect
                key={i}
                x={b.x}
                y={2}
                width={b.w}
                height={34}
                fill="#0F172A"
              />
            ))}
          </svg>
          <div className="font-mono text-[11px] font-bold tracking-widest">
            {order.waybillCode}
          </div>
        </div>

        {/* Sender / Receiver + QR */}
        <div className="grid grid-cols-[1fr_auto] gap-3 border-b border-dashed border-[#94A3B8] py-2.5 text-[11px]">
          <div className="space-y-1">
            <div>
              <span className="font-semibold text-[#475569]">Từ:</span>{' '}
              {order.senderName} ({originProvince?.name ?? 'Hà Nội'})
            </div>
            <div className="font-bold">
              Đến: {order.receiverName} • {order.receiverPhone}
            </div>
            <div className="leading-snug text-[#334155]">
              {order.receiverAddress}
            </div>
          </div>

          <div className="flex flex-col items-center">
            <svg
              viewBox={`-4 -4 ${qr.length + 8} ${qr.length + 8}`}
              className="h-16 w-16 rounded-xs border border-[#CBD5E1] bg-white p-1"
              aria-label={`QR ${order.waybillCode}`}
            >
              <rect x={-4} y={-4} width={qr.length + 8} height={qr.length + 8} fill="#FFFFFF" />
              {qr.map((row, r) =>
                row.map(
                  (cell, c) =>
                    cell && (
                      <rect
                        key={`${r}-${c}`}
                        x={c}
                        y={r}
                        width={1}
                        height={1}
                        fill="#0F172A"
                      />
                    ),
                ),
              )}
            </svg>
            <span className="mt-0.5 text-[9px] font-semibold text-[#475569]">
              Quét tra cứu
            </span>
          </div>
        </div>

        {/* COD & Cargo Warnings */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
          <div className="text-xs font-extrabold">
            TIỀN THU HỘ COD:{' '}
            <span className="text-sm">{formatVnd(order.codAmount)}</span>
          </div>
          <div className="flex items-center gap-1.5">
            {order.cargoType === 'FRAGILE' && (
              <span className="inline-flex items-center gap-1 rounded bg-[#0F172A] px-2 py-0.5 text-[10px] font-bold text-white">
                <AlertTriangle className="h-3 w-3" />
                HÀNG DỄ VỠ
              </span>
            )}
            {order.cargoType === 'COLD_CHAIN' && (
              <span className="inline-flex items-center gap-1 rounded bg-[#0F4C81] px-2 py-0.5 text-[10px] font-bold text-white">
                <Snowflake className="h-3 w-3" />
                HÀNG LẠNH
              </span>
            )}
            {order.cargoType === 'BULKY' && (
              <span className="inline-flex items-center rounded border border-[#0F172A] px-2 py-0.5 text-[10px] font-bold">
                KHÔNG XẾP CHỒNG
              </span>
            )}
          </div>
        </div>
      </div>

      {onPrint && (
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onPrint}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[#F97316] text-xs font-bold text-white hover:bg-[#EA580C]"
          >
            <Printer className="h-4 w-4" />
            In nhãn PDF khổ A5/A6
          </button>
          <button
            type="button"
            onClick={onPrint}
            className="inline-flex h-10 items-center justify-center rounded-xl border border-[#0F4C81] text-xs font-bold text-[#0F4C81] hover:bg-[#EFF6FF]"
          >
            Tải tệp PDF
          </button>
        </div>
      )}
    </div>
  );
}
