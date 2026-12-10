#!/usr/bin/env python3
"""Reported loan terms (real maturity dates, not estimates) for NYC multifamily buildings.

    python3 loan_facts.py            # HUD download + any agency files you saved, geocode, write loan_facts.json
    python3 loan_facts.py --cached   # reuse the HUD files already in .cache/hud/

Sources
  HUD / FHA-insured loans   Public, monthly. "Active MF Insured Mortgages" (FHA-BF90-RM-A.xlsx: maturity date,
                            original amount, rate, balance, holder) joined on FHA number to "Insured Active
                            Multifamily FHA Property Addresses" for the street address.
                            https://www.hud.gov/hud-partners/multifamily-fhasl-active
  Fannie Mae (DUS Disclose) Free account at https://mfdusdisclose.fanniemae.com. Export the loan search for
                            New York, NY (or the whole state) as CSV or Excel and save it in agency_files/.
  Freddie Mac (K-Deals)     Free account at Freddie Mac Multifamily Investor Access. Save the loan-level
                            file (CSV or Excel) in agency_files/.
  CMBS                      cmbs_tapes.py (SEC EDGAR loan tapes) writes cmbs.json; build_page.py reads that directly.

Agency files are read by column name, so the exact layout doesn't matter as long as the file has a street
address, a ZIP (or city), and a maturity date. Files whose name contains "fannie" or "freddie" are labeled
that way; anything else is labeled "Agency". Each property is matched to a tax lot (BBL) with NYC Planning's
GeoSearch (no key). Output: loan_facts.json next to this script, which build_page.py puts on the page.
"""
import argparse, concurrent.futures as cf, csv, json, os, re, sys, time, urllib.parse, urllib.request
from datetime import date, datetime, timedelta

import xlsx_lite

HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.path.join(HERE, ".cache", "hud")
DROP = os.path.join(HERE, "agency_files")
OUT = os.path.join(HERE, "loan_facts.json")
GEOC = os.path.join(HERE, ".cache", "geosearch_facts2.json")
HUD = "https://www.hud.gov/sites/default/files/Housing/documents/"
HUD_FILES = {"loans": "FHA-BF90-RM-A.xlsx", "addr": "InsuredActiveMultifamilyFHAPropertyAddresses.xlsx"}
UA = {"User-Agent": "nyc-distress-monitor/2.0"}
# 110xx and 115xx are mostly Nassau County; only 11004 and 11005 of them are in Queens
NYC_ZIP = re.compile(r"^(10[0-4]\d\d|11[12346]\d\d|11004|11005)$")
ZIP_BORO = {"100": "1", "101": "1", "102": "1", "103": "5", "104": "2", "111": "4", "112": "3", "113": "4", "114": "4", "116": "4"}


def zip_boro(z):
    z = (z or "")[:5]
    return "4" if z in ("11004", "11005") else ZIP_BORO.get(z[:3])
NYC_CITY = re.compile(r"NEW YORK|MANHATTAN|BRONX|BROOKLYN|STATEN|QUEENS|ASTORIA|FLUSHING|JAMAICA|LONG ISLAND CITY|"
                      r"FOREST HILLS|REGO PARK|ELMHURST|JACKSON HEIGHTS|CORONA|WOODSIDE|SUNNYSIDE|RIDGEWOOD|BAYSIDE|"
                      r"FAR ROCKAWAY|ARVERNE|KEW GARDENS|RICHMOND HILL|OZONE PARK|HOLLIS|FRESH MEADOWS|WHITESTONE", re.I)


def fetch(name):
    os.makedirs(CACHE, exist_ok=True)
    p = os.path.join(CACHE, name)
    req = urllib.request.Request(HUD + name, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=120) as r:
        open(p, "wb").write(r.read())
    return p


def xdate(v):
    """Excel serial, ISO, or m/d/y → YYYY-MM-DD."""
    v = str(v or "").strip()
    if not v: return None
    try:
        f = float(v)
        if 20000 < f < 80000:
            return (date(1899, 12, 30) + timedelta(days=int(f))).isoformat()
    except ValueError:
        pass
    for fmt in ("%Y-%m-%d", "%m/%d/%Y", "%m/%d/%y", "%Y%m%d", "%m/%Y", "%Y-%m"):
        try:
            return datetime.strptime(v, fmt).date().isoformat()
        except ValueError:
            continue
    m = re.match(r"(\d{4})-(\d\d)-(\d\d)", v)
    return m.group(0) if m else None


def num(v):
    try:
        return float(str(v).replace(",", "").replace("$", "").replace("%", "").strip())
    except ValueError:
        return None


def table(path):
    """CSV or xlsx → (header, rows), header row = first row with 5+ filled cells."""
    if path.lower().endswith((".xlsx", ".xlsm")):
        R = xlsx_lite.rows(path)
    else:
        with open(path, newline="", encoding="utf-8-sig", errors="replace") as f:
            R = list(csv.reader(f))
    hi = next((i for i, r in enumerate(R) if sum(1 for x in r if str(x).strip()) >= 5), 0)
    head = [str(h).strip() for h in R[hi]]
    return head, [r + [""] * (len(head) - len(r)) for r in R[hi + 1:]]


def hud():
    paths = {}
    for k, n in HUD_FILES.items():
        p = os.path.join(CACHE, n)
        paths[k] = p if (ARGS.cached and os.path.exists(p)) else fetch(n)
    h, rows = table(paths["loans"])
    ix = {c: i for i, c in enumerate(h)}
    loans = {}
    for r in rows:
        g = lambda c: str(r[ix[c]]).strip()
        if g("PROPERTY STATE") != "NY": continue
        loans[g("HUD PROJECT NUMBER").zfill(8)] = {
            "id": g("HUD PROJECT NUMBER"), "name": g("PROPERTY NAME"), "zip": g("PROPERTY ZIP")[:5], "units": num(g("UNITS")),
            "orig": xdate(g("FINAL ENDORSEMENT DATE")) or xdate(g("INITIAL ENDORSEMENT DATE")),
            "mat": xdate(g("MATURITY DATE")), "amt": num(g("ORIGINAL MORTGAGE AMOUNT")), "bal": num(g("AMORITIZED PRINCIPAL BALANCE")),
            "rate": num(g("INTEREST RATE")), "term": num(g("TERM IN MONTHS")), "holder": g("HOLDER NAME").title(),
            "servicer": g("SERVICER NAME").title(), "prog": g("SOA CATEGORY/SUB CATEGORY"),
            "tc": 1 if g("TC") else 0}
    h, rows = table(paths["addr"])
    ix = {c: i for i, c in enumerate(h)}
    out = []
    for r in rows:
        g = lambda c: str(r[ix[c]]).strip()
        L = loans.get(g("fha_number").zfill(8))
        if not L or g("state_code") != "NY": continue
        z = g("zip_code")[:5]
        if not NYC_ZIP.match(z): continue
        out.append({**L, "src": "HUD", "addr": g("address_line1_text"), "zip": z, "name": g("property_name_text") or L["name"]})
    print(f"HUD: {len(loans):,} active NY loans, {len(out):,} with a NYC street address", flush=True)
    return out


ALIAS = {
    "addr": [r"^(property )?(street )?address( line)? ?1?$", r"property address", r"^street", r"address"],
    "zip": [r"zip", r"postal"],
    "city": [r"city"],
    "mat": [r"maturity date", r"^maturity", r"loan maturity", r"mat(urity)? ?dt"],
    "orig": [r"origination date", r"note date", r"first payment", r"issue date", r"funding date"],
    "amt": [r"original (loan|note|mortgage|upb|principal)", r"origination (amount|balance|upb)", r"original balance", r"loan amount"],
    "bal": [r"current (upb|balance|principal|loan)", r"unpaid principal", r"^upb$", r"ending (scheduled )?balance"],
    "rate": [r"(note|interest|current|coupon) rate", r"^rate$"],
    "name": [r"property name", r"^name$", r"deal name"],
    "id": [r"loan (id|number|#)", r"loan identifier", r"pool (id|number)", r"^id$"],
    "holder": [r"lender", r"seller", r"originator", r"servicer"],
    "units": [r"units", r"number of units"],
    "status": [r"status", r"delinquen", r"days past due"],
}


def agency_files():
    if not os.path.isdir(DROP): return []
    out = []
    for f in sorted(os.listdir(DROP)):
        if not f.lower().endswith((".csv", ".xlsx", ".xlsm", ".txt")): continue
        src = "Fannie Mae" if "fannie" in f.lower() else "Freddie Mac" if "freddie" in f.lower() else "Agency"
        head, rows = table(os.path.join(DROP, f))
        low = [h.lower() for h in head]
        col = {}
        for k, pats in ALIAS.items():
            for p in pats:
                hit = next((i for i, h in enumerate(low) if re.search(p, h) and i not in col.values()), None)
                if hit is not None: col[k] = hit; break
        if "addr" not in col or "mat" not in col or ("zip" not in col and "city" not in col):
            print(f"  {f}: skipped, needs address, ZIP or city, and maturity date columns. Found: {head[:20]}", flush=True)
            continue
        n = 0
        for r in rows:
            g = lambda k: str(r[col[k]]).strip() if k in col else ""
            z = re.sub(r"\D", "", g("zip"))[:5]
            if z and not NYC_ZIP.match(z): continue
            if not z and not NYC_CITY.search(g("city")): continue
            if not g("addr") or not xdate(g("mat")): continue
            out.append({"src": src, "addr": g("addr"), "zip": z or g("city"), "mat": xdate(g("mat")), "orig": xdate(g("orig")),
                        "amt": num(g("amt")), "bal": num(g("bal")), "rate": num(g("rate")), "name": g("name"), "id": g("id"),
                        "holder": g("holder"), "units": num(g("units")), "status": g("status"), "file": f})
            n += 1
        print(f"  {f}: {n:,} NYC loans ({src})", flush=True)
    return out


def geosearch(addr, z):
    q = urllib.parse.urlencode({"text": f"{addr} {z}", "size": 1})
    for i in range(3):
        try:
            with urllib.request.urlopen(urllib.request.Request("https://geosearch.planninglabs.nyc/v2/search?" + q, headers=UA), timeout=30) as r:
                feats = json.loads(r.read()).get("features") or []
            break
        except Exception:
            if i == 2: return False   # a failed lookup: the caller must not cache it
            time.sleep(2 * (i + 1))
    if not feats: return None
    pr = feats[0]["properties"]
    return {"bbl": (pr.get("addendum") or {}).get("pad", {}).get("bbl"), "label": pr.get("label"), "conf": pr.get("confidence"),
            "zip": pr.get("postalcode")}


def main():
    loans = hud() + agency_files()
    cache = json.load(open(GEOC)) if os.path.exists(GEOC) else {}
    keys = sorted({f"{L['addr']}|{L['zip']}" for L in loans} - set(cache))
    print(f"geocoding {len(keys):,} new addresses", flush=True)
    with cf.ThreadPoolExecutor(6) as ex:
        for k, res in zip(keys, ex.map(lambda k: geosearch(*k.rsplit("|", 1)), keys)):
            if res is not False: cache[k] = res   # failed lookups are retried next run
    json.dump(cache, open(GEOC, "w"))
    by = {}
    miss = 0
    for L in loans:
        g = cache.get(f"{L['addr']}|{L['zip']}") or {}
        if not g.get("bbl") or (g.get("conf") or 0) < .8:
            miss += 1; continue
        # the geocoder returns its nearest street-name match: reject one in another borough than the file's ZIP
        if zip_boro(L["zip"]) and g["bbl"][0] != zip_boro(L["zip"]):
            miss += 1; continue
        L["bbl"] = g["bbl"]
        L["geo"] = g.get("label")
        cur = by.get(g["bbl"])
        # one reported loan per lot: the newest
        if not cur or (L.get("orig") or "") > (cur.get("orig") or ""):
            by[g["bbl"]] = L
    srcs = {}
    for L in by.values(): srcs[L["src"]] = srcs.get(L["src"], 0) + 1
    json.dump({"pulled": date.today().isoformat(), "hudAsOf": "HUD monthly file", "loans": by}, open(OUT, "w"), indent=0)
    print(f"{len(by):,} tax lots with a reported maturity {srcs} · {miss:,} addresses not matched → {OUT}", flush=True)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--cached", action="store_true")
    ARGS = ap.parse_args()
    sys.exit(main())
