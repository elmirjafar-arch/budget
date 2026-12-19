import { useCallback, useEffect, useRef, useState } from 'react';
import { MapView, type MapApi } from './map/MapView';
import { CATEGORIES } from './data/categories';
import { DISTRICTS } from './data/districts';
import { POIS, PLAYER } from './data';
import type { CategoryId } from './data/types';
import { Legend } from './ui/Legend';
import { Search, type SearchResult } from './ui/Search';
import { InfoCard, km, type Selection } from './ui/InfoCard';
import { Controls } from './ui/Controls';

const ALL = new Set<CategoryId>(CATEGORIES.map((c) => c.id));

function useBakuClock() {
  const fmt = () => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Baku', weekday: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date());
  const [t, setT] = useState(fmt);
  useEffect(() => {
    const id = setInterval(() => setT(fmt()), 15000);
    return () => clearInterval(id);
  }, []);
  return t;
}

export default function App() {
  const map = useRef<MapApi>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const [enabled, setEnabled] = useState<Set<CategoryId>>(ALL);
  const [sel, setSel] = useState<Selection>(null);
  const [waypoint, setWaypoint] = useState<[number, number] | null>(null);
  const [legendOpen, setLegendOpen] = useState(false);
  const [cursor, setCursor] = useState<[number, number] | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [bearing, setBearing] = useState(0);
  const [tilted, setTilted] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const clock = useBakuClock();
  // Never leave the loading screen up for long, even if a tile server is slow.
  useEffect(() => {
    const id = setTimeout(() => setLoaded(true), 8000);
    return () => clearTimeout(id);
  }, []);

  const toggle = (id: CategoryId) =>
    setEnabled((s) => {
      const n = new Set(s);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });

  const selectPoi = useCallback((id: string, fly = false) => {
    setSel({ type: 'poi', id });
    const p = POIS.find((x) => x.id === id);
    if (p && !enabled.has(p.cat)) setEnabled((s) => new Set(s).add(p.cat));
    if (fly && p) map.current?.flyTo(p.lng, p.lat, 15.5);
  }, [enabled]);

  const onPick = useCallback((r: SearchResult) => {
    setLegendOpen(false);
    if (r.type === 'poi') selectPoi(r.id, true);
    else if (r.type === 'district') {
      setSel({ type: 'district', id: r.id });
      map.current?.fitDistrict(r.id);
    } else {
      setSel({ type: 'street', name: r.name, sub: r.sub, lng: r.lng, lat: r.lat });
      map.current?.flyTo(r.lng, r.lat, 16);
    }
  }, [selectPoi]);

  const findStreets = useCallback((q: string) => map.current?.findStreets(q) ?? [], []);

  // Keyboard shortcuts.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement)?.tagName === 'INPUT';
      if (e.key === 'Escape') { setSel(null); setLegendOpen(false); return; }
      if (typing || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === '/') { e.preventDefault(); searchInput.current?.focus(); }
      else if (e.key === 'r' || e.key === 'R') { map.current?.reset(); setTilted(false); }
      else if (e.key === 'l' || e.key === 'L') setLegendOpen((o) => !o);
      else if (e.key === 't' || e.key === 'T') setTilted(map.current?.toggleTilt() ?? false);
      else if (e.key === '+' || e.key === '=') map.current?.zoomBy(1);
      else if (e.key === '-') map.current?.zoomBy(-1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const selectedDistrict = sel?.type === 'district' ? sel.id : null;

  return (
    <div className={`app ${sel ? 'has-card' : ''} ${legendOpen ? 'legend-open' : ''}`}>
      <MapView
        ref={map}
        enabled={enabled}
        selectedPoi={sel?.type === 'poi' ? sel.id : null}
        selectedDistrict={selectedDistrict}
        waypoint={waypoint}
        onSelectPoi={(id) => selectPoi(id)}
        onSelectDistrict={(id) => setSel({ type: 'district', id })}
        onClear={() => setSel(null)}
        onCursor={(lng, lat) => setCursor([lng, lat])}
        onHover={setHover}
        onBearing={setBearing}
        onReady={() => setLoaded(true)}
      />
      <div className="vignette" aria-hidden />

      <header className="topbar">
        <div className="brand">
          <div className="brand-title">ABSHERON</div>
          <div className="brand-sub">Baku · Azerbaijan <span className="sep">/</span> Open world map</div>
        </div>
        <Search findStreets={findStreets} onPick={onPick} inputRef={searchInput} />
        <div className="status">
          <span className="clock">{clock}</span>
          {waypoint && <span className="wp-readout">◆ Waypoint {km(PLAYER, waypoint).toFixed(1)} km</span>}
        </div>
      </header>

      <Legend
        enabled={enabled}
        onToggle={toggle}
        onAll={(on) => setEnabled(on ? new Set(ALL) : new Set())}
        open={legendOpen}
        onClose={() => setLegendOpen(false)}
      />

      <InfoCard
        sel={sel}
        waypoint={waypoint}
        onClose={() => setSel(null)}
        onWaypoint={setWaypoint}
        onZoom={(lng, lat) => map.current?.flyTo(lng, lat, 16.5)}
        onZoomDistrict={(id) => map.current?.fitDistrict(id)}
        onPickPoi={(id) => selectPoi(id, true)}
      />

      <Controls
        bearing={bearing}
        tilted={tilted}
        onZoom={(d) => map.current?.zoomBy(d)}
        onNorth={() => { map.current?.resetNorth(); setTilted(false); }}
        onTilt={() => setTilted(map.current?.toggleTilt() ?? false)}
        onReset={() => { map.current?.reset(); setTilted(false); setSel(null); }}
        onLegend={() => setLegendOpen((o) => !o)}
      />

      <footer className="hints">
        <span><kbd>Scroll</kbd> Zoom</span>
        <span><kbd>Drag</kbd> Pan</span>
        <span><kbd>Right-drag</kbd> Rotate</span>
        <span><kbd>/</kbd> Search</span>
        <span><kbd>L</kbd> Legend</span>
        <span><kbd>T</kbd> 3D</span>
        <span><kbd>R</kbd> Reset</span>
        <span className="hint-readout">
          {hover ? <b>{hover}</b> : cursor ? `${cursor[1].toFixed(4)}°N ${cursor[0].toFixed(4)}°E` : `${DISTRICTS.filter((d) => d.kind === 'district').length} districts · ${POIS.length} locations`}
        </span>
      </footer>

      {!loaded && (
        <div className="loading" role="status">
          <div className="loading-title">ABSHERON</div>
          <div className="loading-bar"><span /></div>
          <div className="loading-sub">Loading Baku…</div>
        </div>
      )}
    </div>
  );
}
