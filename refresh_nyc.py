#!/usr/bin/env python3
"""Build the data for NYC Multifamily Distress Monitor.html from free public records.

    python3 refresh_nyc.py              # full rebuild (30 to 60 minutes: ACRIS is slow)
    python3 refresh_nyc.py --cached     # reuse raw pulls saved in .cache/ from the last run
    python3 refresh_nyc.py --only fred  # just the rates and the Backdrop series

Universe: every rental multifamily building with 5+ residential units in all five
boroughs (MapPLUTO building classes C, D and S; co-ops C6, C8, D0, D4 and condos left out).

Per building, joined by BBL:
  Rent-stabilized units, 2018 and latest year      DOF tax bills, via JustFix rentstab_v2
  DOF tax lien sale lists (2025 cycle)             9rz4-mjek
  HPD open B and C violations, and last 12 months  wvxf-dwi5
  HPD housing litigation, pending                  59kj-x8nc
  HPD Alternative Enforcement Program, active      hcir-3275
  HPD vacate orders, not rescinded                 tb8q-a3ar
  HPD speculation watch list                       adax-9mit
  DOB / ECB violations with a balance due          6bgk-3dad
  Marshal residential evictions, last 12 months    6z8x-wfk4
  HPD registration owner and officer contacts      tesw-yqqr, feu5-w2e2
  DOF market value (final roll)                    8y4t-faws
  DOF charges past due (tax arrears)               scjx-j6np
  J-51 and 421-a exemptions, newest final roll     muvi-b6kx
  DOB permits issued in the last three years       ipu4-2q9a, rbx6-tga4
  ACRIS deeds, mortgages, assignments, liens       8h5j-fqxa, bnx9-e6tj, 636b-3b5g
  FDIC call reports for every bank lender          api.fdic.gov
  FRED rates and Backdrop series                   api.stlouisfed.org (key in .fred_key)
  SEC EDGAR CMBS loan tapes                        cmbs_tapes.py (needs .sec_user_agent)

Standard library only. Writes nyc_data.json next to this script; build_page.py puts it in the page.
"""
import argparse, concurrent.futures as cf, csv, hashlib, io, json, os, re, shutil, sys, threading, time, urllib.error, urllib.parse, urllib.request
from datetime import date, datetime, timedelta

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
OUT = os.path.join(HERE, "nyc_data.json")
CACHE = os.path.join(HERE, ".cache")
PARTS = os.path.join(CACHE, "parts")
SOC = "https://data.cityofnewyork.us/resource/"
UA = {"User-Agent": "nyc-distress-monitor/2.0"}
BORO = {"MN": "1", "BX": "2", "BK": "3", "QN": "4", "SI": "5"}
BORO_NAME = {"1": "Manhattan", "2": "Bronx", "3": "Brooklyn", "4": "Queens", "5": "Staten Island"}
TODAY = date.today()
USE_CACHE = False


def get(url, tries=8, raw=False):
    """Retries with exponential backoff, about 6 minutes in all: NYC Open Data answers 503 for a minute or more at a time."""
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=180) as r:
                b = r.read()
                return b if raw else json.loads(b)
        except (urllib.error.URLError, TimeoutError, ConnectionError, json.JSONDecodeError) as e:
            code = getattr(e, "code", None)
            if i == tries - 1 or code in (400, 403, 404):
                raise
            time.sleep(min(120, 5 * 2 ** i))


def soql(ds, where=None, select=None, group=None, order=None, page=50000, having=None):
    rows, off = [], 0
    while True:
        p = {"$limit": page, "$offset": off}
        if where: p["$where"] = where
        if select: p["$select"] = select
        if group: p["$group"] = group
        if having: p["$having"] = having
        p["$order"] = order or (select.split(",")[0].split(" ")[0] if select else ":id")
        chunk = get(SOC + ds + ".json?" + urllib.parse.urlencode(p))
        rows += chunk
        if len(chunk) < page:
            return rows
        off += page


def cached(name, fn):
    path = os.path.join(CACHE, name + ".json")
    if USE_CACHE and os.path.exists(path):
        return json.load(open(path))
    t = time.time()
    data = fn()
    os.makedirs(CACHE, exist_ok=True)
    with open(path + ".tmp", "w") as f:
        json.dump(data, f)
    os.replace(path + ".tmp", path)             # never leave a half-written stage file behind
    shutil.rmtree(PARTS, ignore_errors=True)    # the stage is whole: its saved batches are no longer needed
    print(f"  {name}: {len(data):,} rows in {time.time()-t:.0f}s", flush=True)
    return data


def bbl(b, block, lot):
    try:
        b = {"MANHATTAN": 1, "BRONX": 2, "BROOKLYN": 3, "QUEENS": 4, "STATEN ISLAND": 5}.get(str(b).upper(), b)
        return f"{int(b)}{int(block):05d}{int(lot):04d}"
    except (TypeError, ValueError):
        return None


def d10(s):
    return (s or "")[:10] or None


def num(s, f=float):
    try:
        return f(float(s))
    except (TypeError, ValueError):
        return None


def parallel(fn, items, workers=8, part=None):
    """Run fn over batches. With part=<name>, each batch is saved under .cache/parts/ as it lands, so a run
    that dies mid-stage picks up where it stopped instead of starting the stage over. Saved batches older
    than a day are ignored."""
    def run(batch):
        if not part:
            return fn(batch)
        p = os.path.join(PARTS, part, hashlib.sha1(json.dumps(batch).encode()).hexdigest()[:16] + ".json")
        if os.path.exists(p) and time.time() - os.path.getmtime(p) < 86400:
            try:
                return json.load(open(p))
            except ValueError:
                pass
        r = fn(batch)
        tmp = f"{p}.{threading.get_ident()}.tmp"
        with open(tmp, "w") as f:
            json.dump(r, f)
        os.replace(tmp, p)
        return r
    if part:
        os.makedirs(os.path.join(PARTS, part), exist_ok=True)
    out = []
    with cf.ThreadPoolExecutor(workers) as ex:
        for r in ex.map(run, items):
            out += r
    return out


def chunks(xs, n):
    return [xs[i:i + n] for i in range(0, len(xs), n)]


# ---------------------------------------------------------------- universe
def universe():
    where = ("unitsres>=5 AND (bldgclass like 'C%' OR bldgclass like 'D%' OR bldgclass like 'S%') "
             "AND bldgclass not in('C6','C8','D0','D4')")
    sel = ("bbl,borough,address,zipcode,bldgclass,unitsres,unitstotal,yearbuilt,numfloors,bldgarea,"
           "comarea,ownername,ownertype,latitude,longitude,zonedist1,cd,assesstot")
    rows = soql("64uk-42ks", where, sel, order="bbl")
    U = {}
    for r in rows:
        k = str(int(float(r["bbl"])))
        U[k] = {"bbl": k, "boro": BORO[r["borough"]], "addr": (r.get("address") or "").title(),
                "zip": r.get("zipcode"), "cls": r.get("bldgclass"), "units": num(r.get("unitsres"), int),
                "yb": num(r.get("yearbuilt"), int), "fl": num(r.get("numfloors"), int),
                "sf": num(r.get("bldgarea"), int), "com": num(r.get("comarea"), int) or 0,
                "own": r.get("ownername"), "otype": r.get("ownertype"), "lat": num(r.get("latitude")),
                "lng": num(r.get("longitude")), "zone": r.get("zonedist1"), "cd": r.get("cd")}
    return U


def rentstab():
    """Rent-stabilized unit counts printed on DOF property tax bills (JustFix rentstab_v2)."""
    raw = get("https://s3.amazonaws.com/justfix-data/rentstab_counts_from_doffer_2024.csv", raw=True)
    R = {}
    for r in csv.DictReader(io.StringIO(raw.decode("utf8"))):
        yrs = {y: num(r.get(f"uc{y}"), int) for y in range(2018, 2025)}
        have = {y: v for y, v in yrs.items() if v is not None}
        if not have:
            continue
        last = max(have)
        R[r["ucbbl"]] = {"u": have[last], "y": last, "u18": yrs.get(2018), "max": max(have.values())}
    return R


# ---------------------------------------------------------------- citywide signals
CYC = {"90 Day Notice": 1, "60 Day Notice": 2, "30 Day Notice": 3, "10 Day Notice": 4, "Final Sale": 5}


def liens():
    rows = soql("9rz4-mjek", f"month>='{TODAY.year - 1}-01-01'", "borough,block,lot,cycle,water_debt_only,month,tax_class_code")
    L = {}
    for r in rows:
        k = bbl(r["borough"], r["block"], r["lot"])
        c = CYC.get(r.get("cycle"), 0)
        water = (r.get("water_debt_only") or "").upper().startswith("Y")
        cur = L.get(k)
        if not cur or c > cur["c"]:
            L[k] = {"c": c, "cyc": r.get("cycle"), "water": water, "m": d10(r.get("month"))}
    return L


def violations():
    rows = soql("wvxf-dwi5", "violationstatus='Open' AND class in('B','C')",
                "boroid,block,lot,class,count(*) as n,max(novissueddate) as last", group="boroid,block,lot,class",
                order="boroid,block,lot,class")
    V = {}
    for r in rows:
        k = bbl(r["boroid"], r["block"], r["lot"])
        v = V.setdefault(k, {"b": 0, "c": 0, "last": None})
        v[r["class"].lower()] = int(r["n"])
        v["last"] = max(filter(None, [v["last"], d10(r.get("last"))]), default=None)
    since = (TODAY - timedelta(days=365)).isoformat()
    rows = soql("wvxf-dwi5", f"class in('B','C') AND novissueddate>='{since}'",
                "boroid,block,lot,count(*) as n", group="boroid,block,lot", order="boroid,block,lot")
    for r in rows:
        k = bbl(r["boroid"], r["block"], r["lot"])
        V.setdefault(k, {"b": 0, "c": 0, "last": None})["yr"] = int(r["n"])
    return V


def litigation():
    rows = soql("59kj-x8nc", "casestatus in('PENDING','OPEN')",
                "boroid,block,lot,casetype,caseopendate", order="caseopendate DESC")
    L = {}
    for r in rows:
        k = bbl(r["boroid"], r["block"], r["lot"])
        L.setdefault(k, []).append({"t": r.get("casetype"), "d": d10(r.get("caseopendate"))})
    return L


def aep():
    rows = soql("hcir-3275", "current_status='AEP Active'", "bbl,aep_start_date,of_b_c_violations_at_start")
    return {str(r["bbl"]): {"d": d10(r.get("aep_start_date")), "v": num(r.get("of_b_c_violations_at_start"), int)}
            for r in rows if r.get("bbl")}


def vacates():
    rows = soql("tb8q-a3ar", "actual_rescind_date IS NULL AND vacate_effective_date>='2022-01-01'",
                "bbl,vacate_effective_date,primary_vacate_reason,vacate_type,number_of_vacated_units")
    V = {}
    for r in rows:
        if not r.get("bbl"): continue
        V.setdefault(str(r["bbl"]), []).append({"d": d10(r.get("vacate_effective_date")), "why": r.get("primary_vacate_reason"),
                                                "t": r.get("vacate_type"), "u": num(r.get("number_of_vacated_units"), int)})
    return V


def specwatch():
    rows = soql("adax-9mit", None, "bbl,deed_date,price,cap_rate,borough_cap_rate,grantee")
    return {str(r["bbl"]): {"d": d10(r.get("deed_date")), "p": num(r.get("price"), int), "cap": num(r.get("cap_rate")),
                            "bcap": num(r.get("borough_cap_rate")), "who": r.get("grantee")} for r in rows if r.get("bbl")}


def ecb():
    rows = soql("6bgk-3dad", "balance_due>0 AND ecb_violation_status='ACTIVE'",
                "boro,block,lot,sum(balance_due) as due,count(*) as n", group="boro,block,lot", order="boro,block,lot")
    E = {}
    for r in rows:
        k = bbl(r.get("boro"), r.get("block"), r.get("lot"))
        if k: E[k] = {"due": num(r.get("due"), int), "n": int(r["n"])}
    return E


def evictions():
    since = (TODAY - timedelta(days=365)).isoformat()
    rows = soql("6z8x-wfk4", f"residential_commercial_ind='Residential' AND executed_date>='{since}' AND bbl IS NOT NULL",
                "bbl,count(*) as n,max(executed_date) as last", group="bbl", order="bbl")
    return {str(r["bbl"]).split(".")[0]: {"n": int(r["n"]), "last": d10(r.get("last"))} for r in rows}


# ---------------------------------------------------------------- per-building pulls
def bbl_where(keys, b="borough", bl="block", lt="lot"):
    parts = [f"({b}='{k[0]}' AND {bl}='{int(k[1:6])}' AND {lt}='{int(k[6:])}')" for k in keys]
    return "(" + " OR ".join(parts) + ")"


def registrations(keys):
    def one(batch):
        return soql("tesw-yqqr", bbl_where(batch, "boroid"), "boroid,block,lot,registrationid,lastregistrationdate,registrationenddate")
    rows = parallel(one, chunks(keys, 60), part="reg")
    R = {}
    for r in rows:
        k = bbl(r["boroid"], r["block"], r["lot"])
        if k not in R or (r.get("lastregistrationdate") or "") > (R[k].get("lastregistrationdate") or ""):
            R[k] = r
    ids = sorted({r["registrationid"] for r in R.values()})
    def contacts(batch):
        return soql("feu5-w2e2", "registrationid in(" + ",".join(f"'{i}'" for i in batch) + ")",
                    "registrationid,type,corporationname,title,firstname,lastname,"
                    "businesshousenumber,businessstreetname,businessapartment,businesscity,businessstate,businesszip")
    C = {}
    for c in parallel(contacts, chunks(ids, 150), part="reg_contacts"):
        C.setdefault(c["registrationid"], []).append(c)
    out = {}
    for k, r in R.items():
        people = []
        for c in C.get(r["registrationid"], []):
            name = " ".join(filter(None, [c.get("firstname"), c.get("lastname")])).title()
            addr = ", ".join(filter(None, [" ".join(filter(None, [c.get("businesshousenumber"), c.get("businessstreetname"), c.get("businessapartment")])),
                                           c.get("businesscity"), " ".join(filter(None, [c.get("businessstate"), c.get("businesszip")]))]))
            people.append([c.get("type"), name, (c.get("corporationname") or "").strip(), c.get("title") or "", addr.title(),
                           (c.get("businessstate") or "").upper()])
        out[k] = {"id": r["registrationid"], "last": d10(r.get("lastregistrationdate")), "end": d10(r.get("registrationenddate")), "c": people}
    return out


def values(keys):
    # the newest fiscal year that has a final roll (period 3), so this follows DOF from year to year
    yr = str(get(SOC + "8y4t-faws.json?" + urllib.parse.urlencode({"$select": "max(year) as y", "$where": "period='3'"}))[0]["y"])
    def one(batch):
        return soql("8y4t-faws", f"year='{yr}' AND period='3' AND parid in(" + ",".join(f"'{k}'" for k in batch) + ")",
                    "parid,curmkttot,curacttot")
    V = {r["parid"]: {"mv": num(r.get("curmkttot"), int), "av": num(r.get("curacttot"), int)}
         for r in parallel(one, chunks(keys, 150), part="values")}
    V["_year"] = {"y": yr}
    return V


def pluto_version():
    """The MapPLUTO release the universe came from, e.g. 26v3."""
    p = os.path.join(CACHE, "pluto_version.json")
    if USE_CACHE and os.path.exists(p):
        return json.load(open(p))
    try:
        v = get(SOC + "64uk-42ks.json?" + urllib.parse.urlencode({"$select": "version", "$limit": 1}), tries=3)[0].get("version")
    except Exception:
        return None
    os.makedirs(CACHE, exist_ok=True)
    json.dump(v, open(p, "w"))
    return v


# ---------------------------------------------------------------- arrears, tax breaks, permits (optional)
def arrears(keys):
    """Property tax and other DOF charges past due, per lot, from DOF's quarterly Property Charges Balance
    (scjx-j6np). The table keeps every quarterly extract (about 110 million rows) and is slow to ask about
    named lots, so this takes every lot in the newest extract that owes $1,000 or more and keeps ours.
    Past due = an open balance whose due date is before the extract."""
    x = max(r["x"] for r in get(SOC + "scjx-j6np.json?" + urllib.parse.urlencode(
        {"$select": "max(extractdt) as x", "$where": "parid in(" + ",".join(f"'{k}'" for k in keys[:25]) + ")"})) if r.get("x"))
    rows = soql("scjx-j6np", f"extractdt='{x}' AND sum_bal>0 AND due_date<'{x}'",
                "parid,sum(sum_bal) as bal,min(due_date) as oldest,count(*) as n", group="parid", order="parid", having="sum(sum_bal)>=1000")
    mine, A = set(keys), {}
    for r in rows:
        if r["parid"] in mine:
            A[r["parid"]] = {"bal": num(r.get("bal"), int) or 0, "since": d10(r.get("oldest")), "n": int(r["n"])}
    A["_asof"] = {"d": d10(x)}
    return A


J51, A421 = ("1920",), ("5110",) + tuple(str(c) for c in range(5113, 5124))


def exemptions():
    """J-51 and 421-a tax exemptions on the newest final roll, from DOF's Property Exemption Detail (muvi-b6kx).
    The file has no end date: the last benefit year is taken as the start year plus the number of years, less one,
    which the page labels as an estimate."""
    codes = ",".join(f"'{c}'" for c in J51 + A421)
    yr = max(r["year"] for r in get(SOC + "muvi-b6kx.json?" + urllib.parse.urlencode(
        {"$select": "year,count(*) as n", "$where": "exmp_code='1920' AND period='3'", "$group": "year"})))
    rows = soql("muvi-b6kx", f"year='{yr}' AND period='3' AND exmp_code in({codes})", "parid,exmp_code,benftstart,no_years,curexmptot", order="parid")
    E = {}
    for r in rows:
        start, n = num(r.get("benftstart"), int), num(r.get("no_years"), int)
        if not start or not n:
            continue
        prog = "J-51" if r["exmp_code"] in J51 else "421-a"
        cur = E.setdefault(r["parid"], {}).get(prog)
        if not cur or start + n - 1 > cur[1]:
            E[r["parid"]][prog] = [start, start + n - 1, num(r.get("curexmptot"), int) or 0]
    out = {k: [[p] + v for p, v in sorted(e.items())] for k, e in E.items()}
    out["_year"] = {"y": yr}
    return out


def permits(keys):
    """How many DOB permits each lot has been issued since January 1 three years back: a rough sign of whether
    the owner is putting money into the building. Legacy BIS permits (ipu4-2q9a) plus DOB NOW (rbx6-tga4).
    Both are asked once for the whole city, which is far quicker than asking lot by lot."""
    y0 = TODAY.year - 3
    yrs = " OR ".join(f"issuance_date like '%/{y}'" for y in range(y0, TODAY.year + 1))   # BIS dates are MM/DD/YYYY text
    mine, P = set(keys), {}
    for r in soql("ipu4-2q9a", f"bbl is not null AND ({yrs})", "bbl,count(*) as n", group="bbl", order="bbl"):
        k = str(r["bbl"]).split(".")[0]
        if k in mine:
            P.setdefault(k, {"n": 0})["n"] += int(r["n"])
    for r in soql("rbx6-tga4", f"bbl is not null AND issued_date>='{y0}-01-01'", "bbl,count(*) as n,max(issued_date) as last", group="bbl", order="bbl"):
        k = str(r["bbl"]).split(".")[0]
        if k in mine:
            p = P.setdefault(k, {"n": 0})
            p["n"] += int(r["n"]); p["last"] = d10(r.get("last"))
    P["_since"] = {"y": y0}
    return P


def optional(name, fn):
    """An extra source: if it can't be pulled, say so and build without it rather than lose the run."""
    try:
        return cached(name, fn)
    except Exception as e:
        print(f"  {name}: skipped ({str(e)[:90]}). The page builds without it; run again with --cached to add it.", flush=True)
        return {}


ACRIS_TYPES = ["MTGE", "M&CON", "AGMT", "ASST", "SAT", "PSAT", "SPRD", "ASPM", "DEED", "DEEDO", "CORRD", "IDED",
               "FL", "FTL", "JUDG", "TLS", "ATL", "RDED", "DEED, TS", "CMTG", "MCON"]
FIN = ("MTGE", "M&CON", "AGMT", "SPRD", "CMTG", "MCON")
DEEDS = ("DEED", "DEEDO", "IDED", "RDED", "DEED, TS")


def acris(keys):
    def legals(batch):
        return soql("8h5j-fqxa", bbl_where(batch) + " AND document_id>='2003' AND document_id<'2100'",
                    "document_id,borough,block,lot", order="document_id")
    L = parallel(legals, chunks(keys, 40), part="acris_legals")
    doc_bbls = {}
    for r in L:
        doc_bbls.setdefault(r["document_id"], set()).add(bbl(r["borough"], r["block"], r["lot"]))
    ids = sorted(doc_bbls)
    print(f"    {len(ids):,} ACRIS documents to read", flush=True)
    tlist = ",".join(f"'{t}'" for t in ACRIS_TYPES)
    def master(batch):
        return soql("bnx9-e6tj", f"doc_type in({tlist}) AND document_id in(" + ",".join(f"'{i}'" for i in batch) + ")",
                    "document_id,doc_type,document_amt,recorded_datetime,document_date")
    M = parallel(master, chunks(ids, 120), part="acris_master")
    keep = [m["document_id"] for m in M if m["doc_type"] not in ("SAT", "PSAT", "CORRD", "TLS", "ATL")]
    print(f"    {len(M):,} relevant, reading parties of {len(keep):,}", flush=True)
    def parties(batch):
        return soql("636b-3b5g", "document_id in(" + ",".join(f"'{i}'" for i in batch) + ")",
                    "document_id,party_type,name", order="document_id")
    P = {}
    for p in parallel(parties, chunks(keep, 120), part="acris_parties"):
        P.setdefault(p["document_id"], {}).setdefault(p["party_type"], []).append((p.get("name") or "").strip())
    out = {}
    for m in M:
        for k in doc_bbls.get(m["document_id"], ()):
            out.setdefault(k, []).append({"id": m["document_id"], "t": m["doc_type"], "amt": num(m.get("document_amt"), int) or 0,
                                          "rec": d10(m.get("recorded_datetime")), "dd": d10(m.get("document_date")),
                                          "p1": P.get(m["document_id"], {}).get("1", [])[:3],
                                          "p2": P.get(m["document_id"], {}).get("2", [])[:3],
                                          "nb": len(doc_bbls[m["document_id"]])})
    return out


AGENCY = [("FHLMC", re.compile(r"FEDERAL HOME LOAN MORTGAGE|FREDDIE MAC")),
          ("FNMA", re.compile(r"FEDERAL NATIONAL MORTGAGE|FANNIE MAE"))]
CMBS_RE = re.compile(r"(COMMERCIAL MORTGAGE|MORTGAGE PASS[- ]?THROUGH|PASS[- ]THROUGH CERTIFICATES|MORTGAGE TRUST 20|CMBS|"
                     r"REGISTERED HOLDERS|CERTIFICATEHOLDERS)")
FAILED = re.compile(r"SIGNATURE BANK")


LENDERISH = re.compile(r"\bBANK\b|BANCO|SAVINGS|\bFSB\b|MORTGAGE|FUNDING|LENDING|LENDER|\bLOAN|FINANC|CAPITAL|CREDIT|INSURANCE|"
                       r"TRUST COMPANY|FEDERAL|\bASSOCIATION\b|HOUSING DEVELOPMENT CORP|CITY OF NEW YORK")


def lender_side(d):
    """Agreements are recorded with the parties in either order: take the side that reads as a lender."""
    a, b = (d["p1"] or [""])[0], (d["p2"] or [""])[0]
    if a and LENDERISH.search(a.upper()) and not (b and LENDERISH.search(b.upper())):
        return a
    return b or None


def days(a, b):
    return abs((datetime.fromisoformat(a) - datetime.fromisoformat(b)).days)


def summarize_acris(docs):
    """Reduce a building's recorded history to the facts the page scores on."""
    docs = sorted(docs, key=lambda d: d["rec"] or "")
    deeds = [d for d in docs if d["t"] in DEEDS and d["amt"] > 100000 and d["nb"] <= 3]
    any_deed = [d for d in docs if d["t"] in DEEDS]
    last_deed = deeds[-1] if deeds else None
    last_any = any_deed[-1] if any_deed else None
    anchor = max(filter(None, [last_deed and last_deed["rec"], last_any and last_any["rec"]]), default="")
    fin = [d for d in docs if d["t"] in FIN and (d["rec"] or "") >= (anchor or "")]
    if not fin and last_any:  # financing recorded a few days before the deed
        fin = [d for d in docs if d["t"] in FIN and d["rec"] and days(d["rec"], last_any["rec"]) <= 10]
    debt = lender = fdate = None
    blanket = False
    if fin:
        fdate = fin[-1]["rec"]
        day = [d for d in fin if d["rec"] and days(d["rec"], fdate) <= 10]
        cons = [d for d in day if d["t"] in ("M&CON", "AGMT", "CMTG", "MCON") and d["amt"]]
        debt = max(d["amt"] for d in cons) if cons else sum(d["amt"] for d in day if d["t"] in ("MTGE", "SPRD"))
        blanket = max(d["nb"] for d in day) if any(d["nb"] > 1 for d in day) else False
        lender = next((d["p2"][0] for d in reversed(day) if d["p2"] and d["t"] in ("MTGE", "M&CON", "CMTG", "MCON")), None) \
            or next((s for s in (lender_side(d) for d in reversed(day)) if s), None)
        if not debt:
            debt = None
    # a satisfaction recorded after the last financing = paid off. One recorded within a few months doesn't
    # count: that is usually the previous loan being released after a refinance, which ACRIS records days to
    # weeks after the new mortgage. (Satisfactions carry no parties here, so they can't be matched to a loan.)
    paid = bool(fdate and any(d["t"] == "SAT" and d["rec"] and d["rec"] > fdate and days(d["rec"], fdate) > 120 for d in docs))
    # who holds the note now: the latest assignment after the last financing
    holder, agency, cmbs = None, None, None
    after = [d for d in docs if d["t"] in ("ASST", "ASPM") and fdate and (d["rec"] or "") >= fdate]
    for a in after:
        to = (a["p2"] or [""])[0]
        holder = to or holder
        u = " ".join(a["p2"]).upper()
        for tag, rx in AGENCY:
            if rx.search(u): agency = tag
        if CMBS_RE.search(u): cmbs = to[:140]
    lu = (lender or "").upper()
    for tag, rx in AGENCY:
        if rx.search(lu): agency = tag
    # assignments with no new loan within 30 days = the note changed hands outside a refi
    sold = []
    for a in docs:
        if a["t"] != "ASST" or not a["rec"]: continue
        u = " ".join(a["p2"]).upper()
        if any(rx.search(u) for _, rx in AGENCY) or CMBS_RE.search(u):
            continue  # securitization, not a note sale
        if not any(f["rec"] and days(f["rec"], a["rec"]) <= 30 for f in docs if f["t"] in FIN):
            sold.append({"d": a["rec"], "to": (a["p2"] or [""])[0], "from": (a["p1"] or [""])[0]})
    liens = [{"t": d["t"], "d": d["rec"], "amt": d["amt"], "by": (d["p1"] or [""])[0] if d["t"] == "JUDG" else (d["p2"] or d["p1"] or [""])[0]}
             for d in docs if d["t"] in ("FL", "FTL", "JUDG") and (d["rec"] or "") >= "2019"]
    recent = [{"t": d["t"], "d": d["rec"], "amt": d["amt"], "p1": (d["p1"] or [""])[0], "p2": (d["p2"] or [""])[0], "id": d["id"]}
              for d in docs[-14:]][::-1]
    return {"deed": {"d": last_deed["rec"], "p": last_deed["amt"], "buyer": (last_deed["p2"] or [""])[0],
                     "seller": (last_deed["p1"] or [""])[0]} if last_deed else None,
            "xfer": last_any["rec"] if last_any else None,
            "debt": debt, "fdate": fdate, "lender": lender, "blanket": blanket, "paid": paid,
            "holder": holder, "agency": agency, "cmbs": cmbs,
            "sold": sold[-3:], "liens": liens[-4:], "docs": recent,
            "nfin": len({d["rec"] for d in docs if d["t"] in FIN})}


# ---------------------------------------------------------------- FDIC
FDIC = "https://api.fdic.gov/banks"
FIELDS = "REPDTE,ASSET,NCLNLSR,NTLNLSR,RBC1AAJ,LNRENRES,LNREMULT,LNRECONS,LNLSGR,RBCT1J,NAME"
# ACRIS lender spellings that don't match the FDIC name, and banks that are gone
ALIAS = {"NEW YORK COMMUNITY BANK": "Flagstar Bank, National Association",
         "FLAGSTAR BANK": "Flagstar Bank, National Association",
         "NEW YORK COMMERCIAL BANK": "Flagstar Bank, National Association",
         "DIME COMMUNITY BANK": 6976, "DIME SAVINGS BANK OF WILLIAMSBURGH": 6976, "DIME COMMERCIAL BANK": 6976,
         "JPMORGAN CHASE BANK": "JPMorgan Chase Bank, National Association",
         "CAPITAL ONE": "Capital One, National Association",
         "SANTANDER BANK": "Santander Bank, N.A.",
         "M&T BANK": "Manufacturers and Traders Trust Company",
         "MANUFACTURERS AND TRADERS TRUST": "Manufacturers and Traders Trust Company",
         "TD BANK": "TD Bank, National Association",
         "WEBSTER BANK": "Webster Bank, National Association",
         "STERLING NATIONAL BANK": "Webster Bank, National Association",
         "CITIBANK": "Citibank, National Association",
         "WELLS FARGO BANK": "Wells Fargo Bank, National Association",
         "VALLEY NATIONAL BANK": "Valley National Bank",
         "BANCO POPULAR": "Popular Bank", "POPULAR BANK": "Popular Bank",
         "INVESTORS BANK": "Citizens Bank, National Association",
         "CITIZENS BANK": "Citizens Bank, National Association",
         "EMIGRANT BANK": "Emigrant Bank", "APPLE BANK": "Apple Bank",
         "RIDGEWOOD SAVINGS BANK": "Ridgewood Savings Bank", "MAPLE BANK": "Maple Bank",
         "ESQUIRE BANK": "Esquire Bank, National Association", "CUSTOMERS BANK": "Customers Bank",
         "METROPOLITAN COMMERCIAL BANK": "Metropolitan Commercial Bank", "SIGNATURE BANK": None,
         "FIRST REPUBLIC BANK": None, "HANOVER COMMUNITY BANK": "Hanover Community Bank",
         "NORTHFIELD BANK": "Northfield Bank", "BANK OF AMERICA": "Bank of America, National Association",
         "PROVIDENT BANK": "Provident Bank", "LAKELAND BANK": "Provident Bank",
         "FIRST CENTRAL SAVINGS BANK": "First Central Savings Bank", "SPENCER SAVINGS BANK": "Spencer Savings Bank, SLA",
         "ATLANTIC BANK": "Flagstar Bank, National Association", "ISRAEL DISCOUNT BANK": "Israel Discount Bank of New York",
         "BANK LEUMI": "Valley National Bank", "PEAPACK-GLADSTONE BANK": "Peapack-Gladstone Bank",
         "AMALGAMATED BANK": "Amalgamated Bank", "CATHAY BANK": "Cathay Bank", "EAST WEST BANK": "East West Bank",
         "ARROW BANK": None, "BERKSHIRE BANK": "Berkshire Bank", "KEYBANK": "KeyBank National Association",
         "PNC BANK": "PNC Bank, National Association", "U.S. BANK": "U.S. Bank National Association",
         "FIRST AMERICAN INTERNATIONAL BANK": "First American International Bank",
         "FLUSHING BANK": "Flushing Bank", "FLUSHING SAVINGS BANK": "Flushing Bank", "MORGAN STANLEY BANK": "Morgan Stanley Bank, National Association", "MORGAN STANLEY PRIVATE BANK": "Morgan Stanley Private Bank, National Association", "CONNECTONE BANK": "ConnectOne Bank", "MERCHANTS BANK OF INDIANA": "Merchants Bank of Indiana",
         "AMERICAN COMMUNITY BANK": None, "GOLDMAN SACHS BANK": "Goldman Sachs Bank USA", "STATE BANK OF INDIA": None}
FAILED_BANKS = {"SIGNATURE BANK": "Failed March 2023. The FDIC moved its loans into joint ventures and sold stakes in them in late 2023; ACRIS shows the \"SIG ... 2023 Venture\" entities as the new holders. Check who services the note now.",
                "FIRST REPUBLIC BANK": "Failed May 2023; loans went to JPMorgan Chase.",
}


def bank_key(name):
    u = re.sub(r"[.,]", " ", (name or "").upper())
    u = re.sub(r"\b(N ?A|NATIONAL ASSOCIATION|F ?S ?B|SSB|INC|THE|ITS SUCCESSORS.*|AS SUCCESSOR.*|SUCCESSOR.*|ISAOA.*|ATIMA.*)\b", " ", u)
    return re.sub(r"\s+", " ", u).strip()


def fdic(lenders):
    """Call-report health for every bank that holds an NYC multifamily mortgage."""
    cache_p = os.path.join(CACHE, "fdic_names2.json")
    names = json.load(open(cache_p)) if os.path.exists(cache_p) else {}
    def inst_by(filters):
        return [d["data"] for d in get(f"{FDIC}/institutions?" + urllib.parse.urlencode(
            {"filters": filters, "fields": "CERT,NAME,CITY,STALP,ACTIVE", "limit": 10}))["data"]]
    def follow(h, via=None, depth=0):
        """An inactive charter: walk FDIC merger history (change code 223) to the bank that holds its loans today."""
        if h.get("ACTIVE") == 1 or depth > 4:
            return h, via
        m = get(f"{FDIC}/history?" + urllib.parse.urlencode(
            {"filters": f"CERT:{h['CERT']} AND CHANGECODE:223", "fields": "ACQ_CERT,ACQ_INSTNAME,EFFDATE",
             "limit": 1, "sort_by": "EFFDATE", "sort_order": "DESC"}))["data"]
        if not m:
            return None, via
        a = m[0]["data"]
        nxt = inst_by(f"CERT:{a['ACQ_CERT']}")
        if not nxt:
            return None, via
        step = f"{h['NAME']} merged into {a['ACQ_INSTNAME']} on {a['EFFDATE'][:10]} (FDIC)"
        return follow(nxt[0], f"{via}; {step}" if via else step, depth + 1)
    def resolve(k):
        if k in names: return names[k]
        target = next((v for a, v in ALIAS.items() if k.startswith(a)), "?")
        if target is None:
            names[k] = None; return None
        if target == "?" and not re.search(r"\bBANK|SAVINGS|TRUST COMPANY|FEDERAL CREDIT|BANCO\b", k):
            names[k] = None; return None
        try:
            if isinstance(target, int):
                cands = inst_by(f"CERT:{target}")
            else:
                q = target if target != "?" else k.title()
                cands = [c for c in inst_by(f'NAME:"{q}"') if c["NAME"].lower() == q.lower()]
            cands.sort(key=lambda c: -(c.get("ACTIVE") or 0))
            hit, via = follow(cands[0]) if cands else (None, None)
        except Exception:
            return None   # the lookup failed: don't cache it as "not a bank", try again next run
        names[k] = dict({kk: hit[kk] for kk in ("CERT", "NAME", "CITY", "STALP")}, via=via) if hit else None
        return names[k]
    for k in lenders:
        resolve(k)
    os.makedirs(CACHE, exist_ok=True)
    json.dump(names, open(cache_p, "w"), indent=0)
    certs = sorted({v["CERT"] for v in names.values() if v})
    since = (TODAY - timedelta(days=400)).strftime("%Y%m%d")
    fin = {}
    for i in range(0, len(certs), 40):
        chunk = certs[i:i + 40]
        q = urllib.parse.urlencode({"filters": f"CERT:({' OR '.join(map(str, chunk))}) AND REPDTE:[{since} TO 99999999]",
                                    "fields": "CERT," + FIELDS, "sort_by": "REPDTE", "sort_order": "DESC", "limit": 1000})
        for row in get(f"{FDIC}/financials?{q}")["data"]:
            d = row["data"]; c = int(d["CERT"])
            if c not in fin or d["REPDTE"] > fin[c]["REPDTE"]:
                fin[c] = d
    banks = {}
    for k, v in names.items():
        if k not in lenders: continue
        if not v:
            if any(k.startswith(f) for f in FAILED_BANKS):
                banks[k] = {"failed": next(t for f, t in FAILED_BANKS.items() if k.startswith(f))}
            continue
        f = fin.get(int(v["CERT"]))
        if not f: continue
        cre = (f.get("LNRENRES") or 0) + (f.get("LNREMULT") or 0) + (f.get("LNRECONS") or 0)
        banks[k] = {"name": v["NAME"], "cert": v["CERT"], "city": v["CITY"], "st": v["STALP"], "via": v.get("via"),
                    "assets": round((f["ASSET"] or 0) / 1000), "nc": round(f.get("NCLNLSR") or 0, 2),
                    "nco": round(f.get("NTLNLSR") or 0, 2), "t1": round(f.get("RBC1AAJ") or 0, 1), "rep": f["REPDTE"],
                    "mf": round(100 * (f.get("LNREMULT") or 0) / f["LNLSGR"]) if f.get("LNLSGR") else None,
                    "mfcap": round(100 * (f.get("LNREMULT") or 0) / f["RBCT1J"]) if f.get("RBCT1J") else None,
                    "crecap": round(100 * cre / f["RBCT1J"]) if f.get("RBCT1J") else None}
    return banks


# ---------------------------------------------------------------- FRED
MACRO = [
    ("DRCRELEXFOBS", "CRE delinquency, community and regional banks",
     "Banks outside the 100 largest: the lenders behind most NYC rent-stabilized loans.", None),
    ("DRCRELEXFACBS", "CRE delinquency, all banks", "All US commercial banks.", None),
    ("SUBLPDRCSM", "Banks tightening multifamily standards",
     "Net share of banks tightening standards on multifamily loans (Fed loan officer survey). Above zero means credit is getting harder to get.", None),
    ("COMREPUSQ159N", "US CRE prices, year over year", "BIS commercial property price index.", None),
    ("NEWY636URN", "NYC metro unemployment", "New York-Newark-Jersey City, not seasonally adjusted.", None),
    ("DGS10", "10-year Treasury", "Latest daily print; the line shows monthly averages. Drives the market refi rate.", "m"),
]


def fred():
    key = os.environ.get("FRED_API_KEY")
    for p in (os.path.join(HERE, ".fred_key"), os.path.join(ROOT, ".fred_key")):
        if not key and os.path.exists(p):
            key = open(p).read().split()[0]
    if not key:
        print("  FRED: no key, keeping the page's default rate"); return None
    def obs(sid, **kw):
        u = "https://api.stlouisfed.org/fred/series/observations?" + urllib.parse.urlencode(
            {"series_id": sid, "api_key": key, "file_type": "json", **kw})
        return [(o["date"], float(o["value"])) for o in get(u)["observations"] if o["value"] != "."]
    last = lambda sid, **kw: obs(sid, sort_order="desc", limit=15, **kw)[0]
    d10, v10 = last("DGS10")
    _, v5 = last("DGS5")
    _, vsofr = last("SOFR")
    d10y, v10y = last("DGS10", observation_end=(date.fromisoformat(d10) - timedelta(days=365)).isoformat())
    macro = []
    for sid, label, note, freq in MACRO:
        kw = {"observation_start": "2019-01-01"}
        if freq: kw.update(frequency=freq, aggregation_method="avg")
        rows = obs(sid, **kw)
        macro.append({"id": sid, "label": label, "note": note, "hist": [[d, round(v, 3)] for d, v in rows]})
    return {"asof": d10, "dgs10": v10, "dgs5": v5, "sofr": vsofr, "dgs10YearAgo": v10y, "yearAgoDate": d10y,
            "spread": 1.75, "src": "FRED", "pulled": TODAY.isoformat(), "macro": macro}


# ---------------------------------------------------------------- main
def main():
    global USE_CACHE
    ap = argparse.ArgumentParser()
    ap.add_argument("--cached", action="store_true", help="reuse raw pulls in .cache/")
    ap.add_argument("--only", choices=["fred"])
    a = ap.parse_args()
    USE_CACHE = a.cached
    if a.only == "fred":
        d = json.load(open(OUT)); d["meta"]["mkt"] = fred(); json.dump(d, open(OUT, "w"), separators=(",", ":")); return
    print("Universe (MapPLUTO)…", flush=True)
    U = cached("universe5", universe)
    print(f"  {len(U):,} rental multifamily buildings with 5+ units")
    print("Citywide signals…", flush=True)
    S = {n: cached(n, f) for n, f in [("rentstab", rentstab), ("liens", liens), ("violations", violations),
                                       ("litigation", litigation), ("aep", aep), ("vacates", vacates),
                                       ("specwatch", specwatch), ("ecb", ecb), ("evictions", evictions)]}
    keys = sorted(U)
    print("Owner contacts, market values and ACRIS for every building…", flush=True)
    R = cached("registrations5", lambda: registrations(keys))
    MV = cached("values5", lambda: values(keys))
    A = cached("acris5", lambda: acris(keys))
    print("Tax arrears, tax breaks and DOB permits…", flush=True)
    ARR = optional("arrears", lambda: arrears(keys))
    EXM = optional("exemptions", exemptions)
    PMT = optional("permits", lambda: permits(keys))
    rows = []
    for k in keys:
        if U[k].get("otype") in ("C", "O"):  # city- or other public-owned (NYCHA and the like)
            continue
        u = dict(U[k])
        u["rs"] = S["rentstab"].get(k)
        u["lien"] = S["liens"].get(k)
        u["viol"] = S["violations"].get(k)
        u["lit"] = (S["litigation"].get(k) or [])[:6]
        u["aep"] = S["aep"].get(k)
        u["vac"] = S["vacates"].get(k)
        u["spec"] = S["specwatch"].get(k)
        u["ecb"] = S["ecb"].get(k)
        u["evic"] = S["evictions"].get(k)
        u["reg"] = R.get(k)
        u["mv"] = (MV.get(k) or {}).get("mv")
        u["arr"] = ARR.get(k)
        u["exm"] = EXM.get(k)
        u["pmt"] = PMT.get(k)
        u.update(summarize_acris(A.get(k, [])))
        rows.append({kk: vv for kk, vv in u.items() if vv not in (None, [], {}, False)})
    lenders = {}
    for r in rows:
        if r.get("lender") and not r.get("paid"):
            lk = bank_key(r["lender"]); r["lk"] = lk
            lenders[lk] = lenders.get(lk, 0) + (r.get("debt") or 0)
    print(f"FDIC call reports for {len(lenders):,} lender names…", flush=True)
    banks = fdic(lenders)
    print(f"  {len(banks)} matched to FDIC", flush=True)
    print("FRED…", flush=True)
    mkt = fred()
    meta = {"built": TODAY.isoformat(), "universe": len(U),
            "byBoro": {BORO_NAME[b]: sum(1 for u in U.values() if u["boro"] == b) for b in BORO_NAME},
            "acrisThrough": max((d["rec"] for v in A.values() for d in v if d.get("rec")), default=""),
            "pluto": pluto_version() or "", "rollYear": (MV.get("_year") or {}).get("y"),
            "arrearsAsOf": (ARR.get("_asof") or {}).get("d"), "exemptYear": (EXM.get("_year") or {}).get("y"),
            "permitsSince": (PMT.get("_since") or {}).get("y"), "mkt": mkt}
    json.dump({"meta": meta, "banks": banks, "rows": rows}, open(OUT, "w"), separators=(",", ":"))
    print(f"Wrote {OUT}: {len(rows):,} buildings, {os.path.getsize(OUT)/1e6:.1f} MB")


if __name__ == "__main__":
    main()
