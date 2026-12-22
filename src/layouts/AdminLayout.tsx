import type { ReactNode } from 'react';
import {
  BadgeDollarSign,
  Bot,
  Images,
  Landmark,
  LayoutDashboard,
  MapPinned,
  Truck,
} from 'lucide-react';
import { useOmniLogiXStore } from '../store/OmniLogiXContext';
import { SidebarShell, type SidebarNavItem } from './SidebarShell';

export function AdminLayout({ children }: { children: ReactNode }) {
  const { state, currentUser, hasPermission } = useOmniLogiXStore();
  const pendingPersonnelCount = state.users.filter(
    (u) =>
      (u.role === 'DRIVER' || u.role === 'OPERATIONS_STAFF') &&
      u.accountStatus === 'PENDING_APPROVAL',
  ).length;

  const navItems: SidebarNavItem[] = [
    {
      to: '/admin/dashboard',
      label: 'Tổng quan & Báo cáo',
      icon: <LayoutDashboard className="h-4 w-4" />,
    },
  ];

  if (hasPermission('MANAGE_HUBS')) {
    navItems.push({
      to: '/admin/provinces-hubs',
      label: 'Mốc Tỉnh/TP & Bưu cục',
      icon: <MapPinned className="h-4 w-4" />,
    });
  }

  if (
    hasPermission('MANAGE_DRIVERS') ||
    hasPermission('MANAGE_STAFF') ||
    hasPermission('MANAGE_COD') ||
    hasPermission('VIEW_REPORTS') ||
    currentUser?.isSuperAdmin
  ) {
    navItems.push({
      to: '/admin/fleet-drivers',
      label: 'Nhân sự, Đội xe & Khách hàng',
      icon: <Truck className="h-4 w-4" />,
      badgeCount: pendingPersonnelCount,
    });
  }

  if (hasPermission('MANAGE_PRICING')) {
    navItems.push({
      to: '/admin/pricing',
      label: 'Bảng giá 3 chiến lược',
      icon: <BadgeDollarSign className="h-4 w-4" />,
    });
  }

  if (hasPermission('MANAGE_COD')) {
    navItems.push({
      to: '/admin/cod-settlements',
      label: 'Đối soát COD & Công nợ',
      icon: <Landmark className="h-4 w-4" />,
    });
  }

  navItems.push({
    to: '/admin/cms',
    label: 'Banner & Tin tức',
    icon: <Images className="h-4 w-4" />,
  });

  if (currentUser?.isSuperAdmin) {
    navItems.push({
      to: '/admin/ai-settings',
      label: 'Trợ lý AI, MCP & Cache',
      icon: <Bot className="h-4 w-4" />,
    });
  }

  return (
    <SidebarShell
      widthClass="w-[256px]"
      bgClass="bg-[#0B3A63]"
      badgeText={currentUser?.isSuperAdmin ? 'Admin Tổng' : 'Admin Phụ'}
      navItems={navItems}
      bottomSubtitle={
        currentUser?.isSuperAdmin
          ? 'Super Admin Toàn quyền'
          : `Admin phụ (${currentUser?.managedRegion ?? 'ALL'})`
      }
    >
      {children}
    </SidebarShell>
  );
}
