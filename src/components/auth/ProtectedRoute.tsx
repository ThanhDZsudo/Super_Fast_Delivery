import type { ReactNode } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import type { UserRole } from '../../types/domain';
import { useOmniLogiXStore } from '../../store/OmniLogiXContext';

export function ProtectedRoute({
  allowedRoles,
  children,
}: {
  allowedRoles: UserRole[];
  children: ReactNode;
}) {
  const { currentUser, loginDemoRole } = useOmniLogiXStore();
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
            Hồ sơ tài xế đang chờ Quản trị viên thẩm định tại trang Duyệt đội xe trước khi nhận chuyến.
          </p>
          <Link
            to="/login"
            className="mt-5 inline-flex rounded-xl bg-[#0F4C81] px-5 py-2.5 text-sm font-semibold text-white"
          >
            Quay lại Đăng nhập
          </Link>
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
            <button
              type="button"
              onClick={() => loginDemoRole(allowedRoles[0])}
              className="rounded-xl bg-[#F97316] px-4 py-2 text-sm font-semibold text-white hover:bg-[#EA580C]"
            >
              Chuyển sang vai trò {allowedRoles[0]}
            </button>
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

  return <>{children}</>;
}
