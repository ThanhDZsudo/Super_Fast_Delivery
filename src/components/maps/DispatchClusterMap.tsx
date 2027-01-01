import type { ShipmentLeg } from '../../types/domain';
import { useTheme } from '../../store/ThemeContext';

interface ClusterGroup {
  district: string;
  count: number;
  x: number;
  y: number;
  legIds: string[];
}

export function DispatchClusterMap({
  pendingLegs,
  activeDistrictFilter,
  onSelectCluster,
}: {
  pendingLegs: ShipmentLeg[];
  activeDistrictFilter: string;
  onSelectCluster: (district: string) => void;
}) {
  const { isDark } = useTheme();
  const buckets = new Map<string, string[]>();
  for (const leg of pendingLegs) {
    const key = leg.district || 'Phường Cầu Giấy';
    buckets.set(key, [...(buckets.get(key) ?? []), leg.id]);
  }

  const presetPositions: Record<string, { x: number; y: number }> = {
    'Phường Cầu Giấy': { x: 135, y: 95 },
    'Phường Đống Đa': { x: 330, y: 120 },
    'Phường Hải Châu': { x: 475, y: 115 },
    'Phường Thanh Xuân': { x: 220, y: 215 },
    'Phường Long Biên': { x: 465, y: 220 },
    'Phường Dịch Vọng Hậu': { x: 135, y: 95 },
    'Phường Gia Thụy': { x: 465, y: 220 },
  };

  const clusters: ClusterGroup[] = Array.from(buckets.entries()).map(
    ([district, legIds], idx) => {
      const pos = presetPositions[district] ?? {
        x: 115 + (idx % 3) * 185,
        y: 85 + Math.floor(idx / 3) * 105,
      };
      return {
        district,
        count: legIds.length,
        x: pos.x,
        y: pos.y,
        legIds,
      };
    },
  );

  return (
    <div
      className="relative h-72 w-full overflow-hidden rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] dark:border-slate-700 dark:bg-[#0B192C]"
      data-testid="dispatch-cluster-map"
      data-map-theme={isDark ? 'dark' : 'light'}
    >
      <svg viewBox="0 0 600 300" className="h-full w-full">
        <rect width="600" height="300" fill={isDark ? '#0F172A' : '#EFF6FF'} />
        {/* Clean Hanoi district urban blocks */}
        <rect x="40" y="30" width="90" height="55" rx="8" fill={isDark ? '#14532D' : '#DCFCE7'} />
        <text x="85" y="61" textAnchor="middle" fontSize="9.5" fill={isDark ? '#86EFAC' : '#166534'} fontWeight="600">
          CV Nghĩa Đô
        </text>
        <rect x="430" y="190" width="120" height="70" rx="10" fill={isDark ? '#14532D' : '#DCFCE7'} />
        <text x="490" y="228" textAnchor="middle" fontSize="9.5" fill={isDark ? '#86EFAC' : '#166534'} fontWeight="600">
          Hồ Thành Công
        </text>
        <path
          d="M 20 115 H 580 M 20 185 H 580 M 160 15 V 290 M 340 15 V 290"
          stroke={isDark ? '#1E293B' : '#FFFFFF'}
          strokeWidth="6"
        />
        <text x="115" y="25" fontSize="11" fontWeight="700" fill={isDark ? '#94A3B8' : '#64748B'}>
          P. CẦU GIẤY
        </text>
        <text x="440" y="25" fontSize="11" fontWeight="700" fill={isDark ? '#94A3B8' : '#64748B'}>
          P. ĐỐNG ĐA
        </text>
        <text x="275" y="178" fontSize="9.5" fill={isDark ? '#94A3B8' : '#64748B'}>
          Đường Láng
        </text>
        <text x="435" y="178" fontSize="9.5" fill={isDark ? '#94A3B8' : '#64748B'}>
          Láng Hạ – Thái Hà
        </text>

        {clusters.map((c) => {
          const isActive = activeDistrictFilter === c.district;
          return (
            <g
              key={c.district}
              transform={`translate(${c.x}, ${c.y})`}
              className="cursor-pointer"
              onClick={() =>
                onSelectCluster(isActive ? 'ALL' : c.district)
              }
            >
              <circle
                r={isActive ? 28 : 24}
                fill="#F97316"
                fillOpacity={isActive ? 0.35 : 0.2}
              />
              <circle
                r={17}
                fill="#F97316"
                stroke="#FFFFFF"
                strokeWidth="2.5"
              />
              <text
                y={4}
                textAnchor="middle"
                fill="#FFFFFF"
                fontSize="12"
                fontWeight="700"
              >
                {c.count}
              </text>
              <rect
                x={-58}
                y={22}
                width={116}
                height={18}
                rx={9}
                fill={isActive ? '#0F4C81' : isDark ? '#1E293B' : '#FFFFFF'}
                stroke={isDark ? '#475569' : '#CBD5E1'}
              />
              <text
                y={34}
                textAnchor="middle"
                fontSize="9"
                fontWeight="600"
                fill={isActive ? '#FFFFFF' : isDark ? '#F8FAFC' : '#0F172A'}
              >
                {c.district}
              </text>
            </g>
          );
        })}
      </svg>
      <div className="absolute bottom-3 left-3 flex items-center gap-2 rounded-lg border border-[#E2E8F0] bg-white/95 px-3 py-1.5 text-xs font-medium text-[#334155] shadow-xs dark:border-slate-700 dark:bg-[#111827]/95 dark:text-slate-200">
        <span className="h-2.5 w-2.5 rounded-full bg-[#F97316]" />
        Chọn cụm đơn trên bản đồ để lọc nhanh
      </div>
    </div>
  );
}
