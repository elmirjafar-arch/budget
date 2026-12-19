import { CATEGORIES } from '../data/categories';
import { POIS } from '../data';
import type { CategoryId } from '../data/types';
import { Blip } from './Blip';

const COUNTS = POIS.reduce<Record<string, number>>((a, p) => ((a[p.cat] = (a[p.cat] ?? 0) + 1), a), {});

interface Props {
  enabled: Set<CategoryId>;
  onToggle(id: CategoryId): void;
  onAll(on: boolean): void;
  open: boolean;
  onClose(): void;
}

export function Legend({ enabled, onToggle, onAll, open, onClose }: Props) {
  const group = (game: boolean) => CATEGORIES.filter((c) => c.game === game);
  return (
    <aside className={`panel legend ${open ? 'open' : ''}`} aria-label="Map legend">
      <header className="panel-head">
        <h2>Legend</h2>
        <div className="head-actions">
          <button className="chip" onClick={() => onAll(true)}>All</button>
          <button className="chip" onClick={() => onAll(false)}>None</button>
          <button className="chip close-sheet" onClick={onClose} aria-label="Close legend">✕</button>
        </div>
      </header>
      {[true, false].map((game) => (
        <section key={String(game)}>
          <h3>{game ? 'Game' : 'Real places'}</h3>
          <ul>
            {group(game).map((c) => {
              const on = enabled.has(c.id);
              return (
                <li key={c.id}>
                  <button className={`legend-row ${on ? 'on' : 'off'}`} onClick={() => onToggle(c.id)} aria-pressed={on}>
                    <Blip cat={c.id} />
                    <span className="legend-label">{c.label}</span>
                    <span className="legend-count">{COUNTS[c.id] ?? 0}</span>
                    <span className="legend-check" aria-hidden>{on ? '●' : '○'}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </aside>
  );
}
