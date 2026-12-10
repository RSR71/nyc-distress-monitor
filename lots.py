#!/usr/bin/env python3
"""Tax lot outline for each building that has an aerial photo, from City Planning's MapPLUTO (public, no key).

  python3 lots.py          # fetch the missing outlines into .cache/lots.json
  python3 build_page.py    # carries each outline next to its photo, for the "Lot outline" view

An outline is stored in the photo's own pixel grid (400 x 300, see aerials.py), so the page draws it straight
over the photo. On Windows use "python" for "python3".
"""
import json, os, sys, time, urllib.parse, urllib.request
from aerials import merc, W, H, HALF

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, ".cache", "lots.json")
SVC = "https://services5.arcgis.com/GfwWNkhOj9bNBqoJ/arcgis/rest/services/MAPPLUTO/FeatureServer/0/query"


def to_px(ring, lat, lng):
    """Web Mercator ring -> flat [x0, y0, x1, y1, ...] in photo pixels (the photo is centered on lat, lng)."""
    cx, cy = merc(lat, lng)
    out = []
    for x, y in ring[:-1] if len(ring) > 1 and ring[0] == ring[-1] else ring:
        out += [round((x - cx + HALF) * W / (2 * HALF)), round((cy + HALF * .75 - y) * H / (1.5 * HALF))]
    return out


def fetch(bbls):
    q = urllib.parse.urlencode({"where": f"BBL in ({','.join(bbls)})", "outFields": "BBL", "outSR": 3857,
                                "geometryPrecision": 1, "f": "json"})
    for t in range(4):
        try:
            r = json.load(urllib.request.urlopen(urllib.request.Request(SVC, q.encode(), {"User-Agent": "nyc-distress-monitor"}), timeout=60))
            if "features" in r:
                return r["features"]
        except Exception:
            pass
        time.sleep(2 * (t + 1))
    return None


def main():
    pick = json.load(open(os.path.join(HERE, ".cache", "aerial_pick.json")))
    lots = json.load(open(OUT)) if os.path.exists(OUT) else {}
    where = {p[0]: (p[1], p[2]) for p in pick}
    todo = [b for b in where if b not in lots and b.isdigit()]
    print(f"{len(pick):,} on the list, {len(todo):,} to fetch", flush=True)
    for k in range(0, len(todo), 100):
        grp = todo[k:k + 100]
        feats = fetch(grp)
        if feats is None:
            print(f"  batch at {k} failed, run again later", flush=True)
            continue
        got = {}
        for f in feats:
            b = str(int(f["attributes"]["BBL"]))
            rings = (f.get("geometry") or {}).get("rings") or []
            if rings:
                got[b] = to_px(max(rings, key=len), *where[b])     # the largest ring is the lot edge
        for b in grp:
            lots[b] = got.get(b, [])                               # [] = MapPLUTO has no shape for this lot
        json.dump(lots, open(OUT, "w"), separators=(",", ":"))
        print(f"  {min(k + 100, len(todo)):,} / {len(todo):,}", flush=True)
    print(f"done: {sum(1 for v in lots.values() if v):,} outlines", flush=True)


if __name__ == "__main__":
    sys.exit(main())
