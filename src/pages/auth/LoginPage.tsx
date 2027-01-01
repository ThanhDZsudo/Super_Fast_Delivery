import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, CheckCircle2, Eye, EyeOff, Info, Lock, Mail } from 'lucide-react';
import type { UserRole } from '../../types/domain';
import { useOmniLogiXStore } from '../../store/OmniLogiXContext';
import { useCookieConsent } from '../../store/CookieConsentContext';
import { BrandLogo } from '../../components/ui/BrandLogo';
import { FieldError } from '../../components/ui/FieldError';
import { RequiredMark } from '../../components/ui/FormLabel';
import { ThemeToggle } from '../../components/ui/ThemeToggle';
import { ForgotPasswordModal } from '../../components/auth/ForgotPasswordModal';
import {
  errorInputClass,
  loginSchema,
  type LoginFormValues,
} from '../../validation/schemas';

const ROLE_HOME: Record<UserRole, string> = {
  CUSTOMER: '/portal/dashboard',
  OPERATIONS_STAFF: '/ops/hub-scan',
  DRIVER: '/driver/tasks',
  ADMIN: '/admin/dashboard',
};

function isRedirectAllowedForRole(redirect: string | null, role: UserRole): redirect is string {
  if (!redirect || !redirect.startsWith('/') || redirect.startsWith('//')) return false;
  if (redirect.startsWith('/portal')) return role === 'CUSTOMER';
  if (redirect.startsWith('/ops')) return role === 'OPERATIONS_STAFF' || role === 'ADMIN';
  if (redirect.startsWith('/driver')) return role === 'DRIVER';
  if (redirect.startsWith('/admin')) return role === 'ADMIN';
  return true;
}

export function LoginPage() {
  const { loginRemoteOrLocal } = useOmniLogiXStore();
  const { sessionPersistenceAllowed, openPreferencesModal } = useCookieConsent();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [showPwd, setShowPwd] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [forgotOpen, setForgotOpen] = useState(false);

  const {
    register,
    handleSubmit,
    setError,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    mode: 'onTouched',
    reValidateMode: 'onChange',
    shouldFocusError: true,
    defaultValues: {
      identifier: '',
      password: '',
      rememberMe: sessionPersistenceAllowed,
    },
  });

  const currentIdentifier = watch('identifier');

  const onSubmit = async (values: LoginFormValues) => {
    setServerError(null);
    setSuccessMessage(null);
    const res = await loginRemoteOrLocal(
      values.identifier,
      values.password,
      Boolean(values.rememberMe),
    );
    if (!res.ok || !res.data) {
      if (res.fieldErrors) {
        for (const [k, msg] of Object.entries(res.fieldErrors)) {
          if (k === 'identifier' || k === 'password') {
            setError(k, { type: 'server', message: msg });
          }
        }
      }
      setServerError(res.error ?? 'Đăng nhập thất bại.');
      return;
    }
    const redirect = searchParams.get('redirect');
    navigate(
      isRedirectAllowedForRole(redirect, res.data.role)
        ? redirect
        : ROLE_HOME[res.data.role],
    );
  };

  return (
    <div className="grid min-h-screen grid-cols-1 lg:grid-cols-12">
      {/* Left 52% Deep Navy Showcase matching Stitch P0-A */}
      <div className="flex flex-col justify-between bg-gradient-to-br from-[#0F4C81] to-[#0B3A63] p-10 text-white lg:col-span-6 lg:p-14">
        <div className="flex items-center justify-between gap-4">
          <BrandLogo variant="dark" />
          <span className="rounded-full border border-white/20 bg-white/10 px-3.5 py-1 text-xs font-semibold text-white">
            ● Nền tảng Vận tải Đường bộ Toàn quốc
          </span>
        </div>

        <div className="my-10 space-y-6">
          <div>
            <h1 className="text-3xl leading-tight font-extrabold tracking-tight lg:text-4xl">
              Kết nối 34 Tỉnh/Thành phố — Tối ưu từng chuyến xe đường bộ
            </h1>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-[#CBD5E1]">
              Quản trị vận đơn xuyên suốt từ kho tỉnh, tài xế tự chủ chọn tuyến Google Maps đến đối soát COD tự động.
            </p>
          </div>

          <div className="rounded-2xl border border-white/15 bg-white/5 p-5 backdrop-blur-xs">
            <div className="flex items-center justify-between text-[11px] font-bold tracking-wider text-slate-300 uppercase">
              <span>TRỤC VẬN TẢI BẮC – TRUNG – NAM (QL1A &amp; CAO TỐC)</span>
              <span className="text-[#F97316]">● Hoạt động 24/7</span>
            </div>
            <svg viewBox="0 0 560 124" className="mt-3 h-28 w-full">
              <path
                d="M 56 46 Q 138 28 220 46 Q 295 28 370 46 Q 438 28 505 46"
                fill="none"
                stroke="#F97316"
                strokeWidth="3.5"
                strokeLinecap="round"
              />
              {[
                { x: 56, y: 46, city: 'Hà Nội', hub: 'HUB-HN-01', dist: '764 km', dx: 138 },
                { x: 220, y: 46, city: 'Đà Nẵng', hub: 'HUB-DN-01', dist: '958 km', dx: 295 },
                { x: 370, y: 46, city: 'TP. Hồ Chí Minh', hub: 'HUB-HCM-01', dist: '169 km', dx: 438 },
                { x: 505, y: 46, city: 'Cần Thơ', hub: 'HUB-CT-01', dist: '', dx: 0 },
              ].map((node) => (
                <g key={node.hub}>
                  {node.dist && (
                    <g>
                      <rect
                        x={node.dx - 24}
                        y={12}
                        width={48}
                        height={18}
                        rx={9}
                        fill="#0B3A63"
                        stroke="#FFFFFF33"
                      />
                      <text
                        x={node.dx}
                        y={24}
                        textAnchor="middle"
                        fill="#CBD5E1"
                        fontSize="9.5"
                        fontWeight="600"
                      >
                        {node.dist}
                      </text>
                    </g>
                  )}
                  <circle
                    cx={node.x}
                    cy={node.y}
                    r={6.5}
                    fill="#F97316"
                    stroke="#FFFFFF"
                    strokeWidth="2.2"
                  />
                  <text
                    x={node.x}
                    y={node.y + 24}
                    textAnchor="middle"
                    fill="#FFFFFF"
                    fontSize="11"
                    fontWeight="700"
                  >
                    {node.city}
                  </text>
                  <text
                    x={node.x}
                    y={node.y + 38}
                    textAnchor="middle"
                    fill="#94A3B8"
                    fontSize="9"
                  >
                    {node.hub}
                  </text>
                </g>
              ))}
            </svg>
          </div>

          <div className="grid grid-cols-3 gap-3">
            {[
              { big: '34 Tỉnh/TP', sub: '25 Tỉnh • 9 TP trực thuộc TW' },
              { big: '5 loại xe', sub: 'Xe máy đến Container' },
              { big: '99,5% SLA', sub: 'Minh bạch e-POD & COD' },
            ].map((item) => (
              <div
                key={item.big}
                className="rounded-xl border border-white/15 bg-white/10 p-3.5"
              >
                <div className="text-base font-extrabold text-white">{item.big}</div>
                <div className="mt-0.5 text-xs text-[#CBD5E1]">{item.sub}</div>
              </div>
            ))}
          </div>
        </div>

        <p className="text-xs text-[#94A3B8]">
          © 2026 Super Fast Delivery Platform • Chuẩn bảo mật JWT &amp; RBAC
        </p>
      </div>

      {/* Right 48% Form Surface (Light / Midnight Dark, Zero Quick Demo Buttons) */}
      <div className="flex flex-col justify-center bg-white p-8 transition-colors lg:col-span-6 lg:px-20 dark:bg-[#0B1120]">
        <div className="mx-auto w-full max-w-[440px] space-y-5">
          <div className="flex items-center justify-between gap-3">
            <ThemeToggle />
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#475569] hover:text-[#0F4C81] dark:text-slate-300 dark:hover:text-sky-400"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Quay lại Trang chủ
            </Link>
          </div>

          <div>
            <h2 className="text-2xl font-extrabold text-[#0F172A]">
              Đăng nhập hệ thống
            </h2>
            <p className="mt-1 text-sm text-[#475569]">
              Nhập Email hoặc Số điện thoại và Mật khẩu để truy cập Super Fast Delivery.
            </p>
          </div>

          {successMessage && (
            <div
              role="status"
              className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              <span>{successMessage}</span>
            </div>
          )}

          {serverError && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-[#DC2626]"
            >
              {serverError}
            </div>
          )}

          <form noValidate onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div>
              <label
                htmlFor="login-identifier"
                className="mb-1.5 block text-xs font-semibold text-[#0F172A]"
              >
                Email hoặc Số điện thoại
                <RequiredMark />
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute top-3.5 left-3.5 h-4 w-4 text-[#64748B]" />
                <input
                  id="login-identifier"
                  type="text"
                  autoComplete="username"
                  placeholder="Nhập email hoặc số điện thoại 10 số"
                  {...register('identifier')}
                  className={`h-11 w-full rounded-lg border bg-white pr-3 pl-10 text-sm text-[#0F172A] focus:outline-hidden ${errorInputClass(Boolean(errors.identifier))}`}
                />
              </div>
              <FieldError message={errors.identifier?.message} />
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="mb-1.5 block text-xs font-semibold text-[#0F172A]"
              >
                Mật khẩu
                <RequiredMark />
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute top-3.5 left-3.5 h-4 w-4 text-[#64748B]" />
                <input
                  id="login-password"
                  type={showPwd ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="Nhập mật khẩu tài khoản"
                  {...register('password')}
                  className={`h-11 w-full rounded-lg border bg-white pr-10 pl-10 text-sm text-[#0F172A] focus:outline-hidden ${errorInputClass(Boolean(errors.password))}`}
                />
                <button
                  type="button"
                  onClick={() => setShowPwd((v) => !v)}
                  aria-label="Hiện/ẩn mật khẩu"
                  className="absolute top-3 right-3 text-[#64748B] hover:text-[#0F172A]"
                >
                  {showPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <FieldError message={errors.password?.message} />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <label className="inline-flex items-center gap-2 text-[#475569] dark:text-slate-300">
                  <input
                    type="checkbox"
                    {...register('rememberMe')}
                    disabled={!sessionPersistenceAllowed}
                    className="rounded border-[#CBD5E1] text-[#0F4C81] disabled:cursor-not-allowed disabled:opacity-50"
                  />
                  Ghi nhớ đăng nhập
                </label>
                <button
                  type="button"
                  onClick={() => setForgotOpen(true)}
                  className="font-semibold text-[#0F4C81] hover:underline dark:text-sky-400"
                >
                  Quên mật khẩu?
                </button>
              </div>
              {!sessionPersistenceAllowed && (
                <p className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-200">
                  Chế độ Cookie thiết yếu đang bật: đăng nhập chỉ giữ trong tab hiện tại (tắt trang sẽ phải đăng nhập lại).{' '}
                  <button
                    type="button"
                    onClick={openPreferencesModal}
                    className="font-bold underline hover:text-[#F97316]"
                  >
                    Cấp quyền lưu phiên
                  </button>
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="h-12 w-full rounded-xl bg-[#F97316] text-sm font-bold text-white shadow-xs transition hover:bg-[#EA580C] disabled:opacity-60"
            >
              {isSubmitting ? 'Đang xác thực...' : 'Đăng nhập'}
            </button>
          </form>

          <ForgotPasswordModal
            open={forgotOpen}
            initialEmail={currentIdentifier}
            onClose={() => setForgotOpen(false)}
            onResetSuccess={(email, msg) => {
              setValue('identifier', email, { shouldValidate: false });
              setValue('password', '', { shouldValidate: false });
              setServerError(null);
              setSuccessMessage(msg);
            }}
          />

          {/* Polite Activation Policy Note */}
          <div className="flex items-start gap-2.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-xs leading-relaxed text-[#475569]">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#0F4C81]" />
            <div>
              Tài khoản <strong>Khách hàng (CUSTOMER)</strong> đăng ký và kích hoạt sử dụng ngay. Tài khoản{' '}
              <strong>Tài xế (DRIVER)</strong> và <strong>Nhân viên Kho (OPERATIONS_STAFF)</strong> cần được Admin tổng hoặc Admin phụ thẩm định / cấp quyền trước khi sử dụng.
            </div>
          </div>

          <p className="text-center text-xs text-[#475569]">
            Chưa có tài khoản Super Fast Delivery?{' '}
            <Link to="/register" className="font-bold text-[#C2410C] hover:underline">
              Đăng ký ngay
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
