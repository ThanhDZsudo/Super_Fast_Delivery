import { memo, type ReactNode } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { BrandLogo } from '../components/ui/BrandLogo';
import { ThemeToggle } from '../components/ui/ThemeToggle';
import { SiteFooter } from '../components/shared/SiteFooter';
import { useOmniLogiXStore } from '../store/OmniLogiXContext';

const PUBLIC_NAV_ITEMS = [
  { to: '/', label: 'Trang chủ', end: true },
  { to: '/tra-cuu/SFD-2612-88412', label: 'Tra cứu vận đơn', end: false },
  { to: '/uoc-tinh-cuoc', label: 'Ước tính cước', end: true },
  { to: '/mang-luoi-buu-cuc', label: 'Mạng lưới bưu cục', end: true },
  { to: '/tin-tuc', label: 'Tin tức', end: false },
] as const;

const ROLE_PORTAL_LINK = {
  CUSTOMER: { to: '/portal/dashboard', label: 'Vào Cổng Khách hàng' },
  OPERATIONS_STAFF: { to: '/ops/hub-scan', label: 'Vào Không gian Kho' },
  DRIVER: { to: '/driver/tasks', label: 'Vào Cổng Tài xế' },
  ADMIN: { to: '/admin/dashboard', label: 'Vào Trang Quản trị' },
};

export const PublicLayout = memo(function PublicLayout({
  children,
  hideFooter = false,
}: {
  children: ReactNode;
  hideFooter?: boolean;
}) {
  const { currentUser, logout } = useOmniLogiXStore();

  return (
    <div className="flex min-h-screen flex-col bg-[#F8FAFC] dark:bg-[#0B1120]">
      <header className="sticky top-0 z-30 h-16 border-b border-[#E2E8F0] bg-white/95 shadow-[0_1px_2px_rgba(15,23,42,0.04)] backdrop-blur-md dark:border-slate-800 dark:bg-[#0F172A]/90 dark:shadow-[0_1px_8px_rgba(0,0,0,0.45)]">
        <div className="mx-auto flex h-full max-w-[1440px] items-center justify-between px-6">
          <Link to="/">
            <BrandLogo />
          </Link>

          <nav className="flex h-full items-center gap-7">
            {PUBLIC_NAV_ITEMS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `relative flex h-full items-center text-sm font-semibold transition-colors duration-150 ${
                    isActive
                      ? 'text-[#0F4C81] dark:text-sky-400 after:absolute after:inset-x-0 after:bottom-0 after:h-[3px] after:rounded-t-full after:bg-[#F97316]'
                      : 'text-[#475569] hover:text-[#0F4C81] dark:text-slate-300 dark:hover:text-sky-400'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="flex items-center gap-2.5">
            <ThemeToggle />
            {currentUser ? (
              <>
                <Link
                  to={ROLE_PORTAL_LINK[currentUser.role].to}
                  className="rounded-lg border border-[#0F4C81] bg-[#EFF6FF] px-3.5 py-2 text-xs font-bold text-[#0F4C81] transition-colors hover:bg-[#DBEAFE] dark:border-sky-500/40 dark:bg-sky-950/60 dark:text-sky-300 dark:hover:bg-sky-900/60"
                >
                  {ROLE_PORTAL_LINK[currentUser.role].label}
                </Link>
                <button
                  type="button"
                  onClick={logout}
                  className="rounded-lg border border-[#E2E8F0] px-3 py-2 text-xs font-semibold text-[#475569] transition-colors hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  Đăng xuất
                </button>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  className="rounded-lg border border-[#E2E8F0] px-4 py-2 text-xs font-semibold text-[#0F172A] transition-colors hover:bg-slate-50 dark:border-slate-700 dark:text-slate-100 dark:hover:bg-slate-800"
                >
                  Đăng nhập
                </Link>
                <Link
                  to="/portal/orders/create"
                  className="rounded-full bg-[#F97316] px-4 py-2 text-xs font-bold text-white shadow-xs transition-colors hover:bg-[#EA580C]"
                >
                  Tạo đơn ngay
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <div className="flex-1">{children}</div>
      {!hideFooter && <SiteFooter />}
    </div>
  );
});
