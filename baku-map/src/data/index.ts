import raw from './pois.json';
import type { Poi } from './types';

export const POIS = raw as Poi[];
/** Where the player blip stands: Nizami Street, just off Fountains Square. */
export const PLAYER: [number, number] = [49.8398, 40.3724];
