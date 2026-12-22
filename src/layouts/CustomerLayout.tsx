import type { ReactNode } from 'react';
import {
  FileSpreadsheet,
  LayoutDashboard,
  MapPin,
  Package,
  PlusSquare,
  Wallet,
} from 'lucide-react';
import { useOmniLogiXStore } from '../store/OmniLogiXContext';
import { SidebarShell } from './SidebarShell';

export function CustomerLayout({ children }: { children: ReactNode }) {
  const { currentCustomerProfile } = useOmniLogiXStore();

  const tierPill =
    currentCustomerProfile?.tier === 'ENTERPRISE'
      ? `Hạng DOANH NGHIỆP B2B • Chiết khấu ${currentCustomerProfile.discountRate}%`
      : currentCustomerProfile?.tier === 'SHOP'
        ? `Hạng SHOP • Chiết khấu ${currentCustomerProfile.discountRate}%`
        : 'Hạng CÁ NHÂN B2C';

  return (
    <SidebarShell
      widthClass="w-[256px]"
      bgClass="bg-[#0F4C81]"
      topWidget={
        <div className="rounded-full bg-[#F97316] px-3 py-1.5 text-center text-[11px] font-bold text-white shadow-xs">
          {tierPill}
        </div>
      }
      navItems={[
        {
          to: '/portal/dashboard',
          label: 'Tổng quan',
          icon: <LayoutDashboard className="h-4 w-4" />,
        },
        {
          to: '/portal/orders/create',
          label: 'Tạo vận đơn lẻ',
          icon: <PlusSquare className="h-4 w-4" />,
        },
        {
          to: '/portal/orders/import',
          label: 'Tạo đơn hàng loạt (Excel)',
          icon: <FileSpreadsheet className="h-4 w-4" />,
        },
        {
          to: '/portal/orders',
          label: 'Quản lý vận đơn',
          icon: <Package className="h-4 w-4" />,
          end: true,
        },
        {
          to: '/portal/cod-settlements',
          label: 'Ví COD & Đối soát',
          icon: <Wallet className="h-4 w-4" />,
        },
        {
          to: '/portal/addresses',
          label: 'Sổ địa chỉ',
          icon: <MapPin className="h-4 w-4" />,
        },
      ]}
      bottomSubtitle={
        currentCustomerProfile?.tier === 'ENTERPRISE'
          ? 'Doanh nghiệp B2B'
          : currentCustomerProfile?.tier === 'SHOP'
            ? 'Chủ shop TMĐT'
            : 'Khách hàng Cá nhân B2C'
      }
    >
      {children}
    </SidebarShell>
  );
}
