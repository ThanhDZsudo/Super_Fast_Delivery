import type { ReactNode } from 'react';
import { ClipboardCheck, Map, PhoneCall } from 'lucide-react';
import { VEHICLE_LABELS } from '../domain/pricing';
import { useOmniLogiXStore } from '../store/OmniLogiXContext';
import { SidebarShell } from './SidebarShell';

export function DriverDesktopLayout({ children }: { children: ReactNode }) {
  const { state, currentUser, currentDriverProfile } = useOmniLogiXStore();
  const activeDriver =
    currentDriverProfile ??
    state.driverProfiles.find((d) => d.id === 'drv-2') ??
    state.driverProfiles[0];
  const sampleLeg =
    state.shipmentLegs.find(
      (l) => l.driverId === activeDriver.id && l.status !== 'COMPLETED',
    ) ??
    state.shipmentLegs.find((l) => l.status === 'ASSIGNED') ??
    state.shipmentLegs[1];

  return (
    <SidebarShell
      widthClass="w-[220px]"
      bgClass="bg-[#0F4C81]"
      topWidget={
        <div className="space-y-2">
          <div className="rounded-full bg-white/15 px-3 py-1 text-center text-[11px] font-semibold text-white">
            Cổng Tài xế Đường bộ
          </div>
          <div className="rounded-xl border border-white/15 bg-white/10 p-2.5 text-xs">
            <div className="font-bold text-white truncate">
              {currentUser?.fullName ?? 'Tài xế Đường bộ'}
            </div>
            <div className="mt-0.5 text-[11px] text-slate-200">
              {VEHICLE_LABELS[activeDriver.vehicleType]} • {activeDriver.plateNumber}
            </div>
            <div className="mt-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-emerald-300">
              <span
                className={`h-2 w-2 rounded-full ${
                  activeDriver.isAvailable ? 'bg-emerald-400' : 'bg-slate-400'
                }`}
              />
              {activeDriver.isAvailable ? 'Đang trực tuyến' : 'Tạm nghỉ'}
            </div>
          </div>
        </div>
      }
      navItems={[
        {
          to: '/driver/tasks',
          label: 'Danh sách chuyến được gán',
          icon: <ClipboardCheck className="h-4 w-4" />,
          end: true,
        },
        {
          to: `/driver/tasks/${sampleLeg?.id ?? 'leg-hn-hcm-assign'}`,
          label: 'Chọn tuyến đường & Chạy',
          icon: <Map className="h-4 w-4" />,
        },
      ]}
      bottomSubtitle={activeDriver.plateNumber}
    >
      <div className="flex min-h-screen flex-col">
        <div className="flex-1">{children}</div>
        <footer className="flex items-center justify-between border-t border-[#E2E8F0] bg-white px-6 py-2 text-xs text-[#64748B]">
          <span className="inline-flex items-center gap-1.5">
            <PhoneCall className="h-3.5 w-3.5 text-[#0F4C81]" />
            Tổng đài Điều phối 24/7 — Hotline: <strong>0368318206</strong>
          </span>
          <span>Tự động đồng bộ GPS &amp; Route đã chọn lên tracking</span>
        </footer>
      </div>
    </SidebarShell>
  );
}
