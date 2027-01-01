import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { CheckCircle2, Eye, EyeOff, KeyRound, Lock, Mail, RefreshCw } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { FieldError } from '../ui/FieldError';
import { RequiredMark } from '../ui/FormLabel';
import {
  ApiRequestError,
  applyBackendFieldErrors,
  backendApi,
} from '../../services/apiClient';
import {
  errorInputClass,
  forgotPasswordSchema,
  resetPasswordOtpSchema,
  type ForgotPasswordFormValues,
  type ResetPasswordOtpFormValues,
} from '../../validation/schemas';

interface ForgotPasswordModalProps {
  open: boolean;
  initialEmail?: string;
  onClose: () => void;
  onResetSuccess: (email: string, message: string) => void;
}

export function ForgotPasswordModal({
  open,
  initialEmail = '',
  onClose,
  onResetSuccess,
}: ForgotPasswordModalProps) {
  const [step, setStep] = useState<'email' | 'otp'>('email');
  const [targetEmail, setTargetEmail] = useState('');
  const [expiresInMinutes, setExpiresInMinutes] = useState(10);
  const [serverError, setServerError] = useState<string | null>(null);
  const [resendInfo, setResendInfo] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [resending, setResending] = useState(false);
  const [showNewPwd, setShowNewPwd] = useState(false);
  const [showConfirmPwd, setShowConfirmPwd] = useState(false);

  const emailForm = useForm<ForgotPasswordFormValues>({
    resolver: zodResolver(forgotPasswordSchema),
    mode: 'onTouched',
    reValidateMode: 'onChange',
    shouldFocusError: true,
    defaultValues: { email: initialEmail },
  });

  const resetForm = useForm<ResetPasswordOtpFormValues>({
    resolver: zodResolver(resetPasswordOtpSchema),
    mode: 'onTouched',
    reValidateMode: 'onChange',
    shouldFocusError: true,
    defaultValues: {
      otp: '',
      newPassword: '',
      confirmPassword: '',
    },
  });

  useEffect(() => {
    if (!open) return;
    setStep('email');
    setServerError(null);
    setResendInfo(null);
    setResendCooldown(0);
    setShowNewPwd(false);
    setShowConfirmPwd(false);
    const cleaned = initialEmail.includes('@') ? initialEmail.trim() : '';
    emailForm.reset({ email: cleaned });
    resetForm.reset({ otp: '', newPassword: '', confirmPassword: '' });
  }, [open, initialEmail, emailForm, resetForm]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  const handleRequestOtp = async (values: ForgotPasswordFormValues) => {
    setServerError(null);
    setResendInfo(null);
    try {
      const res = await backendApi.forgotPassword(values.email.trim());
      setTargetEmail(res.email || values.email.trim().toLowerCase());
      setExpiresInMinutes(res.expiresInMinutes || 10);
      setStep('otp');
      setResendCooldown(30);
      setResendInfo(res.message);
      resetForm.reset({ otp: '', newPassword: '', confirmPassword: '' });
    } catch (err) {
      if (err instanceof ApiRequestError) {
        applyBackendFieldErrors(err, emailForm.setError, ['email']);
        setServerError(err.message);
      } else {
        setServerError('Không thể kết nối máy chủ để gửi mã OTP. Vui lòng thử lại.');
      }
    }
  };

  const handleResendOtp = async () => {
    if (!targetEmail || resendCooldown > 0 || resending) return;
    setResending(true);
    setServerError(null);
    setResendInfo(null);
    try {
      const res = await backendApi.forgotPassword(targetEmail);
      setExpiresInMinutes(res.expiresInMinutes || 10);
      setResendCooldown(30);
      setResendInfo('Đã gửi lại mã OTP mới tới ' + (res.email || targetEmail));
    } catch (err) {
      setServerError(
        err instanceof Error
          ? err.message
          : 'Không thể gửi lại mã OTP lúc này.',
      );
    } finally {
      setResending(false);
    }
  };

  const handleConfirmReset = async (values: ResetPasswordOtpFormValues) => {
    setServerError(null);
    try {
      const res = await backendApi.resetPasswordWithOtp({
        email: targetEmail,
        otp: values.otp.trim(),
        newPassword: values.newPassword,
      });
      onResetSuccess(res.email || targetEmail, res.message);
      onClose();
    } catch (err) {
      if (err instanceof ApiRequestError) {
        applyBackendFieldErrors(err, resetForm.setError, ['otp', 'newPassword']);
        setServerError(err.message);
      } else {
        setServerError('Không thể đặt lại mật khẩu lúc này. Vui lòng thử lại.');
      }
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Quên mật khẩu — Xác thực OTP Gmail"
      subtitle={
        step === 'email'
          ? 'Nhập email tài khoản đã đăng ký để nhận mã OTP 6 chữ số'
          : `Nhập mã OTP đã gửi tới ${targetEmail}`
      }
      maxWidthClass="max-w-md"
    >
      <div className="space-y-4">
        <div className="flex items-center gap-2 text-xs font-semibold">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 ${
              step === 'email'
                ? 'bg-[#0F4C81] text-white'
                : 'bg-emerald-50 text-emerald-700'
            }`}
          >
            <span>1</span>
            <span>Nhập Email</span>
          </span>
          <span className="h-px flex-1 bg-slate-200" />
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 ${
              step === 'otp'
                ? 'bg-[#0F4C81] text-white'
                : 'bg-slate-100 text-slate-500'
            }`}
          >
            <span>2</span>
            <span>Nhập OTP &amp; Mật khẩu mới</span>
          </span>
        </div>

        {serverError && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-[#DC2626]"
          >
            {serverError}
          </div>
        )}

        {step === 'email' ? (
          <form
            noValidate
            onSubmit={emailForm.handleSubmit(handleRequestOtp)}
            className="space-y-4"
          >
            <div>
              <label
                htmlFor="forgot-email"
                className="mb-1.5 block text-xs font-semibold text-[#0F172A]"
              >
                Email tài khoản
                <RequiredMark />
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute top-3.5 left-3.5 h-4 w-4 text-[#64748B]" />
                <input
                  id="forgot-email"
                  type="email"
                  autoComplete="email"
                  placeholder="Nhập email tài khoản"
                  {...emailForm.register('email')}
                  className={`h-11 w-full rounded-lg border bg-white pr-3 pl-10 text-sm text-[#0F172A] focus:outline-hidden ${errorInputClass(Boolean(emailForm.formState.errors.email))}`}
                />
              </div>
              <FieldError message={emailForm.formState.errors.email?.message} />
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[11px] leading-relaxed text-[#475569]">
              Hệ thống sẽ gửi mã OTP 6 chữ số từ hộp thư CSKH (<strong>cskhsfdk6@gmail.com</strong>). Mã có hiệu lực trong 10 phút.
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="h-10 rounded-lg border border-slate-200 px-4 text-xs font-semibold text-[#475569] hover:bg-slate-50"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={emailForm.formState.isSubmitting}
                className="h-10 rounded-lg bg-[#0F4C81] px-4 text-xs font-bold text-white shadow-xs transition hover:bg-[#0B3A63] disabled:opacity-60"
              >
                {emailForm.formState.isSubmitting ? 'Đang gửi mã OTP...' : 'Gửi mã OTP'}
              </button>
            </div>
          </form>
        ) : (
          <form
            noValidate
            onSubmit={resetForm.handleSubmit(handleConfirmReset)}
            className="space-y-4"
          >
            <div className="flex items-start justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-xs text-[#0F4C81]">
              <div className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <div>
                  <p className="font-semibold">
                    {resendInfo || `Đã gửi mã OTP tới ${targetEmail}`}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-600">
                    Vui lòng kiểm tra Hộp thư đến (hoặc Spam). Mã hết hạn sau {expiresInMinutes} phút.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setStep('email');
                  setServerError(null);
                }}
                className="shrink-0 font-bold underline hover:text-[#0B3A63]"
              >
                Đổi email
              </button>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label
                  htmlFor="forgot-otp"
                  className="text-xs font-semibold text-[#0F172A]"
                >
                  Mã xác thực OTP (6 chữ số)
                  <RequiredMark />
                </label>
                <button
                  type="button"
                  onClick={handleResendOtp}
                  disabled={resendCooldown > 0 || resending}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0F4C81] hover:underline disabled:text-slate-400 disabled:no-underline"
                >
                  <RefreshCw className={`h-3 w-3 ${resending ? 'animate-spin' : ''}`} />
                  {resendCooldown > 0
                    ? `Gửi lại (${resendCooldown}s)`
                    : 'Gửi lại mã OTP'}
                </button>
              </div>
              <div className="relative">
                <KeyRound className="pointer-events-none absolute top-3.5 left-3.5 h-4 w-4 text-[#64748B]" />
                <input
                  id="forgot-otp"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  autoComplete="one-time-code"
                  {...resetForm.register('otp')}
                  className={`h-11 w-full rounded-lg border bg-white pr-3 pl-10 font-mono text-sm font-bold tracking-[0.25em] placeholder:font-sans placeholder:font-normal placeholder:tracking-normal text-[#0F172A] focus:outline-hidden ${errorInputClass(Boolean(resetForm.formState.errors.otp))}`}
                />
              </div>
              <FieldError message={resetForm.formState.errors.otp?.message} />
            </div>

            <div>
              <label
                htmlFor="forgot-new-password"
                className="mb-1.5 block text-xs font-semibold text-[#0F172A]"
              >
                Mật khẩu mới
                <RequiredMark />
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute top-3.5 left-3.5 h-4 w-4 text-[#64748B]" />
                <input
                  id="forgot-new-password"
                  type={showNewPwd ? 'text' : 'password'}
                  autoComplete="new-password"
                  {...resetForm.register('newPassword')}
                  className={`h-11 w-full rounded-lg border bg-white pr-10 pl-10 text-sm text-[#0F172A] focus:outline-hidden ${errorInputClass(Boolean(resetForm.formState.errors.newPassword))}`}
                />
                <button
                  type="button"
                  onClick={() => setShowNewPwd((v) => !v)}
                  aria-label="Hiện/ẩn mật khẩu mới"
                  className="absolute top-3 right-3 text-[#64748B] hover:text-[#0F172A]"
                >
                  {showNewPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <FieldError message={resetForm.formState.errors.newPassword?.message} />
            </div>

            <div>
              <label
                htmlFor="forgot-confirm-password"
                className="mb-1.5 block text-xs font-semibold text-[#0F172A]"
              >
                Xác nhận mật khẩu mới
                <RequiredMark />
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute top-3.5 left-3.5 h-4 w-4 text-[#64748B]" />
                <input
                  id="forgot-confirm-password"
                  type={showConfirmPwd ? 'text' : 'password'}
                  autoComplete="new-password"
                  {...resetForm.register('confirmPassword')}
                  className={`h-11 w-full rounded-lg border bg-white pr-10 pl-10 text-sm text-[#0F172A] focus:outline-hidden ${errorInputClass(Boolean(resetForm.formState.errors.confirmPassword))}`}
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPwd((v) => !v)}
                  aria-label="Hiện/ẩn xác nhận mật khẩu mới"
                  className="absolute top-3 right-3 text-[#64748B] hover:text-[#0F172A]"
                >
                  {showConfirmPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <FieldError message={resetForm.formState.errors.confirmPassword?.message} />
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="h-10 rounded-lg border border-slate-200 px-4 text-xs font-semibold text-[#475569] hover:bg-slate-50"
              >
                Đóng
              </button>
              <button
                type="submit"
                disabled={resetForm.formState.isSubmitting}
                className="h-10 rounded-lg bg-[#F97316] px-4 text-xs font-bold text-white shadow-xs transition hover:bg-[#EA580C] disabled:opacity-60"
              >
                {resetForm.formState.isSubmitting
                  ? 'Đang cập nhật...'
                  : 'Xác nhận đặt lại mật khẩu'}
              </button>
            </div>
          </form>
        )}
      </div>
    </Modal>
  );
}
