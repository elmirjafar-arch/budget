# Data tools

These scripts built the files in `src/data/` from the open [Overture Maps](https://overturemaps.org) dataset
(release 2026-12-16, read straight from its public S3 bucket, no account needed). Requires Python 3 with
`pyarrow shapely pandas`.

Run from this folder, in order:

1. `python3 fetch_raions.py` and `python3 fetch_land_regions.py`: district (raion) polygons and land polygons.
2. `python3 build_districts.py`: clips the districts to the coastline → copy `districts.geojson` to `../src/data/`.
3. `python3 fetch_places.py`: places in the Baku area. `python3 find.py 'maiden tower|qız qalası'` looks one up.
   `python3 pick.py` suggests real hospitals, police, dealers, shops, restaurants and bars, spread across districts.
   `src/data/pois.json` was then written by hand from those results.
4. `python3 fetch_roads.py` then `python3 streets.py`: the street search index `../src/data/streets.json`.
   (A small follow-up step capped each name to its 3 longest pieces and added the district name.)
