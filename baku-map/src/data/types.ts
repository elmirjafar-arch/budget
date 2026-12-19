export type CategoryId =
  | 'safehouse' | 'mission' | 'garage' | 'clothing' | 'restaurant' | 'bar'
  | 'dealership' | 'police' | 'hospital' | 'racing' | 'beach' | 'tourist';

export interface Category {
  id: CategoryId;
  label: string;
  /** Singular, for cards and search results. */
  one: string;
  /** Marker fill colour. */
  color: string;
  /** Colour of the glyph drawn on the marker. */
  ink: string;
  /** Lucide icon name (lucide-static, ISC licence). */
  icon: string;
  /** True for invented game locations, false for real places. */
  game: boolean;
}

export interface Poi {
  id: string;
  cat: CategoryId;
  name: string;
  /** Local / Azerbaijani name, when it differs. */
  local?: string;
  district: string;
  lng: number;
  lat: number;
  desc: string;
}

export interface District {
  id: string;
  name: string;
  local: string;
  kind: 'district' | 'area';
  lng: number;
  lat: number;
  /** Zoom from which the label shows. */
  minzoom: number;
  desc: string;
}
