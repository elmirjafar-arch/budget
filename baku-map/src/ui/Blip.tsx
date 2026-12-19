import { CATEGORY } from '../data/categories';
import { iconSvg } from '../map/icons';
import type { CategoryId } from '../data/types';

/** The round category blip, same look as on the map. */
export function Blip({ cat, size = 22 }: { cat: CategoryId; size?: number }) {
  const c = CATEGORY[cat];
  return (
    <span
      className="blip"
      style={{ width: size, height: size, background: c.color, boxShadow: '0 0 0 2px rgba(5,8,10,.85)' }}
      dangerouslySetInnerHTML={{ __html: iconSvg(c.icon, c.ink, Math.round(size * 0.56), 2.6) }}
    />
  );
}
