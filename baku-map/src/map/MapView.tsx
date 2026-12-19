import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import maplibregl, { type Map as MLMap, type GeoJSONSource, type LngLatBoundsLike } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { buildStyle, PALETTE } from './style';
import { addIcons } from './icons';
import { POIS, PLAYER } from '../data';
import { DISTRICTS } from '../data/districts';
import districtShapes from '../data/districts.geojson?url';
import type { CategoryId } from '../data/types';
import { fold } from '../data/fold';

export const HOME = { center: [49.885, 40.412] as [number, number], zoom: 10.4, mobileZoom: 9.4 };
const MAX_BOUNDS: LngLatBoundsLike = [[48.85, 39.7], [50.8, 40.9]];
/** Categories that stay full-size when zoomed out; the rest shrink so the city doesn't drown in blips. */
const MAJOR: CategoryId[] = ['mission', 'safehouse', 'tourist', 'racing', 'beach'];

export interface StreetHit { name: string; lng: number; lat: number; kind: string }

export interface MapApi {
  flyTo(lng: number, lat: number, zoom?: number): void;
  fitDistrict(id: string): void;
  reset(): void;
  zoomBy(d: number): void;
  resetNorth(): void;
  toggleTilt(): boolean;
  findStreets(q: string): StreetHit[];
}

interface Props {
  enabled: Set<CategoryId>;
  selectedPoi: string | null;
  selectedDistrict: string | null;
  waypoint: [number, number] | null;
  onSelectPoi(id: string): void;
  onSelectDistrict(id: string): void;
  onClear(): void;
  onCursor(lng: number, lat: number): void;
  onHover(name: string | null): void;
  onBearing(deg: number): void;
  onReady(): void;
}

const isMobile = () => window.matchMedia('(max-width: 720px)').matches;

function poiCollection(): GeoJSON.FeatureCollection<GeoJSON.Point> {
  return {
    type: 'FeatureCollection',
    features: POIS.map((p) => ({
      type: 'Feature',
      id: p.id,
      properties: { id: p.id, cat: p.cat, name: p.name, major: MAJOR.includes(p.cat) ? 1 : 0, rank: MAJOR.indexOf(p.cat) },
      geometry: { type: 'Point', coordinates: [p.lng, p.lat] },
    })),
  };
}

function labelCollection(): GeoJSON.FeatureCollection<GeoJSON.Point> {
  return {
    type: 'FeatureCollection',
    features: DISTRICTS.map((d) => ({
      type: 'Feature',
      properties: { id: d.id, name: d.name, kind: d.kind, minzoom: d.minzoom },
      geometry: { type: 'Point', coordinates: [d.lng, d.lat] },
    })),
  };
}

function waypointCollection(wp: [number, number] | null): GeoJSON.FeatureCollection {
  if (!wp) return { type: 'FeatureCollection', features: [] };
  return {
    type: 'FeatureCollection',
    features: [
      { type: 'Feature', properties: { kind: 'line' }, geometry: { type: 'LineString', coordinates: [PLAYER, wp] } },
      { type: 'Feature', properties: { kind: 'pin' }, geometry: { type: 'Point', coordinates: wp } },
    ],
  };
}

export const MapView = forwardRef<MapApi, Props>(function MapView(props, ref) {
  const el = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MLMap | null>(null);
  const ready = useRef(false);
  const cb = useRef(props);
  cb.current = props;
  const tilted = useRef(false);

  useImperativeHandle(ref, () => ({
    flyTo(lng, lat, zoom = 15) {
      mapRef.current?.flyTo({ center: [lng, lat], zoom, speed: 1.4, curve: 1.5, essential: true });
    },
    fitDistrict(id) {
      const m = mapRef.current;
      if (!m) return;
      const feats = m.querySourceFeatures('districts', { filter: ['==', ['get', 'id'], id] });
      const d = DISTRICTS.find((x) => x.id === id);
      if (!feats.length) {
        if (d) m.flyTo({ center: [d.lng, d.lat], zoom: Math.max(d.minzoom + 1.2, 12), speed: 1.4 });
        return;
      }
      const b = new maplibregl.LngLatBounds();
      for (const f of feats) {
        const g = f.geometry;
        const rings = g.type === 'Polygon' ? g.coordinates : g.type === 'MultiPolygon' ? g.coordinates.flat() : [];
        for (const ring of rings) for (const c of ring) b.extend(c as [number, number]);
      }
      m.fitBounds(b, { padding: isMobile() ? 40 : { top: 90, bottom: 60, left: 380, right: 340 }, maxZoom: 15, duration: 1400 });
    },
    reset() {
      mapRef.current?.flyTo({ center: HOME.center, zoom: isMobile() ? HOME.mobileZoom : HOME.zoom, bearing: 0, pitch: 0, speed: 1.6 });
      tilted.current = false;
    },
    zoomBy(d) {
      const m = mapRef.current;
      if (m) m.easeTo({ zoom: m.getZoom() + d, duration: 300 });
    },
    resetNorth() {
      mapRef.current?.easeTo({ bearing: 0, pitch: 0, duration: 500 });
      tilted.current = false;
    },
    toggleTilt() {
      const m = mapRef.current;
      if (!m) return false;
      tilted.current = !tilted.current;
      m.easeTo({ pitch: tilted.current ? 55 : 0, zoom: tilted.current ? Math.max(m.getZoom(), 15.2) : m.getZoom(), duration: 900 });
      return tilted.current;
    },
    findStreets(q) {
      const m = mapRef.current;
      if (!m || q.length < 2) return [];
      const needle = fold(q);
      const seen = new Map<string, StreetHit>();
      let feats: maplibregl.GeoJSONFeature[] = [];
      try {
        feats = m.querySourceFeatures('osm', { sourceLayer: 'transportation_name' });
      } catch {
        return [];
      }
      for (const f of feats) {
        const p = f.properties as Record<string, string>;
        const names = [p['name:en'], p['name:latin'], p.name].filter(Boolean);
        const hit = names.find((n) => fold(n).includes(needle));
        if (!hit) continue;
        const display = p['name:en'] || p['name:latin'] || p.name;
        if (seen.has(display)) continue;
        const g = f.geometry;
        const line = g.type === 'LineString' ? g.coordinates : g.type === 'MultiLineString' ? g.coordinates[0] : null;
        if (!line?.length) continue;
        const mid = line[Math.floor(line.length / 2)] as [number, number];
        seen.set(display, { name: display, lng: mid[0], lat: mid[1], kind: String(p.class ?? 'street') });
        if (seen.size >= 6) break;
      }
      return [...seen.values()];
    },
  }));

  // Create the map once.
  useEffect(() => {
    if (!el.current) return;
    const map = new maplibregl.Map({
      container: el.current,
      style: buildStyle(),
      center: HOME.center,
      zoom: isMobile() ? HOME.mobileZoom : HOME.zoom,
      minZoom: 8,
      maxZoom: 18.5,
      maxBounds: MAX_BOUNDS,
      maxPitch: 65,
      attributionControl: false,
      dragRotate: true,
      pitchWithRotate: true,
      fadeDuration: 200,
    });
    mapRef.current = map;
    (window as unknown as { __map: MLMap }).__map = map; // handy for debugging & screenshots
    map.addControl(
      new maplibregl.AttributionControl({
        compact: true,
        customAttribution: 'Districts & places: <a href="https://overturemaps.org" target="_blank" rel="noopener">Overture Maps</a>',
      }),
      'bottom-right',
    );
    map.addControl(new maplibregl.ScaleControl({ unit: 'metric', maxWidth: 110 }), 'bottom-left');

    map.on('load', async () => {
      // District boundaries.
      map.addSource('districts', { type: 'geojson', data: districtShapes, promoteId: 'id' });
      const firstLabel = 'water-name';
      map.addLayer({
        id: 'district-fill', type: 'fill', source: 'districts',
        paint: {
          'fill-color': '#ffffff',
          'fill-opacity': ['case', ['boolean', ['feature-state', 'selected'], false], 0.07, ['boolean', ['feature-state', 'hover'], false], 0.035, 0],
        },
      }, firstLabel);
      map.addLayer({
        id: 'district-line', type: 'line', source: 'districts',
        paint: {
          'line-color': ['case', ['boolean', ['feature-state', 'selected'], false], '#ffffff', '#d7e3e6'],
          'line-opacity': ['case', ['boolean', ['feature-state', 'selected'], false], 0.85, 0.22],
          'line-width': ['interpolate', ['linear'], ['zoom'],
            9, ['case', ['boolean', ['feature-state', 'selected'], false], 2, 0.6],
            14, ['case', ['boolean', ['feature-state', 'selected'], false], 2.6, 1.4]],
          'line-dasharray': [3, 2],
        },
      }, firstLabel);

      // District & area labels: clean white caps, wide tracking.
      map.addSource('labels', { type: 'geojson', data: labelCollection() });
      // One layer per reveal zoom (filters can't depend on zoom reliably).
      for (const z of [...new Set(DISTRICTS.map((d) => d.minzoom))].sort((a, b) => a - b)) {
        const big = (kind: string) => kind === 'district';
        for (const kind of ['district', 'area']) {
          if (!DISTRICTS.some((d) => d.kind === kind && d.minzoom === z)) continue;
          map.addLayer({
            id: `${kind}-label-${z}`, type: 'symbol', source: 'labels', minzoom: z,
            filter: ['all', ['==', ['get', 'kind'], kind], ['==', ['get', 'minzoom'], z]],
            layout: {
              'text-field': ['upcase', ['get', 'name']],
              'text-font': ['Noto Sans Bold'],
              'text-size': big(kind)
                ? ['interpolate', ['linear'], ['zoom'], 9, 12, 12, 17, 15, 22]
                : ['interpolate', ['linear'], ['zoom'], 10, 10, 14, 13],
              'text-letter-spacing': big(kind) ? 0.32 : 0.22,
              'text-max-width': big(kind) ? 12 : 9,
            },
            paint: {
              'text-color': big(kind) ? PALETTE.label : '#e8edef',
              'text-halo-color': 'rgba(5,8,10,0.85)',
              'text-halo-width': big(kind) ? 1.6 : 1.4,
              'text-halo-blur': 0.6,
            },
          });
        }
      }

      await addIcons(map);

      // Waypoint (straight GPS line from the player blip).
      map.addSource('waypoint', { type: 'geojson', data: waypointCollection(null) });
      map.addLayer({
        id: 'waypoint-line', type: 'line', source: 'waypoint', filter: ['==', ['get', 'kind'], 'line'],
        layout: { 'line-cap': 'round' },
        paint: { 'line-color': '#e040fb', 'line-width': 3, 'line-dasharray': [1, 1.6], 'line-opacity': 0.9 },
      });

      // Points of interest.
      map.addSource('pois', { type: 'geojson', data: poiCollection(), promoteId: 'id' });
      map.addLayer({
        id: 'poi-pulse', type: 'circle', source: 'pois', filter: ['==', ['get', 'id'], ''],
        paint: { 'circle-radius': 18, 'circle-color': '#ffffff', 'circle-opacity': 0.15, 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 2, 'circle-stroke-opacity': 0.8 },
      });
      map.addLayer({
        id: 'poi', type: 'symbol', source: 'pois',
        layout: {
          'icon-image': ['concat', 'blip-', ['get', 'cat']],
          'icon-size': [
            'interpolate', ['linear'], ['zoom'],
            8, ['case', ['==', ['get', 'major'], 1], 0.5, 0.3],
            11, ['case', ['==', ['get', 'major'], 1], 0.72, 0.5],
            14, 0.9,
            17, 1.05,
          ],
          'icon-allow-overlap': true,
          // Markers take part in collision, so district and street labels make room for them.
          'icon-ignore-placement': false,
          'symbol-sort-key': ['get', 'rank'],
        },
      });
      map.addLayer({
        id: 'poi-label', type: 'symbol', source: 'pois', minzoom: 14,
        layout: {
          'text-field': ['get', 'name'],
          'text-font': ['Noto Sans Bold'],
          'text-size': 11,
          'text-offset': [0, 1.5],
          'text-anchor': 'top',
          'text-max-width': 9,
          'text-optional': true,
        },
        paint: { 'text-color': '#ffffff', 'text-halo-color': 'rgba(5,8,10,0.9)', 'text-halo-width': 1.4 },
      });
      map.addLayer({
        id: 'waypoint-pin', type: 'symbol', source: 'waypoint', filter: ['==', ['get', 'kind'], 'pin'],
        layout: { 'icon-image': 'blip-waypoint', 'icon-size': 1, 'icon-allow-overlap': true, 'icon-ignore-placement': true },
      });

      // The player blip (you are at Fountains Square).
      map.addSource('player', { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: PLAYER } } });
      map.addLayer({
        id: 'player', type: 'symbol', source: 'player',
        layout: { 'icon-image': 'blip-player', 'icon-size': ['interpolate', ['linear'], ['zoom'], 9, 0.5, 15, 0.8], 'icon-rotate': 20, 'icon-rotation-alignment': 'map', 'icon-allow-overlap': true, 'icon-ignore-placement': true },
      });

      // Start with the attribution folded into its (i) button so it doesn't cover the hint bar.
      el.current?.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show');
      ready.current = true;
      applyFilter();
      applySelection();
      cb.current.onReady();
    });

    // Interactions.
    let hoverDistrict: string | number | null = null;
    map.on('mousemove', (e) => {
      cb.current.onCursor(e.lngLat.lng, e.lngLat.lat);
      if (!ready.current) return;
      const poi = map.queryRenderedFeatures(e.point, { layers: ['poi'] })[0];
      map.getCanvas().style.cursor = poi ? 'pointer' : '';
      const dist = poi ? undefined : map.queryRenderedFeatures(e.point, { layers: ['district-fill'] })[0];
      const id = dist?.id ?? null;
      if (id !== hoverDistrict) {
        if (hoverDistrict != null) map.setFeatureState({ source: 'districts', id: hoverDistrict }, { hover: false });
        if (id != null) map.setFeatureState({ source: 'districts', id }, { hover: true });
        hoverDistrict = id;
      }
      cb.current.onHover(poi ? String(poi.properties?.name) : dist ? String(dist.properties?.name) : null);
    });
    map.on('click', (e) => {
      if (!ready.current) return;
      const box: [maplibregl.PointLike, maplibregl.PointLike] = [[e.point.x - 8, e.point.y - 8], [e.point.x + 8, e.point.y + 8]];
      const poi = map.queryRenderedFeatures(box, { layers: ['poi'] })[0];
      if (poi) return cb.current.onSelectPoi(String(poi.properties?.id));
      const dist = map.queryRenderedFeatures(e.point, { layers: ['district-fill'] })[0];
      if (dist) return cb.current.onSelectDistrict(String(dist.properties?.id));
      cb.current.onClear();
    });
    map.on('rotate', () => cb.current.onBearing(map.getBearing()));

    // Gentle pulse on the selected blip.
    let raf = 0;
    const t0 = performance.now();
    const tick = (t: number) => {
      if (ready.current && map.getLayer('poi-pulse')) {
        const k = ((t - t0) / 1400) % 1;
        map.setPaintProperty('poi-pulse', 'circle-radius', 14 + k * 16);
        map.setPaintProperty('poi-pulse', 'circle-stroke-opacity', 0.9 * (1 - k));
        map.setPaintProperty('poi-pulse', 'circle-opacity', 0.18 * (1 - k));
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      map.remove();
      mapRef.current = null;
      ready.current = false;
    };
  }, []);

  function applyFilter() {
    const m = mapRef.current;
    if (!m || !ready.current) return;
    const cats = [...cb.current.enabled];
    const f: maplibregl.FilterSpecification = ['in', ['get', 'cat'], ['literal', cats]];
    m.setFilter('poi', f);
    m.setFilter('poi-label', f);
  }

  const prevDistrict = useRef<string | null>(null);
  function applySelection() {
    const m = mapRef.current;
    if (!m || !ready.current) return;
    m.setFilter('poi-pulse', ['==', ['get', 'id'], cb.current.selectedPoi ?? '']);
    if (prevDistrict.current) m.setFeatureState({ source: 'districts', id: prevDistrict.current }, { selected: false });
    if (cb.current.selectedDistrict) m.setFeatureState({ source: 'districts', id: cb.current.selectedDistrict }, { selected: true });
    prevDistrict.current = cb.current.selectedDistrict;
  }

  useEffect(applyFilter, [props.enabled]);
  useEffect(applySelection, [props.selectedPoi, props.selectedDistrict]);
  useEffect(() => {
    const m = mapRef.current;
    if (!m || !ready.current) return;
    (m.getSource('waypoint') as GeoJSONSource | undefined)?.setData(waypointCollection(props.waypoint));
  }, [props.waypoint]);

  return <div ref={el} className="map" aria-label="Map of Baku and the Absheron Peninsula" />;
});
