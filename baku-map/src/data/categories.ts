import type { Category, CategoryId } from './types';

export const CATEGORIES: Category[] = [
  { id: 'safehouse',  label: 'Safehouses', one: 'Safehouse',        color: '#34d399', ink: '#04150d', icon: 'house',     game: true },
  { id: 'mission',    label: 'Missions', one: 'Mission',          color: '#facc15', ink: '#1a1400', icon: 'crosshair', game: true },
  { id: 'garage',     label: 'Garages', one: 'Garage',           color: '#94a3b8', ink: '#0b1016', icon: 'warehouse', game: true },
  { id: 'racing',     label: 'Racing', one: 'Race',            color: '#a3e635', ink: '#0d1600', icon: 'flag',      game: true },
  { id: 'clothing',   label: 'Clothing stores', one: 'Clothing store',   color: '#a78bfa', ink: '#ffffff', icon: 'shirt',     game: false },
  { id: 'restaurant', label: 'Restaurants', one: 'Restaurant',       color: '#fb923c', ink: '#1c0b00', icon: 'utensils',  game: false },
  { id: 'bar',        label: 'Bars & clubs', one: 'Bar / club',      color: '#f472b6', ink: '#1d0410', icon: 'martini',   game: false },
  { id: 'dealership', label: 'Car dealerships', one: 'Car dealership',   color: '#38bdf8', ink: '#001522', icon: 'car-front', game: false },
  { id: 'police',     label: 'Police stations', one: 'Police station',   color: '#3b6cf6', ink: '#ffffff', icon: 'shield',    game: false },
  { id: 'hospital',   label: 'Hospitals', one: 'Hospital',         color: '#ef4444', ink: '#ffffff', icon: 'cross',     game: false },
  { id: 'beach',      label: 'Beaches', one: 'Beach',           color: '#22d3ee', ink: '#00171c', icon: 'umbrella',  game: false },
  { id: 'tourist',    label: 'Tourist attractions', one: 'Tourist attraction', color: '#f5f5f4', ink: '#111418', icon: 'camera',  game: false },
];

export const CATEGORY: Record<CategoryId, Category> = Object.fromEntries(
  CATEGORIES.map((c) => [c.id, c]),
) as Record<CategoryId, Category>;
