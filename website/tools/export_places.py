"""Build site/data/places.json: mandi coordinates, used to find a visitor's district.

Run again after retraining:
    python tools/export_places.py path/to/APMC_Merged.zip
"""
import json
import sys
import zipfile
from pathlib import Path

import numpy as np
import pandas as pd

DATA = Path(__file__).resolve().parents[1] / "site" / "data"
COLUMNS = ["state_name", "district_name", "market_center_name", "latitude", "longitude"]
MAX_SPREAD_KM = 120  # a mandi this far from its district's other mandis is a data error


def km(lat, lon, lats, lons):
    x = np.radians(lons - lon) * np.cos(np.radians((lats + lat) / 2))
    return 6371 * np.hypot(x, np.radians(lats - lat))


def read_coordinates(path):
    """Row counts for every (state, district, mandi, latitude, longitude)."""
    parts = []
    with zipfile.ZipFile(path) as z, z.open(z.namelist()[0]) as f:
        for chunk in pd.read_csv(f, usecols=COLUMNS, chunksize=2_000_000):
            chunk = chunk.dropna()
            chunk["state_name"] = chunk["state_name"].str.replace(" And ", " and ")
            chunk["market_center_name"] = (chunk["market_center_name"].str.strip()
                                           .str.replace(r"\s+Apmc$", "", regex=True))
            chunk = chunk[chunk["latitude"].between(6, 37.5) & chunk["longitude"].between(68, 98)]
            parts.append(chunk.value_counts().rename("n").reset_index())
    return pd.concat(parts).groupby(COLUMNS)["n"].sum().reset_index()


def main():
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    geo = json.loads((DATA / "model.json").read_text(encoding="utf-8"))["geo"]
    coords = read_coordinates(sys.argv[1])
    # Most reported first. Some mandis are often logged with another district's position,
    # so a position reported under the right district name wins.
    seen = {}
    for r in coords.sort_values("n", ascending=False).itertuples():
        seen.setdefault((r.state_name, r.market_center_name), []).append(r)

    def position(state, district, mandi):
        rows = seen.get((state, mandi))
        if not rows:
            return None
        name = district.strip().lower()
        r = next((r for r in rows if r.district_name.strip().lower() == name), rows[0])
        return r.latitude, r.longitude

    places, empty, dropped = [], [], 0
    for state, districts in geo.items():
        for district, mandis in districts.items():
            points = np.array([p for m in mandis if (p := position(state, district, m))])
            if not len(points):
                empty.append(f"{district}, {state}")
                continue
            lat, lon = np.median(points, axis=0)
            keep = points[km(lat, lon, points[:, 0], points[:, 1]) <= MAX_SPREAD_KM]
            dropped += len(points) - len(keep)
            if not len(keep):
                empty.append(f"{district}, {state}")
                continue
            for p in sorted({(round(float(a), 3), round(float(b), 3)) for a, b in keep}):
                places.append([p[0], p[1], state, district])

    (DATA / "places.json").write_text(json.dumps(places, separators=(",", ":")), encoding="utf-8")
    print(f"Wrote {len(places)} points; dropped {dropped} outliers; "
          f"{len(empty)} districts without a position: {empty}")


if __name__ == "__main__":
    main()
