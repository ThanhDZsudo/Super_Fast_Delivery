import {
  HOANG_SA_ISLANDS,
  INDOCHINA_BACKDROP_POLYGON,
  PHU_QUOC_POLYGON,
  TRUONG_SA_ISLANDS,
  VIETNAM_EXPRESSWAY_BACKBONE,
  VIETNAM_MAINLAND_POLYGON,
  VIETNAM_SOVEREIGNTY_LABELS,
} from '../../data/vietnamMapGeo';
import type { RoutePoint } from '../../types/domain';

export interface MapViewportBox {
  minLng: number;
  maxLng: number;
  minLat: number;
  maxLat: number;
}

export const FULL_VN_VIEWBOX: MapViewportBox = {
  minLng: 101.4,
  maxLng: 116.4,
  minLat: 7.4,
  maxLat: 23.8,
};

export function projectPoint(
  lng: number,
  lat: number,
  width: number,
  height: number,
  box: MapViewportBox = FULL_VN_VIEWBOX,
): [number, number] {
  const x = ((lng - box.minLng) / (box.maxLng - box.minLng)) * width;
  const y =
    height - ((lat - box.minLat) / (box.maxLat - box.minLat)) * height;
  return [x, y];
}

export function polygonToPath(
  pts: RoutePoint[],
  width: number,
  height: number,
  box: MapViewportBox,
  closed = true,
): string {
  if (pts.length === 0) return '';
  const commands = pts.map(([lng, lat], idx) => {
    const [x, y] = projectPoint(lng, lat, width, height, box);
    return `${idx === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
  });
  return closed ? `${commands.join(' ')} Z` : commands.join(' ');
}

export function VietnamSovereigntyLayer({
  width,
  height,
  box = FULL_VN_VIEWBOX,
  showBackbone = true,
  isDark = false,
}: {
  width: number;
  height: number;
  box?: MapViewportBox;
  showBackbone?: boolean;
  isDark?: boolean;
}) {
  const indochinaD = polygonToPath(INDOCHINA_BACKDROP_POLYGON, width, height, box, true);
  const mainlandD = polygonToPath(VIETNAM_MAINLAND_POLYGON, width, height, box, true);
  const phuQuocD = polygonToPath(PHU_QUOC_POLYGON, width, height, box, true);
  const backboneD = polygonToPath(
    VIETNAM_EXPRESSWAY_BACKBONE,
    width,
    height,
    box,
    false,
  );

  return (
    <g>
      {/* Ocean canvas matching CARTO Voyager (light) or Dark Matter (dark) sea tone */}
      <rect width={width} height={height} fill={isDark ? '#0B192C' : '#DCEEFB'} />

      {/* Subtle neighboring Indochina mainland backdrop so Vietnam does not float in ocean */}
      <path
        d={indochinaD}
        fill={isDark ? '#142033' : '#E9EDF2'}
        stroke={isDark ? '#24354F' : '#D5DCE4'}
        strokeWidth="0.8"
      />

      {/* Subtle sea grid lines */}
      <path
        d={`M 0 ${height * 0.25} H ${width} M 0 ${height * 0.5} H ${width} M 0 ${height * 0.75} H ${width}`}
        stroke={isDark ? '#1E3A5F' : '#BAE6FD'}
        strokeWidth="0.6"
        strokeDasharray="4 6"
        opacity={isDark ? '0.6' : '0.45'}
      />

      {/* Vietnam Mainland + Phu Quoc */}
      <path
        d={mainlandD}
        fill={isDark ? '#1E293B' : '#FFFFFF'}
        stroke={isDark ? '#475569' : '#64748B'}
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path
        d={phuQuocD}
        fill={isDark ? '#1E293B' : '#FFFFFF'}
        stroke={isDark ? '#475569' : '#64748B'}
        strokeWidth="1.1"
      />

      {/* Major North-South Road Backbone */}
      {showBackbone && (
        <path
          d={backboneD}
          fill="none"
          stroke={isDark ? '#3B82F6' : '#CBD5E1'}
          strokeWidth="2"
          strokeDasharray="4 3"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity={isDark ? '0.55' : '1'}
        />
      )}

      {/* Hoàng Sa & Trường Sa Archipelago Islands */}
      {HOANG_SA_ISLANDS.map((isl) => {
        const [x, y] = projectPoint(isl.lng, isl.lat, width, height, box);
        return (
          <circle
            key={isl.name}
            cx={x}
            cy={y}
            r={2.5}
            fill="#94A3B8"
            stroke="#FFFFFF"
            strokeWidth="0.8"
          />
        );
      })}
      {TRUONG_SA_ISLANDS.map((isl) => {
        const [x, y] = projectPoint(isl.lng, isl.lat, width, height, box);
        return (
          <circle
            key={isl.name}
            cx={x}
            cy={y}
            r={2.3}
            fill="#94A3B8"
            stroke="#FFFFFF"
            strokeWidth="0.8"
          />
        );
      })}

      {/* Vietnamese Geographic & Maritime Sovereignty Labels ONLY */}
      {VIETNAM_SOVEREIGNTY_LABELS.map((lbl, idx) => {
        const [x, y] = projectPoint(lbl.lng, lbl.lat, width, height, box);
        const isArch = lbl.kind === 'ARCHIPELAGO';
        const isCountry = lbl.kind === 'COUNTRY';
        return (
          <text
            key={`${lbl.text}-${idx}`}
            x={x}
            y={y + (isArch ? 16 : 0)}
            textAnchor="middle"
            fill={
              isDark
                ? isCountry
                  ? '#CBD5E1'
                  : '#7DD3FC'
                : isCountry
                  ? '#475569'
                  : '#0369A1'
            }
            fontSize={isCountry ? 12 : isArch ? 10.5 : 11}
            fontWeight={isCountry ? 700 : 600}
            fontStyle={lbl.kind === 'SEA' ? 'italic' : 'normal'}
            opacity={isCountry ? 0.72 : 0.85}
            className="select-none pointer-events-none"
          >
            {lbl.text}
          </text>
        );
      })}
    </g>
  );
}
