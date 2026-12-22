import type { ReactNode } from 'react';
import type { OrderStatus } from '../../types/domain';
import { ORDER_STATUS_META } from '../../domain/stateMachine';

type Tone = 'slate' | 'navy' | 'orange' | 'amber' | 'green' | 'red';

const TONE_CLASSES: Record<Tone, string> = {
  slate:
    'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700',
  navy: 'bg-[#EFF6FF] text-[#0F4C81] border-[#BFDBFE] dark:bg-sky-950/70 dark:text-sky-300 dark:border-sky-800',
  orange:
    'bg-[#FFF7ED] text-[#C2410C] border-[#FDBA74] dark:bg-orange-950/60 dark:text-orange-300 dark:border-orange-800',
  amber:
    'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
  green:
    'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
  red: 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/60 dark:text-red-300 dark:border-red-800',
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
