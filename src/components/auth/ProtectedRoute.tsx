import { useState, type ReactNode } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Eye, EyeOff, KeyRound, ShieldAlert } from 'lucide-react';
import type { AdminPermission, UserRole } from '../../types/domain';
import { useOmniLogiXStore } from '../../store/OmniLogiXContext';
import {
  changePasswordSchema,
  errorInputClass,
  type ChangePasswordFormValues,
} from '../../validation/schemas';
import { FieldError } from '../ui/FieldError';
import { RequiredMark } from '../ui/FormLabel';

function ForcedChangePasswordGate() {
  const { currentUser, changePasswordAsync, logout } = useOmniLogiXStore();
  const [showPwd, setShowPwd] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ChangePasswordFormValues>({
    resolver: zodResolver(changePasswordSchema),
    mode: 'onTouched',
    reValidateMode: 'onChange',
    defaultValues: {
      currentPassword: '',
      newPassword: '',
      confirmNewPassword: '',
    },
  });

  const onSubmit = async (values: ChangePasswordFormValues) => {
    setServerError(null);
    const res = await changePasswordAsync(values.currentPassword, values.newPassword);
    if (!res.ok) {
      if (res.fieldErrors) {
        for (const [k, v] of Object.entries(res.fieldErrors)) {
          if (k === 'currentPassword' || k === 'newPassword') {
            setError(k, { type: 'server', message: v });
          }
        }
      }
      setServerError(res.error ?? 'Không thể đổi mật khẩu.');
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] p-6">
      <div className="w-full max-w-md rounded-2xl border border-[#CBD5E1] bg-white p-7 shadow-sm">
        <div className="flex items-center gap-2.5 text-[#0F4C81]">
          <KeyRound className="h-6 w-6 text-[#F97316]" />
          <h2 className="text-lg font-extrabold text-[#0F172A]">
            Bắt buộc Đổi mật khẩu Lần đầu
          </h2>
        </div>
        <p className="mt-2 text-xs leading-relaxed text-[#475569]">
          Tài khoản <strong>{currentUser?.email}</strong> được Quản trị viên cấp trực tiếp. Vui lòng thiết lập mật khẩu cá nhân mới (8–72 ký tự, gồm chữ hoa, chữ thường, số và ký tự đặc biệt) trước khi tiếp tục.
        </p>

        {serverError && (
          <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-[#DC2626]">
            {serverError}
          </div>
        )}

        <form noValidate onSubmit={handleSubmit(onSubmit)} className="mt-4 space-y-3.5">
          <div>
            <label
              htmlFor="force-current-pwd"
              className="mb-1 block text-xs font-semibold text-[#0F172A]"
            >
              Mật khẩu tạm thời hiện tại
              <RequiredMark />
            </label>
            <div className="relative">
              <input
                id="force-current-pwd"
                type={showPwd ? 'text' : 'password'}
                {...register('currentPassword')}
                className={`h-10 w-full rounded-lg border px-3 pr-9 text-sm focus:outline-hidden ${errorInputClass(Boolean(errors.currentPassword))}`}
              />
              <button
                type="button"
                onClick={() => setShowPwd((v) => !v)}
                aria-label="Hiện/ẩn mật khẩu"
                className="absolute top-2.5 right-2.5 text-[#64748B]"
              >
                {showPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            <FieldError message={errors.currentPassword?.message} />
          </div>

          <div>
            <label
              htmlFor="force-new-pwd"
              className="mb-1 block text-xs font-semibold text-[#0F172A]"
            >
              Mật khẩu mới
              <RequiredMark />
            </label>
            <input
              id="force-new-pwd"
              type={showPwd ? 'text' : 'password'}
              {...register('newPassword')}
              className={`h-10 w-full rounded-lg border px-3 text-sm focus:outline-hidden ${errorInputClass(Boolean(errors.newPassword))}`}
            />
            <FieldError message={errors.newPassword?.message} />
          </div>

          <div>
            <label
              htmlFor="force-confirm-pwd"
              className="mb-1 block text-xs font-semibold text-[#0F172A]"
            >
              Xác nhận mật khẩu mới
              <RequiredMark />
            </label>
            <input
              id="force-confirm-pwd"
              type={showPwd ? 'text' : 'password'}
              {...register('confirmNewPassword')}
              className={`h-10 w-full rounded-lg border px-3 text-sm focus:outline-hidden ${errorInputClass(Boolean(errors.confirmNewPassword))}`}
            />
            <FieldError message={errors.confirmNewPassword?.message} />
          </div>

          <div className="flex items-center justify-between gap-3 pt-2">
            <button
              type="button"
              onClick={logout}
              className="rounded-xl border border-[#CBD5E1] px-4 py-2.5 text-xs font-semibold text-[#475569]"
            >
              Đăng xuất
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex-1 rounded-xl bg-[#F97316] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#EA580C] disabled:opacity-60"
            >
              {isSubmitting ? 'Đang cập nhật...' : 'Cập nhật mật khẩu & Tiếp tục'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function ProtectedRoute({
  allowedRoles,
  allowedPermissions,
  requireSuperAdmin = false,
  children,
}: {
  allowedRoles: UserRole[];
  allowedPermissions?: AdminPermission[];
  requireSuperAdmin?: boolean;
  children: ReactNode;
}) {
  const { currentUser, logout } = useOmniLogiXStore();
  const location = useLocation();

  if (!currentUser) {
    return (
      <Navigate
        to={`/login?redirect=${encodeURIComponent(location.pathname)}`}
        replace
      />
    );
  }

  if (currentUser.accountStatus !== 'ACTIVE') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] p-6">
        <div className="max-w-md rounded-2xl border border-amber-200 bg-white p-8 text-center shadow-sm">
          <ShieldAlert className="mx-auto h-12 w-12 text-amber-600" />
          <h2 className="mt-4 text-xl font-bold text-[#0F172A]">
            Tài khoản chưa kích hoạt ({currentUser.accountStatus})
          </h2>
          <p className="mt-2 text-sm text-[#475569]">
            {currentUser.accountStatus === 'PENDING_APPROVAL'
              ? 'Tài khoản đang chờ Admin tổng hoặc Admin phụ thẩm định và kích hoạt trước khi truy cập.'
              : currentUser.rejectionReason ||
                'Tài khoản đang bị tạm khóa. Vui lòng liên hệ Quản trị viên.'}
          </p>
          <div className="mt-5 flex justify-center gap-2">
            <button
              type="button"
              onClick={logout}
              className="rounded-xl bg-[#0F4C81] px-5 py-2.5 text-sm font-semibold text-white"
            >
              Quay lại Đăng nhập
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!allowedRoles.includes(currentUser.role)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] p-6">
        <div className="max-w-md rounded-2xl border border-red-200 bg-white p-8 text-center shadow-sm">
          <ShieldAlert className="mx-auto h-12 w-12 text-red-600" />
          <h2 className="mt-4 text-xl font-bold text-[#0F172A]">
            Không có quyền truy cập (RBAC 403)
          </h2>
          <p className="mt-2 text-sm text-[#475569]">
            Vai trò hiện tại ({currentUser.role}) không được phép vào khu vực{' '}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">
              {location.pathname}
            </code>
            .
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Link
              to="/login"
              className="rounded-xl bg-[#0F4C81] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0B3A63]"
            >
              Đăng nhập tài khoản phù hợp
            </Link>
            <Link
              to="/"
              className="rounded-xl border border-[#CBD5E1] px-4 py-2 text-sm font-semibold text-[#334155]"
            >
              Về Trang chủ
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (
    requireSuperAdmin &&
    !currentUser.isSuperAdmin
  ) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] p-6">
        <div className="max-w-md rounded-2xl border border-red-200 bg-white p-8 text-center shadow-sm">
          <ShieldAlert className="mx-auto h-12 w-12 text-red-600" />
          <h2 className="mt-4 text-xl font-bold text-[#0F172A]">
            Chỉ Admin tổng (Super Admin) mới được truy cập (403)
          </h2>
          <Link
            to="/admin/dashboard"
            className="mt-5 inline-flex rounded-xl bg-[#0F4C81] px-4 py-2 text-sm font-semibold text-white"
          >
            Quay lại Tổng quan Admin
          </Link>
        </div>
      </div>
    );
  }

  if (
    allowedPermissions &&
    allowedPermissions.length > 0 &&
    currentUser.role === 'ADMIN' &&
    !currentUser.isSuperAdmin &&
    !allowedPermissions.some((p) => currentUser.permissions?.includes(p))
  ) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] p-6">
        <div className="max-w-md rounded-2xl border border-red-200 bg-white p-8 text-center shadow-sm">
          <ShieldAlert className="mx-auto h-12 w-12 text-red-600" />
          <h2 className="mt-4 text-xl font-bold text-[#0F172A]">
            Ngoài phạm vi quyền Admin phụ (403 Forbidden)
          </h2>
          <p className="mt-2 text-sm text-[#475569]">
            Tài khoản Admin phụ của bạn chưa được Admin tổng cấp quyền{' '}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">
              {allowedPermissions.join(' / ')}
            </code>
            .
          </p>
          <Link
            to="/admin/dashboard"
            className="mt-5 inline-flex rounded-xl bg-[#0F4C81] px-4 py-2 text-sm font-semibold text-white"
          >
            Về Bảng điều khiển
          </Link>
        </div>
      </div>
    );
  }

  if (currentUser.mustChangePassword) {
    return <ForcedChangePasswordGate />;
  }

  return <>{children}</>;
}
