import type { ReactNode } from 'react';
import type { OrderStatus } from '../../types/domain';
import { ORDER_STATUS_META } from '../../domain/stateMachine';

type Tone = 'slate' | 'navy' | 'orange' | 'amber' | 'green' | 'red';

const TONE_CLASSES: Record<Tone, string> = {
  slate: 'bg-slate-100 text-slate-700 border-slate-200',
  navy: 'bg-[#EFF6FF] text-[#0F4C81] border-[#BFDBFE]',
  orange: 'bg-[#FFF7ED] text-[#C2410C] border-[#FDBA74]',
  amber: 'bg-amber-50 text-amber-800 border-amber-200',
  green: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  red: 'bg-red-50 text-red-700 border-red-200',
};

export function ToneBadge({
  tone = 'slate',
  children,
  className = '',
}: {
  tone?: Tone;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${TONE_CLASSES[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

export function OrderStatusBadge({
  status,
  short = false,
}: {
  status: OrderStatus;
  short?: boolean;
}) {
  const meta = ORDER_STATUS_META[status];
  return (
    <ToneBadge tone={meta.tone}>
      {short ? meta.shortLabel : meta.label}
    </ToneBadge>
  );
}
