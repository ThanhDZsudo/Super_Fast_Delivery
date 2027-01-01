import { Route } from 'lucide-react';

interface BrandLogoProps {
  variant?: 'light' | 'dark';
  badgeText?: string;
}

export function BrandLogo({ variant = 'light', badgeText }: BrandLogoProps) {
  const isDarkBg = variant === 'dark';
  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <div
        className={`flex h-9 w-9 items-center justify-center rounded-xl ${
          isDarkBg ? 'bg-white/15 text-white' : 'bg-[#0F4C81] text-white'
        } shadow-xs`}
      >
        <Route className="h-5 w-5" />
      </div>
      <div className="flex items-center gap-2">
          <span
            className={`text-xl font-extrabold tracking-tight ${
              isDarkBg ? 'text-white' : 'text-[#0F4C81] dark:text-slate-100'
            }`}
          >
            Super Fast <span className="text-[#F97316]">Delivery</span>
          </span>
        {badgeText && (
          <span
            className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${
              isDarkBg
                ? 'bg-[#F97316] text-white'
                : 'bg-[#FFF1EB] text-[#C2410C]'
            }`}
          >
            {badgeText}
          </span>
        )}
      </div>
    </div>
  );
}
