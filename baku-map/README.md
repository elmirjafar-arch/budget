# Absheron — an open-world map of Baku

An interactive, game-style map of Baku and the Absheron Peninsula, in the style of a video-game pause-menu map. The
geography is real (OpenStreetMap); the look is a custom dark style; on top are 114 locations, both game-style places
(safehouses, missions, garages, races) and real ones (landmarks, beaches, hospitals, police, shops, food, nightlife).

It has nothing to do with the budget app in this repo. It lives in its own folder and isn't part of the live site.

## Run it

```sh
cd baku-map
npm install
npm run dev        # http://localhost:5173
npm run build      # type-check + production build into dist/ (works from any sub-folder)
```

`dist/` is committed, so a Vercel preview of the branch shows the map at `/baku-map/dist/`.

## What's where

| Part | File |
|---|---|
| App shell, state, keyboard shortcuts | `src/App.tsx` |
| Map (MapLibre GL JS): layers, markers, clicks, waypoint, 3D | `src/map/MapView.tsx` |
| The custom map style (colours, roads, water, buildings, labels) | `src/map/style.ts` |
| Marker blips (drawn from Lucide icons) | `src/map/icons.ts` |
| Categories (colour, icon, game or real) | `src/data/categories.ts` |
| Locations | `src/data/pois.json` |
| District / area labels and descriptions | `src/data/districts.ts` |
| District boundaries (clipped to the coastline) | `src/data/districts.geojson` |
| Street search index (≈5,600 streets, loaded on first search) | `src/data/streets.json` |
| Interface panels | `src/ui/` (Search, Legend, InfoCard, Controls, Blip) |
| Scripts that built the data | `tools/` (see `tools/README.md`) |

## Using it

- Scroll or pinch to zoom, drag to pan, right-drag (or two fingers) to rotate and tilt.
- Click a marker or a district for details. **Set waypoint** draws a GPS line from your blip (on Nizami Street).
- Search finds districts, landmarks, all locations and streets. Azerbaijani letters are optional: `icheri`, `neftchilar` and `xetai` all work.
- Keys: `/` search, `L` legend, `T` 3D buildings, `R` reset, `+`/`-` zoom, `Esc` close.
- On phones the legend and the details open as bottom sheets.

## Data & credits

- **Map data**: © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors (ODbL), vector tiles by
  [OpenFreeMap](https://openfreemap.org) in the [OpenMapTiles](https://openmaptiles.org) schema, loaded live in the browser. No API key.
- **Terrain shading**: [AWS Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) (public dataset).
- **District boundaries, real-place coordinates, street index**: [Overture Maps Foundation](https://overturemaps.org)
  (built largely on OpenStreetMap; ODbL / CDLA-Permissive-2.0).
- **Extra street search**: [Photon](https://photon.komoot.io) (OpenStreetMap geocoder). Queries are sent there only
  when you type 3+ letters. The built-in index works without it.
- **Icons**: [Lucide](https://lucide.dev) (ISC). **Fonts**: Oswald and Inter (OFL), bundled.

Game locations (safehouses, missions, garages and most races) are invented. Real places come from open data and
may be out of date.

This is an original fan-style map. It uses no artwork, logos, names or assets from any video game.

## Screenshots

![District selected](screenshots/district.png)
![Waypoint to Sea Breeze](screenshots/waypoint.png)
![Phone](screenshots/phone.png)
