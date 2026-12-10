#!/usr/bin/env python3
"""NYC multifamily loans in CMBS trusts, from the monthly loan tapes on SEC EDGAR (Form ABS-EE, EX-102).

    python3 cmbs_tapes.py            # list trusts, read the newest tape of each, keep NYC multifamily
    python3 cmbs_tapes.py --cached   # rebuild cmbs.json from tapes already saved in .cache/edgar/ (no SEC requests)

SEC asks every automated client to identify itself. Put a line like "Your Name you@example.com"
in .sec_user_agent next to this script (git-ignored) or the SEC_USER_AGENT environment variable. Nothing else is sent.

Every CMBS trust issued since November 2016 files a tape each month. This reads the EDGAR quarterly
form indexes for the last two quarters, keeps ABS-EE filers whose names read as commercial mortgage
trusts, takes each trust's newest filing, and streams its EX-102 XML. Loans are kept when a property
sits in one of the five boroughs and is multifamily (MF) or mixed use (MU) with units. Each property is
matched to a BBL with NYC Planning's GeoSearch. Output: cmbs.json next to this script.
"""
import argparse, concurrent.futures as cf, gzip, io, json, os, re, sys, time, urllib.error, urllib.parse, urllib.request
import xml.etree.ElementTree as ET
from datetime import date

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
CACHE = os.path.join(HERE, ".cache", "edgar")
OUT = os.path.join(HERE, "cmbs.json")


def ua():
    v = os.environ.get("SEC_USER_AGENT")
    for p in (os.path.join(HERE, ".sec_user_agent"), os.path.join(ROOT, ".sec_user_agent")):
        if not v and os.path.exists(p):
            v = open(p).read().strip().splitlines()[0]
    if not v:
        sys.exit("No SEC contact: put 'Your Name you@example.com' in .sec_user_agent (see the docstring).")
    return v


HDR = {}
_last = [0.0]


def sec(url, tries=5):
    for i in range(tries):
        wait = 0.12 - (time.time() - _last[0])  # SEC allows 10 requests a second
        if wait > 0: time.sleep(wait)
        _last[0] = time.time()
        try:
            req = urllib.request.Request(url, headers={**HDR, "Accept-Encoding": "gzip"})
            with urllib.request.urlopen(req, timeout=180) as r:
                b = r.read()
                return gzip.decompress(b) if r.headers.get("Content-Encoding") == "gzip" else b
        except urllib.error.HTTPError as e:
            if e.code in (429, 500, 502, 503) and i < tries - 1:
                time.sleep(5 * (i + 1)); continue
            raise
        except (urllib.error.URLError, TimeoutError, ConnectionError):
            if i == tries - 1: raise
            time.sleep(5 * (i + 1))


TRUST = re.compile(r"COMMERCIAL MORTGAGE|MORTGAGE TRUST|MORTGAGE SECURITIES|CMBS|BANK5? 20|BENCHMARK 20|BBCMS|"
                   r"WELLS FARGO COMMERCIAL|MORGAN STANLEY CAPITAL I|GS MORTGAGE|CSAIL|CD 20|COMM 20|UBS 20|"
                   r"3650R|BMO 20|DBJPM|CFCRE|MSBAM|CGMS|WFCM|JPMBB|JPMCC|JPMDB|CITIGROUP COMMERCIAL|"
                   r"MULTIFAMILY|FREMF|MORTGAGE CAPITAL|REAL ESTATE MORTGAGE", re.I)
NOT_CRE = re.compile(r"AUTO|CARD|LEASE|STUDENT|EQUIPMENT|RECEIVABLES|VEHICLE|MASTER CREDIT|RESIDENTIAL|RMBS|HOME EQUITY", re.I)


def filers():
    """Newest ABS-EE filing for every CMBS trust, from the last few quarterly form indexes."""
    today = date.today()
    qs, y, q = [], today.year, (today.month - 1) // 3 + 1
    for _ in range(3):
        qs.append((y, q)); q -= 1
        if q == 0: y, q = y - 1, 4
    best = {}
    for y, q in qs:
        try:
            idx = sec(f"https://www.sec.gov/Archives/edgar/full-index/{y}/QTR{q}/form.idx").decode("latin-1")
        except urllib.error.HTTPError:
            continue
        for line in idx.splitlines():
            if not line.startswith("ABS-EE"): continue
            parts = re.split(r"\s{2,}", line.strip())
            if len(parts) < 5: continue
            form, name, cik, filed, path = parts[0], parts[1], parts[2], parts[3], parts[4]
            if form.strip() != "ABS-EE" or not TRUST.search(name) or NOT_CRE.search(name): continue
            if cik not in best or filed > best[cik][1]:
                best[cik] = (name, filed, path)
    return best


def ex102_url(path):
    """The EX-102 asset-data XML inside one filing."""
    folder = path.replace(".txt", "").replace("-", "")
    base = "https://www.sec.gov/Archives/" + folder.rsplit("/", 1)[0] + "/" + folder.rsplit("/", 1)[1]
    j = json.loads(sec(base + "/index.json"))
    items = j["directory"]["item"]
    xml = [i["name"] for i in items if i["name"].lower().endswith(".xml") and ("102" in i["name"] or "ex102" in i["name"].lower())]
    if not xml:
        xml = sorted((i for i in items if i["name"].lower().endswith(".xml") and "primary" not in i["name"].lower()),
                     key=lambda i: -int(i.get("size") or 0))
        xml = [i["name"] for i in xml[:1]]
    return base + "/" + xml[0] if xml else None


NYC_CITY = re.compile(r"^(NEW YORK|NEW YORK CITY|NYC|MANHATTAN|BRONX|THE BRONX|BROOKLYN|QUEENS|STATEN ISLAND|"
                      r"LONG ISLAND CITY|ASTORIA|FLUSHING|JAMAICA|FOREST HILLS|JACKSON HEIGHTS|ELMHURST|"
                      r"WOODSIDE|SUNNYSIDE|RIDGEWOOD|CORONA|REGO PARK|KEW GARDENS|BAYSIDE|FRESH MEADOWS|"
                      r"RICHMOND HILL|OZONE PARK|FAR ROCKAWAY|ARVERNE|ROCKAWAY|WHITESTONE|COLLEGE POINT|"
                      r"MASPETH|MIDDLE VILLAGE|GLENDALE|HOLLIS|EAST ELMHURST|HOWARD BEACH|WOODHAVEN|"
                      r"SOUTH OZONE PARK|SOUTH RICHMOND HILL|BRIARWOOD|LITTLE NECK|DOUGLASTON|OAKLAND GARDENS|"
                      r"SPRINGFIELD GARDENS|ST\.? ALBANS|SAINT ALBANS|CAMBRIA HEIGHTS|LAURELTON|ROSEDALE|QUEENS VILLAGE|BELLEROSE|GLEN OAKS)$")


ZIP_BORO = {"100": "1", "101": "1", "102": "1", "103": "5", "104": "2", "111": "4", "112": "3", "113": "4", "114": "4", "116": "4"}


def nyc_zip(z):
    """110xx and 115xx are mostly Nassau County; only 11004 and 11005 of them are in Queens."""
    z = (z or "")[:5]
    return z.isdigit() and (z[:3] in ZIP_BORO or z in ("11004", "11005"))


def zip_boro(z):
    z = (z or "")[:5]
    return "4" if z in ("11004", "11005") else ZIP_BORO.get(z[:3])


def in_nyc(p):
    """One property record (raw tape tags) is in the five boroughs. A ZIP, when given, decides."""
    if (p.get("propertyState") or "").upper() != "NY": return False
    z = (p.get("propertyZip") or "").strip()[:5]
    if z.isdigit(): return nyc_zip(z)
    return bool(NYC_CITY.match((p.get("propertyCity") or "").upper().strip()))


def iso(v):
    """Tape dates arrive as MM-DD-YYYY (sometimes with slashes); the page compares and parses YYYY-MM-DD."""
    v = (v or "").strip()
    m = re.match(r"^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$", v)
    if m: return f"{m.group(3)}-{int(m.group(1)):02d}-{int(m.group(2)):02d}"
    m = re.match(r"^(\d{4})-(\d{2})-(\d{2})", v)
    return m.group(0) if m else None


def local(tag):
    return tag.rsplit("}", 1)[-1]


def parse_tape(raw, trust, filed):
    """Stream one EX-102 and keep the assets with an NYC multifamily or mixed-use property."""
    out = []
    for ev, el in ET.iterparse(io.BytesIO(raw), events=("end",)):
        if local(el.tag) != "assets": continue
        a, props = {}, []
        for ch in el:
            t = local(ch.tag)
            if t == "property":
                props.append({local(x.tag): (x.text or "").strip() for x in ch})
            elif len(ch) == 0:
                a[t] = (ch.text or "").strip()
            else:  # nested groups (e.g. servicer blocks): flatten
                for x in ch.iter():
                    if len(x) == 0: a.setdefault(local(x.tag), (x.text or "").strip())
        el.clear()
        hits = [p for p in props if in_nyc(p)]
        if not hits: continue
        if not any((p.get("propertyTypeCode") or "").upper() in ("MF", "MU", "CH") for p in hits): continue
        out.append({"trust": trust, "filed": filed, "asset": a, "props": hits, "nprops": len(props)})
    return out


def f(v):
    try: return float(v)
    except (TypeError, ValueError): return None


def tidy(rec):
    a, ps = rec["asset"], rec["props"]
    g = lambda *ks: next((a[k] for k in ks if a.get(k) not in (None, "")), None)
    pg = lambda p, *ks: next((p[k] for k in ks if p.get(k) not in (None, "")), None)
    props = []
    for p in ps:
        props.append({"name": pg(p, "propertyName"), "addr": pg(p, "propertyAddress"), "city": pg(p, "propertyCity"),
                      "zip": (pg(p, "propertyZip") or "")[:5], "type": pg(p, "propertyTypeCode"),
                      "units": f(pg(p, "unitsBedsRoomsNumber")), "sf": f(pg(p, "netRentableSquareFeetNumber")),
                      "yb": pg(p, "yearBuiltNumber"),
                      "val0": f(pg(p, "valuationSecuritizationAmount")), "val": f(pg(p, "mostRecentValuationAmount")),
                      "valDate": iso(pg(p, "mostRecentValuationDate")),
                      "occ0": f(pg(p, "physicalOccupancySecuritizationPercentage")),
                      "occ": f(pg(p, "mostRecentPhysicalOccupancyPercentage")),
                      "noi0": f(pg(p, "netOperatingIncomeSecuritizationAmount")),
                      "noi": f(pg(p, "mostRecentNetOperatingIncomeAmount")),
                      "noiDate": iso(pg(p, "mostRecentFinancialsEndDate")),
                      "dscr": f(pg(p, "mostRecentDebtServiceCoverageNetOperatingIncomePercentage")),
                      "dscr0": f(pg(p, "debtServiceCoverageNetOperatingIncomeSecuritizationPercentage")),
                      "defeased": pg(p, "defeasedStatusCode")})
    return {"trust": rec["trust"], "filed": rec["filed"], "nprops": rec["nprops"], "id": g("assetNumber"),
            "orig": iso(g("originationDate")), "mat": iso(g("maturityDate")), "amt0": f(g("originalLoanAmount")),
            "bal": f(g("reportPeriodEndActualBalanceAmount", "reportPeriodEndScheduledLoanBalanceAmount")),
            "rate": f(g("reportPeriodInterestRatePercentage", "originalInterestRatePercentage")),
            "io": g("interestOnlyIndicator"), "pay": g("paymentStatusLoanCode"),
            "ss": iso(g("mostRecentSpecialServicerTransferDate")), "ssRet": iso(g("mostRecentMasterServicerReturnDate")),
            "mod": g("modifiedIndicator"), "asOf": iso(g("reportingPeriodEndDate")),
            "wo": g("workoutStrategyCode"), "paid": iso(g("liquidationPrepaymentDate")),
            "servicer": g("primaryServicerName"), "props": props}


def geosearch(addr, zipc):
    q = urllib.parse.urlencode({"text": f"{addr} {zipc}", "size": 1})
    for i in range(3):
        try:
            with urllib.request.urlopen(urllib.request.Request("https://geosearch.planninglabs.nyc/v2/search?" + q,
                                                               headers={"User-Agent": "nyc-distress-monitor/2.0"}), timeout=30) as r:
                feats = json.loads(r.read()).get("features") or []
            break
        except Exception:
            if i == 2: return False   # a failed lookup: the caller must not cache it
            time.sleep(2 * (i + 1))
    if not feats: return None
    pr = feats[0]["properties"]
    bbl = (pr.get("addendum") or {}).get("pad", {}).get("bbl")
    return {"bbl": bbl, "label": pr.get("label"), "conf": pr.get("confidence"), "zip": pr.get("postalcode")}


def cached_filers():
    """--cached: the newest saved tape of every trust, read from the file names in .cache/edgar/."""
    best = {}
    for fn in os.listdir(CACHE):
        m = re.match(r"^(\d+)_(\d{4}-\d{2}-\d{2})\.json$", fn)
        if m and (m.group(1) not in best or m.group(2) > best[m.group(1)][1]):
            best[m.group(1)] = ("", m.group(2), "")
    return best


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--cached", action="store_true")
    a = ap.parse_args()
    os.makedirs(CACHE, exist_ok=True)
    if a.cached:
        F = cached_filers()
        print(f"{len(F)} CMBS trusts with a saved tape in .cache/edgar/", flush=True)
    else:
        HDR["User-Agent"] = ua()
        F = filers()
        print(f"{len(F)} CMBS trusts with an ABS-EE in the last three quarters", flush=True)
    recs, bad = [], []
    def one(item):
        cik, (name, filed, path) = item
        p = os.path.join(CACHE, f"{cik}_{filed}.json")
        if os.path.exists(p):
            return json.load(open(p)), None
        try:
            u = ex102_url(path)
            if not u: return [], f"{name}: no EX-102"
            got = parse_tape(sec(u), name, filed)
            json.dump(got, open(p, "w"))
            return got, None
        except Exception as e:
            return [], f"{name}: {str(e)[:80]}"
    with cf.ThreadPoolExecutor(4) as ex:
        for i, (got, err) in enumerate(ex.map(one, sorted(F.items()))):
            recs += got
            if err: bad.append(err)
            if i % 25 == 0: print(f"  {i}/{len(F)} tapes read, {len(recs)} NYC loans so far", flush=True)
    # tapes saved by an earlier version may hold properties the current NYC test rejects
    for r in recs:
        r["props"] = [p for p in r["props"] if in_nyc(p)]
    recs = [r for r in recs if any((p.get("propertyTypeCode") or "").upper() in ("MF", "MU", "CH") for p in r["props"])]
    loans = [tidy(r) for r in recs]
    # geocode each property to a BBL
    gc_p = os.path.join(CACHE, "geocode2.json")
    gc = json.load(open(gc_p)) if os.path.exists(gc_p) else {}
    todo = sorted({f"{p['addr'] or ''}|{p['zip']}" for l in loans for p in l["props"]} - set(gc))
    failed = 0
    with cf.ThreadPoolExecutor(6) as ex:
        for k, res in zip(todo, ex.map(lambda k: geosearch(*k.rsplit("|", 1)), todo)):
            if res is False: failed += 1
            else: gc[k] = res
    json.dump(gc, open(gc_p, "w"))
    if failed: print(f"  {failed} addresses could not be looked up this run; they will be retried next time", flush=True)
    wrong = 0
    for l in loans:
        for p in l["props"]:
            g = gc.get(f"{p['addr'] or ''}|{p['zip']}")
            b = g and g.get("bbl")
            # the geocoder returns its nearest street-name match: reject one that lands in another borough than the tape's ZIP
            if b and zip_boro(p["zip"]) and b[0] != zip_boro(p["zip"]):
                b = None; wrong += 1
            p["bbl"] = b; p["geo"] = b and g.get("label")
    if wrong: print(f"  {wrong} geocoder matches rejected: wrong borough for the tape's ZIP", flush=True)
    json.dump({"pulled": date.today().isoformat(), "trusts": len(F), "failed": bad, "loans": loans},
              open(OUT, "w"), separators=(",", ":"))
    print(f"Wrote {OUT}: {len(loans)} NYC multifamily / mixed-use loan pieces from {len(F)} trusts; {len(bad)} tapes failed")
    for b in bad[:10]: print("  ", b)


if __name__ == "__main__":
    main()
