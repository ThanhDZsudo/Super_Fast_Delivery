import { memo, useEffect, useMemo, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { Minus, Plus } from 'lucide-react';
import type { RouteOption, RoutePoint } from '../../types/domain';
import { useTheme } from '../../store/ThemeContext';
import { useRealRoadPolyline } from '../../hooks/useRealRoadRoutes';
import { getMapStyle } from './mapStyles';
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
  /** Keep wheel zoom disabled by default on embedded cards so page scrolling never gets trapped. */
  scrollZoom?: boolean;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function samePoint(a?: RoutePoint | null, b?: RoutePoint | null): boolean {
  if (!a && !b) return true;
  if (!a || !b) return false;
  return a[0] === b[0] && a[1] === b[1];
}

function areCorridorPropsEqual(
  prev: VietnamCorridorMapProps,
  next: VietnamCorridorMapProps,
): boolean {
  if (
    prev.originName !== next.originName ||
    prev.destName !== next.destName ||
    prev.selectedRouteId !== next.selectedRouteId ||
    prev.heightClass !== next.heightClass ||
    Boolean(prev.scrollZoom) !== Boolean(next.scrollZoom) ||
    !samePoint(prev.originPoint, next.originPoint) ||
    !samePoint(prev.destPoint, next.destPoint)
  ) {
    return false;
  }

  if (
    (prev.truckMarker?.label ?? '') !== (next.truckMarker?.label ?? '') ||
    !samePoint(prev.truckMarker?.point, next.truckMarker?.point)
  ) {
    return false;
  }

  const prevPolyLen = prev.activePolyline?.length ?? 0;
  const nextPolyLen = next.activePolyline?.length ?? 0;
  if (
    prevPolyLen !== nextPolyLen ||
    (prevPolyLen > 0 &&
      (!samePoint(prev.activePolyline?.[0], next.activePolyline?.[0]) ||
        !samePoint(
          prev.activePolyline?.[prevPolyLen - 1],
          next.activePolyline?.[nextPolyLen - 1],
        )))
  ) {
    return false;
  }

  const prevRoutes = prev.routes ?? [];
  const nextRoutes = next.routes ?? [];
  if (prevRoutes.length !== nextRoutes.length) return false;
  for (let i = 0; i < prevRoutes.length; i++) {
    if (
      prevRoutes[i].id !== nextRoutes[i].id ||
      prevRoutes[i].polyline.length !== nextRoutes[i].polyline.length
    ) {
      return false;
    }
  }

  return true;
}

function VietnamCorridorMapInner({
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
  scrollZoom = true,
}: VietnamCorridorMapProps) {
  const { isDark } = useTheme();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const mapReadyRef = useRef(false);
  const lastCameraSigRef = useRef<string>('');
  const cameraViewRef = useRef<{ center: [number, number]; zoom: number } | null>(null);
  const dynamicMarkersRef = useRef<maplibregl.Marker[]>([]);
  const truckMarkerRef = useRef<maplibregl.Marker | null>(null);
  const truckLabelRef = useRef<HTMLSpanElement | null>(null);
  const sovereigntyMarkersRef = useRef<maplibregl.Marker[]>([]);
  const onSelectRouteRef = useRef(onSelectRoute);
  onSelectRouteRef.current = onSelectRoute;

  const [webglReady, setWebglReady] = useState(true);
  const [mapReady, setMapReady] = useState(false);

  const baseSingleCorridorPoints = useMemo<RoutePoint[]>(() => {
    if (activePolyline && activePolyline.length >= 2) {
      return activePolyline;
    }
    return buildVietnamCorridorPolyline(originPoint, destPoint, 'CT01');
  }, [activePolyline, originPoint, destPoint]);

  const singleCorridorPoints = useRealRoadPolyline(
    originPoint,
    destPoint,
    baseSingleCorridorPoints,
    'CT01',
    !(routes && routes.length > 0),
  );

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

  const cameraSignature = useMemo(() => {
    const routeSig =
      routes && routes.length > 0
        ? routes.map((r) => r.id).join('|')
        : 'single';
    return `${originPoint[0].toFixed(4)},${originPoint[1].toFixed(4)}->${destPoint[0].toFixed(4)},${destPoint[1].toFixed(4)}:${routeSig}`;
  }, [originPoint, destPoint, routes]);

  // Initialize MapLibre GL base map with inline Light/Dark raster style
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    setWebglReady(true);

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
    mapReadyRef.current = false;
    if (!cameraViewRef.current) {
      lastCameraSigRef.current = '';
    } else {
      lastCameraSigRef.current = '';
    }
    setMapReady(false);

    try {
      const savedCam = cameraViewRef.current;
      const map = new maplibregl.Map({
        container: el,
        style: getMapStyle(isDark),
        center: savedCam?.center ?? [107.6, 15.8],
        zoom: savedCam?.zoom ?? 4.5,
        minZoom: 3.2,
        maxZoom: 16,
        fadeDuration: 0,
        renderWorldCopies: false,
        maxTileCacheSize: 180,
        cancelPendingTileRequestsWhileZooming: false,
        scrollZoom,
        maxBounds: [
          [85.0, 2.0],
          [132.0, 29.0],
        ],
        attributionControl: false,
      });

      map.on('moveend', () => {
        if (cancelled) return;
        const c = map.getCenter();
        cameraViewRef.current = {
          center: [c.lng, c.lat],
          zoom: map.getZoom(),
        };
      });

      map.on('error', (ev) => {
        const msg = String((ev as { error?: { message?: string } })?.error?.message || '');
        if (
          !cancelled &&
          !mapReadyRef.current &&
          !/abort|tile|glyph|font|network|failed to fetch/i.test(msg)
        ) {
          setWebglReady(false);
        }
      });

      map.on('load', () => {
        if (cancelled) return;
        mapReadyRef.current = true;

        const style = map.getStyle();
        for (const layer of style.layers ?? []) {
          if (
            (layer.type === 'symbol' &&
              (layer.id.includes('place_country') ||
                layer.id.includes('place_continent') ||
                layer.id.includes('water') ||
                layer.id.includes('poi'))) ||
            layer.id.includes('building')
          ) {
            try {
              map.setLayoutProperty(layer.id, 'visibility', 'none');
            } catch {
              // ignore non-existent property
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
            'line-color': isDark ? '#94A3B8' : '#64748B',
            'line-width': 3,
            'line-dasharray': [2, 1.5],
            'line-opacity': 0.85,
          },
        });

        map.addLayer({
          id: 'corridor-routes-casing',
          type: 'line',
          source: 'corridor-routes',
          filter: ['==', ['get', 'selected'], 1],
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: {
            'line-color': isDark ? '#0F172A' : '#FFFFFF',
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
          labelEl.style.color = isDark
            ? lbl.kind === 'SEA'
              ? '#7DD3FC'
              : '#93C5FD'
            : lbl.kind === 'SEA'
              ? '#0369A1'
              : '#0F4C81';
          labelEl.style.textShadow = isDark
            ? '0 1px 4px rgba(11,17,32,0.95), 0 0 6px rgba(11,17,32,0.95)'
            : '0 1px 3px rgba(255,255,255,0.95), 0 0 5px rgba(255,255,255,0.95)';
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
        mapReadyRef.current = false;
        sovereigntyMarkersRef.current.forEach((m) => m.remove());
        sovereigntyMarkersRef.current = [];
        dynamicMarkersRef.current.forEach((m) => m.remove());
        dynamicMarkersRef.current = [];
        truckMarkerRef.current?.remove();
        truckMarkerRef.current = null;
        truckLabelRef.current = null;
        map.remove();
        mapRef.current = null;
      };
    } catch {
      setWebglReady(false);
    }
    return () => {
      cancelled = true;
    };
  }, [scrollZoom, isDark]);

  // Keep GeoJSON routes, pins, and camera synced cleanly when coordinates actually change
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
                pts[1]?.[0] ?? originPoint[0],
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
          isSelected ? '#EA580C' : isDark ? '#475569' : '#CBD5E1'
        };background:${
          isSelected ? '#F97316' : isDark ? '#1E293B' : '#FFFFFF'
        };color:${
          isSelected || isDark ? '#F8FAFC' : '#0F172A'
        };box-shadow:0 2px 6px rgba(15,23,42,0.22);cursor:pointer;`;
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

    // Origin & Destination markers (static endpoints separated from live truck GPS updates)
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

    // Fit camera ONLY when the corridor endpoints / routes genuinely changed (no jarring resets on pill click or unrelated renders)
    if (lastCameraSigRef.current === cameraSignature) {
      return;
    }
    const isInitialFit = lastCameraSigRef.current === '';
    lastCameraSigRef.current = cameraSignature;

    const bounds = new maplibregl.LngLatBounds();
    routeFeatureCollection.features.forEach((f) => {
      f.geometry.coordinates.forEach((c) => bounds.extend(c as [number, number]));
    });
    bounds.extend(originPoint);
    bounds.extend(destPoint);

    const sameSpot =
      Math.abs(originPoint[0] - destPoint[0]) < 0.08 &&
      Math.abs(originPoint[1] - destPoint[1]) < 0.08;

    const animDuration = isInitialFit ? 0 : 280;
    if (sameSpot) {
      map.easeTo({
        center: originPoint,
        zoom: 11.2,
        duration: animDuration,
      });
    } else {
      map.fitBounds(bounds, {
        padding: { top: 46, bottom: 72, left: 48, right: 86 },
        maxZoom: 11,
        duration: animDuration,
      });
    }
  }, [
    webglReady,
    mapReady,
    cameraSignature,
    routeFeatureCollection,
    routes,
    selectedRouteId,
    originPoint,
    destPoint,
    originName,
    destName,
    isDark,
  ]);

  // Smooth real-time GPS truck marker update without rebuilding routes or resetting camera
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !webglReady || !mapReady) return;

    if (!truckMarker) {
      truckMarkerRef.current?.remove();
      truckMarkerRef.current = null;
      truckLabelRef.current = null;
      return;
    }

    if (truckMarkerRef.current && truckLabelRef.current) {
      truckMarkerRef.current.setLngLat(truckMarker.point);
      truckLabelRef.current.textContent = truckMarker.label;
      return;
    }

    const trEl = document.createElement('div');
    trEl.style.cssText =
      'display:flex;align-items:center;gap:6px;pointer-events:none;';

    const dotEl = document.createElement('div');
    dotEl.style.cssText =
      'width:14px;height:14px;border-radius:999px;background:#F97316;border:2.5px solid #fff;box-shadow:0 0 0 6px rgba(249,115,22,.28);';

    const labelEl = document.createElement('span');
    labelEl.style.cssText =
      'background:#0F4C81;color:#fff;padding:3px 9px;border-radius:999px;font-size:10px;font-weight:700;white-space:nowrap;box-shadow:0 2px 6px rgba(15,23,42,.2);';
    labelEl.textContent = truckMarker.label;

    trEl.appendChild(dotEl);
    trEl.appendChild(labelEl);

    const mk = new maplibregl.Marker({ element: trEl, anchor: 'left' })
      .setLngLat(truckMarker.point)
      .addTo(map);
    truckMarkerRef.current = mk;
    truckLabelRef.current = labelEl;
  }, [truckMarker, webglReady, mapReady]);

  // SVG vector fallback geometry (for jsdom Vitest / GPU-less headless mode)
  const width = 640;
  const height = 520;
  const box: MapViewportBox = FULL_VN_VIEWBOX;

  const [ox, oy] = projectPoint(originPoint[0], originPoint[1], width, height, box);
  const [dx, dy] = projectPoint(destPoint[0], destPoint[1], width, height, box);

  return (
    <div
      className={`relative w-full overflow-hidden rounded-xl border border-[#E2E8F0] dark:border-slate-700 ${isDark ? 'bg-[#0B192C]' : 'bg-[#E8F4FA]'} ${heightClass}`}
      data-testid="vietnam-corridor-map"
      data-map-theme={isDark ? 'dark' : 'light'}
    >
      <div
        ref={containerRef}
        className={`h-full w-full ${webglReady ? 'block' : 'hidden'}`}
      />

      {webglReady && (
        <div className="absolute top-2.5 right-2.5 z-10 flex flex-col overflow-hidden rounded-lg border border-[#E2E8F0] bg-white/95 shadow-xs dark:border-slate-700 dark:bg-[#111827]/95">
          <button
            type="button"
            onClick={() => mapRef.current?.zoomIn({ duration: 220 })}
            aria-label="Phóng to bản đồ tuyến"
            className="flex h-7 w-7 items-center justify-center border-b border-[#E2E8F0] text-[#334155] hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => mapRef.current?.zoomOut({ duration: 220 })}
            aria-label="Thu nhỏ bản đồ tuyến"
            className="flex h-7 w-7 items-center justify-center text-[#334155] hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {!webglReady && (
        <svg
          viewBox={`0 0 ${width} ${height}`}
          preserveAspectRatio="xMidYMid meet"
          className="h-full w-full"
        >
          <VietnamSovereigntyLayer
            width={width}
            height={height}
            box={box}
            isDark={isDark}
          />

          {/* Single corridor mode */}
          {!routes?.length && (
            <>
              <path
                d={polygonToPath(singleCorridorPoints, width, height, box, false)}
                fill="none"
                stroke={isDark ? '#0F172A' : '#FFFFFF'}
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
                    fill={isSelected ? '#F97316' : isDark ? '#1E293B' : '#FFFFFF'}
                    stroke={isSelected ? '#EA580C' : isDark ? '#475569' : '#CBD5E1'}
                  />
                  <text
                    y={3}
                    textAnchor="middle"
                    fill={isSelected || isDark ? '#F8FAFC' : '#0F172A'}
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

export const VietnamCorridorMap = memo(
  VietnamCorridorMapInner,
  areCorridorPropsEqual,
);
