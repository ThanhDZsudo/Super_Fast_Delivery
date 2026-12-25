import { memo } from 'react';
import { LogisticsTruckLottie } from './LogisticsTruckLottie';

export interface PageLoadingScreenProps {
  variant?: 'boot' | 'route' | 'overlay' | 'inline';
  label?: string;
  subtitle?: string;
  className?: string;
}

export const PageLoadingScreen = memo(function PageLoadingScreen({
  variant = 'route',
  label = 'Đang tải trang Super Fast Delivery...',
  className = '',
}: PageLoadingScreenProps) {
  if (variant === 'inline') {
    return (
      <div
        role="status"
        aria-live="polite"
        aria-busy="true"
        aria-label={label}
        className={`inline-flex items-center justify-center ${className}`.trim()}
      >
        <LogisticsTruckLottie size="sm" speed={1.25} ariaLabel={label} />
      </div>
    );
  }

  if (variant === 'overlay') {
    return (
      <div
        role="status"
        aria-live="polite"
        aria-busy="true"
        aria-label={label}
        className={`pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-[#F8FAFC]/65 backdrop-blur-[2px] transition-opacity duration-200 dark:bg-[#0B1120]/70 ${className}`.trim()}
      >
        <LogisticsTruckLottie size="lg" speed={1.2} ariaLabel={label} />
      </div>
    );
  }

  const wrapperCls =
    variant === 'boot'
      ? 'fixed inset-0 z-[70] flex items-center justify-center bg-[#F8FAFC] transition-opacity duration-250 dark:bg-[#0B1120]'
      : 'flex min-h-screen w-full items-center justify-center bg-[#F8FAFC] dark:bg-[#0B1120]';

  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      aria-label={label}
      className={`${wrapperCls} ${className}`.trim()}
    >
      <LogisticsTruckLottie size="xl" speed={1.2} ariaLabel={label} />
    </div>
  );
});
