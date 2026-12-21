import type { RouteOption, RoutePoint } from '../../types/domain';
import {
  FULL_VN_VIEWBOX,
  polygonToPath,
  projectPoint,
  VietnamSovereigntyLayer,
  type MapViewportBox,
} from './VietnamSvgBase';

interface VietnamCorridorMapProps {
  originName: string;
  destName: string;
  originPoint: RoutePoint;
  destPoint: RoutePoint;
  routes?: RouteOption[];
  selectedRouteId?: string;
  onSelectRoute?: (routeId: string) => void;
  activePolyline?: RoutePoint[];
  truckMarker?: { point: RoutePoint; label: string } | null;
  heightClass?: string;
}

export function VietnamCorridorMap({
  originName,
  destName,
  originPoint,
  destPoint,
  routes,
  selectedRouteId,
  onSelectRoute,
  activePolyline,
  truckMarker = null,
  heightClass = 'h-72',
}: VietnamCorridorMapProps) {
  const width = 760;
  const height = 460;
  const box: MapViewportBox = FULL_VN_VIEWBOX;

  const [ox, oy] = projectPoint(originPoint[0], originPoint[1], width, height, box);
  const [dx, dy] = projectPoint(destPoint[0], destPoint[1], width, height, box);

  const fallbackPoints: RoutePoint[] = activePolyline?.length
    ? activePolyline
    : [
        originPoint,
        [
          (originPoint[0] + destPoint[0]) / 2 + 0.3,
          (originPoint[1] + destPoint[1]) / 2,
        ],
        destPoint,
      ];

  return (
    <div
      className={`relative w-full overflow-hidden rounded-xl border border-[#E2E8F0] bg-[#E0F2FE] ${heightClass}`}
      data-testid="vietnam-corridor-map"
    >
      <svg
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="xMidYMid meet"
        className="h-full w-full"
      >
        <VietnamSovereigntyLayer width={width} height={height} box={box} />

        {/* Single corridor mode */}
        {!routes?.length && (
          <path
            d={polygonToPath(fallbackPoints, width, height, box, false)}
            fill="none"
            stroke="#F97316"
            strokeWidth="4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {/* Driver multi-alternative route selection mode */}
        {routes?.map((rt, idx) => {
          const isSelected = rt.id === selectedRouteId;
          const d = polygonToPath(rt.polyline, width, height, box, false);
          const midPt = rt.polyline[Math.floor(rt.polyline.length / 2)] ?? originPoint;
          const [mx, my] = projectPoint(midPt[0], midPt[1], width, height, box);
          return (
            <g
              key={rt.id}
              onClick={() => onSelectRoute?.(rt.id)}
              className={onSelectRoute ? 'cursor-pointer' : undefined}
            >
              <path
                d={d}
                fill="none"
                stroke={isSelected ? '#F97316' : idx === 1 ? '#475569' : '#94A3B8'}
                strokeWidth={isSelected ? 5 : 3}
                strokeDasharray={!isSelected && idx === 2 ? '6 5' : undefined}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <g transform={`translate(${mx}, ${my - (idx === 1 ? 10 : idx === 2 ? -14 : 0)})`}>
                <rect
                  x={-78}
                  y={-13}
                  width={156}
                  height={24}
                  rx={12}
                  fill={isSelected ? '#F97316' : '#FFFFFF'}
                  stroke={isSelected ? '#EA580C' : '#CBD5E1'}
                />
                <text
                  y={3}
                  textAnchor="middle"
                  fill={isSelected ? '#FFFFFF' : '#0F172A'}
                  fontSize="10"
                  fontWeight="700"
                >
                  {rt.name.replace(/^Tuyến \d+:\s*/, '').slice(0, 18)} • {rt.distanceKm} km
                </text>
              </g>
            </g>
          );
        })}

        {/* Truck active position marker */}
        {truckMarker && (() => {
          const [tx, ty] = projectPoint(
            truckMarker.point[0],
            truckMarker.point[1],
            width,
            height,
            box,
          );
          return (
            <g transform={`translate(${tx}, ${ty})`}>
              <circle r={12} fill="#F97316" fillOpacity="0.25" />
              <circle r={6} fill="#F97316" stroke="#FFFFFF" strokeWidth="2" />
              <rect
                x={10}
                y={-13}
                width={155}
                height={24}
                rx={12}
                fill="#0F4C81"
              />
              <text x={87} y={3} textAnchor="middle" fill="#FFFFFF" fontSize="9.5" fontWeight="600">
                {truckMarker.label}
              </text>
            </g>
          );
        })()}

        {/* Origin pin */}
        <g transform={`translate(${ox}, ${oy})`}>
          <circle r={7} fill="#0F4C81" stroke="#FFFFFF" strokeWidth="2.5" />
          <rect x={10} y={-11} width={116} height={22} rx={6} fill="#0F4C81" />
          <text x={68} y={3} textAnchor="middle" fill="#FFFFFF" fontSize="10" fontWeight="700">
            {originName}
          </text>
        </g>

        {/* Destination pin */}
        <g transform={`translate(${dx}, ${dy})`}>
          <circle r={7} fill="#F97316" stroke="#FFFFFF" strokeWidth="2.5" />
          <rect x={-126} y={-11} width={116} height={22} rx={6} fill="#F97316" />
          <text x={-68} y={3} textAnchor="middle" fill="#FFFFFF" fontSize="10" fontWeight="700">
            {destName}
          </text>
        </g>
      </svg>
    </div>
  );
}
