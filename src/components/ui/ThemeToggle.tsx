import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../../store/ThemeContext';

interface ThemeToggleProps {
  variant?: 'surface' | 'sidebar';
  compact?: boolean;
  className?: string;
}

export function ThemeToggle({
  variant = 'surface',
  compact = false,
  className = '',
}: ThemeToggleProps) {
  const { isDark, toggleTheme } = useTheme();
  const label = isDark
    ? 'Chuyển sang chế độ sáng'
    : 'Chuyển sang chế độ tối';

  if (variant === 'sidebar') {
    return (
      <button
        type="button"
        onClick={toggleTheme}
        aria-label={label}
        aria-pressed={isDark}
        title={label}
        className={`flex items-center justify-center gap-1 rounded-lg bg-white/10 px-2 py-1.5 text-[11px] font-medium text-slate-200 transition-colors hover:bg-white/20 ${className}`}
      >
        {isDark ? (
          <Sun className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
        ) : (
          <Moon className="h-3.5 w-3.5 text-sky-200" aria-hidden="true" />
        )}
        {!compact && <span>{isDark ? 'Sáng' : 'Tối'}</span>}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={label}
      aria-pressed={isDark}
      title={label}
      className={`inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-2.5 text-xs font-semibold text-[#334155] transition-colors hover:border-[#0F4C81]/40 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800/90 dark:text-slate-100 dark:hover:border-sky-400/50 dark:hover:bg-slate-700 ${className}`}
    >
      {isDark ? (
        <Sun className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
      ) : (
        <Moon className="h-3.5 w-3.5 text-[#0F4C81]" aria-hidden="true" />
      )}
      {!compact && <span>{isDark ? 'Chế độ sáng' : 'Chế độ tối'}</span>}
    </button>
  );
}
