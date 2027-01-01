import { memo, useEffect, useMemo, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import Supercluster from 'supercluster';
import { Navigation, Plus, Minus, X } from 'lucide-react';
import type { Hub } from '../../types/domain';
import { useTheme } from '../../store/ThemeContext';
import { getMapStyle } from './mapStyles';
import {
  HOANG_SA_ISLANDS,
  TRUONG_SA_ISLANDS,
  VIETNAM_SOVEREIGNTY_LABELS,
} from '../../data/vietnamMapGeo';
import {
  FULL_VN_VIEWBOX,
  projectPoint,
  VietnamSovereigntyLayer,
  type MapViewportBox,
} from './VietnamSvgBase';

const VN_VIEW_BOUNDS: [[number, number], [number, number]] = [
  [102.1, 8.4],
  [114.6, 23.4],
];

interface HubPointProps {
  hubId: string;
  matched: boolean;
}

interface VietnamHubMapProps {
  allHubs: Hub[];
  filteredHubIds: Set<string>;
  selectedHubId: string | null;
  onSelectHub: (hubId: string | null) => void;
  userLocation?: { lat: number; lng: number } | null;
  mode?: 'ghn' | 'admin';
  leftOverlayPadding?: number;
  scrollZoom?: boolean;
}

function buildTeardropImageData(
  fillHex: string,
  opacity: number,
): ImageData | null {
  const canvas = document.createElement('canvas');
  canvas.width = 60;
  canvas.height = 76;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.globalAlpha = opacity;
  ctx.shadowColor = 'rgba(15, 23, 42, 0.28)';
  ctx.shadowBlur = 4;
  ctx.shadowOffsetY = 2;

  ctx.beginPath();
  ctx.moveTo(30, 3);
  ctx.bezierCurveTo(15.64, 3, 4, 14.64, 4, 29);
  ctx.bezierCurveTo(4, 48.5, 30, 71, 30, 71);
  ctx.bezierCurveTo(30, 71, 56, 48.5, 56, 29);
  ctx.bezierCurveTo(56, 14.64, 44.36, 3, 30, 3);
  ctx.closePath();
  ctx.fillStyle = fillHex;
  ctx.fill();

  ctx.shadowColor = 'transparent';
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#FFFFFF';
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(30, 29, 9, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();

  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

function registerPinIcons(map: maplibregl.Map): void {
  const specs: Array<[string, string, number]> = [
    ['pin-orange', '#F97316', 1],
    ['pin-orange-dim', '#F97316', 0.45],
    ['pin-navy', '#0F4C81', 1],
    ['pin-navy-dim', '#0F4C81', 0.45],
  ];
  for (const [id, color, opacity] of specs) {
    if (map.hasImage(id)) continue;
    const img = buildTeardropImageData(color, opacity);
    if (img) {
      map.addImage(id, img, { pixelRatio: 2 });
    }
  }
}

function googleMapsDirectionUrl(hub: Hub): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${hub.lat},${hub.lng}`;
}

function VietnamHubMapInner({
  allHubs,
  filteredHubIds,
  selectedHubId,
  onSelectHub,
  userLocation = null,
  mode = 'ghn',
  leftOverlayPadding,
  scrollZoom = true,
}: VietnamHubMapProps) {
  const { isDark } = useTheme();
  const effectiveLeftPadding = leftOverlayPadding ?? (mode === 'admin' ? 0 : 396);
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const sovereigntyMarkersRef = useRef<maplibregl.Marker[]>([]);
  const userMarkerRef = useRef<maplibregl.Marker | null>(null);
  const styleLoadedRef = useRef(false);
  const wasFilteringRef = useRef(false);
  const cameraViewRef = useRef<{ center: [number, number]; zoom: number } | null>(null);
  const onSelectHubRef = useRef(onSelectHub);
  onSelectHubRef.current = onSelectHub;

  const [webglReady, setWebglReady] = useState(true);
  const [styleLoaded, setStyleLoaded] = useState(false);

  // State used ONLY by SVG fallback when WebGL is unavailable (e.g. jsdom Vitest)
  const [fallbackZoom, setFallbackZoom] = useState(5.6);
  const [fallbackCenter, setFallbackCenter] = useState<[number, number]>([
    107.8, 15.8,
  ]);

  const selectedHub = useMemo(
    () => allHubs.find((h) => h.id === selectedHubId) ?? null,
    [allHubs, selectedHubId],
  );

  const isFiltering = filteredHubIds.size < allHubs.length;

  const hubGeoJson = useMemo(() => {
    const sourceHubs = isFiltering
      ? allHubs.filter((h) => filteredHubIds.has(h.id))
      : allHubs;
    return {
      type: 'FeatureCollection' as const,
      features: sourceHubs.map((h) => {
        const matched = filteredHubIds.has(h.id);
        const isNavy = mode === 'admin' && h.hubType === 'PROVINCIAL_HUB';
        const iconKey = isNavy
          ? matched
            ? 'pin-navy'
            : 'pin-navy-dim'
          : matched
            ? 'pin-orange'
            : 'pin-orange-dim';
        return {
          type: 'Feature' as const,
          geometry: {
            type: 'Point' as const,
            coordinates: [h.lng, h.lat] as [number, number],
          },
          properties: {
            hubId: h.id,
            iconKey,
            active: h.id === selectedHubId ? 1 : 0,
          },
        };
      }),
    };
  }, [allHubs, filteredHubIds, isFiltering, mode, selectedHubId]);

  const hubGeoJsonRef = useRef(hubGeoJson);
  hubGeoJsonRef.current = hubGeoJson;

  // Initialize MapLibre GL + inline Light/Dark raster styles + GPU-clustered hub layers
  useEffect(() => {
    const el = mapContainerRef.current;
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
    styleLoadedRef.current = false;
    setStyleLoaded(false);

    try {
      const savedCamera = cameraViewRef.current;
      const map = new maplibregl.Map({
        container: el,
        style: getMapStyle(isDark),
        center: savedCamera?.center ?? [107.6, 15.8],
        zoom: savedCamera?.zoom ?? 4.5,
        minZoom: 3.5,
        maxZoom: 17,
        fadeDuration: 0,
        renderWorldCopies: false,
        maxTileCacheSize: 220,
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
        // Only fall back to SVG on non-transient fatal style init failures
        const msg = String((ev as { error?: { message?: string } })?.error?.message || '');
        if (
          !cancelled &&
          !styleLoadedRef.current &&
          !/abort|tile|glyph|font|network|failed to fetch/i.test(msg)
        ) {
          setWebglReady(false);
        }
      });

      map.on('load', () => {
        if (cancelled) return;
        styleLoadedRef.current = true;
        setStyleLoaded(true);

        // Suppress foreign country / continent / generic marine clutter while keeping Vietnamese city names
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

        registerPinIcons(map);

        map.addSource('vn-sovereignty-labels', {
          type: 'geojson',
          data: {
            type: 'FeatureCollection',
            features: [
              ...[...HOANG_SA_ISLANDS, ...TRUONG_SA_ISLANDS].map((isl) => ({
                type: 'Feature' as const,
                properties: { kind: 'ISLAND' },
                geometry: {
                  type: 'Point' as const,
                  coordinates: [isl.lng, isl.lat],
                },
              })),
            ],
          },
        });

        map.addLayer({
          id: 'vn-archipelago-dots',
          type: 'circle',
          source: 'vn-sovereignty-labels',
          filter: ['==', ['get', 'kind'], 'ISLAND'],
          paint: {
            'circle-radius': 3,
            'circle-color': '#64748B',
            'circle-stroke-width': 1,
            'circle-stroke-color': '#FFFFFF',
          },
        });

        // GPU-accelerated clustered GeoJSON source for all nationwide hubs (zero DOM marker churn on pan/zoom)
        map.addSource('hubs-source', {
          type: 'geojson',
          data: hubGeoJsonRef.current,
          cluster: true,
          clusterMaxZoom: 12,
          clusterRadius: 42,
        });

        map.addLayer({
          id: 'hub-clusters-halo',
          type: 'circle',
          source: 'hubs-source',
          filter: ['has', 'point_count'],
          paint: {
            'circle-color': '#F97316',
            'circle-opacity': 0.24,
            'circle-radius': ['step', ['get', 'point_count'], 23, 30, 27, 100, 31],
          },
        });

        map.addLayer({
          id: 'hub-clusters-circle',
          type: 'circle',
          source: 'hubs-source',
          filter: ['has', 'point_count'],
          paint: {
            'circle-color': '#F97316',
            'circle-radius': ['step', ['get', 'point_count'], 17, 30, 20, 100, 23],
            'circle-stroke-width': 2,
            'circle-stroke-color': '#FFFFFF',
          },
        });

        map.addLayer({
          id: 'hub-clusters-count',
          type: 'symbol',
          source: 'hubs-source',
          filter: ['has', 'point_count'],
          layout: {
            'text-field': ['get', 'point_count_abbreviated'],
            'text-font': ['Montserrat SemiBold'],
            'text-size': 13,
            'text-allow-overlap': true,
          },
          paint: {
            'text-color': '#FFFFFF',
          },
        });

        map.addLayer({
          id: 'hub-unclustered-pins',
          type: 'symbol',
          source: 'hubs-source',
          filter: ['!', ['has', 'point_count']],
          layout: {
            'icon-image': ['get', 'iconKey'],
            'icon-size': ['case', ['==', ['get', 'active'], 1], 1.16, 0.9],
            'icon-anchor': 'bottom',
            'icon-allow-overlap': true,
            'icon-ignore-placement': true,
          },
        });

        map.on('click', 'hub-clusters-circle', (e) => {
          const feature = e.features?.[0];
          const clusterId = feature?.properties?.cluster_id as number | undefined;
          const src = map.getSource('hubs-source') as
            | maplibregl.GeoJSONSource
            | undefined;
          if (
            clusterId === undefined ||
            !src ||
            feature?.geometry.type !== 'Point'
          ) {
            return;
          }
          const coords = feature.geometry.coordinates as [number, number];
          src
            .getClusterExpansionZoom(clusterId)
            .then((zoom) => {
              if (!cancelled) {
                map.easeTo({
                  center: coords,
                  zoom: Math.min(zoom, 14),
                  duration: 380,
                });
              }
            })
            .catch(() => {
              // ignore stale cluster click
            });
        });

        map.on('click', 'hub-unclustered-pins', (e) => {
          const hubId = e.features?.[0]?.properties?.hubId as string | undefined;
          if (hubId) {
            onSelectHubRef.current(hubId);
          }
        });

        for (const layerId of ['hub-clusters-circle', 'hub-unclustered-pins']) {
          map.on('mouseenter', layerId, () => {
            map.getCanvas().style.cursor = 'pointer';
          });
          map.on('mouseleave', layerId, () => {
            map.getCanvas().style.cursor = '';
          });
        }

        // 6 static geo-anchored Vietnamese sovereignty & sea labels (rendered once on load)
        sovereigntyMarkersRef.current.forEach((m) => m.remove());
        sovereigntyMarkersRef.current = VIETNAM_SOVEREIGNTY_LABELS.map((lbl) => {
          const labelEl = document.createElement('div');
          labelEl.style.pointerEvents = 'none';
          labelEl.style.userSelect = 'none';
          labelEl.style.whiteSpace = 'nowrap';
          labelEl.style.fontFamily = 'Inter, sans-serif';
          labelEl.style.fontWeight = lbl.kind === 'COUNTRY' ? '800' : '700';
          labelEl.style.fontSize =
            lbl.kind === 'COUNTRY'
              ? '13px'
              : lbl.kind === 'SEA'
                ? '11px'
                : '11.5px';
          labelEl.style.fontStyle = lbl.kind === 'SEA' ? 'italic' : 'normal';
          labelEl.style.letterSpacing = lbl.kind === 'COUNTRY' ? '0.08em' : '0.02em';
          labelEl.style.color = isDark
            ? lbl.kind === 'SEA'
              ? '#7DD3FC'
              : '#93C5FD'
            : lbl.kind === 'SEA'
              ? '#0369A1'
              : '#0F4C81';
          labelEl.style.textShadow = isDark
            ? '0 1px 4px rgba(11,17,32,0.95), 0 0 6px rgba(11,17,32,0.95)'
            : '0 1px 3px rgba(255,255,255,0.95), 0 0 6px rgba(255,255,255,0.95)';
          labelEl.textContent = lbl.text;
          return new maplibregl.Marker({ element: labelEl, anchor: 'center' })
            .setLngLat([lbl.lng, lbl.lat])
            .addTo(map);
        });

        // Frame all of Vietnam + Hoang Sa + Truong Sa only when no saved camera state exists
        if (!cameraViewRef.current) {
          map.fitBounds(VN_VIEW_BOUNDS, {
            padding: {
              left: effectiveLeftPadding > 0 ? Math.min(effectiveLeftPadding + 16, 408) : 24,
              top: 20,
              bottom: 20,
              right: 20,
            },
            duration: 0,
          });
        }
      });

      mapRef.current = map;
      return () => {
        cancelled = true;
        styleLoadedRef.current = false;
        sovereigntyMarkersRef.current.forEach((m) => m.remove());
        sovereigntyMarkersRef.current = [];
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

  // Push updated GeoJSON data directly into MapLibre GPU worker (<1ms, no DOM churn)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !webglReady || !styleLoaded) return;
    const src = map.getSource('hubs-source') as
      | maplibregl.GeoJSONSource
      | undefined;
    if (src) {
      src.setData(hubGeoJson);
    }
  }, [hubGeoJson, webglReady, styleLoaded]);

  // Smoothly pan camera to selected hub or filtered province bounds
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !webglReady || !styleLoaded) return;

    if (selectedHub) {
      map.easeTo({
        center: [selectedHub.lng, selectedHub.lat],
        zoom: Math.max(map.getZoom(), 11.8),
        padding: { left: effectiveLeftPadding, top: 40, bottom: 40, right: 40 },
        duration: 420,
      });
      return;
    }

    if (isFiltering && filteredHubIds.size > 0) {
      wasFilteringRef.current = true;
      const matched = allHubs.filter((h) => filteredHubIds.has(h.id));
      if (matched.length === 1) {
        map.easeTo({
          center: [matched[0].lng, matched[0].lat],
          zoom: 11.8,
          padding: { left: effectiveLeftPadding, top: 40, bottom: 40, right: 40 },
          duration: 420,
        });
      } else if (matched.length > 1) {
        const bounds = new maplibregl.LngLatBounds();
        matched.forEach((h) => bounds.extend([h.lng, h.lat]));
        map.fitBounds(bounds, {
          padding: {
            left: effectiveLeftPadding + 32,
            top: 56,
            bottom: 56,
            right: 56,
          },
          maxZoom: 12,
          duration: 420,
        });
      }
    } else if (!isFiltering && wasFilteringRef.current) {
      wasFilteringRef.current = false;
      map.fitBounds(VN_VIEW_BOUNDS, {
        padding: {
          left: effectiveLeftPadding > 0 ? Math.min(effectiveLeftPadding + 16, 408) : 24,
          top: 20,
          bottom: 20,
          right: 20,
        },
        duration: 420,
      });
    }
  }, [
    selectedHub,
    webglReady,
    styleLoaded,
    effectiveLeftPadding,
    isFiltering,
    filteredHubIds,
    allHubs,
  ]);

  // User GPS dot on MapLibre
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !webglReady || !styleLoaded) return;
    if (userMarkerRef.current) {
      userMarkerRef.current.remove();
      userMarkerRef.current = null;
    }
    if (userLocation) {
      const wrap = document.createElement('div');
      wrap.style.cssText = 'display:flex;align-items:center;gap:6px;pointer-events:none;';
      wrap.innerHTML =
        '<div style="width:14px;height:14px;border-radius:999px;background:#0F62FE;border:3px solid #fff;box-shadow:0 0 0 8px rgba(15,98,254,.25);"></div><span style="background:#0F62FE;color:#fff;padding:2px 8px;border-radius:999px;font-size:10.5px;font-weight:700;white-space:nowrap;box-shadow:0 2px 6px rgba(15,23,42,.22);">Vị trí của bạn</span>';
      userMarkerRef.current = new maplibregl.Marker({ element: wrap, anchor: 'left' })
        .setLngLat([userLocation.lng, userLocation.lat])
        .addTo(map);
      map.easeTo({
        center: [userLocation.lng, userLocation.lat],
        zoom: 13,
        padding: { left: effectiveLeftPadding, top: 40, bottom: 40, right: 40 },
        duration: 420,
      });
    }
  }, [userLocation, webglReady, styleLoaded, effectiveLeftPadding]);

  // Supercluster + SVG fallback ONLY when WebGL is inactive (jsdom unit tests / GPU-less headless)
  const svgWidth = 1000;
  const svgHeight = 760;
  const activeBox: MapViewportBox = useMemo(() => {
    if (webglReady || fallbackZoom <= 6.2) return FULL_VN_VIEWBOX;
    const spanLng = Math.max(0.18, 15 / Math.pow(1.65, fallbackZoom - 5.5));
    const spanLat = spanLng * (svgHeight / svgWidth) * 1.1;
    const cLng = selectedHub ? selectedHub.lng : fallbackCenter[0];
    const cLat = selectedHub ? selectedHub.lat : fallbackCenter[1];
    return {
      minLng: cLng - spanLng * 0.65,
      maxLng: cLng + spanLng * 0.35,
      minLat: cLat - spanLat / 2,
      maxLat: cLat + spanLat / 2,
    };
  }, [webglReady, fallbackZoom, fallbackCenter, selectedHub]);

  const fallbackClusterIndex = useMemo(() => {
    if (webglReady) return null;
    const sc = new Supercluster<HubPointProps>({ radius: 52, maxZoom: 13 });
    const sourceHubs = isFiltering
      ? allHubs.filter((h) => filteredHubIds.has(h.id))
      : allHubs;
    sc.load(
      sourceHubs.map((h) => ({
        type: 'Feature' as const,
        geometry: {
          type: 'Point' as const,
          coordinates: [h.lng, h.lat] as [number, number],
        },
        properties: {
          hubId: h.id,
          matched: filteredHubIds.has(h.id),
        },
      })),
    );
    return sc;
  }, [webglReady, allHubs, filteredHubIds, isFiltering]);

  const fallbackClusters = useMemo(() => {
    if (webglReady || !fallbackClusterIndex) return [];
    const bbox: [number, number, number, number] = [
      activeBox.minLng,
      activeBox.minLat,
      activeBox.maxLng,
      activeBox.maxLat,
    ];
    return fallbackClusterIndex.getClusters(bbox, Math.floor(fallbackZoom));
  }, [webglReady, fallbackClusterIndex, activeBox, fallbackZoom]);

  const handleZoomIn = () => {
    if (webglReady && mapRef.current) {
      mapRef.current.zoomIn({ duration: 220 });
    } else {
      setFallbackZoom((z) => Math.min(14, z + 1.2));
    }
  };

  const handleZoomOut = () => {
    if (webglReady && mapRef.current) {
      mapRef.current.zoomOut({ duration: 220 });
    } else {
      setFallbackZoom((z) => {
        const next = Math.max(5.5, z - 1.2);
        if (next <= 6.2) setFallbackCenter([107.8, 15.8]);
        return next;
      });
    }
  };

  return (
    <div
      className={`relative h-full w-full overflow-hidden ${isDark ? 'bg-[#0B192C]' : 'bg-[#E8F4FA]'}`}
      data-testid="vietnam-hub-map"
      data-map-theme={isDark ? 'dark' : 'light'}
    >
      {/* MapLibre container (active when WebGL is available) */}
      <div
        ref={mapContainerRef}
        className={`h-full w-full ${webglReady ? 'block' : 'hidden'}`}
      />

      {/* Offline / No-WebGL SVG GeoJSON Fallback preserving identical GHN UX */}
      {!webglReady && (
        <div
          className={`relative h-full w-full ${isDark ? 'bg-[#0B192C]' : 'bg-[#E0F2FE]'}`}
        >
          <svg
            viewBox={`0 0 ${svgWidth} ${svgHeight}`}
            preserveAspectRatio="xMidYMid slice"
            className="h-full w-full"
            onClick={() => onSelectHub(null)}
          >
            <VietnamSovereigntyLayer
              width={svgWidth}
              height={svgHeight}
              box={activeBox}
              showBackbone={true}
              isDark={isDark}
            />

            {userLocation &&
              (() => {
                const [ux, uy] = projectPoint(
                  userLocation.lng,
                  userLocation.lat,
                  svgWidth,
                  svgHeight,
                  activeBox,
                );
                return (
                  <g>
                    <circle cx={ux} cy={uy} r={14} fill="#0F62FE" fillOpacity="0.2" />
                    <circle
                      cx={ux}
                      cy={uy}
                      r={6}
                      fill="#0F62FE"
                      stroke="#FFFFFF"
                      strokeWidth="2.5"
                    />
                  </g>
                );
              })()}

            {fallbackClusters.map((item) => {
              const [lng, lat] = item.geometry.coordinates;
              const [x, y] = projectPoint(
                lng,
                lat,
                svgWidth,
                svgHeight,
                activeBox,
              );
              const props = item.properties as {
                cluster?: boolean;
                cluster_id?: number;
                point_count?: number;
                hubId?: string;
              };
              if (props.cluster) {
                return (
                  <g
                    key={`cl-${props.cluster_id}`}
                    transform={`translate(${x}, ${y})`}
                    className="cursor-pointer"
                    onClick={(e) => {
                      e.stopPropagation();
                      setFallbackCenter([lng, lat]);
                      setFallbackZoom((z) => Math.min(13, z + 2));
                    }}
                  >
                    <circle r={20} fill="#F97316" fillOpacity="0.25" />
                    <circle
                      r={14}
                      fill="#F97316"
                      stroke="#FFFFFF"
                      strokeWidth="2"
                    />
                    <text
                      y={4}
                      textAnchor="middle"
                      fill="#FFFFFF"
                      fontSize="11"
                      fontWeight="700"
                    >
                      {props.point_count}
                    </text>
                  </g>
                );
              }

              const hub = allHubs.find((h) => h.id === props.hubId);
              if (!hub) return null;
              const matched = filteredHubIds.has(hub.id);
              const active = hub.id === selectedHubId;
              const fill =
                mode === 'admin' && hub.hubType === 'PROVINCIAL_HUB'
                  ? '#0F4C81'
                  : '#F97316';
              const scale = active ? 1.25 : 0.92;
              return (
                <g
                  key={hub.id}
                  transform={`translate(${x}, ${y}) scale(${scale})`}
                  opacity={matched ? 1 : 0.45}
                  className="cursor-pointer"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectHub(hub.id);
                  }}
                >
                  <path
                    d="M0 -24 C-6 -24 -10 -19.5 -10 -14 C-10 -6.5 0 0 0 0 C0 0 10 -6.5 10 -14 C10 -19.5 6 -24 0 -24 Z"
                    fill={fill}
                    stroke="#FFFFFF"
                    strokeWidth="1.2"
                  />
                  <circle cx={0} cy={-14} r={3.5} fill="#FFFFFF" />
                </g>
              );
            })}
          </svg>
        </div>
      )}

      {/* Top-Right Zoom Controls ONLY (strictly matching GHN) */}
      <div className="absolute top-4 right-4 z-10 flex flex-col overflow-hidden rounded-lg border border-[#E4E4E7] bg-white shadow-md dark:border-slate-700 dark:bg-[#111827]">
        <button
          type="button"
          onClick={handleZoomIn}
          aria-label="Phóng to bản đồ"
          className="flex h-9 w-9 items-center justify-center border-b border-[#E4E4E7] text-[#18181B] hover:bg-slate-50 dark:border-slate-700 dark:text-slate-100 dark:hover:bg-slate-800"
        >
          <Plus className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={handleZoomOut}
          aria-label="Thu nhỏ bản đồ"
          className="flex h-9 w-9 items-center justify-center text-[#18181B] hover:bg-slate-50 dark:text-slate-100 dark:hover:bg-slate-800"
        >
          <Minus className="h-4 w-4" />
        </button>
      </div>

      {/* Detail Popup when a Hub is active */}
      {selectedHub && (
        <div
          className="absolute right-16 top-20 z-20 w-[290px] rounded-xl border border-[#E4E4E7] bg-white p-4 shadow-xl dark:border-slate-700 dark:bg-[#111827]"
          role="dialog"
          aria-label={selectedHub.name}
        >
          <button
            type="button"
            onClick={() => onSelectHub(null)}
            aria-label="Đóng thông tin bưu cục"
            className="absolute top-2.5 right-2.5 rounded-md p-1 text-[#71717A] hover:bg-slate-100 hover:text-[#18181B] dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
          <h4 className="pr-6 text-sm font-bold text-[#18181B] dark:text-slate-100">
            {selectedHub.name}
          </h4>
          <p className="mt-1.5 text-xs leading-relaxed text-[#52525B] dark:text-slate-300">
            {selectedHub.address}
          </p>
          <p className="mt-1 text-xs text-[#52525B] dark:text-slate-300">
            Giờ làm việc: {selectedHub.workingHours}
          </p>
          <a
            href={googleMapsDirectionUrl(selectedHub)}
            target="_blank"
            rel="noreferrer"
            className="mt-3 inline-flex items-center gap-1.5 text-xs font-bold text-[#C2410C] hover:underline dark:text-orange-400"
          >
            <Navigation className="h-3.5 w-3.5" />
            Chỉ đường
          </a>
        </div>
      )}
    </div>
  );
}

export const VietnamHubMap = memo(VietnamHubMapInner);
