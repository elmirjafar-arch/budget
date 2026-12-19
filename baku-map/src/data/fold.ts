/** Fold Azerbaijani letters and case so "icheri" finds "İçərişəhər" and "neftchilar" finds "Neftçilər". */
export function fold(s: string): string {
  return s
    .toLocaleLowerCase('en')
    .replace(/[əä]/g, 'a').replace(/ı|i̇/g, 'i').replace(/ç/g, 'ch').replace(/ş/g, 'sh')
    .replace(/ğ/g, 'gh').replace(/ö/g, 'o').replace(/ü/g, 'u').replace(/x/g, 'kh').replace(/q/g, 'g')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
}

/** [name, English name or 0, lng, lat, road rank (0 = motorway), district] */
export type StreetRow = [string, string | 0, number, number, number, string];

let streets: Promise<{ row: StreetRow; keys: string[] }[]> | null = null;

/** Street index built from Overture Maps road segments (OpenStreetMap data). Loaded on first search. */
export function loadStreets() {
  streets ??= import('./streets.json').then((m) =>
    (m.default as StreetRow[]).map((row) => ({ row, keys: [fold(row[0]), row[1] ? fold(row[1]) : ''] })),
  );
  return streets;
}
