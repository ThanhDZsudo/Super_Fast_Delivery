import { formatVndDots, parseVndDigits } from '../../utils/format';

interface MoneyInputProps {
  id?: string;
  value: number;
  onValueChange: (nextValue: number) => void;
  onBlur?: () => void;
  className?: string;
  'aria-label'?: string;
  showCurrency?: boolean;
}

export function MoneyInput({
  id,
  value,
  onValueChange,
  onBlur,
  className = '',
  'aria-label': ariaLabel,
  showCurrency = true,
}: MoneyInputProps) {
  return (
    <div className="relative">
      <input
        id={id}
        type="text"
        inputMode="numeric"
        aria-label={ariaLabel}
        value={formatVndDots(value)}
        onFocus={(e) => {
          if (value === 0) {
            e.currentTarget.select();
          }
        }}
        onBlur={onBlur}
        onChange={(e) => onValueChange(parseVndDigits(e.target.value))}
        className={`${className} ${showCurrency ? 'pr-7' : ''}`.trim()}
      />
      {showCurrency && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-xs font-bold text-[#64748B] dark:text-slate-400"
        >
          ₫
        </span>
      )}
    </div>
  );
}
