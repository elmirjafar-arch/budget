import type { Map as MLMap } from 'maplibre-gl';
import { CATEGORIES } from '../data/categories';

// Lucide icons (ISC licence), imported as raw SVG text at build time.
import house from 'lucide-static/icons/house.svg?raw';
import crosshair from 'lucide-static/icons/crosshair.svg?raw';
import warehouse from 'lucide-static/icons/warehouse.svg?raw';
import flag from 'lucide-static/icons/flag.svg?raw';
import shirt from 'lucide-static/icons/shirt.svg?raw';
import utensils from 'lucide-static/icons/utensils.svg?raw';
import martini from 'lucide-static/icons/martini.svg?raw';
import carFront from 'lucide-static/icons/car-front.svg?raw';
import shield from 'lucide-static/icons/shield.svg?raw';
import cross from 'lucide-static/icons/cross.svg?raw';
import umbrella from 'lucide-static/icons/umbrella.svg?raw';
import camera from 'lucide-static/icons/camera.svg?raw';
import navigation from 'lucide-static/icons/navigation-2.svg?raw';
import mapPin from 'lucide-static/icons/map-pin.svg?raw';

const RAW: Record<string, string> = {
  house, crosshair, warehouse, flag, shirt, utensils, martini, 'car-front': carFront,
  shield, cross, umbrella, camera, 'navigation-2': navigation, 'map-pin': mapPin,
};

/** Inner elements of a Lucide SVG (paths, circles...). */
export function iconInner(name: string): string {
  const svg = RAW[name] ?? '';
  const m = svg.match(/<svg[^>]*>([\s\S]*?)<\/svg>/);
  return m ? m[1] : '';
}

/** Small inline SVG for the UI (legend, cards). */
export function iconSvg(name: string, color: string, size = 16, stroke = 2.2): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round">${iconInner(name)}</svg>`;
}

/** The round map blip: coloured disc, dark ring, glyph. Drawn at 2x for sharp screens. */
function blipSvg(fill: string, ink: string, icon: string, px: number): string {
  const r = px / 2;
  const g = px * 0.5; // glyph size
  const o = (px - g) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 ${px} ${px}">
    <circle cx="${r}" cy="${r}" r="${r - 1}" fill="#05080a" fill-opacity="0.85"/>
    <circle cx="${r}" cy="${r}" r="${r - px * 0.09}" fill="${fill}"/>
    <svg x="${o}" y="${o}" width="${g}" height="${g}" viewBox="0 0 24 24" fill="none" stroke="${ink}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">${iconInner(icon)}</svg>
  </svg>`;
}

function load(svg: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  });
}

export async function addIcons(map: MLMap): Promise<void> {
  const PX = 64; // 32 css px at pixelRatio 2
  const jobs = CATEGORIES.map(async (c) => {
    const img = await load(blipSvg(c.color, c.ink, c.icon, PX));
    if (!map.hasImage(`blip-${c.id}`)) map.addImage(`blip-${c.id}`, img, { pixelRatio: 2 });
  });
  // Waypoint: magenta pin-blip. Player: white arrow.
  jobs.push(
    load(blipSvg('#e040fb', '#ffffff', 'map-pin', PX)).then((img) => {
      if (!map.hasImage('blip-waypoint')) map.addImage('blip-waypoint', img, { pixelRatio: 2 });
    }),
  );
  jobs.push(
    load(`<svg xmlns="http://www.w3.org/2000/svg" width="${PX}" height="${PX}" viewBox="0 0 24 24">
      <path d="M12 2 19 21 12 17 5 21Z" fill="#ffffff" stroke="#05080a" stroke-width="1.6" stroke-linejoin="round"/></svg>`).then((img) => {
      if (!map.hasImage('blip-player')) map.addImage('blip-player', img, { pixelRatio: 2 });
    }),
  );
  await Promise.all(jobs);
}
