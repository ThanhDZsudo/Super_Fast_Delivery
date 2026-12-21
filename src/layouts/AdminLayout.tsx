import type { ReactNode } from 'react';
import {
  BadgeDollarSign,
  Landmark,
  LayoutDashboard,
  MapPinned,
  Truck,
} from 'lucide-react';
import { useOmniLogiXStore } from '../store/OmniLogiXContext';
import { SidebarShell } from './SidebarShell';

export function AdminLayout({ children }: { children: ReactNode }) {
  const { state } = useOmniLogiXStore();
  const pendingDriversCount = state.users.filter(
    (u) => u.role === 'DRIVER' && u.accountStatus === 'PENDING_APPROVAL',
  ).length;

  return (
    <SidebarShell
      widthClass="w-[256px]"
      bgClass="bg-[#0B3A63]"
      badgeText="Admin"
      navItems={[
        {
          to: '/admin/dashboard',
          label: 'Tổng quan & Báo cáo',
          icon: <LayoutDashboard className="h-4 w-4" />,
        },
        {
          to: '/admin/provinces-hubs',
          label: 'Mốc Tỉnh/TP & Bưu cục',
          icon: <MapPinned className="h-4 w-4" />,
        },
        {
          to: '/admin/fleet-drivers',
          label: 'Đội xe đường bộ & Tài xế',
          icon: <Truck className="h-4 w-4" />,
          badgeCount: pendingDriversCount,
        },
        {
          to: '/admin/pricing',
          label: 'Bảng giá 3 chiến lược',
          icon: <BadgeDollarSign className="h-4 w-4" />,
        },
        {
          to: '/admin/cod-settlements',
          label: 'Đối soát COD & Công nợ',
          icon: <Landmark className="h-4 w-4" />,
        },
      ]}
      bottomSubtitle="Quản trị viên Hệ thống"
    >
      {children}
    </SidebarShell>
  );
}
