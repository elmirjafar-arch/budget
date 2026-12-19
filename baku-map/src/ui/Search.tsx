import { useEffect, useMemo, useRef, useState } from 'react';
import { POIS } from '../data';
import { DISTRICTS } from '../data/districts';
import { CATEGORY } from '../data/categories';
import type { CategoryId } from '../data/types';
import type { StreetHit } from '../map/MapView';
import { Blip } from './Blip';
import { fold, loadStreets, type StreetRow } from '../data/fold';

export { fold };

export type SearchResult =
  | { type: 'poi'; id: string; name: string; sub: string; cat: CategoryId; lng: number; lat: number }
  | { type: 'district'; id: string; name: string; sub: string; lng: number; lat: number }
  | { type: 'street'; id: string; name: string; sub: string; lng: number; lat: number };

const BBOX = '49.2,39.9,50.7,40.8';

interface Props {
  findStreets(q: string): StreetHit[];
  onPick(r: SearchResult): void;
  inputRef: React.RefObject<HTMLInputElement>;
}

export function Search({ findStreets, onPick, inputRef }: Props) {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [remote, setRemote] = useState<SearchResult[]>([]);
  const [index, setIndex] = useState<{ row: StreetRow; keys: string[] }[] | null>(null);
  const wantIndex = () => { if (!index) loadStreets().then(setIndex); };
  const timer = useRef<number>();

  const local = useMemo<SearchResult[]>(() => {
    const f = fold(q);
    if (f.length < 2) return [];
    const score = (...names: (string | undefined)[]) => {
      let best = 0;
      for (const n of names) {
        if (!n) continue;
        const k = fold(n);
        if (k.startsWith(f)) best = Math.max(best, 3);
        else if (k.split(' ').some((w) => w.startsWith(f))) best = Math.max(best, 2);
        else if (k.includes(f)) best = Math.max(best, 1);
      }
      return best;
    };
    const out: (SearchResult & { s: number })[] = [];
    for (const d of DISTRICTS) {
      const s = score(d.name, d.local);
      if (s) out.push({ type: 'district', id: d.id, name: d.name, sub: d.kind === 'district' ? `District · ${d.local}` : `Area · ${d.local}`, lng: d.lng, lat: d.lat, s: s + 0.5 });
    }
    for (const p of POIS) {
      const s = score(p.name, p.local, p.district);
      if (s) out.push({ type: 'poi', id: p.id, name: p.name, sub: `${CATEGORY[p.cat].one} · ${p.district}`, cat: p.cat, lng: p.lng, lat: p.lat, s: score(p.name, p.local) ? s : 0.2 });
    }
    // Streets: the built-in index first (whole peninsula), then whatever is loaded on screen.
    const seen = new Set<string>();
    if (index) {
      let n = 0;
      for (const { row, keys } of index) {
        const k = keys[0].startsWith(f) || keys[1].startsWith(f) ? 1.6
          : keys.some((x) => x.split(' ').some((w) => w.startsWith(f))) ? 1.3
          : keys.some((x) => x.includes(f)) ? 0.8 : 0;
        if (!k || seen.has(row[0])) continue;
        seen.add(row[0]);
        const label = row[1] || row[0];
        out.push({ type: 'street', id: `ix-${row[0]}-${row[2]}`, name: label, sub: `${row[1] ? row[0] + ' · ' : ''}${row[5] || 'Absheron'}`, lng: row[2], lat: row[3], s: k - row[4] * 0.04 });
        if (++n >= 12) break;
      }
    }
    for (const st of findStreets(q)) {
      if (seen.has(st.name)) continue;
      out.push({ type: 'street', id: `st-${st.name}`, name: st.name, sub: 'Street · on screen', lng: st.lng, lat: st.lat, s: 1.1 });
    }
    return out.sort((a, b) => b.s - a.s).slice(0, 8);
  }, [q, findStreets, index]);

  // Streets anywhere in Baku: OpenStreetMap search via Photon (debounced, limited to the peninsula).
  useEffect(() => {
    window.clearTimeout(timer.current);
    setRemote([]);
    if (q.trim().length < 3) return;
    const ctl = new AbortController();
    timer.current = window.setTimeout(async () => {
      try {
        const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&bbox=${BBOX}&limit=6&lang=en`;
        const res = await fetch(url, { signal: ctl.signal });
        if (!res.ok) return;
        const data = await res.json();
        const hits: SearchResult[] = [];
        for (const f of data.features ?? []) {
          const p = f.properties ?? {};
          const [lng, lat] = f.geometry?.coordinates ?? [];
          if (typeof lng !== 'number') continue;
          const name = p.name || p.street;
          if (!name) continue;
          const kind = p.osm_value === 'residential' || p.osm_key === 'highway' ? 'Street' : (p.osm_value || 'Place').replace(/_/g, ' ');
          const where = [p.district, p.city || p.county].filter(Boolean).join(', ');
          hits.push({ type: 'street', id: `ph-${p.osm_type}${p.osm_id}`, name, sub: `${kind[0].toUpperCase()}${kind.slice(1)}${where ? ' · ' + where : ''}`, lng, lat });
        }
        setRemote(hits);
      } catch {
        /* offline or blocked: local results still work */
      }
    }, 350);
    return () => {
      ctl.abort();
      window.clearTimeout(timer.current);
    };
  }, [q]);

  const results = useMemo(() => {
    const seen = new Set(local.map((r) => fold(r.name)));
    return [...local, ...remote.filter((r) => !seen.has(fold(r.name)))].slice(0, 10);
  }, [local, remote]);

  useEffect(() => setActive(0), [q]);

  const pick = (r: SearchResult) => {
    onPick(r);
    setOpen(false);
    setQ(r.name);
    inputRef.current?.blur();
  };

  return (
    <div className="search" role="combobox" aria-expanded={open && results.length > 0} aria-haspopup="listbox">
      <svg className="search-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
      <input
        ref={inputRef}
        value={q}
        placeholder="Search district, street or landmark"
        aria-label="Search"
        onChange={(e) => { setQ(e.target.value); setOpen(true); wantIndex(); }}
        onFocus={() => { setOpen(true); wantIndex(); }}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(a + 1, results.length - 1)); }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
          else if (e.key === 'Enter' && results[active]) pick(results[active]);
          else if (e.key === 'Escape') { setOpen(false); inputRef.current?.blur(); }
        }}
      />
      {q && <button className="search-clear" aria-label="Clear search" onClick={() => { setQ(''); inputRef.current?.focus(); }}>✕</button>}
      {open && q.trim().length >= 2 && (
        <ul className="results" role="listbox">
          {results.length === 0 && <li className="empty">No matches</li>}
          {results.map((r, i) => (
            <li key={r.type + r.id} role="option" aria-selected={i === active}>
              <button className={i === active ? 'active' : ''} onMouseDown={(e) => e.preventDefault()} onClick={() => pick(r)} onMouseEnter={() => setActive(i)}>
                {r.type === 'poi' ? <Blip cat={r.cat} size={20} /> : <span className={`result-dot ${r.type}`} />}
                <span className="result-text">
                  <span className="result-name">{r.name}</span>
                  <span className="result-sub">{r.sub}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
