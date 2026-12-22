import type { ReactNode } from 'react';

interface KpiCardProps {
  title: string;
  value: string;
  subtitle?: string;
  icon?: ReactNode;
  accent?: 'navy' | 'orange' | 'green' | 'red';
  trendText?: string;
  progressPct?: number;
}

const ACCENT_TOP: Record<NonNullable<KpiCardProps['accent']>, string> = {
  navy: 'border-t-2 border-t-[#0F4C81]',
  orange: 'border-t-2 border-t-[#F97316]',
  green: 'border-t-2 border-t-emerald-600',
  red: 'border-t-2 border-t-red-600',
};

const VALUE_COLOR: Record<NonNullable<KpiCardProps['accent']>, string> = {
  navy: 'text-[#0F172A] dark:text-slate-50',
  orange: 'text-[#EA580C] dark:text-orange-400',
  green: 'text-emerald-700 dark:text-emerald-400',
  red: 'text-red-700 dark:text-red-400',
};

export function KpiCard({
  title,
  value,
  subtitle,
  icon,
  accent = 'navy',
  trendText,
  progressPct,
}: KpiCardProps) {
  return (
    <div
      className={`rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs transition-shadow hover:shadow-sm dark:border-slate-800 dark:bg-[#111827] ${ACCENT_TOP[accent]}`}
    >
      <div className="flex items-start justify-between gap-3">
        <span className="text-xs font-medium text-[#475569]">{title}</span>
        {icon && (
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#F1F5F9] text-[#0F4C81]">
            {icon}
          </div>
        )}
      </div>
      <div className="mt-2 flex items-baseline gap-2.5">
        <span className={`text-2xl font-bold tabular-nums ${VALUE_COLOR[accent]}`}>
          {value}
        </span>
        {trendText && (
          <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
            {trendText}
          </span>
        )}
      </div>
      {typeof progressPct === 'number' && (
        <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
          <div
            className="h-full rounded-full bg-[#0F4C81] transition-all"
            style={{ width: `${Math.min(100, Math.max(0, progressPct))}%` }}
          />
        </div>
      )}
      {subtitle && (
        <p className="mt-1.5 text-xs text-[#64748B]">{subtitle}</p>
      )}
    </div>
  );
}
