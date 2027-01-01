import type maplibregl from 'maplibre-gl';

export const CARTO_VOYAGER_STYLE =
  'https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json';
export const CARTO_DARK_MATTER_STYLE =
  'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json';
export const OPENFREEMAP_BRIGHT_STYLE =
  'https://tiles.openfreemap.org/styles/bright';

const CARTO_GLYPHS_URL =
  'https://tiles.basemaps.cartocdn.com/v/20261118-01/fonts/{fontstack}/{range}.pbf';

/**
 * Google Maps Roadmap style (hl=vi, gl=VN) rendered inside MapLibre GL with Carto glyphs
 * so GPU cluster numbers ("Montserrat SemiBold") and vibrant Google Maps road/park colors work cleanly.
 */
export const GOOGLE_MAPS_BRIGHT_STYLE: maplibregl.StyleSpecification = {
  version: 8,
  glyphs: CARTO_GLYPHS_URL,
  sources: {
    'google-roadmap': {
      type: 'raster',
      tiles: [
        'https://mt0.google.com/vt/lyrs=m&hl=vi&gl=VN&x={x}&y={y}&z={z}',
        'https://mt1.google.com/vt/lyrs=m&hl=vi&gl=VN&x={x}&y={y}&z={z}',
        'https://mt2.google.com/vt/lyrs=m&hl=vi&gl=VN&x={x}&y={y}&z={z}',
        'https://mt3.google.com/vt/lyrs=m&hl=vi&gl=VN&x={x}&y={y}&z={z}',
      ],
      tileSize: 256,
      maxzoom: 20,
      attribution: 'Google Maps',
    },
  },
  layers: [
    {
      id: 'google-roadmap-base',
      type: 'raster',
      source: 'google-roadmap',
      paint: {
        'raster-saturation': 0.08,
        'raster-contrast': 0.04,
      },
    },
  ],
};

/**
 * Google Maps Midnight Slate Night Mode style (hl=vi, gl=VN) rendered natively
 * via Google Static/Tile API `apistyle` — zero API-key watermark, instant CDN caching,
 * crisp Vietnamese sovereignty labels (Hoàng Sa / Trường Sa), and cohesive Dark Mode contrast.
 */
const GOOGLE_DARK_APISTYLE = encodeURIComponent(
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

export const GOOGLE_MAPS_DARK_STYLE: maplibregl.StyleSpecification = {
  version: 8,
  glyphs: CARTO_GLYPHS_URL,
  sources: {
    'google-roadmap-dark': {
      type: 'raster',
      tiles: [
        `https://mt0.google.com/vt/lyrs=m&hl=vi&gl=VN&x={x}&y={y}&z={z}&apistyle=${GOOGLE_DARK_APISTYLE}`,
        `https://mt1.google.com/vt/lyrs=m&hl=vi&gl=VN&x={x}&y={y}&z={z}&apistyle=${GOOGLE_DARK_APISTYLE}`,
        `https://mt2.google.com/vt/lyrs=m&hl=vi&gl=VN&x={x}&y={y}&z={z}&apistyle=${GOOGLE_DARK_APISTYLE}`,
        `https://mt3.google.com/vt/lyrs=m&hl=vi&gl=VN&x={x}&y={y}&z={z}&apistyle=${GOOGLE_DARK_APISTYLE}`,
      ],
      tileSize: 256,
      maxzoom: 20,
      attribution: 'Google Maps Dark',
    },
  },
  layers: [
    {
      id: 'google-dark-base',
      type: 'raster',
      source: 'google-roadmap-dark',
      paint: {
        'raster-contrast': 0.06,
      },
    },
  ],
};

/** Backwards-compatible alias pointing to the unwatermarked Google Night Mode style. */
export const CARTO_DARK_RASTER_STYLE = GOOGLE_MAPS_DARK_STYLE;

export function getMapStyle(isDark: boolean): maplibregl.StyleSpecification {
  return isDark ? GOOGLE_MAPS_DARK_STYLE : GOOGLE_MAPS_BRIGHT_STYLE;
}
