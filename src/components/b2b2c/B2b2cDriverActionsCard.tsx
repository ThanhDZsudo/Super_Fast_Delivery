import { useState } from 'react';
import { CheckCircle2, PackageCheck, Tag, Truck } from 'lucide-react';
import type { Order, ShipmentLeg } from '../../types/domain';
import { B2B2C_STAGE_LABELS } from '../../domain/b2b2c';
import { useOmniLogiXStore } from '../../store/OmniLogiXContext';
import { ToneBadge } from '../ui/StatusBadge';

export function B2b2cDriverActionsCard({
  leg,
  order,
}: {
  leg: ShipmentLeg;
  order: Order;
}) {
  const {
    acceptB2b2cLeg,
    pickupB2b2cFromShop,
    pickupB2b2cFromOriginHub,
    dropoffB2b2cAtDestHub,
    pickupB2b2cLastMileFromDestHub,
  } = useOmniLogiXStore();

  const [actionNotice, setActionNotice] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);

  if (!order.b2b2cStage) return null;

  const showAccept =
    !leg.acceptedAt && leg.status !== 'COMPLETED' && leg.status !== 'FAILED';
  const showShopPickup =
    leg.legType === 'FIRST_MILE' && order.b2b2cStage === 'LEG1_DRIVER_ACCEPTED';
  const showOriginHubPickup =
    leg.legType === 'INTER_PROVINCE' &&
    Boolean(leg.acceptedAt) &&
    order.status !== 'LINEHAUL_IN_TRANSIT' &&
    order.b2b2cStage !== 'LEG2_DELIVERED_TO_DEST_HUB';
  const showDestHubDropoff =
    leg.legType === 'INTER_PROVINCE' &&
    order.status === 'LINEHAUL_IN_TRANSIT' &&
    order.b2b2cStage !== 'LEG2_DELIVERED_TO_DEST_HUB';
  const showDestLastMilePickup =
    leg.legType === 'LAST_MILE' &&
    Boolean(leg.acceptedAt) &&
    order.status !== 'OUT_FOR_DELIVERY' &&
    order.status !== 'DELIVERED';

  return (
    <div className="rounded-xl border border-sky-200 bg-sky-50/60 p-3.5 space-y-2.5 dark:border-sky-900/50 dark:bg-sky-950/20">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-extrabold text-[#0F4C81] dark:text-sky-300">
          Quy trình Chặng B2B2C ({leg.legType})
        </span>
        <div className="flex flex-wrap items-center gap-1.5">
          {order.stampCode && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-800 border border-amber-200">
              <Tag className="h-3 w-3" />
              {order.stampCode}
            </span>
          )}
          <ToneBadge tone="navy">
            {B2B2C_STAGE_LABELS[order.b2b2cStage]}
          </ToneBadge>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {showAccept && (
          <button
            type="button"
            onClick={() => {
              const res = acceptB2b2cLeg(leg.id);
              setActionNotice({
                ok: res.ok,
                text: res.ok
                  ? 'Đã xác nhận nhận đơn chặng B2B2C.'
                  : res.error ?? 'Không thể nhận chặng',
              });
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F4C81] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#0B3A63]"
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            Xác nhận nhận đơn chặng này
          </button>
        )}

        {showShopPickup && (
          <button
            type="button"
            onClick={() => {
              const res = pickupB2b2cFromShop(order.id);
              setActionNotice({
                ok: res.ok,
                text: res.ok
                  ? 'Đã lấy hàng từ Shop — đang vận chuyển về Kho gốc.'
                  : res.error ?? 'Không thể xác nhận lấy hàng tại Shop',
              });
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#F97316] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#EA580C]"
          >
            <PackageCheck className="h-3.5 w-3.5" />
            Đã lấy hàng từ Shop (Đưa về Kho gốc)
          </button>
        )}

        {showOriginHubPickup && (
          <button
            type="button"
            onClick={() => {
              const res = pickupB2b2cFromOriginHub(order.id);
              setActionNotice({
                ok: res.ok,
                text: res.ok
                  ? 'Đã nhận hàng tại Kho gốc — đang vận chuyển tới Kho đích.'
                  : res.error ?? 'Không thể xuất Kho gốc',
              });
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F4C81] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#0B3A63]"
          >
            <Truck className="h-3.5 w-3.5" />
            Nhận hàng tại Kho gốc đi giao Kho đích
          </button>
        )}

        {showDestHubDropoff && (
          <button
            type="button"
            onClick={() => {
              const res = dropoffB2b2cAtDestHub(order.id);
              setActionNotice({
                ok: res.ok,
                text: res.ok
                  ? 'Đã bàn giao hàng tới Kho đích chỉ định.'
                  : res.error ?? 'Không thể bàn giao Kho đích',
              });
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700"
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            Đã giao hàng tới Kho đích chỉ định
          </button>
        )}

        {showDestLastMilePickup && (
          <button
            type="button"
            onClick={() => {
              const res = pickupB2b2cLastMileFromDestHub(order.id);
              setActionNotice({
                ok: res.ok,
                text: res.ok
                  ? 'Đã xuất Kho đích (-1 tồn kho) để giao chặng cuối.'
                  : res.error ?? 'Không thể lấy hàng tại Kho đích',
              });
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#F97316] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#EA580C]"
          >
            <Truck className="h-3.5 w-3.5" />
            Lấy hàng tại Kho đích (-1 tồn kho) đi giao Khách
          </button>
        )}
      </div>

      {actionNotice && (
        <div
          className={`rounded-lg px-3 py-1.5 text-[11px] font-semibold ${
            actionNotice.ok
              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
              : 'bg-red-100 text-red-700 dark:bg-red-950/40 dark:text-red-300'
          }`}
        >
          {actionNotice.text}
        </div>
      )}
    </div>
  );
}
