import type { ReactNode } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { Globe, LogOut, RotateCcw } from 'lucide-react';
import { BrandLogo } from '../components/ui/BrandLogo';
import { ThemeToggle } from '../components/ui/ThemeToggle';
import { useOmniLogiXStore } from '../store/OmniLogiXContext';

export interface SidebarNavItem {
  to: string;
  label: string;
  icon: ReactNode;
  badgeCount?: number;
  end?: boolean;
}

interface SidebarShellProps {
  widthClass: string;
  bgClass: string;
  badgeText?: string;
  topWidget?: ReactNode;
  navItems: SidebarNavItem[];
  bottomSubtitle: string;
  children: ReactNode;
}

export function SidebarShell({
  widthClass,
  bgClass,
  badgeText,
  topWidget,
  navItems,
  bottomSubtitle,
  children,
}: SidebarShellProps) {
  const { currentUser, logout, resetDemoData } = useOmniLogiXStore();
  const navigate = useNavigate();

  const nameWords = (currentUser?.fullName ?? 'Super Fast Delivery')
    .replace(/\([^)]*\)/g, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const initials =
    nameWords.length >= 2
      ? `${nameWords[0][0]}${nameWords[nameWords.length - 1][0]}`.toUpperCase()
      : (nameWords[0]?.slice(0, 2) ?? 'SF').toUpperCase();

  return (
    <div className="flex min-h-screen bg-[#F8FAFC] dark:bg-[#0B1120]">
      <aside
        className={`sticky top-0 flex h-screen shrink-0 flex-col justify-between ${widthClass} ${bgClass} px-3.5 py-4 text-white select-none`}
      >
        <div className="space-y-4">
          <div className="px-1">
            <Link to="/">
              <BrandLogo variant="dark" badgeText={badgeText} />
            </Link>
          </div>

          {topWidget && <div className="px-0.5">{topWidget}</div>}

          <nav className="space-y-1">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `relative flex items-center justify-between rounded-xl px-3 py-2.5 text-xs font-semibold transition-colors duration-150 ${
                    isActive
                      ? 'bg-white text-[#0F4C81] shadow-xs dark:bg-white/15 dark:text-white before:absolute before:top-2 before:bottom-2 before:left-0 before:w-1 before:rounded-r-full before:bg-[#F97316]'
                      : 'text-slate-200 hover:bg-white/10 hover:text-white'
                  }`
                }
              >
                <span className="flex items-center gap-2.5 truncate">
                  {item.icon}
                  <span className="truncate">{item.label}</span>
                </span>
                {typeof item.badgeCount === 'number' && item.badgeCount > 0 && (
                  <span className="rounded-full bg-[#DC2626] px-1.5 py-0.5 text-[10px] font-bold text-white">
                    {item.badgeCount}
                  </span>
                )}
              </NavLink>
            ))}
          </nav>
        </div>

        <div className="space-y-2 border-t border-white/15 pt-3">
          <div className="flex items-center gap-1.5">
            <Link
              to="/"
              className="flex flex-1 items-center justify-center gap-1 rounded-lg bg-white/10 py-1.5 text-[11px] font-medium text-slate-200 transition-colors hover:bg-white/20"
            >
              <Globe className="h-3.5 w-3.5" aria-hidden="true" />
              Cổng công khai
            </Link>
            <ThemeToggle variant="sidebar" compact />
            <button
              type="button"
              onClick={resetDemoData}
              title="Khôi phục dữ liệu mẫu"
              className="flex items-center justify-center gap-1 rounded-lg bg-white/10 px-2 py-1.5 text-[11px] font-medium text-slate-200 transition-colors hover:bg-white/20"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reset
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 rounded-xl bg-white/10 px-2.5 py-2">
            <div className="flex min-w-0 items-center gap-2">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#F97316] text-xs font-bold text-white">
                {initials}
              </div>
              <div className="min-w-0">
                <div className="truncate text-xs font-bold text-white">
                  {currentUser?.fullName ?? 'OmniLogiX User'}
                </div>
                <div className="truncate text-[10px] text-slate-300">
                  {bottomSubtitle}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                logout();
                navigate('/login');
              }}
              aria-label="Đăng xuất"
              className="rounded-lg p-1.5 text-slate-300 hover:bg-white/15 hover:text-white"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
