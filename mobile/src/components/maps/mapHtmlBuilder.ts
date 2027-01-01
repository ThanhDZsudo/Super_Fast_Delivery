import type { Hub, RoutePoint } from '../../domain/types';

export const GOOGLE_DARK_APISTYLE = encodeURIComponent(
  [
    's.e:g|p.c:#1e293b',
    's.e:l.t.s|p.c:#0b1322',
    's.e:l.t.f|p.c:#cbd5e1',
    's.t:1|s.e:g.s|p.c:#334155',
    's.t:1|s.e:l.t.f|p.c:#e2e8f0',
    's.t:6|s.e:g|p.c:#0b1526',
    's.t:6|s.e:l.t.f|p.c:#60a5fa',
    's.t:49|s.e:g.f|p.c:#475569',
    's.t:49|s.e:g.s|p.c:#1e293b',
    's.t:50|s.e:g.f|p.c:#334155',
    's.t:51|s.e:g.f|p.c:#263349',
  ].join(','),
);

function googleTileUrls(isDark: boolean): string[] {
  const suffix = isDark ? `&apistyle=${GOOGLE_DARK_APISTYLE}` : '';
  return [
    `https://mt0.google.com/vt/lyrs=m&hl=vi&gl=VN&x={x}&y={y}&z={z}${suffix}`,
    `https://mt1.google.com/vt/lyrs=m&hl=vi&gl=VN&x={x}&y={y}&z={z}${suffix}`,
    `https://mt2.google.com/vt/lyrs=m&hl=vi&gl=VN&x={x}&y={y}&z={z}${suffix}`,
    `https://mt3.google.com/vt/lyrs=m&hl=vi&gl=VN&x={x}&y={y}&z={z}${suffix}`,
  ];
}

function baseHtmlShell(isDark: boolean, scriptBody: string): string {
  const bg = isDark ? '#0b1526' : '#F8FAFC';
  const tileJson = JSON.stringify(googleTileUrls(isDark));
  return `<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
<link rel="stylesheet" href="https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.css" />
<style>
  html, body, #map { margin: 0; padding: 0; width: 100%; height: 100%; background: ${bg}; font-family: system-ui, -apple-system, sans-serif; }
  .sfd-pill { padding: 3px 8px; border-radius: 999px; font-size: 11px; font-weight: 700; color: #fff; box-shadow: 0 2px 6px rgba(0,0,0,0.28); white-space: nowrap; border: 1.5px solid #fff; }
  .sfd-sov { padding: 2px 6px; border-radius: 6px; font-size: 10px; font-weight: 700; background: ${isDark ? 'rgba(15,23,42,0.86)' : 'rgba(255,255,255,0.92)'}; color: ${isDark ? '#FDE68A' : '#B91C1C'}; border: 1px solid ${isDark ? '#92400E' : '#FCA5A5'}; }
</style>
</head>
<body>
<div id="map"></div>
<script src="https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.js" onerror="window.ReactNativeWebView&&window.ReactNativeWebView.postMessage(JSON.stringify({type:'MAP_LOAD_ERROR'}))"></script>
<script>
  function notifyMapError() {
    if (window.ReactNativeWebView) {
      window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'MAP_LOAD_ERROR' }));
    }
  }
  if (typeof maplibregl === 'undefined') {
    notifyMapError();
  } else {
  try {
  const TILES = ${tileJson};
  const mapStyle = {
    version: 8,
    sources: {
      'gmaps': { type: 'raster', tiles: TILES, tileSize: 256, maxzoom: 19 }
    },
    layers: [{ id: 'gmaps-layer', type: 'raster', source: 'gmaps' }]
  };
  ${scriptBody}
  } catch (e) {
    notifyMapError();
  }
  }
</script>
</body>
</html>`;
}

export function buildHubMapHtml(params: {
  isDark: boolean;
  hubs: Hub[];
  selectedHubId?: string | null;
  userLat?: number | null;
  userLng?: number | null;
}): string {
  const { isDark, hubs, selectedHubId, userLat, userLng } = params;
  const limitedHubs = hubs.map((h) => ({
    id: h.id,
    name: h.name,
    hubType: h.hubType,
    lat: h.lat,
    lng: h.lng,
    provinceName: h.provinceName,
    address: h.address,
  }));
  const selected = hubs.find((h) => h.id === selectedHubId);
  const centerLng = selected ? selected.lng : userLng ?? 106.5;
  const centerLat = selected ? selected.lat : userLat ?? 16.0;
  const zoom = selected ? 13 : userLat != null ? 10 : 5.2;

  return baseHtmlShell(
    isDark,
    `
    const hubs = ${JSON.stringify(limitedHubs)};
    const selectedId = ${JSON.stringify(selectedHubId ?? null)};
    const map = new maplibregl.Map({
      container: 'map',
      style: mapStyle,
      center: [${centerLng}, ${centerLat}],
      zoom: ${zoom},
      attributionControl: false
    });
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');

    const sovPoints = [
      { lng: 111.61, lat: 16.53, label: 'Quần đảo Hoàng Sa (Đà Nẵng)' },
      { lng: 115.83, lat: 10.72, label: 'Quần đảo Trường Sa (Khánh Hòa)' }
    ];
    sovPoints.forEach((p) => {
      const el = document.createElement('div');
      el.className = 'sfd-sov';
      el.textContent = p.label;
      new maplibregl.Marker({ element: el }).setLngLat([p.lng, p.lat]).addTo(map);
    });

    hubs.forEach((h) => {
      const isSelected = h.id === selectedId;
      const el = document.createElement('div');
      el.className = 'sfd-pill';
      el.style.background = isSelected ? '#F97316' : (h.hubType === 'PROVINCIAL_HUB' ? '#0F4C81' : '#0EA5E9');
      el.textContent = isSelected ? '★ ' + h.name : h.hubType === 'PROVINCIAL_HUB' ? 'Kho' : 'BC';
      el.onclick = () => {
        if (window.ReactNativeWebView) {
          window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'SELECT_HUB', hubId: h.id }));
        }
      };
      new maplibregl.Marker({ element: el }).setLngLat([h.lng, h.lat]).addTo(map);
    });
    ${
      userLat != null && userLng != null
        ? `
      const u = document.createElement('div');
      u.className = 'sfd-pill';
      u.style.background = '#10B981';
      u.textContent = 'Vị trí của bạn';
      new maplibregl.Marker({ element: u }).setLngLat([${userLng}, ${userLat}]).addTo(map);
    `
        : ''
    }
    `,
  );
}

export function buildCorridorMapHtml(params: {
  isDark: boolean;
  originPoint: RoutePoint;
  destPoint: RoutePoint;
  originName: string;
  destName: string;
  polyline: RoutePoint[];
  markerLabel?: string;
}): string {
  const { isDark, originPoint, destPoint, originName, destName, polyline, markerLabel } = params;
  const linePoints = polyline.length >= 2 ? polyline : [originPoint, destPoint];
  const cardBg = isDark ? '#0F172A' : '#FFFFFF';
  const cardFg = isDark ? '#F8FAFC' : '#0F172A';

  return baseHtmlShell(
    isDark,
    `
    const coords = ${JSON.stringify(linePoints)};
    const map = new maplibregl.Map({
      container: 'map',
      style: mapStyle,
      center: [${(originPoint[0] + destPoint[0]) / 2}, ${(originPoint[1] + destPoint[1]) / 2}],
      zoom: 5.4,
      attributionControl: false
    });
    map.on('load', () => {
      map.addSource('route', {
        type: 'geojson',
        data: {
          type: 'Feature',
          geometry: { type: 'LineString', coordinates: coords }
        }
      });
      map.addLayer({
        id: 'route-casing',
        type: 'line',
        source: 'route',
        paint: { 'line-color': '#FFFFFF', 'line-width': 6, 'line-opacity': 0.85 }
      });
      map.addLayer({
        id: 'route-line',
        type: 'line',
        source: 'route',
        paint: { 'line-color': '#F97316', 'line-width': 3.5 }
      });
      const bounds = coords.reduce(
        (b, c) => b.extend(c),
        new maplibregl.LngLatBounds(coords[0], coords[0])
      );
      map.fitBounds(bounds, { padding: 38, duration: 0 });
    });

    const oEl = document.createElement('div');
    oEl.className = 'sfd-pill';
    oEl.style.background = '#0F4C81';
    oEl.textContent = ${JSON.stringify(originName)};
    new maplibregl.Marker({ element: oEl }).setLngLat(${JSON.stringify(originPoint)}).addTo(map);

    const dEl = document.createElement('div');
    dEl.className = 'sfd-pill';
    dEl.style.background = '#F97316';
    dEl.textContent = ${JSON.stringify(destName)};
    new maplibregl.Marker({ element: dEl }).setLngLat(${JSON.stringify(destPoint)}).addTo(map);

    const badge = document.createElement('div');
    badge.style.cssText = 'position:fixed;left:10px;bottom:10px;padding:5px 9px;border-radius:10px;font-size:11px;font-weight:700;background:${cardBg};color:${cardFg};border:1px solid ${isDark ? '#334155' : '#CBD5E1'};';
    badge.textContent = ${JSON.stringify(markerLabel ?? `${originName} → ${destName}`)};
    document.body.appendChild(badge);
    `,
  );
}
