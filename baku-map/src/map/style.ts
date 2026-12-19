import type { StyleSpecification, ExpressionSpecification } from 'maplibre-gl';

/**
 * The custom "pause menu" look. Geography is OpenStreetMap, served as OpenMapTiles-schema
 * vector tiles by OpenFreeMap (free, no key). Terrain shading uses the public AWS Terrain Tiles.
 */
export const TILE_SOURCE = 'https://tiles.openfreemap.org/planet';
export const GLYPHS = 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf';
export const TERRAIN_TILES = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png';

export const PALETTE = {
  land: '#0b1114',
  landLow: '#0e1518',
  residential: '#121a1e',
  commercial: '#151d23',
  industrial: '#1c1813',
  park: '#0f2218',
  wood: '#0e1f16',
  sand: '#2a2517',
  water: '#0b3a40',
  waterDeep: '#082c31',
  coast: '#2a8a8f',
  building: '#192226',
  buildingTop: '#202b30',
  motorway: '#ff9a2b',
  trunk: '#f5b23a',
  primary: '#e9c05a',
  secondary: '#a08a55',
  tertiary: '#5c5a52',
  minor: '#323b3f',
  service: '#2a3236',
  rail: '#4d5358',
  casing: '#05080a',
  label: '#f4f6f7',
  labelDim: '#9aa6ab',
  halo: '#05080a',
};

/** OSM place names already shown by our own district labels. */
const DISTRICT_NAMES_AZ = ['Bakı', 'Binəqədi', 'Sabunçu', 'Suraxanı', 'Qaradağ', 'Xətai', 'Yasamal', 'Nəsimi', 'Nərimanov', 'Səbail', 'Nizami', 'Xəzər', 'İçərişəhər'];

const NAME: ExpressionSpecification = ['coalesce', ['get', 'name:en'], ['get', 'name:latin'], ['get', 'name']];
const FONT = ['Noto Sans Regular'];
const FONT_BOLD = ['Noto Sans Bold'];
const FONT_ITALIC = ['Noto Sans Italic'];

/** Road width by zoom, scaled per road class. */
const width = (base: number): ExpressionSpecification =>
  ['interpolate', ['exponential', 1.6], ['zoom'], 8, base * 0.35, 12, base * 1.2, 15, base * 4, 18, base * 14];

const ROADS: { cls: string[]; color: string; w: number; minzoom: number }[] = [
  { cls: ['service', 'track'], color: PALETTE.service, w: 0.45, minzoom: 14 },
  { cls: ['minor'], color: PALETTE.minor, w: 0.6, minzoom: 12.5 },
  { cls: ['tertiary'], color: PALETTE.tertiary, w: 0.85, minzoom: 11 },
  { cls: ['secondary'], color: PALETTE.secondary, w: 1.05, minzoom: 9 },
  { cls: ['primary'], color: PALETTE.primary, w: 1.3, minzoom: 7 },
  { cls: ['trunk'], color: PALETTE.trunk, w: 1.5, minzoom: 5 },
  { cls: ['motorway'], color: PALETTE.motorway, w: 1.7, minzoom: 5 },
];

function roadLayers(): StyleSpecification['layers'] {
  const layers: StyleSpecification['layers'] = [];
  // Casings first (only for the bigger roads, from mid zoom), then fills: bigger roads on top.
  for (const r of ROADS) {
    if (r.w < 1) continue;
    layers.push({
      id: `road-casing-${r.cls[0]}`,
      type: 'line',
      source: 'osm',
      'source-layer': 'transportation',
      minzoom: Math.max(r.minzoom, 11),
      filter: ['all', ['in', ['get', 'class'], ['literal', r.cls]], ['!=', ['get', 'brunnel'], 'tunnel']],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': PALETTE.casing,
        'line-width': ['interpolate', ['exponential', 1.6], ['zoom'], 11, r.w * 2, 15, r.w * 6, 18, r.w * 18],
        'line-opacity': 0.85,
      },
    });
  }
  for (const r of ROADS) {
    layers.push({
      id: `road-${r.cls[0]}`,
      type: 'line',
      source: 'osm',
      'source-layer': 'transportation',
      minzoom: r.minzoom,
      filter: ['in', ['get', 'class'], ['literal', r.cls]],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': r.color,
        'line-width': width(r.w),
        'line-opacity': ['case', ['==', ['get', 'brunnel'], 'tunnel'], 0.35, 1],
      },
    });
  }
  // A soft glow under motorways/trunks so the arteries read from far out, like a game map.
  layers.splice(0, 0, {
    id: 'road-glow',
    type: 'line',
    source: 'osm',
    'source-layer': 'transportation',
    minzoom: 6,
    filter: ['in', ['get', 'class'], ['literal', ['motorway', 'trunk', 'primary']]],
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: {
      'line-color': PALETTE.motorway,
      'line-width': ['interpolate', ['linear'], ['zoom'], 6, 3, 12, 8, 16, 18],
      'line-blur': ['interpolate', ['linear'], ['zoom'], 6, 3, 12, 6, 16, 12],
      'line-opacity': ['interpolate', ['linear'], ['zoom'], 6, 0.18, 12, 0.14, 16, 0.08],
    },
  });
  return layers;
}

export function buildStyle(): StyleSpecification {
  return {
    version: 8,
    name: 'Absheron Night',
    glyphs: GLYPHS,
    sources: {
      osm: {
        type: 'vector',
        url: TILE_SOURCE,
        attribution:
          '<a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> · <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener">© OpenMapTiles</a> · <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a>',
      },
      terrain: {
        type: 'raster-dem',
        tiles: [TERRAIN_TILES],
        tileSize: 256,
        maxzoom: 13,
        encoding: 'terrarium',
        attribution: 'Terrain: <a href="https://registry.opendata.aws/terrain-tiles/" target="_blank" rel="noopener">AWS Terrain Tiles</a>',
      },
    },
    layers: [
      { id: 'background', type: 'background', paint: { 'background-color': PALETTE.land } },

      // ---- land cover & use ----
      {
        id: 'landcover-sand', type: 'fill', source: 'osm', 'source-layer': 'landcover',
        filter: ['==', ['get', 'class'], 'sand'],
        paint: { 'fill-color': PALETTE.sand, 'fill-opacity': 0.8 },
      },
      {
        id: 'landcover-green', type: 'fill', source: 'osm', 'source-layer': 'landcover',
        filter: ['in', ['get', 'class'], ['literal', ['grass', 'wood', 'farmland', 'wetland']]],
        paint: {
          'fill-color': ['match', ['get', 'class'], 'wood', PALETTE.wood, 'farmland', '#141a12', PALETTE.park],
          'fill-opacity': 0.75,
        },
      },
      {
        id: 'landuse', type: 'fill', source: 'osm', 'source-layer': 'landuse',
        paint: {
          'fill-color': [
            'match', ['get', 'class'],
            ['residential', 'suburb', 'neighbourhood', 'quarter'], PALETTE.residential,
            ['commercial', 'retail'], PALETTE.commercial,
            ['industrial', 'railway', 'garages', 'quarry'], PALETTE.industrial,
            ['cemetery'], '#131c17',
            ['military'], '#1d1416',
            ['hospital', 'school', 'university', 'college'], '#171a22',
            ['stadium', 'pitch', 'playground'], '#11231a',
            PALETTE.landLow,
          ],
          'fill-opacity': ['interpolate', ['linear'], ['zoom'], 8, 0.6, 13, 1],
        },
      },
      {
        id: 'park', type: 'fill', source: 'osm', 'source-layer': 'park',
        paint: { 'fill-color': PALETTE.park, 'fill-opacity': 0.85 },
      },
      {
        id: 'park-outline', type: 'line', source: 'osm', 'source-layer': 'park', minzoom: 11,
        paint: { 'line-color': '#1e4a33', 'line-width': 0.8, 'line-opacity': 0.7 },
      },

      // ---- terrain shading ----
      {
        id: 'hillshade', type: 'hillshade', source: 'terrain',
        paint: {
          'hillshade-exaggeration': 0.45,
          'hillshade-shadow-color': '#000000',
          'hillshade-highlight-color': '#46585e',
          'hillshade-accent-color': '#05090b',
          'hillshade-illumination-direction': 315,
        },
      },

      // ---- water ----
      {
        id: 'water', type: 'fill', source: 'osm', 'source-layer': 'water',
        paint: {
          'fill-color': ['match', ['get', 'class'], 'lake', '#0f3134', 'river', '#0f3134', PALETTE.water],
          'fill-antialias': true,
        },
      },
      {
        id: 'water-shore-glow', type: 'line', source: 'osm', 'source-layer': 'water',
        paint: {
          'line-color': PALETTE.coast,
          'line-width': ['interpolate', ['linear'], ['zoom'], 7, 1.5, 12, 4, 16, 8],
          'line-blur': ['interpolate', ['linear'], ['zoom'], 7, 2, 12, 4, 16, 8],
          'line-opacity': 0.35,
        },
      },
      {
        id: 'water-shore', type: 'line', source: 'osm', 'source-layer': 'water',
        paint: { 'line-color': '#3fb6b8', 'line-width': ['interpolate', ['linear'], ['zoom'], 7, 0.4, 14, 1.1], 'line-opacity': 0.55 },
      },
      {
        id: 'waterway', type: 'line', source: 'osm', 'source-layer': 'waterway', minzoom: 10,
        paint: { 'line-color': '#0f4a50', 'line-width': ['interpolate', ['linear'], ['zoom'], 10, 0.5, 16, 3] },
      },

      // ---- airports ----
      {
        id: 'aeroway-area', type: 'fill', source: 'osm', 'source-layer': 'aeroway', minzoom: 10,
        filter: ['==', ['geometry-type'], 'Polygon'],
        paint: { 'fill-color': '#182024', 'fill-opacity': 0.9 },
      },
      {
        id: 'aeroway-runway', type: 'line', source: 'osm', 'source-layer': 'aeroway', minzoom: 9,
        filter: ['in', ['get', 'class'], ['literal', ['runway', 'taxiway']]],
        paint: {
          'line-color': ['match', ['get', 'class'], 'runway', '#3a464c', '#2a3438'],
          'line-width': ['interpolate', ['exponential', 1.6], ['zoom'], 9, 1, 13, ['match', ['get', 'class'], 'runway', 8, 2], 17, ['match', ['get', 'class'], 'runway', 60, 14]],
        },
      },

      // ---- buildings: flat at mid zoom, extruded close up ----
      {
        id: 'building', type: 'fill', source: 'osm', 'source-layer': 'building', minzoom: 13, maxzoom: 15.5,
        paint: {
          'fill-color': PALETTE.building,
          'fill-outline-color': '#263238',
          'fill-opacity': ['interpolate', ['linear'], ['zoom'], 13, 0, 14, 0.9],
        },
      },
      {
        id: 'building-3d', type: 'fill-extrusion', source: 'osm', 'source-layer': 'building', minzoom: 15,
        paint: {
          'fill-extrusion-color': ['interpolate', ['linear'], ['coalesce', ['get', 'render_height'], 8], 0, PALETTE.building, 60, '#24323a', 200, '#2f4550'],
          'fill-extrusion-height': ['interpolate', ['linear'], ['zoom'], 15, 0, 15.6, ['coalesce', ['get', 'render_height'], 8]],
          'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
          'fill-extrusion-opacity': 0.92,
        },
      },

      // ---- transport ----
      {
        id: 'rail', type: 'line', source: 'osm', 'source-layer': 'transportation', minzoom: 10,
        filter: ['in', ['get', 'class'], ['literal', ['rail', 'transit']]],
        paint: {
          'line-color': PALETTE.rail,
          'line-width': ['interpolate', ['linear'], ['zoom'], 10, 0.6, 16, 2],
          'line-dasharray': [3, 2],
        },
      },
      {
        id: 'path', type: 'line', source: 'osm', 'source-layer': 'transportation', minzoom: 15,
        filter: ['in', ['get', 'class'], ['literal', ['path', 'pedestrian']]],
        paint: { 'line-color': '#2f3a3f', 'line-width': ['interpolate', ['linear'], ['zoom'], 15, 0.6, 18, 2], 'line-dasharray': [2, 1.5] },
      },
      ...roadLayers(),

      // ---- labels from OSM ----
      ...(['point', 'line'] as const).map((placement) => ({
        id: placement === 'point' ? 'water-name' : 'water-name-line',
        type: 'symbol' as const,
        source: 'osm',
        'source-layer': 'water_name',
        filter: ['==', ['geometry-type'], placement === 'point' ? 'Point' : 'LineString'] as ExpressionSpecification,
        layout: {
          'text-field': NAME,
          'text-font': FONT_ITALIC,
          'text-size': ['interpolate', ['linear'], ['zoom'], 6, 12, 12, 16] as ExpressionSpecification,
          'text-letter-spacing': 0.3,
          'symbol-placement': placement,
        },
        paint: { 'text-color': '#5fc4c4', 'text-halo-color': PALETTE.waterDeep, 'text-halo-width': 1.2 },
      })),
      {
        id: 'road-label', type: 'symbol', source: 'osm', 'source-layer': 'transportation_name', minzoom: 13,
        filter: ['in', ['get', 'class'], ['literal', ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor']]],
        layout: {
          'symbol-placement': 'line',
          'text-field': NAME,
          'text-font': FONT,
          'text-size': ['interpolate', ['linear'], ['zoom'], 13, 10, 17, 13],
          'text-letter-spacing': 0.04,
          'symbol-spacing': 350,
        },
        paint: { 'text-color': '#c9d1d4', 'text-halo-color': PALETTE.halo, 'text-halo-width': 1.4 },
      },
      {
        id: 'road-label-major', type: 'symbol', source: 'osm', 'source-layer': 'transportation_name', minzoom: 11, maxzoom: 13,
        filter: ['in', ['get', 'class'], ['literal', ['motorway', 'trunk', 'primary']]],
        layout: {
          'symbol-placement': 'line',
          'text-field': NAME,
          'text-font': FONT_BOLD,
          'text-size': 10,
          'symbol-spacing': 500,
        },
        paint: { 'text-color': '#f1cf86', 'text-halo-color': PALETTE.halo, 'text-halo-width': 1.4 },
      },
      {
        id: 'place-minor', type: 'symbol', source: 'osm', 'source-layer': 'place', minzoom: 11,
        filter: ['all', ['in', ['get', 'class'], ['literal', ['village', 'suburb', 'neighbourhood', 'quarter', 'hamlet']]], ['!', ['in', ['get', 'name'], ['literal', DISTRICT_NAMES_AZ]]]],
        layout: {
          'text-field': NAME,
          'text-font': FONT,
          'text-size': ['interpolate', ['linear'], ['zoom'], 11, 10, 15, 13],
          'text-transform': 'uppercase',
          'text-letter-spacing': 0.12,
          'text-max-width': 8,
        },
        paint: { 'text-color': PALETTE.labelDim, 'text-halo-color': PALETTE.halo, 'text-halo-width': 1.2 },
      },
      {
        id: 'place-town', type: 'symbol', source: 'osm', 'source-layer': 'place', minzoom: 8, maxzoom: 13,
        // Skip names already shown as our own district labels.
        filter: ['all', ['in', ['get', 'class'], ['literal', ['town', 'city']]],
          ['!', ['in', ['get', 'name'], ['literal', DISTRICT_NAMES_AZ]]]],
        layout: {
          'text-field': NAME,
          'text-font': FONT_BOLD,
          'text-size': ['interpolate', ['linear'], ['zoom'], 8, 10, 12, 13],
          'text-transform': 'uppercase',
          'text-letter-spacing': 0.15,
        },
        paint: { 'text-color': '#d5dcdf', 'text-halo-color': PALETTE.halo, 'text-halo-width': 1.4 },
      },
    ],
  };
}
