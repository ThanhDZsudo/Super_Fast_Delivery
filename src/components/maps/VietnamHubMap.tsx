import { useEffect, useMemo, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import Supercluster from 'supercluster';
import { Navigation, Plus, Minus, X } from 'lucide-react';
import type { Hub } from '../../types/domain';
import {
  HOANG_SA_ISLANDS,
  PHU_QUOC_POLYGON,
  TRUONG_SA_ISLANDS,
  VIETNAM_BOUNDS,
  VIETNAM_EXPRESSWAY_BACKBONE,
  VIETNAM_MAINLAND_POLYGON,
  VIETNAM_SOVEREIGNTY_LABELS,
} from '../../data/vietnamMapGeo';
import {
  FULL_VN_VIEWBOX,
  projectPoint,
  VietnamSovereigntyLayer,
  type MapViewportBox,
} from './VietnamSvgBase';

const CARTO_VOYAGER_STYLE =
  'https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json';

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
}

function createTeardropSvg(color: string, active: boolean, dimmed: boolean): string {
  const scale = active ? 1.25 : 1;
  const opacity = dimmed ? 0.45 : 1;
  return `<div style="transform:scale(${scale});opacity:${opacity};transition:transform .15s ease,opacity .15s ease;cursor:pointer;filter:drop-shadow(0 2px 4px rgba(15,23,42,.28));">
    <svg width="26" height="34" viewBox="0 0 26 34" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M13 0C5.82 0 0 5.82 0 13C0 22.75 13 34 13 34C13 34 26 22.75 26 13C26 5.82 20.18 0 13 0Z" fill="${color}"/>
      <circle cx="13" cy="13" r="4.5" fill="#FFFFFF"/>
    </svg>
  </div>`;
}

function googleMapsDirectionUrl(hub: Hub): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${hub.lat},${hub.lng}`;
}

export function VietnamHubMap({
  allHubs,
  filteredHubIds,
  selectedHubId,
  onSelectHub,
  userLocation = null,
  mode = 'ghn',
  leftOverlayPadding = 396,
}: VietnamHubMapProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef<maplibregl.Marker[]>([]);
  const sovereigntyMarkersRef = useRef<maplibregl.Marker[]>([]);
  const userMarkerRef = useRef<maplibregl.Marker | null>(null);
  const wasFilteringRef = useRef(false);
  const [webglReady, setWebglReady] = useState(true);
  const [mapZoom, setMapZoom] = useState(5.6);
  const [mapCenter, setMapCenter] = useState<[number, number]>([107.8, 15.8]);
  const [styleLoaded, setStyleLoaded] = useState(false);

  const selectedHub = useMemo(
    () => allHubs.find((h) => h.id === selectedHubId) ?? null,
    [allHubs, selectedHubId],
  );

  // Supercluster index driven cleanly by active filter subset when filtering
  const isFiltering = filteredHubIds.size < allHubs.length;
  const clusterIndex = useMemo(() => {
    const sc = new Supercluster<HubPointProps>({
      radius: 52,
      maxZoom: 13,
    });
    const sourceHubs = isFiltering
      ? allHubs.filter((h) => filteredHubIds.has(h.id))
      : allHubs;
    const features = sourceHubs.map((h) => ({
      type: 'Feature' as const,
      geometry: {
        type: 'Point' as const,
        coordinates: [h.lng, h.lat] as [number, number],
      },
      properties: {
        hubId: h.id,
        matched: filteredHubIds.has(h.id),
      },
    }));
    sc.load(features);
    return sc;
  }, [allHubs, filteredHubIds, isFiltering]);

  // Initialize MapLibre GL + CARTO Voyager GL + Vietnam sovereignty overlays
  useEffect(() => {
    const el = mapContainerRef.current;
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
        zoom: 5.5,
        minZoom: 5,
        maxZoom: 17,
        maxBounds: [
          [VIETNAM_BOUNDS.minLng, VIETNAM_BOUNDS.minLat],
          [VIETNAM_BOUNDS.maxLng, VIETNAM_BOUNDS.maxLat],
        ],
        attributionControl: false,
      });

      map.on('error', () => {
        if (!cancelled && !styleLoaded) {
          // If external tile server is blocked offline, keep clean vector fallback active
          setWebglReady(false);
        }
      });

      map.on('load', () => {
        if (cancelled) return;
        setStyleLoaded(true);

        // Suppress foreign country / marine clutter labels from CARTO base style
        const style = map.getStyle();
        for (const layer of style.layers ?? []) {
          if (
            layer.id.includes('place_country') ||
            layer.id.includes('place_continent') ||
            layer.id.includes('water_name')
          ) {
            try {
              map.setLayoutProperty(layer.id, 'visibility', 'none');
            } catch {
              // ignore non-existent property
            }
          }
        }

        // Vietnam Border & Sovereignty GeoJSON Overlays
        map.addSource('vn-sovereignty-geo', {
          type: 'geojson',
          data: {
            type: 'FeatureCollection',
            features: [
              {
                type: 'Feature',
                properties: { kind: 'border' },
                geometry: {
                  type: 'Polygon',
                  coordinates: [VIETNAM_MAINLAND_POLYGON],
                },
              },
              {
                type: 'Feature',
                properties: { kind: 'border' },
                geometry: {
                  type: 'Polygon',
                  coordinates: [PHU_QUOC_POLYGON],
                },
              },
              {
                type: 'Feature',
                properties: { kind: 'highway' },
                geometry: {
                  type: 'LineString',
                  coordinates: VIETNAM_EXPRESSWAY_BACKBONE,
                },
              },
            ],
          },
        });

        map.addLayer({
          id: 'vn-land-outline',
          type: 'line',
          source: 'vn-sovereignty-geo',
          filter: ['==', ['get', 'kind'], 'border'],
          paint: {
            'line-color': '#94A3B8',
            'line-width': 1.4,
          },
        });

        map.addSource('vn-sovereignty-labels', {
          type: 'geojson',
          data: {
            type: 'FeatureCollection',
            features: [
              ...VIETNAM_SOVEREIGNTY_LABELS.map((l) => ({
                type: 'Feature' as const,
                properties: { label: l.text, kind: l.kind },
                geometry: { type: 'Point' as const, coordinates: [l.lng, l.lat] },
              })),
              ...[...HOANG_SA_ISLANDS, ...TRUONG_SA_ISLANDS].map((isl) => ({
                type: 'Feature' as const,
                properties: { label: isl.name, kind: 'ISLAND' },
                geometry: { type: 'Point' as const, coordinates: [isl.lng, isl.lat] },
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

        // Render geo-anchored DOM markers for Vietnamese sovereignty & sea labels
        // (avoids CARTO CDN 404 glyph requests on Vietnamese diacritics)
        sovereigntyMarkersRef.current.forEach((m) => m.remove());
        sovereigntyMarkersRef.current = VIETNAM_SOVEREIGNTY_LABELS.map((lbl) => {
          const el = document.createElement('div');
          el.style.pointerEvents = 'none';
          el.style.userSelect = 'none';
          el.style.whiteSpace = 'nowrap';
          el.style.fontFamily = 'Inter, sans-serif';
          el.style.fontWeight = lbl.kind === 'COUNTRY' ? '800' : '700';
          el.style.fontSize =
            lbl.kind === 'COUNTRY'
              ? '13px'
              : lbl.kind === 'SEA'
                ? '11px'
                : '11.5px';
          el.style.fontStyle = lbl.kind === 'SEA' ? 'italic' : 'normal';
          el.style.letterSpacing = lbl.kind === 'COUNTRY' ? '0.08em' : '0.02em';
          el.style.color = lbl.kind === 'SEA' ? '#0369A1' : '#0F4C81';
          el.style.textShadow =
            '0 1px 3px rgba(255,255,255,0.95), 0 0 6px rgba(255,255,255,0.95)';
          el.textContent = lbl.text;
          return new maplibregl.Marker({ element: el, anchor: 'center' })
            .setLngLat([lbl.lng, lbl.lat])
            .addTo(map);
        });
      });

      const syncViewport = () => {
        if (cancelled) return;
        const c = map.getCenter();
        setMapZoom(map.getZoom());
        setMapCenter([c.lng, c.lat]);
      };
      map.on('moveend', syncViewport);
      map.on('zoomend', syncViewport);

      mapRef.current = map;
      return () => {
        cancelled = true;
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
  }, []);

  // Fly to selected hub or fit filtered province hubs in MapLibre
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !webglReady) return;

    if (selectedHub) {
      map.flyTo({
        center: [selectedHub.lng, selectedHub.lat],
        zoom: Math.max(map.getZoom(), 12.5),
        padding: { left: leftOverlayPadding, top: 40, bottom: 40, right: 40 },
        duration: 250,
      });
      return;
    }

    if (isFiltering && filteredHubIds.size > 0) {
      wasFilteringRef.current = true;
      const matched = allHubs.filter((h) => filteredHubIds.has(h.id));
      if (matched.length === 1) {
        map.flyTo({
          center: [matched[0].lng, matched[0].lat],
          zoom: 12,
          padding: { left: leftOverlayPadding, top: 40, bottom: 40, right: 40 },
          duration: 250,
        });
      } else if (matched.length > 1) {
        const bounds = new maplibregl.LngLatBounds();
        matched.forEach((h) => bounds.extend([h.lng, h.lat]));
        map.fitBounds(bounds, {
          padding: { left: leftOverlayPadding + 40, top: 60, bottom: 60, right: 60 },
          maxZoom: 12,
          duration: 250,
        });
      }
    } else if (!isFiltering && wasFilteringRef.current) {
      wasFilteringRef.current = false;
      map.flyTo({
        center: [107.6, 15.8],
        zoom: 5.5,
        padding: { left: 0, top: 0, bottom: 0, right: 0 },
        duration: 250,
      });
    }
  }, [selectedHub, webglReady, leftOverlayPadding, isFiltering, filteredHubIds, allHubs]);

  // Render MapLibre markers driven by supercluster
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !webglReady) return;

    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];

    const b = map.getBounds();
    const bbox: [number, number, number, number] = [
      b.getWest(),
      b.getSouth(),
      b.getEast(),
      b.getNorth(),
    ];
    const clusters = clusterIndex.getClusters(bbox, Math.floor(mapZoom));

    for (const item of clusters) {
      const [lng, lat] = item.geometry.coordinates;
      const props = item.properties as {
        cluster?: boolean;
        cluster_id?: number;
        point_count?: number;
        hubId?: string;
      };

      const el = document.createElement('div');
      if (props.cluster) {
        const count = props.point_count ?? 0;
        el.innerHTML = `<button type="button" style="width:38px;height:38px;border-radius:999px;background:#F97316;color:#fff;font-weight:700;font-size:13px;border:2px solid #fff;box-shadow:0 0 0 7px rgba(249,115,22,.25);display:flex;align-items:center;justify-content:center;cursor:pointer;">${count}</button>`;
        el.onclick = (e) => {
          e.stopPropagation();
          const expZoom = Math.min(
            clusterIndex.getClusterExpansionZoom(props.cluster_id!),
            14,
          );
          map.flyTo({ center: [lng, lat], zoom: expZoom, duration: 400 });
        };
      } else if (props.hubId) {
        const hub = allHubs.find((h) => h.id === props.hubId);
        if (!hub) continue;
        const matched = filteredHubIds.has(hub.id);
        const active = hub.id === selectedHubId;
        const color =
          mode === 'admin' && hub.hubType === 'PROVINCIAL_HUB'
            ? '#0F4C81'
            : '#F97316';
        el.innerHTML = createTeardropSvg(color, active, !matched);
        el.onclick = (e) => {
          e.stopPropagation();
          onSelectHub(hub.id);
        };
      }

      const marker = new maplibregl.Marker({ element: el })
        .setLngLat([lng, lat])
        .addTo(map);
      markersRef.current.push(marker);
    }
  }, [
    webglReady,
    mapZoom,
    mapCenter,
    clusterIndex,
    allHubs,
    filteredHubIds,
    selectedHubId,
    mode,
    onSelectHub,
  ]);

  // User GPS dot on MapLibre
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !webglReady) return;
    if (userMarkerRef.current) {
      userMarkerRef.current.remove();
      userMarkerRef.current = null;
    }
    if (userLocation) {
      const dot = document.createElement('div');
      dot.innerHTML =
        '<div style="width:14px;height:14px;border-radius:999px;background:#0F62FE;border:3px solid #fff;box-shadow:0 0 0 8px rgba(15,98,254,.22);"></div>';
      userMarkerRef.current = new maplibregl.Marker({ element: dot })
        .setLngLat([userLocation.lng, userLocation.lat])
        .addTo(map);
      map.flyTo({
        center: [userLocation.lng, userLocation.lat],
        zoom: 12,
        padding: { left: leftOverlayPadding, top: 40, bottom: 40, right: 40 },
      });
    }
  }, [userLocation, webglReady, leftOverlayPadding]);

  // Compute interactive SVG fallback viewport when WebGL is inactive
  const svgWidth = 1000;
  const svgHeight = 760;
  const activeBox: MapViewportBox = useMemo(() => {
    if (mapZoom <= 6.2) return FULL_VN_VIEWBOX;
    const spanLng = Math.max(0.18, 15 / Math.pow(1.65, mapZoom - 5.5));
    const spanLat = spanLng * (svgHeight / svgWidth) * 1.1;
    const cLng = selectedHub ? selectedHub.lng : mapCenter[0];
    const cLat = selectedHub ? selectedHub.lat : mapCenter[1];
    return {
      minLng: cLng - spanLng * 0.65,
      maxLng: cLng + spanLng * 0.35,
      minLat: cLat - spanLat / 2,
      maxLat: cLat + spanLat / 2,
    };
  }, [mapZoom, mapCenter, selectedHub]);

  const fallbackClusters = useMemo(() => {
    if (webglReady) return [];
    const bbox: [number, number, number, number] = [
      activeBox.minLng,
      activeBox.minLat,
      activeBox.maxLng,
      activeBox.maxLat,
    ];
    return clusterIndex.getClusters(bbox, Math.floor(mapZoom));
  }, [webglReady, activeBox, clusterIndex, mapZoom]);

  const handleZoomIn = () => {
    if (webglReady && mapRef.current) {
      mapRef.current.zoomIn({ duration: 250 });
    } else {
      setMapZoom((z) => Math.min(14, z + 1.2));
    }
  };

  const handleZoomOut = () => {
    if (webglReady && mapRef.current) {
      mapRef.current.zoomOut({ duration: 250 });
    } else {
      setMapZoom((z) => {
        const next = Math.max(5.5, z - 1.2);
        if (next <= 6.2) setMapCenter([107.8, 15.8]);
        return next;
      });
    }
  };

  return (
    <div
      className="relative h-full w-full overflow-hidden bg-[#E5E3DF]"
      data-testid="vietnam-hub-map"
    >
      {/* MapLibre container (active when WebGL is available) */}
      <div
        ref={mapContainerRef}
        className={`h-full w-full ${webglReady ? 'block' : 'hidden'}`}
      />

      {/* Offline / No-WebGL SVG GeoJSON Fallback preserving identical GHN UX */}
      {!webglReady && (
        <div className="relative h-full w-full bg-[#E0F2FE]">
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
            />

            {userLocation && (() => {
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
              const [x, y] = projectPoint(lng, lat, svgWidth, svgHeight, activeBox);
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
                      setMapCenter([lng, lat]);
                      setMapZoom((z) => Math.min(13, z + 2));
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
      <div className="absolute top-4 right-4 z-10 flex flex-col overflow-hidden rounded-lg border border-[#E4E4E7] bg-white shadow-md">
        <button
          type="button"
          onClick={handleZoomIn}
          aria-label="Phóng to bản đồ"
          className="flex h-9 w-9 items-center justify-center border-b border-[#E4E4E7] text-[#18181B] hover:bg-slate-50"
        >
          <Plus className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={handleZoomOut}
          aria-label="Thu nhỏ bản đồ"
          className="flex h-9 w-9 items-center justify-center text-[#18181B] hover:bg-slate-50"
        >
          <Minus className="h-4 w-4" />
        </button>
      </div>

      {/* Minimal White Detail Popup when a Hub is active (GHN spec) */}
      {selectedHub && (
        <div
          className="absolute right-16 top-20 z-20 w-[290px] rounded-xl border border-[#E4E4E7] bg-white p-4 shadow-xl"
          role="dialog"
          aria-label={selectedHub.name}
        >
          <button
            type="button"
            onClick={() => onSelectHub(null)}
            aria-label="Đóng thông tin bưu cục"
            className="absolute top-2.5 right-2.5 rounded-md p-1 text-[#71717A] hover:bg-slate-100 hover:text-[#18181B]"
          >
            <X className="h-4 w-4" />
          </button>
          <h4 className="pr-6 text-sm font-bold text-[#18181B]">
            {selectedHub.name}
          </h4>
          <p className="mt-1.5 text-xs leading-relaxed text-[#52525B]">
            {selectedHub.address}
          </p>
          <p className="mt-1 text-xs text-[#52525B]">
            Giờ làm việc: {selectedHub.workingHours}
          </p>
          <a
            href={googleMapsDirectionUrl(selectedHub)}
            target="_blank"
            rel="noreferrer"
            className="mt-3 inline-flex items-center gap-1.5 text-xs font-bold text-[#C2410C] hover:underline"
          >
            <Navigation className="h-3.5 w-3.5" />
            Chỉ đường
          </a>
        </div>
      )}
    </div>
  );
}
