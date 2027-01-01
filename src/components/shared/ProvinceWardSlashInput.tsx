import { useEffect, useMemo, useRef, useState } from 'react';
import { MapPin, Search, X } from 'lucide-react';
import type { Hub, Province } from '../../types/domain';
import {
  buildProvinceWardSuggestions,
  type ProvinceWardSuggestion,
} from '../../utils/locationSlashSearch';

interface ProvinceWardSlashInputProps {
  provinces: Province[];
  hubs: Hub[];
  value: string;
  onChange: (nextValue: string) => void;
  onSelectSuggestion?: (suggestion: ProvinceWardSuggestion) => void;
  onClear?: () => void;
  placeholder?: string;
  ariaLabel?: string;
  id?: string;
  inputClassName?: string;
}

export function ProvinceWardSlashInput({
  provinces,
  hubs,
  value,
  onChange,
  onSelectSuggestion,
  onClear,
  placeholder = 'Tìm Tỉnh/TP / Phường/Xã hoặc tên bưu cục (VD: Hà Nội / Gia Thụy)',
  ariaLabel = 'Tìm theo Tỉnh/Thành phố / Phường/Xã hoặc tên bưu cục',
  id,
  inputClassName = '',
}: ProvinceWardSlashInputProps) {
  const [open, setOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const suggestions = useMemo(
    () => buildProvinceWardSuggestions(provinces, hubs, value, 10),
    [provinces, hubs, value],
  );

  useEffect(() => {
    setActiveIdx(0);
  }, [value]);

  const commitSuggestion = (item: ProvinceWardSuggestion) => {
    onChange(item.formattedValue);
    onSelectSuggestion?.(item);
    if (item.kind === 'PROVINCE') {
      // Keep dropdown open so user can immediately pick/type a Phường/Xã after "/"
      setOpen(true);
      inputRef.current?.focus();
    } else {
      setOpen(false);
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#71717A] dark:text-slate-400" />
      <input
        ref={inputRef}
        id={id}
        type="text"
        aria-label={ariaLabel}
        value={value}
        onFocus={() => setOpen(true)}
        onBlur={() => {
          setTimeout(() => setOpen(false), 160);
        }}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
        }}
        onKeyDown={(e) => {
          if (!open || suggestions.length === 0) return;
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setActiveIdx((i) => Math.min(suggestions.length - 1, i + 1));
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActiveIdx((i) => Math.max(0, i - 1));
          } else if (e.key === 'Enter' && value.includes('/')) {
            const chosen = suggestions[activeIdx];
            if (chosen) {
              e.preventDefault();
              commitSuggestion(chosen);
            }
          } else if (e.key === 'Escape') {
            setOpen(false);
          }
        }}
        placeholder={placeholder}
        className={`h-10 w-full rounded-lg border border-[#E4E4E7] bg-white pr-8 pl-9 text-xs text-[#18181B] placeholder:text-[#71717A] focus:border-[#0F4C81] focus:outline-hidden dark:border-slate-700 dark:bg-[#0F172A] dark:text-slate-100 dark:placeholder:text-slate-400 ${inputClassName}`}
      />
      {value && (
        <button
          type="button"
          onClick={() => {
            onChange('');
            onClear?.();
            inputRef.current?.focus();
          }}
          aria-label="Xóa từ khóa tìm kiếm"
          className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-0.5 text-[#71717A] hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}

      {open && suggestions.length > 0 && (
        <div
          className="thin-scroll absolute left-0 right-0 z-30 mt-1 max-h-60 overflow-y-auto rounded-xl border border-[#CBD5E1] bg-white py-1 shadow-xl dark:border-slate-700 dark:bg-[#111827]"
          role="listbox"
          aria-label="Gợi ý Tỉnh/Thành phố và Phường/Xã"
        >
          {suggestions.map((item, idx) => {
            const active = idx === activeIdx;
            return (
              <button
                key={item.id}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  commitSuggestion(item);
                }}
                className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs transition ${
                  active
                    ? 'bg-[#EFF6FF] text-[#0F4C81] dark:bg-sky-950/60 dark:text-sky-300'
                    : 'text-[#0F172A] hover:bg-slate-50 dark:text-slate-100 dark:hover:bg-slate-800/80'
                }`}
              >
                <span className="flex min-w-0 items-center gap-1.5">
                  <MapPin
                    className={`h-3.5 w-3.5 shrink-0 ${
                      item.kind === 'PROVINCE'
                        ? 'text-[#0F4C81] dark:text-sky-400'
                        : 'text-[#F97316]'
                    }`}
                  />
                  <span className="truncate font-semibold">{item.displayLabel}</span>
                </span>
                <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-[#475569] dark:bg-slate-800 dark:text-slate-300">
                  {item.hubCount} điểm
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
