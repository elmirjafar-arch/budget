import { POIS, PLAYER } from '../data';
import { DISTRICTS } from '../data/districts';
import { CATEGORY } from '../data/categories';
import type { CategoryId } from '../data/types';
import { Blip } from './Blip';

export type Selection =
  | { type: 'poi'; id: string }
  | { type: 'district'; id: string }
  | { type: 'street'; name: string; sub: string; lng: number; lat: number }
  | null;

interface Props {
  sel: Selection;
  waypoint: [number, number] | null;
  onClose(): void;
  onWaypoint(p: [number, number] | null): void;
  onZoom(lng: number, lat: number): void;
  onZoomDistrict(id: string): void;
  onPickPoi(id: string): void;
}

/** Great-circle distance in km. */
export function km(a: [number, number], b: [number, number]): number {
  const R = 6371, rad = Math.PI / 180;
  const dLat = (b[1] - a[1]) * rad, dLng = (b[0] - a[0]) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

const fmtKm = (d: number) => (d < 1 ? `${Math.round(d * 1000)} m` : `${d.toFixed(1)} km`);
const osm = (lng: number, lat: number) => `https://www.openstreetmap.org/?mlat=${lat.toFixed(5)}&mlon=${lng.toFixed(5)}#map=17/${lat.toFixed(5)}/${lng.toFixed(5)}`;

export function InfoCard({ sel, waypoint, onClose, onWaypoint, onZoom, onZoomDistrict, onPickPoi }: Props) {
  if (!sel) return null;

  let body: JSX.Element;
  let point: [number, number];
  if (sel.type === 'poi') {
    const p = POIS.find((x) => x.id === sel.id);
    if (!p) return null;
    const c = CATEGORY[p.cat];
    point = [p.lng, p.lat];
    body = (
      <>
        <div className="card-kicker">
          <Blip cat={p.cat} size={26} />
          <span style={{ color: c.color }}>{c.one}</span>
          <span className={`tag ${c.game ? 'tag-game' : 'tag-real'}`}>{c.game ? 'Game location' : 'Real place'}</span>
        </div>
        <h2 className="card-title">{p.name}</h2>
        {p.local && <div className="card-local">{p.local}</div>}
        <div className="card-meta">{p.district}</div>
        <p className="card-desc">{p.desc}</p>
      </>
    );
  } else if (sel.type === 'district') {
    const d = DISTRICTS.find((x) => x.id === sel.id);
    if (!d) return null;
    point = [d.lng, d.lat];
    const inside = POIS.filter((p) => p.district.toLowerCase() === d.name.toLowerCase());
    const byCat = inside.reduce<Record<string, number>>((a, p) => ((a[p.cat] = (a[p.cat] ?? 0) + 1), a), {});
    body = (
      <>
        <div className="card-kicker"><span className="kicker-text">{d.kind === 'district' ? 'District' : 'Area'}</span></div>
        <h2 className="card-title">{d.name}</h2>
        <div className="card-local">{d.local}</div>
        <p className="card-desc">{d.desc}</p>
        {inside.length > 0 && (
          <>
            <div className="card-chips">
              {Object.entries(byCat).map(([cat, n]) => (
                <span key={cat} className="count-chip"><Blip cat={cat as CategoryId} size={16} /> {n}</span>
              ))}
            </div>
            <ul className="card-list">
              {inside.slice(0, 6).map((p) => (
                <li key={p.id}><button onClick={() => onPickPoi(p.id)}><Blip cat={p.cat} size={16} /> {p.name}</button></li>
              ))}
            </ul>
          </>
        )}
      </>
    );
  } else {
    point = [sel.lng, sel.lat];
    body = (
      <>
        <div className="card-kicker"><span className="kicker-text">Search result</span></div>
        <h2 className="card-title">{sel.name}</h2>
        <div className="card-meta">{sel.sub}</div>
      </>
    );
  }

  const isWp = waypoint && waypoint[0] === point[0] && waypoint[1] === point[1];
  return (
    <aside className="panel card" aria-label="Location details">
      <button className="card-close" onClick={onClose} aria-label="Close">✕</button>
      {body}
      <div className="card-stats">
        <span><b>{fmtKm(km(PLAYER, point))}</b> from you</span>
        <span className="mono">{point[1].toFixed(4)}°N {point[0].toFixed(4)}°E</span>
      </div>
      <div className="card-actions">
        <button className={`btn ${isWp ? 'btn-on' : 'btn-primary'}`} onClick={() => onWaypoint(isWp ? null : point)}>
          {isWp ? 'Remove waypoint' : 'Set waypoint'}
        </button>
        {sel.type === 'district'
          ? <button className="btn" onClick={() => onZoomDistrict(sel.id)}>Show district</button>
          : <button className="btn" onClick={() => onZoom(point[0], point[1])}>Zoom in</button>}
        <a className="btn btn-ghost" href={osm(point[0], point[1])} target="_blank" rel="noopener">OSM ↗</a>
      </div>
    </aside>
  );
}
