import { useEffect, useMemo, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import type { RouteOption, RoutePoint } from '../../types/domain';
import {
  buildVietnamCorridorPolyline,
  HOANG_SA_ISLANDS,
  TRUONG_SA_ISLANDS,
  VIETNAM_SOVEREIGNTY_LABELS,
} from '../../data/vietnamMapGeo';
import {
  FULL_VN_VIEWBOX,
  polygonToPath,
  projectPoint,
  VietnamSovereigntyLayer,
  type MapViewportBox,
} from './VietnamSvgBase';

const CARTO_VOYAGER_STYLE =
  'https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json';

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

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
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
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const dynamicMarkersRef = useRef<maplibregl.Marker[]>([]);
  const sovereigntyMarkersRef = useRef<maplibregl.Marker[]>([]);
  const onSelectRouteRef = useRef(onSelectRoute);
  onSelectRouteRef.current = onSelectRoute;

  const [webglReady, setWebglReady] = useState(true);
  const [mapReady, setMapReady] = useState(false);

  const singleCorridorPoints = useMemo<RoutePoint[]>(() => {
    if (activePolyline && activePolyline.length >= 2) {
      return activePolyline;
    }
    return buildVietnamCorridorPolyline(originPoint, destPoint, 'CT01');
  }, [activePolyline, originPoint, destPoint]);

  const routeFeatureCollection = useMemo(() => {
    if (routes && routes.length > 0) {
      return {
        type: 'FeatureCollection' as const,
        features: routes.map((rt, idx) => ({
          type: 'Feature' as const,
          properties: {
            routeId: rt.id,
            selected: rt.id === selectedRouteId ? 1 : 0,
            idx,
          },
          geometry: {
            type: 'LineString' as const,
            coordinates: rt.polyline,
          },
        })),
      };
    }

    return {
      type: 'FeatureCollection' as const,
      features: [
        {
          type: 'Feature' as const,
          properties: { routeId: 'primary', selected: 1, idx: 0 },
          geometry: {
            type: 'LineString' as const,
            coordinates: singleCorridorPoints,
          },
        },
      ],
    };
  }, [routes, selectedRouteId, singleCorridorPoints]);

  // Initialize MapLibre GL base map once when WebGL is supported
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    try {
      const canvas = document.createElement('canvas');
      const gl =
        canvas.getContext('webgl2') ||
        canvas.getContext('webgl') ||
        canvas.getContext('experimental-webgl');
      if (!gl) {
        setWebglReady(false);
        return;
      }
    } catch {
      setWebglReady(false);
      return;
    }

    let cancelled = false;
    try {
      const map = new maplibregl.Map({
        container: el,
        style: CARTO_VOYAGER_STYLE,
        center: [107.6, 15.8],
        zoom: 4.5,
        minZoom: 3.2,
        maxZoom: 15,
        maxBounds: [
          [96.0, 4.0],
          [122.0, 27.0],
        ],
        attributionControl: false,
      });

      map.on('error', () => {
        if (!cancelled && !mapReady) {
          setWebglReady(false);
        }
      });

      map.on('load', () => {
        if (cancelled) return;

        const style = map.getStyle();
        for (const layer of style.layers ?? []) {
          if (
            layer.id.includes('place_country') ||
            layer.id.includes('place_continent') ||
            layer.id.includes('place_state') ||
            layer.id.includes('water')
          ) {
            if (layer.type === 'symbol') {
              try {
                map.setLayoutProperty(layer.id, 'visibility', 'none');
              } catch {
                // ignore non-existent property
              }
            }
          }
        }

        // Crisp island markers for Hoang Sa & Truong Sa (CARTO tiles already supply high-res coastline & borders)
        map.addSource('vn-corridor-outline', {
          type: 'geojson',
          data: {
            type: 'FeatureCollection',
            features: [
              ...[...HOANG_SA_ISLANDS, ...TRUONG_SA_ISLANDS].map((isl) => ({
                type: 'Feature' as const,
                properties: { kind: 'island' },
                geometry: {
                  type: 'Point' as const,
                  coordinates: [isl.lng, isl.lat],
                },
              })),
            ],
          },
        });

        map.addLayer({
          id: 'vn-corridor-islands',
          type: 'circle',
          source: 'vn-corridor-outline',
          filter: ['==', ['get', 'kind'], 'island'],
          paint: {
            'circle-radius': 2.5,
            'circle-color': '#64748B',
            'circle-stroke-width': 1,
            'circle-stroke-color': '#FFFFFF',
          },
        });

        // Route lines source & layers
        map.addSource('corridor-routes', {
          type: 'geojson',
          data: routeFeatureCollection,
        });

        map.addLayer({
          id: 'corridor-routes-alt',
          type: 'line',
          source: 'corridor-routes',
          filter: ['==', ['get', 'selected'], 0],
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: {
            'line-color': '#64748B',
            'line-width': 3,
            'line-dasharray': [2, 1.5],
            'line-opacity': 0.8,
          },
        });

        map.addLayer({
          id: 'corridor-routes-casing',
          type: 'line',
          source: 'corridor-routes',
          filter: ['==', ['get', 'selected'], 1],
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: {
            'line-color': '#FFFFFF',
            'line-width': 6.5,
            'line-opacity': 0.95,
          },
        });

        map.addLayer({
          id: 'corridor-routes-active',
          type: 'line',
          source: 'corridor-routes',
          filter: ['==', ['get', 'selected'], 1],
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: {
            'line-color': '#F97316',
            'line-width': 4,
            'line-opacity': 1,
          },
        });

        const handleLineClick = (e: maplibregl.MapLayerMouseEvent) => {
          const rid = e.features?.[0]?.properties?.routeId as string | undefined;
          if (rid && rid !== 'primary' && onSelectRouteRef.current) {
            onSelectRouteRef.current(rid);
          }
        };
        map.on('click', 'corridor-routes-alt', handleLineClick);
        map.on('click', 'corridor-routes-active', handleLineClick);
        map.on('mouseenter', 'corridor-routes-alt', () => {
          if (onSelectRouteRef.current) map.getCanvas().style.cursor = 'pointer';
        });
        map.on('mouseleave', 'corridor-routes-alt', () => {
          map.getCanvas().style.cursor = '';
        });

        // Geo-anchored Vietnamese labels (zero Carto font glyph 404s)
        sovereigntyMarkersRef.current = VIETNAM_SOVEREIGNTY_LABELS.map((lbl) => {
          const labelEl = document.createElement('div');
          labelEl.style.pointerEvents = 'none';
          labelEl.style.userSelect = 'none';
          labelEl.style.whiteSpace = 'nowrap';
          labelEl.style.fontFamily = 'Inter, sans-serif';
          labelEl.style.fontWeight = lbl.kind === 'COUNTRY' ? '800' : '700';
          labelEl.style.fontSize =
            lbl.kind === 'COUNTRY'
              ? '11px'
              : lbl.kind === 'SEA'
                ? '10px'
                : '10.5px';
          labelEl.style.fontStyle = lbl.kind === 'SEA' ? 'italic' : 'normal';
          labelEl.style.color = lbl.kind === 'SEA' ? '#0369A1' : '#0F4C81';
          labelEl.style.textShadow =
            '0 1px 3px rgba(255,255,255,0.95), 0 0 5px rgba(255,255,255,0.95)';
          labelEl.textContent = lbl.text;
          return new maplibregl.Marker({ element: labelEl, anchor: 'center' })
            .setLngLat([lbl.lng, lbl.lat])
            .addTo(map);
        });

        setMapReady(true);
      });

      mapRef.current = map;
      return () => {
        cancelled = true;
        sovereigntyMarkersRef.current.forEach((m) => m.remove());
        sovereigntyMarkersRef.current = [];
        dynamicMarkersRef.current.forEach((m) => m.remove());
        dynamicMarkersRef.current = [];
        map.remove();
        mapRef.current = null;
      };
    } catch {
      setWebglReady(false);
    }
    return () => {
      cancelled = true;
    };
  }, []);

  // Keep GeoJSON routes, pins, and camera synced cleanly when props update
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !webglReady || !mapReady) return;

    const src = map.getSource('corridor-routes') as
      | maplibregl.GeoJSONSource
      | undefined;
    if (src) {
      src.setData(routeFeatureCollection);
    }

    dynamicMarkersRef.current.forEach((m) => m.remove());
    dynamicMarkersRef.current = [];

    // Route clickable pills in Driver 4A mode
    if (routes && routes.length > 0) {
      routes.forEach((rt, idx) => {
        const isSelected = rt.id === selectedRouteId;
        const pts = rt.polyline;
        const anchorPt: RoutePoint =
          pts.length <= 3
            ? [
                (pts[1]?.[0] ?? originPoint[0]),
                (pts[1]?.[1] ?? originPoint[1]) + (idx - 1) * 0.008,
              ]
            : pts[
                Math.min(
                  pts.length - 2,
                  Math.max(1, Math.floor((pts.length * (idx + 1)) / 4)),
                )
              ];
        const pill = document.createElement('button');
        pill.type = 'button';
        pill.style.cssText = `padding:3px 9px;border-radius:999px;font-family:Inter,sans-serif;font-size:10.5px;font-weight:700;white-space:nowrap;border:1.5px solid ${
          isSelected ? '#EA580C' : '#CBD5E1'
        };background:${isSelected ? '#F97316' : '#FFFFFF'};color:${
          isSelected ? '#FFFFFF' : '#0F172A'
        };box-shadow:0 2px 6px rgba(15,23,42,0.16);cursor:pointer;`;
        pill.textContent = `${rt.name.replace(/^Tuyến \d+:\s*/, '')} • ${rt.distanceKm} km`;
        pill.onclick = (e) => {
          e.stopPropagation();
          onSelectRouteRef.current?.(rt.id);
        };
        const mk = new maplibregl.Marker({ element: pill, anchor: 'center' })
          .setLngLat(anchorPt)
          .addTo(map);
        dynamicMarkersRef.current.push(mk);
      });
    }

    // Truck marker
    if (truckMarker) {
      const trEl = document.createElement('div');
      trEl.style.cssText =
        'display:flex;align-items:center;gap:6px;pointer-events:none;';
      trEl.innerHTML = `<div style="width:14px;height:14px;border-radius:999px;background:#F97316;border:2.5px solid #fff;box-shadow:0 0 0 6px rgba(249,115,22,.28);"></div><span style="background:#0F4C81;color:#fff;padding:3px 9px;border-radius:999px;font-size:10px;font-weight:700;white-space:nowrap;box-shadow:0 2px 6px rgba(15,23,42,.2);">${escapeHtml(truckMarker.label)}</span>`;
      const mk = new maplibregl.Marker({ element: trEl, anchor: 'left' })
        .setLngLat(truckMarker.point)
        .addTo(map);
      dynamicMarkersRef.current.push(mk);
    }

    // Origin & Destination markers
    const origEl = document.createElement('div');
    origEl.style.cssText =
      'display:flex;align-items:center;gap:5px;pointer-events:none;';
    origEl.innerHTML = `<div style="width:13px;height:13px;border-radius:999px;background:#0F4C81;border:2.5px solid #fff;box-shadow:0 2px 6px rgba(15,23,42,.35);"></div><span style="background:#0F4C81;color:#fff;padding:2px 8px;border-radius:6px;font-size:10.5px;font-weight:700;white-space:nowrap;box-shadow:0 2px 4px rgba(15,23,42,.2);">${escapeHtml(originName)}</span>`;
    dynamicMarkersRef.current.push(
      new maplibregl.Marker({ element: origEl, anchor: 'left' })
        .setLngLat(originPoint)
        .addTo(map),
    );

    const placeDestRightOfDot =
      destPoint[0] < 107.0 && Math.abs(originPoint[1] - destPoint[1]) > 0.5;
    const destEl = document.createElement('div');
    destEl.style.cssText =
      'display:flex;align-items:center;gap:5px;pointer-events:none;';
    destEl.innerHTML = placeDestRightOfDot
      ? `<div style="width:13px;height:13px;border-radius:999px;background:#F97316;border:2.5px solid #fff;box-shadow:0 2px 6px rgba(15,23,42,.35);"></div><span style="background:#F97316;color:#fff;padding:2px 8px;border-radius:6px;font-size:10.5px;font-weight:700;white-space:nowrap;box-shadow:0 2px 4px rgba(15,23,42,.2);">${escapeHtml(destName)}</span>`
      : `<span style="background:#F97316;color:#fff;padding:2px 8px;border-radius:6px;font-size:10.5px;font-weight:700;white-space:nowrap;box-shadow:0 2px 4px rgba(15,23,42,.2);">${escapeHtml(destName)}</span><div style="width:13px;height:13px;border-radius:999px;background:#F97316;border:2.5px solid #fff;box-shadow:0 2px 6px rgba(15,23,42,.35);"></div>`;
    dynamicMarkersRef.current.push(
      new maplibregl.Marker({
        element: destEl,
        anchor: placeDestRightOfDot ? 'left' : 'right',
      })
        .setLngLat(destPoint)
        .addTo(map),
    );

    // Fit camera snugly to all corridor coordinates
    const bounds = new maplibregl.LngLatBounds();
    routeFeatureCollection.features.forEach((f) => {
      f.geometry.coordinates.forEach((c) => bounds.extend(c as [number, number]));
    });
    bounds.extend(originPoint);
    bounds.extend(destPoint);

    const sameSpot =
      Math.abs(originPoint[0] - destPoint[0]) < 0.08 &&
      Math.abs(originPoint[1] - destPoint[1]) < 0.08;

    if (sameSpot) {
      map.flyTo({
        center: originPoint,
        zoom: 11.2,
        duration: 280,
      });
    } else {
      map.fitBounds(bounds, {
        padding: { top: 46, bottom: 38, left: 48, right: 72 },
        maxZoom: 11,
        duration: 280,
      });
    }
  }, [
    webglReady,
    mapReady,
    routeFeatureCollection,
    routes,
    selectedRouteId,
    originPoint,
    destPoint,
    originName,
    destName,
    truckMarker,
  ]);

  // SVG vector fallback geometry (for jsdom Vitest / GPU-less headless mode)
  const width = 640;
  const height = 520;
  const box: MapViewportBox = FULL_VN_VIEWBOX;

  const [ox, oy] = projectPoint(originPoint[0], originPoint[1], width, height, box);
  const [dx, dy] = projectPoint(destPoint[0], destPoint[1], width, height, box);

  return (
    <div
      className={`relative w-full overflow-hidden rounded-xl border border-[#E2E8F0] bg-[#DCEEFB] ${heightClass}`}
      data-testid="vietnam-corridor-map"
    >
      <div
        ref={containerRef}
        className={`h-full w-full ${webglReady ? 'block' : 'hidden'}`}
      />

      {!webglReady && (
        <svg
          viewBox={`0 0 ${width} ${height}`}
          preserveAspectRatio="xMidYMid meet"
          className="h-full w-full"
        >
          <VietnamSovereigntyLayer width={width} height={height} box={box} />

          {/* Single corridor mode */}
          {!routes?.length && (
            <>
              <path
                d={polygonToPath(singleCorridorPoints, width, height, box, false)}
                fill="none"
                stroke="#FFFFFF"
                strokeWidth="6.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d={polygonToPath(singleCorridorPoints, width, height, box, false)}
                fill="none"
                stroke="#F97316"
                strokeWidth="4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </>
          )}

          {/* Driver multi-alternative route selection mode */}
          {routes?.map((rt, idx) => {
            const isSelected = rt.id === selectedRouteId;
            const d = polygonToPath(rt.polyline, width, height, box, false);
            const midPt =
              rt.polyline[Math.floor(rt.polyline.length / 2)] ?? originPoint;
            const [mx, my] = projectPoint(
              midPt[0],
              midPt[1],
              width,
              height,
              box,
            );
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
                <g
                  transform={`translate(${mx}, ${my - (idx === 1 ? 12 : idx === 2 ? -14 : 0)})`}
                >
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
                    {rt.name.replace(/^Tuyến \d+:\s*/, '').slice(0, 18)} •{' '}
                    {rt.distanceKm} km
                  </text>
                </g>
              </g>
            );
          })}

          {/* Truck active position marker */}
          {truckMarker &&
            (() => {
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
                  <text
                    x={87}
                    y={3}
                    textAnchor="middle"
                    fill="#FFFFFF"
                    fontSize="9.5"
                    fontWeight="600"
                  >
                    {truckMarker.label}
                  </text>
                </g>
              );
            })()}

          {/* Origin pin */}
          <g transform={`translate(${ox}, ${oy})`}>
            <circle r={7} fill="#0F4C81" stroke="#FFFFFF" strokeWidth="2.5" />
            <rect x={10} y={-11} width={116} height={22} rx={6} fill="#0F4C81" />
            <text
              x={68}
              y={3}
              textAnchor="middle"
              fill="#FFFFFF"
              fontSize="10"
              fontWeight="700"
            >
              {originName}
            </text>
          </g>

          {/* Destination pin */}
          <g transform={`translate(${dx}, ${dy})`}>
            <circle r={7} fill="#F97316" stroke="#FFFFFF" strokeWidth="2.5" />
            <rect
              x={-126}
              y={-11}
              width={116}
              height={22}
              rx={6}
              fill="#F97316"
            />
            <text
              x={-68}
              y={3}
              textAnchor="middle"
              fill="#FFFFFF"
              fontSize="10"
              fontWeight="700"
            >
              {destName}
            </text>
          </g>
        </svg>
      )}
    </div>
  );
}
