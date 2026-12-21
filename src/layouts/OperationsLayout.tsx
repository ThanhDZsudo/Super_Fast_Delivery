import type { ReactNode } from 'react';
import {
  AlertTriangle,
  ClipboardList,
  ScanBarcode,
  Truck,
} from 'lucide-react';
import { useOmniLogiXStore } from '../store/OmniLogiXContext';
import { SidebarShell } from './SidebarShell';

export function OperationsLayout({ children }: { children: ReactNode }) {
  const { state, setActiveOpsHub } = useOmniLogiXStore();
  const failedCount = state.orders.filter(
    (o) => o.status === 'DELIVERY_FAILED',
  ).length;
  const provincialHubs = state.hubs.filter(
    (h) => h.hubType === 'PROVINCIAL_HUB',
  );

  return (
    <SidebarShell
      widthClass="w-[230px]"
      bgClass="bg-[#0B3A63]"
      topWidget={
        <div className="rounded-xl border border-white/15 bg-white/10 p-2">
          <div className="mb-1 flex items-center gap-1.5 text-[10px] font-semibold text-emerald-300">
            <span className="h-2 w-2 rounded-full bg-emerald-400" />
            Hub đang trực tuyến
          </div>
          <select
            aria-label="Chọn Kho tổng đang làm việc"
            value={state.activeOpsHubId}
            onChange={(e) => setActiveOpsHub(e.target.value)}
            className="w-full rounded-lg bg-[#0F4C81] px-2 py-1.5 text-xs font-semibold text-white outline-hidden"
          >
            {provincialHubs.slice(0, 10).map((h) => (
              <option key={h.id} value={h.id}>
                {h.name} ({h.hubCode})
              </option>
            ))}
          </select>
        </div>
      }
      navItems={[
        {
          to: '/ops/hub-scan',
          label: 'Quét nhập/xuất kho',
          icon: <ScanBarcode className="h-4 w-4" />,
        },
        {
          to: '/ops/manifests',
          label: 'Bảng kê xe tải (Manifest)',
          icon: <ClipboardList className="h-4 w-4" />,
        },
        {
          to: '/ops/dispatch',
          label: 'Điều phối tài xế',
          icon: <Truck className="h-4 w-4" />,
        },
        {
          to: '/ops/failed-orders',
          label: 'Đơn giao thất bại & Hoàn',
          icon: <AlertTriangle className="h-4 w-4" />,
          badgeCount: failedCount,
        },
      ]}
      bottomSubtitle="Điều phối • Ca sáng"
    >
      {children}
    </SidebarShell>
  );
}
