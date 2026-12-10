#!/usr/bin/env python3
"""Map shapes and sale comps for the NYC Multifamily Distress Monitor.

    python3 extras.py

Community district boundaries (NYC Planning, 5crt-au7u), simplified for the page.
Multifamily sale comps: DOF rolling sales (usep-8jbt, last 12 months) plus the 2025 annualized
sales file (w2pb-icbu): rental walk-ups, elevator rentals and 4-10 unit rentals with 5+ units,
sold for $250K+ at $40K to $3M a unit (drops $0 transfers and bulk or partial-interest deals).
Standard library only. Writes geo.json and comps.json next to this script.
"""
import json, os, statistics, time, urllib.error, urllib.parse, urllib.request
from datetime import date

HERE = os.path.dirname(os.path.abspath(__file__))
SOC = "https://data.cityofnewyork.us/resource/"
UA = {"User-Agent": "nyc-distress-monitor/2.0"}


def get(url, tries=8):
    """Retries with exponential backoff, about 6 minutes in all (same as refresh_nyc.py)."""
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=180) as r:
                return json.loads(r.read())
        except (urllib.error.URLError, TimeoutError, ConnectionError, json.JSONDecodeError) as e:
            if i == tries - 1 or getattr(e, "code", None) in (400, 403, 404):
                raise
            time.sleep(min(120, 5 * 2 ** i))


def soql(ds, where=None, select=None, page=50000):
    rows, off = [], 0
    while True:
        p = {"$limit": page, "$offset": off, "$order": ":id"}
        if where: p["$where"] = where
        if select: p["$select"] = select
        chunk = get(SOC + ds + ".json?" + urllib.parse.urlencode(p))
        rows += chunk
        if len(chunk) < page: return rows
        off += page


def simplify(pts, tol):
    """Douglas-Peucker on [lng, lat] points."""
    if len(pts) < 4: return pts
    def d(p, a, b):
        (x, y), (x1, y1), (x2, y2) = p, a, b
        dx, dy = x2 - x1, y2 - y1
        if dx == dy == 0: return ((x - x1) ** 2 + (y - y1) ** 2) ** .5
        t = max(0, min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy)))
        return ((x - x1 - t * dx) ** 2 + (y - y1 - t * dy) ** 2) ** .5
    keep = [False] * len(pts); keep[0] = keep[-1] = True
    stack = [(0, len(pts) - 1)]
    while stack:
        i, j = stack.pop()
        best, k = 0, None
        for m in range(i + 1, j):
            v = d(pts[m], pts[i], pts[j])
            if v > best: best, k = v, m
        if k is not None and best > tol:
            keep[k] = True; stack += [(i, k), (k, j)]
    return [p for p, ok in zip(pts, keep) if ok]


def geo():
    rows = soql("5crt-au7u", select="boro_cd,the_geom")
    out = {}
    for r in rows:
        cd = r["boro_cd"]
        if int(cd) % 100 > 18:  # joint interest areas (parks, airports): no housing
            continue
        rings = []
        for poly in r["the_geom"]["coordinates"]:
            ring = simplify(poly[0], 0.00035)
            if len(ring) >= 4:
                rings.append([[round(p[1], 4), round(p[0], 4)] for p in ring])
        out[cd] = rings
    return out


CATS = ("07 RENTALS - WALKUP APARTMENTS", "08 RENTALS - ELEVATOR APARTMENTS", "14 RENTALS - 4-10 UNIT")


def comps(cd_of):
    where = ("building_class_category in(" + ",".join(f"'{c}'" for c in CATS) + ") AND sale_price>=250000")
    sel = "borough,block,lot,address,zip_code,residential_units,gross_square_feet,year_built,sale_price,sale_date,building_class_at_time_of,neighborhood"
    rows = soql("usep-8jbt", where, sel) + soql("w2pb-icbu", where + f" AND sale_date>='{date.today().year - 1}-01-01'", sel)
    seen, sales = set(), []
    for r in rows:
        try:
            u = int(float(r.get("residential_units") or 0)); p = float(r["sale_price"])
        except ValueError:
            continue
        if u < 5 or not (40000 <= p / u <= 3_000_000): continue
        bbl = f"{int(r['borough'])}{int(r['block']):05d}{int(r['lot']):04d}"
        key = (bbl, r["sale_date"][:10])
        if key in seen: continue
        seen.add(key)
        sf = int(float(str(r.get("gross_square_feet") or "0").replace(",", "") or 0))
        sales.append({"bbl": bbl, "cd": cd_of.get(bbl), "boro": r["borough"], "addr": (r.get("address") or "").title(),
                      "nb": (r.get("neighborhood") or "").title(), "u": u, "sf": sf, "yb": r.get("year_built"),
                      "p": int(p), "d": r["sale_date"][:10], "cls": r.get("building_class_at_time_of")})
    by = {}
    for s in sales:
        by.setdefault(s["cd"] or ("b" + s["boro"]), []).append(s)
        by.setdefault("b" + s["boro"], []) if s["cd"] else None
    q = lambda v, f: round(v[min(len(v) - 1, int(f * len(v)))])
    def summ(L):
        pu = sorted(s["p"] / s["u"] for s in L)
        return {"n": len(L), "ppu": [q(pu, .25), round(statistics.median(pu)), q(pu, .75)],
                "recent": [[s["addr"], s["nb"], s["u"], s["sf"], s["p"], s["d"], s["yb"], s["bbl"]]
                           for s in sorted(L, key=lambda s: s["d"], reverse=True)[:12]]}
    cds = {}
    for k in sorted({s["cd"] for s in sales if s["cd"]}):
        L = [s for s in sales if s["cd"] == k]
        cds[k] = summ(L)
    boros = {b: summ([s for s in sales if s["boro"] == b]) for b in "12345" if any(s["boro"] == b for s in sales)}
    return {"pulled": date.today().isoformat(), "n": len(sales), "cds": cds, "boros": boros,
            "src": "NYC DOF rolling sales (last 12 months) and 2025 annualized sales",
            "range": [min(s["d"] for s in sales), max(s["d"] for s in sales)],
            "city": summ(sales)["ppu"]}


def main():
    uni = os.path.join(HERE, ".cache", "universe5.json")
    U = json.load(open(uni))
    cd_of = {k: v.get("cd") for k, v in U.items()}
    G = geo()
    json.dump(G, open(os.path.join(HERE, "geo.json"), "w"), separators=(",", ":"))
    print(f"geo: {len(G)} community districts, {os.path.getsize(os.path.join(HERE, 'geo.json'))/1e3:.0f} KB")
    C = comps(cd_of)
    json.dump(C, open(os.path.join(HERE, "comps.json"), "w"), separators=(",", ":"))
    print(f"comps: {C['n']} multifamily sales {C['range'][0]} to {C['range'][1]}, {len(C['cds'])} districts, citywide $/unit {C['city']}")


if __name__ == "__main__":
    main()
