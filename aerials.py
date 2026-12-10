#!/usr/bin/env python3
"""Aerial photo of each building on the page's photo list, from New York State's public orthoimagery (2024 flight over NYC).

  node aerial_pick.js site/data.js 1500 > .cache/aerial_pick.json   # who gets a photo (uses the page's own scoring)
  python3 aerials.py                                                 # fetch the missing ones into .cache/aerials/
  python3 build_page.py                                              # tiles them into site/aer/N.jpg contact sheets (imgtools.py)

Works on Mac, Windows and Linux: see imgtools.py. On Windows use "python" for "python3" and write the pick list
with:  node aerial_pick.js site/data.js 1500 | Out-File -Encoding ascii .cache/aerial_pick.json

Live Google Maps frames don't load inside claude.ai, so the page ships these photos as its own files.
"""
import json, math, os, sys, time, urllib.request
import imgtools
from concurrent.futures import ThreadPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, ".cache", "aerials")
SVC = "https://orthos.its.ny.gov/arcgis/rest/services/wms/Latest/MapServer/export"
LAYERS = [(1, 2024), (3, 2022)]      # layer ids in the Latest service; NYC's newest flight is 2024
W, H, HALF = 400, 300, 60            # 120 m x 90 m around the tax lot, about 30 cm a pixel


def merc(lat, lng):
    return lng * 20037508.34 / 180, math.log(math.tan((90 + lat) * math.pi / 360)) * 20037508.34 / math.pi


def one(item):
    bbl, lat, lng = item
    dst = os.path.join(OUT, bbl + ".jpg")
    if os.path.exists(dst):
        return bbl, None
    x, y = merc(lat, lng)
    for lyr, yr in LAYERS:
        u = (f"{SVC}?bbox={x-HALF},{y-HALF*.75},{x+HALF},{y+HALF*.75}&bboxSR=3857&imageSR=3857&size={W},{H}"
             f"&format=jpg&layers=show:{lyr}&f=image")
        for t in range(4):
            try:
                b = urllib.request.urlopen(urllib.request.Request(u, headers={"User-Agent": "nyc-distress-monitor"}), timeout=40).read()
                break
            except Exception:
                time.sleep(2 * (t + 1))
        else:
            return bbl, "fail"
        if len(b) > 6000:                       # a blank tile means this flight doesn't cover the spot
            raw = dst + ".raw"
            open(raw, "wb").write(b)
            imgtools.recompress(raw, dst)
            os.remove(raw)
            return bbl, yr
    return bbl, "blank"


def main():
    os.makedirs(OUT, exist_ok=True)
    pick = json.load(open(os.path.join(HERE, ".cache", "aerial_pick.json")))
    yp = os.path.join(OUT, "years.json")
    years = json.load(open(yp)) if os.path.exists(yp) else {}
    todo = [p for p in pick if not os.path.exists(os.path.join(OUT, p[0] + ".jpg"))]
    print(f"{len(pick):,} on the list, {len(todo):,} to fetch", flush=True)
    done = 0
    with ThreadPoolExecutor(8) as ex:
        for bbl, r in ex.map(one, todo):
            done += 1
            if isinstance(r, int):
                years[bbl] = r
            elif r:
                print(f"  {bbl}: {r}", flush=True)
            if done % 250 == 0:
                json.dump(years, open(yp, "w"))
                print(f"  {done:,} / {len(todo):,}", flush=True)
    json.dump(years, open(yp, "w"))
    print("done", flush=True)


if __name__ == "__main__":
    sys.exit(main())
