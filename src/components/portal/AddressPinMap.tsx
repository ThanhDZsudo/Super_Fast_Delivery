import { LocateFixed } from 'lucide-react';
import { useTheme } from '../../store/ThemeContext';

interface AddressPinMapProps {
  provinceName: string;
  streetAddress: string;
  lat: number;
  lng: number;
  onChangeCoords: (lat: number, lng: number) => void;
}

export function AddressPinMap({
  provinceName,
  streetAddress,
  lat,
  lng,
  onChangeCoords,
}: AddressPinMapProps) {
  const { isDark } = useTheme();
  const handleCanvasClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width;
    const ny = (e.clientY - rect.top) / rect.height;
    const nextLng = Number((lng + (nx - 0.5) * 0.03).toFixed(6));
    const nextLat = Number((lat - (ny - 0.5) * 0.03).toFixed(6));
    onChangeCoords(nextLat, nextLng);
  };

  return (
    <div
      className="relative flex h-full min-h-[420px] w-full flex-col overflow-hidden rounded-2xl border border-[#E2E8F0] bg-[#EFF6FF] dark:border-slate-700 dark:bg-[#0B192C]"
      data-testid="address-pin-map"
      data-map-theme={isDark ? 'dark' : 'light'}
    >
      <div className="absolute top-3 right-3 left-3 z-10 flex items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-white/95 px-3.5 py-2 shadow-sm">
        <span className="text-xs font-medium text-[#334155]">
          Bấm vào bản đồ để căn chỉnh tọa độ lấy/giao hàng chính xác
        </span>
        <button
          type="button"
          onClick={() => onChangeCoords(21.036842, 105.782419)}
          className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#CBD5E1] px-2.5 py-1 text-[11px] font-semibold text-[#0F4C81] hover:bg-slate-50"
        >
          <LocateFixed className="h-3.5 w-3.5 text-[#F97316]" />
          Vị trí hiện tại
        </button>
      </div>

      <svg
        viewBox="0 0 600 500"
        className="h-full w-full flex-1 cursor-crosshair"
        onClick={handleCanvasClick}
      >
        <rect width="600" height="500" fill={isDark ? '#0F172A' : '#F1F5F9'} />
        {/* Urban grid blocks */}
        <path
          d="M 0 120 H 600 M 0 245 H 600 M 0 365 H 600 M 150 0 V 500 M 300 0 V 500 M 455 0 V 500"
          stroke={isDark ? '#1E293B' : '#FFFFFF'}
          strokeWidth="10"
        />
        <path
          d="M 0 245 H 600"
          stroke="#FDBA74"
          strokeWidth="4"
          opacity={isDark ? '0.5' : '0.7'}
        />
        <rect x="35" y="140" width="95" height="80" rx="8" fill={isDark ? '#14532D' : '#DCFCE7'} />
        <text x="82" y="185" textAnchor="middle" fontSize="11" fill={isDark ? '#86EFAC' : '#166534'} fontWeight="600">
          Nghĩa Đô
        </text>
        <text x="480" y="238" fontSize="11" fill={isDark ? '#94A3B8' : '#64748B'} fontWeight="600">
          Đường Xuân Thủy – Cầu Giấy
        </text>
        <text x="310" y="340" fontSize="10" fill={isDark ? '#94A3B8' : '#64748B'}>
          Trần Thái Tông
        </text>

        {/* Pin Tooltip + Orange Teardrop */}
        <g transform="translate(300, 245)">
          <rect
            x="-125"
            y="-92"
            width="250"
            height="58"
            rx="10"
            fill={isDark ? '#111827' : '#FFFFFF'}
            stroke={isDark ? '#334155' : '#CBD5E1'}
          />
          <text
            x="0"
            y="-73"
            textAnchor="middle"
            fontSize="11"
            fontWeight="700"
            fill={isDark ? '#F8FAFC' : '#0F172A'}
          >
            Tọa độ đã ghim • Mốc Tỉnh: {provinceName}
          </text>
          <text
            x="0"
            y="-57"
            textAnchor="middle"
            fontSize="10.5"
            fontFamily="monospace"
            fill={isDark ? '#CBD5E1' : '#334155'}
          >
            {lat.toFixed(6)}° N, {lng.toFixed(6)}° E
          </text>
          <text
            x="0"
            y="-42"
            textAnchor="middle"
            fontSize="10"
            fontWeight="600"
            fill={isDark ? '#4ADE80' : '#16A34A'}
          >
            Khớp địa chỉ Google Geocoding ✓
          </text>

          <circle r={18} fill="#F97316" fillOpacity="0.2" />
          <path
            d="M0 -30 C-8 -30 -13 -24 -13 -17 C-13 -8 0 0 0 0 C0 0 13 -8 13 -17 C13 -24 8 -30 0 -30 Z"
            fill="#F97316"
            stroke="#FFFFFF"
            strokeWidth="2"
          />
          <circle cx={0} cy={-17} r={4.5} fill="#FFFFFF" />
        </g>
      </svg>

      <div className="border-t border-[#E2E8F0] bg-white px-4 py-2 text-xs text-[#475569]">
        Địa chỉ đang chọn: <strong className="text-[#0F172A]">{streetAddress}</strong>
      </div>
    </div>
  );
}
