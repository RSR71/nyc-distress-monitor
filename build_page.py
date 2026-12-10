#!/usr/bin/env python3
"""Assemble NYC Multifamily Distress Monitor.html from nyc_data.json, cmbs.json, geo.json, comps.json and the page parts.

Run after refresh_nyc.py (and cmbs_tapes.py, if you have loan tapes):  python3 build_page.py
"""
import json, os, re, shutil, subprocess, sys
import imgtools

if hasattr(sys.stdout, "reconfigure"):      # a Windows console can't print the arrow in the last status line
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
from datetime import date, datetime, timedelta

HERE = os.path.dirname(os.path.abspath(__file__))
SITE = os.environ.get("NYC_SITE_OUT") or os.path.join(HERE, "site")   # index.html + data.js + detail/N.json, published as one artifact
NSH = 48
DATA_IN = os.environ.get("NYC_DATA_IN") or os.path.join(HERE, "nyc_data.json")
TITLE = "NYC Multifamily Distress Monitor"
TODAY = date.today()
WIN_LO = (TODAY - timedelta(days=36 * 30.44)).isoformat()   # estimated due dates older than this are treated as extended
WIN_HI = f"{TODAY.year + 2}-12-31"                       # the page words this as "come due by <year>" (HYEAR in page_app.js)


def load(name, default=None):
    p = os.path.join(HERE, name)
    return json.load(open(p)) if os.path.exists(p) else default


def months_ago(s):
    return (TODAY - date.fromisoformat(s[:10])).days / 30.44 if s else 999


def add_years(s, n):
    d = date.fromisoformat(s[:10])
    try:
        return d.replace(year=d.year + n).isoformat()
    except ValueError:
        return d.replace(year=d.year + n, day=28).isoformat()


# Mirror of lenderInfo() and TERMS in page_app.js, used only to decide which loans to carry. The page works out
# the due date itself with the same rules, so keep the two in step: same patterns, same order.
PUB = re.compile(r"CITY OF NEW YORK|NEW YORK CITY HOUSING DEVELOPMENT|HOUSING DEVELOPMENT CORP|HOUSING PRESERVATION AND DEVELOPMENT|DEPARTMENT OF HOUSING|NEW YORK STATE HOUSING|HOUSING FINANCE AGENCY|HOUSING TRUST FUND|PEOPLE OF THE STATE OF NEW YORK|NYC HDC|\bHPD\b|\bHDC\b|\bHFA\b|DIVISION OF HOUSING|UNITED STATES OF AMERICA|SECRETARY OF HOUSING|\bHUD\b")
AGLEND = re.compile(r"GREYSTONE|WALKER & DUNLOP|WALKER AND DUNLOP|BERKADIA|ARBOR COMMERCIAL|CBRE MULTIFAMILY|NEWMARK|JLL REAL ESTATE CAPITAL|BELLWETHER ENTERPRISE|HUNT MORTGAGE|LUMENT|ORIX REAL ESTATE CAPITAL|PGIM REAL ESTATE AGENCY|GRANDBRIDGE|M&T REALTY CAPITAL|CAPITAL ONE MULTIFAMILY|PNC REAL ESTATE|KEYBANK.*REAL ESTATE CAPITAL|BASIS MULTIFAMILY")
CONDUIT = re.compile(r"CITI REAL ESTATE FUNDING|ARGENTIC|LADDER CAPITAL|GERMAN AMERICAN CAPITAL|STARWOOD MORTGAGE CAPITAL|3650 REIT|BENEFIT STREET|LMF COMMERCIAL|GOLDMAN SACHS MORTGAGE|MORGAN STANLEY MORTGAGE CAPITAL|JPMORGAN CHASE BANK.*COMMERCIAL|CANTOR COMMERCIAL|BARCLAYS CAPITAL REAL ESTATE|UBS AG|SOCIETE GENERALE|BANK OF MONTREAL|NATIXIS|COLUMN FINANCIAL|ROCKPOINT|KEYBANK.*COMMERCIAL")
INS = re.compile(r"INSURANCE|\bLIFE\b|ANNUITY|PRUDENTIAL|METLIFE|NEW YORK LIFE|PGIM|TEACHERS|TIAA|NATIONWIDE|PRINCIPAL|MASSACHUSETTS MUTUAL|GUARDIAN")
PRIV = re.compile(r"FUNDING|CAPITAL|LENDING|LENDER|LOAN|FINANC|MORTGAGE|REIT|CREDIT|\bFUND\b|PARTNERS|INVESTORS|HOLDINGS|ACQUISITION|ASSET")
TERMS = {"bank": 5, "bank2": 5, "failed": 5, "cu": 5, "cpc": 10, "agency": 10, "conduit": 10, "ins": 10, "priv": 3, "ind": 5, "mers": 5, "public": 30}


def lender_kind(r, banks):
    u = (r.get("lender") or "").upper()
    if r.get("agency"): return "agency"
    b = banks.get(r["lk"]) if r.get("lk") else None
    if b: kind = "failed" if b.get("failed") else "bank"
    elif re.search(r"CREDIT UNION|\bFCU\b", u): kind = "cu"
    elif re.search(r"^MERS\b|MORTGAGE ELECTRONIC REGISTRATION", u): kind = "mers"
    elif PUB.search(u): kind = "public"
    elif AGLEND.search(u): kind = "agency"
    elif re.search(r"COMMUNITY PRESERVATION CORP|\bCPC\b", u): kind = "cpc"
    elif CONDUIT.search(u): kind = "conduit"
    elif re.search(r"\bBANK\b|BANCO|SAVINGS|\bFSB\b|BANKING|TRUST COMPANY", u): kind = "bank2"
    elif INS.search(u): kind = "ins"
    elif PRIV.search(u): kind = "priv"
    else: kind = "ind"
    if r.get("cmbs") and kind != "bank": kind = "conduit"   # the loan now sits in a CMBS trust
    return kind


def term_of(r, banks):
    return TERMS[lender_kind(r, banks)]


LIT_FLAGS = [(re.compile(r"COMPREHENSIVE", re.I), 1), (re.compile(r"HARAS", re.I), 2), (re.compile(r"HEAT", re.I), 4),
             (re.compile(r"TENANT ACTION", re.I), 8)]
OWNER_T = {"CorporateOwner": "Owner (company)", "IndividualOwner": "Owner", "HeadOfficer": "Head officer", "Officer": "Officer",
           "JointOwner": "Joint owner", "Shareholder": "Shareholder", "Agent": "Managing agent", "SiteManager": "Site manager",
           "Lessee": "Lessee"}
ROLE_ORDER = ["HeadOfficer", "IndividualOwner", "CorporateOwner", "JointOwner", "Officer", "Shareholder", "Agent", "SiteManager", "Lessee"]
NORM = lambda s: re.sub(r"\s+", " ", re.sub(r"[^A-Z0-9 ]", " ", (s or "").upper())).strip()


def owner_key(r):
    reg = r.get("reg") or {}
    c = reg.get("c") or []
    head = next((x for x in c if x[0] == "HeadOfficer" and x[1]), None) or next((x for x in c if x[0] == "IndividualOwner" and x[1]), None)
    if head: return "P:" + NORM(head[1])
    corp = next((x for x in c if x[0] == "CorporateOwner" and x[2]), None)
    if corp: return "C:" + NORM(corp[2])
    return "O:" + NORM(r.get("own"))


def tapes_block(rows_by_bbl):
    """Loan-level CMBS records: pari passu pieces merged, matched to tax lots by BBL."""
    cm = load("cmbs.json")
    if not cm or not cm.get("loans"):
        return [], {}, None
    groups = {}
    for L in cm["loans"]:
        props = L.get("props") or []
        p0 = props[0] if props else {}
        key = (NORM(p0.get("addr") or p0.get("name")), L.get("orig"), L.get("mat"))
        groups.setdefault(key, []).append(L)
    tapes, matched = [], {}
    SEV = {"0": 0, "A": 0, "B": 1, "1": 2, "2": 3, "3": 4, "4": 3, "5": 5, "6": 5}
    # Paid-off loans stay on a trust's tape at a zero balance: leave them out, or they would replace the
    # building's real debt. Newest report first, so when two loans name one lot the current one is matched.
    live = [Ls for Ls in groups.values() if sum(x.get("bal") or 0 for x in Ls) > 0]
    live.sort(key=lambda Ls: (max(x.get("asOf") or "" for x in Ls), sum(x.get("bal") or 0 for x in Ls)), reverse=True)
    for Ls in live:
        L0 = max(Ls, key=lambda x: x.get("asOf") or "")
        nyc = [p for p in (L0.get("props") or [])]
        geo = [p for p in nyc if p.get("bbl")]
        p = geo[0] if geo else (nyc[0] if nyc else {})
        bal = sum(x.get("bal") or 0 for x in Ls)
        amt0 = sum(x.get("amt0") or 0 for x in Ls)
        pay = "".join(sorted({str(x.get("pay") or "0") for x in Ls}, key=lambda c: -SEV.get(c, 0)))
        ss = max((x.get("ss") or "" for x in Ls), default="") or None
        ssRet = max((x.get("ssRet") or "" for x in Ls), default="") or None
        trusts = ", ".join(sorted({x["trust"] for x in Ls}))
        units = sum(q.get("units") or 0 for q in nyc) or None
        noi = p.get("noi") if len(nyc) <= 1 else (sum(q.get("noi") or 0 for q in nyc) or None)
        bbl = p.get("bbl") if len(nyc) == 1 or geo else None
        i = len(tapes)
        tapes.append([trusts, [x.get("id") for x in Ls], bal, amt0, L0.get("rate"), L0.get("mat"), L0.get("orig"), pay, ss, ssRet,
                      L0.get("mod"), noi, p.get("noiDate"), p.get("dscr") or L0.get("dscr"), p.get("occ"), p.get("val"), p.get("valDate"),
                      units, p.get("name"), p.get("addr"), L0.get("nprops") or len(nyc), len(nyc), bbl, L0.get("servicer"),
                      L0.get("wo"), L0.get("paid")])
        for q in geo:
            if q["bbl"] in rows_by_bbl and q["bbl"] not in matched:
                matched[q["bbl"]] = i
    nt = cm.get("trusts")   # cmbs_tapes.py writes a count; older files held a list
    meta = {"trusts": (nt if isinstance(nt, int) else len(nt or [])) or len({t[0] for t in tapes}), "tapesPulled": cm.get("pulled")}
    return tapes, matched, meta


def fact_row(L):
    """[source, maturity, signed, original amount, balance, rate, holder, loan id, program, servicer, address on the loan file]"""
    if not L: return None
    return [L["src"], L["mat"], L.get("orig"), L.get("amt"), L.get("bal"), L.get("rate"), L.get("holder"), L.get("id"),
            L.get("prog") or L.get("status"), L.get("servicer"), L.get("addr")]


def main():
    D = json.load(open(DATA_IN)) if os.path.exists(DATA_IN) else None
    if not D:
        raise SystemExit("nyc_data.json is missing: run refresh_nyc.py first")
    banks = D.get("banks") or {}
    rows = D["rows"]
    by_bbl = {r["bbl"]: r for r in rows}
    tapes, tmatch, tmeta = tapes_block(by_bbl)
    # reported maturities (loan_facts.py): HUD / FHA-insured, plus Fannie Mae / Freddie Mac files you saved
    lf = load("loan_facts.json", {}) or {}
    facts = {b: L for b, L in (lf.get("loans") or {}).items() if b in by_bbl and L.get("mat")}

    # owner portfolios across every rental building, not just the ones carried on the page
    port = {}
    for r in rows:
        r["_okey"] = owner_key(r)
        port[r["_okey"]] = port.get(r["_okey"], 0) + 1

    # district totals for the Neighborhoods tab
    cdu = {}
    for r in rows:
        try:
            cd = int(r.get("cd") or 0)
        except ValueError:
            cd = 0
        r["_cd"] = cd
        if not cd or cd % 100 > 18: continue
        c = cdu.setdefault(cd, [0, 0, 0])
        c[0] += 1; c[1] += r.get("units") or 0; c[2] += (r.get("rs") or {}).get("u") or 0

    def open_loan(r):
        return r.get("fdate") and r.get("debt") and not r.get("paid")

    def keep(r):
        """'A' = full detail, 'B' = loan coming due only, None = counted but not carried."""
        u = max(1, r.get("units") or 1)
        v = r.get("viol") or {}
        sold = [s for s in r.get("sold") or [] if months_ago(s["d"]) <= 48]
        liens = [x for x in r.get("liens") or [] if months_ago(x["d"]) <= 60]
        rded = any(x["t"] == "RDED" and months_ago(x["d"]) <= 24 for x in r.get("docs") or [])
        rs = (r.get("rs") or {}).get("u") or 0
        arr = r.get("arr") or {}
        vint = r.get("deed") and "2014" <= (r["deed"]["d"] or "") <= "2019-06-14" and rs / u >= .5   # bought before the June 14, 2019 rent law
        if (arr.get("bal", 0) >= 5000 or r.get("lien") or r.get("aep") or r.get("vac") or r.get("lit") or r.get("spec") or sold or liens or rded
                or r["bbl"] in tmatch or (open_loan(r) and (r.get("agency") or r.get("cmbs")))
                or (v.get("b", 0) + v.get("c", 0)) / u >= 1 or v.get("c", 0) >= 20
                or (r.get("ecb") or {}).get("due", 0) >= 25000 or (r.get("evic") or {}).get("n", 0) >= 3 or vint):
            return "A"
        if r["bbl"] in facts:
            if WIN_LO <= facts[r["bbl"]]["mat"] <= WIN_HI:
                return "B"
        elif open_loan(r):
            due = add_years(r["fdate"], term_of(r, banks))
            if WIN_LO <= due <= WIN_HI:
                return "B"
        return None

    COLS = ["bbl", "addr", "zip", "cd", "cls", "units", "rs", "yb", "fl", "sf", "own", "lat", "lng", "mv", "lien", "viol", "lit", "aep",
            "vac", "spec", "ecb", "evic", "deed", "xfer", "loan", "sold", "rliens", "reg", "corp", "rd", "tape", "port", "lk", "okey", "fact",
            "arr", "exm", "pmt"]

    def compact(r, tier):
        u = max(1, r.get("units") or 1)
        reg = r.get("reg") or {}
        c = sorted(reg.get("c") or [], key=lambda x: ROLE_ORDER.index(x[0]) if x[0] in ROLE_ORDER else 99)
        own_states = {x[5] for x in c if x[0] in ("HeadOfficer", "IndividualOwner", "CorporateOwner", "JointOwner") and x[5]}
        lit = r.get("lit") or []
        flags = 0
        for x in lit:
            for rx, f in LIT_FLAGS:
                if rx.search(x.get("t") or ""): flags |= f
        vac = r.get("vac") or []
        rs = r.get("rs")
        v = r.get("viol")
        out = {
            "bbl": r["bbl"], "addr": r.get("addr"), "zip": r.get("zip"), "cd": r["_cd"] or None, "cls": r.get("cls"),
            "units": r.get("units"), "rs": [rs["u"], rs["y"], rs.get("u18")] if rs else None, "yb": r.get("yb"), "fl": r.get("fl"),
            "sf": r.get("sf"), "own": r.get("own"),
            "lat": round(r["lat"], 5) if r.get("lat") else None, "lng": round(r["lng"], 5) if r.get("lng") else None,
            "mv": r.get("mv"),
            "lien": [r["lien"]["c"], 1 if r["lien"].get("water") else 0, (r["lien"].get("m") or "")[:7]] if r.get("lien") else None,
            "viol": [v.get("b", 0), v.get("c", 0), v.get("yr", 0), v.get("last")] if v and (v.get("b") or v.get("c") or v.get("yr")) else None,
            "lit": [len(lit), flags, max((x.get("d") or "" for x in lit), default="") or None] if lit else None,
            "aep": (r.get("aep") or {}).get("d") if r.get("aep") else None,
            "vac": [sum(x.get("u") or 0 for x in vac), max(x.get("d") or "" for x in vac), sorted(vac, key=lambda x: x.get("d") or "")[-1].get("why")] if vac else None,
            "spec": [r["spec"].get("d"), r["spec"].get("p")] if r.get("spec") else None,
            "ecb": [r["ecb"]["due"], r["ecb"]["n"]] if r.get("ecb") else None,
            "evic": [r["evic"]["n"], r["evic"]["last"]] if r.get("evic") else None,
            "deed": [r["deed"]["d"], r["deed"]["p"], r["deed"].get("buyer")] if r.get("deed") else None,
            "xfer": r.get("xfer"),
            "loan": [r.get("debt"), r["fdate"], r.get("lender"), r.get("blanket") or 0, r.get("agency"), r.get("cmbs"), r.get("holder"),
                     r.get("nfin") or 1] if open_loan(r) else None,
            "sold": [[s["d"], s["to"]] for s in (r.get("sold") or [])] or None,
            "rliens": [[x["t"], x["d"], x["amt"], x["by"]] for x in (r.get("liens") or [])] or None,
            "reg": [reg.get("last"), reg.get("end"), 1 if own_states and "NY" not in own_states else 0] if reg else None,
            "corp": next((x[2] for x in c if x[0] == "CorporateOwner" and x[2]), None),
            "rd": next(([x["d"], x["p2"]] for x in (r.get("docs") or []) if x["t"] == "RDED"), None),
            "tape": tmatch.get(r["bbl"]),
            "port": port.get(r["_okey"], 1) if port.get(r["_okey"], 1) > 1 else None,
            "lk": r.get("lk") if open_loan(r) else None,
            "okey": r["_okey"] if port.get(r["_okey"], 1) > 1 else None,
            "fact": fact_row(facts.get(r["bbl"])),
            "arr": [r["arr"]["bal"], r["arr"].get("since"), r["arr"].get("n")] if r.get("arr") else None,
            "exm": r.get("exm") or None,                                   # [[program, start year, last year (estimated), exempt value], ...]
            "pmt": [r["pmt"]["n"], r["pmt"].get("last")] if r.get("pmt") else None,
        }
        return [out[k] for k in COLS]

    out_rows, tiers, shards = [], {"A": 0, "B": 0}, [{} for _ in range(NSH)]
    for r in rows:
        t = keep(r)
        if not t: continue
        tiers[t] += 1
        row = compact(r, t)
        c = sorted((r.get("reg") or {}).get("c") or [], key=lambda x: ROLE_ORDER.index(x[0]) if x[0] in ROLE_ORDER else 99)
        det = {"ppl": [[OWNER_T.get(x[0], x[0]), x[1], x[2], x[4]] for x in c[:8]],
               "docs": [[x["t"], x["d"], x["amt"], x["p1"], x["p2"], x["id"]] for x in (r.get("docs") or [])[:14]]}
        if det["ppl"] or det["docs"]:
            shards[int(r["bbl"]) % NSH][r["bbl"]] = {k: v for k, v in det.items() if v}
        while row and row[-1] is None: row.pop()
        out_rows.append(row)

    # lenders by open recorded debt, counted once per loan (blanket loans repeat across lots)
    seen, lend = set(), {}
    for r in rows:
        if not open_loan(r) or not r.get("lk"): continue
        k = (r["lk"], r["fdate"], r["debt"])
        L = lend.setdefault(r["lk"], [r["lk"], 0, 0])
        L[1] += 1
        if k not in seen:
            seen.add(k); L[2] += r["debt"]
    lenders = sorted(lend.values(), key=lambda x: -x[2])[:25]

    stats = {"rsUnits": sum((r.get("rs") or {}).get("u") or 0 for r in rows),
             "rsBldgs": sum(1 for r in rows if (r.get("rs") or {}).get("u")),
             "lien": sum(1 for r in rows if r.get("lien")), "aep": sum(1 for r in rows if r.get("aep")),
             "note": sum(1 for r in rows if any(months_ago(s["d"]) <= 48 for s in r.get("sold") or [])),
             "agency": sum(1 for r in rows if open_loan(r) and r.get("agency"))}

    meta = dict(D["meta"])
    meta["universe"] = len(rows)
    meta["carried"] = tiers
    meta["shards"] = NSH
    if tmeta: meta.update(tmeta)
    comps = load("comps.json")
    if comps:
        comps["cds"] = {int(k): v for k, v in comps["cds"].items()}
    data = {"meta": meta, "banks": banks, "lenders": lenders, "stats": stats, "cdu": cdu, "geo": load("geo.json", {}),
            "comps": comps, "facts": {"n": len(facts), "pulled": lf.get("pulled"), "src": sorted({L["src"] for L in facts.values()})}, "tapes": tapes, "tapeMatched": {i: 1 for i in tmatch.values()}, "cols": COLS, "rows": out_rows}
    # aerial photos (aerials.py) tiled 25 to a JPEG contact sheet (imgtools.py) in site/aer/N.jpg;
    # the page shows one tile by background-position
    adir = os.path.join(HERE, ".cache", "aerials")
    years = load(os.path.join(".cache", "aerials", "years.json"), {})
    carried = {r[0] for r in out_rows}
    have = sorted(f[:-4] for f in (os.listdir(adir) if os.path.isdir(adir) else []) if f.endswith(".jpg") and f[:-4] in carried)
    lots = load(os.path.join(".cache", "lots.json"), {})        # lot outlines in photo pixels (lots.py)
    aer, man = {}, []
    for k in range(0, len(have), 25):
        n = k // 25
        grp = have[k:k + 25]
        man.append({"out": os.path.join(HERE, ".cache", "sheets", f"{n}.jpg"), "files": [os.path.join(adir, b + ".jpg") for b in grp]})
        for j, b in enumerate(grp):
            aer[b] = [n, j % 5, j // 5, years.get(b, 2024)] + ([lots[b]] if lots.get(b) else [])
    data["aer"] = aer
    if aer:
        os.makedirs(os.path.join(HERE, ".cache", "sheets"), exist_ok=True)
        mp = os.path.join(HERE, ".cache", "sheets", "manifest.json")
        if load(mp, None) != man or not all(os.path.exists(m["out"]) for m in man):
            imgtools.sheets(man)
            json.dump(man, open(mp, "w"))
        ad = os.path.join(SITE, "aer")
        os.makedirs(ad, exist_ok=True)              # kept in place: Windows won't delete a folder a server has open
        keep = {os.path.basename(m["out"]) for m in man}
        for f in os.listdir(ad):
            if f not in keep:
                os.remove(os.path.join(ad, f))
        for m in man:
            shutil.copy(m["out"], ad)
    packs = [open(m["out"], "rb").read() for m in man] if aer else []
    blob = json.dumps(data, separators=(",", ":"), ensure_ascii=False).replace("</", "<\\/")

    part = lambda n: open(os.path.join(HERE, n), encoding="utf8").read()
    # page_extras.js goes second: the later parts call into it while they start up
    js = "\n".join(part(n) for n in ("page_app.js", "page_extras.js", "page_app2.js", "page_app3.js", "page_app4.js", "page_demo.js"))
    os.makedirs(os.path.join(SITE, "detail"), exist_ok=True)
    for i, sh in enumerate(shards):
        json.dump(sh, open(os.path.join(SITE, "detail", f"{i}.json"), "w", encoding="utf8"), separators=(",", ":"), ensure_ascii=False)
    open(os.path.join(SITE, "data.js"), "w", encoding="utf8").write("const DATA=" + blob + ";\n")
    html = ('<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">'
            '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">'
            f"<title>{TITLE}</title>\n" + part("page_style.html") + "\n</head><body>\n" + part("page_body.html") +
            '\n<div id="boot" style="position:fixed;inset:auto 0 0 0;padding:10px 16px;font:13px monospace;background:#05090b;color:#7fd6e6;z-index:99">Loading the building data…</div>'
            '\n<script src="data.js"></script>\n<script>\n' + js + '\ndocument.getElementById("boot").remove();\n</script>\n</body></html>\n')
    open(os.path.join(SITE, "index.html"), "w", encoding="utf8").write(html)
    det_mb = sum(os.path.getsize(os.path.join(SITE, "detail", f)) for f in os.listdir(os.path.join(SITE, "detail"))) / 1e6
    print(f"{len(rows):,} rental buildings · carried {tiers['A']:,} with signals + {tiers['B']:,} with a loan coming due · "
          f"{len(aer):,} aerial photos ({sum(map(len, packs))/1e6:.0f} MB) · {len(tapes)} CMBS loans ({len(tmatch)} matched) · data.js {len(blob)/1e6:.1f} MB · detail {det_mb:.1f} MB · index {len(html)/1e3:.0f} KB → {SITE}")


if __name__ == "__main__":
    main()
