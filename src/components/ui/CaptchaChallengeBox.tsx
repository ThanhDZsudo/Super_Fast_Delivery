import { RefreshCw, ShieldCheck } from 'lucide-react';
import { FieldError } from './FieldError';
import { RequiredMark } from './FormLabel';
import { errorInputClass } from '../../validation/schemas';

interface CaptchaChallengeBoxProps {
  inputId?: string;
  imageSvg: string;
  captchaCode: string;
  onCaptchaCodeChange: (value: string) => void;
  onRefresh: () => void;
  loading?: boolean;
  error?: string | null;
  compact?: boolean;
}

export function CaptchaChallengeBox({
  inputId = 'tracking-captcha-input',
  imageSvg,
  captchaCode,
  onCaptchaCodeChange,
  onRefresh,
  loading = false,
  error = null,
  compact = false,
}: CaptchaChallengeBoxProps) {
  const safeSvgSrc =
    imageSvg && imageSvg.trim().startsWith('<svg')
      ? `data:image/svg+xml;utf8,${encodeURIComponent(imageSvg)}`
      : '';

  return (
    <div className={compact ? 'space-y-1.5' : 'space-y-2'}>
      <div className="flex items-center justify-between gap-2">
        <label
          htmlFor={inputId}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200"
        >
          <ShieldCheck className="h-3.5 w-3.5 text-[#0F4C81] dark:text-[#38BDF8]" />
          Mã xác thực CAPTCHA
          <RequiredMark />
        </label>
        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium text-[#0F4C81] transition-colors hover:bg-slate-100 disabled:opacity-50 dark:text-[#38BDF8] dark:hover:bg-slate-800"
          title="Đổi mã CAPTCHA khác"
        >
          <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
          Đổi mã
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex h-[50px] w-[170px] shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-900">
          {safeSvgSrc ? (
            <img
              src={safeSvgSrc}
              alt="Mã xác thực CAPTCHA"
              className="h-full w-full select-none object-contain"
              draggable={false}
            />
          ) : (
            <span className="text-xs text-slate-400">
              {loading ? 'Đang tải mã...' : 'Nhấn Đổi mã'}
            </span>
          )}
        </div>

        <input
          id={inputId}
          name="captchaCode"
          type="text"
          inputMode="text"
          autoComplete="off"
          maxLength={8}
          value={captchaCode}
          onChange={(e) => onCaptchaCodeChange(e.target.value.toUpperCase())}
          placeholder="Nhập 5 ký tự"
          aria-invalid={Boolean(error)}
          className={`h-[50px] min-w-[140px] flex-1 rounded-lg border px-3 text-sm font-bold tracking-[0.2em] uppercase outline-none transition-colors ${
            error
              ? errorInputClass
              : 'border-slate-300 bg-white text-slate-900 focus:border-[#0F4C81] focus:ring-2 focus:ring-[#0F4C81]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100'
          }`}
        />
      </div>

      <FieldError message={error ?? undefined} />
    </div>
  );
}
