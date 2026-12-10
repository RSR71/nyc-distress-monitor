# NYC Multifamily Distress Monitor

A map, call list and case files for rental apartment buildings in all five boroughs that show signs of financial or
operating distress. Every number comes from free public records, joined on the NYC tax lot number (BBL).

Built in December 2026 as a three-person team project for a graduate course on AI in real estate, with Claude as the engineering partner.

**Universe:** every rental building with 5+ units in NYC (MapPLUTO classes C, D and S; co-ops and condos left out),
with rent-stabilized units flagged.

## Where the data comes from

| What | Source |
|---|---|
| Buildings, size, owner, location | MapPLUTO (NYC City Planning) |
| Rent-stabilized units | DOF tax bills, via JustFix |
| Mortgages, assignments (note sales), liens, deeds, referee's deeds | ACRIS (NYC Dept. of Finance City Register) |
| Lender health, failed and merged banks | FDIC BankFind API |
| Tax lien sale list | DOF (NYC Open Data `9rz4-mjek`) |
| Violations, litigation, AEP, vacate orders, speculation watch list, registrations | HPD (NYC Open Data) |
| DOB / ECB violations with money owed | NYC Open Data `6bgk-3dad` |
| Marshal evictions | NYC Open Data `6z8x-wfk4` |
| Market values and sale comps | DOF final roll and rolling sales |
| Rates and backdrop charts | FRED (St. Louis Fed) |
| Real loan maturities, FHA-insured loans | HUD Active Multifamily Insured Mortgages (monthly) |
| Real loan maturities, Fannie Mae / Freddie Mac | Your own export from DUS Disclose / Freddie Mac investor access (free accounts) |
| Real loan maturities, CMBS | SEC EDGAR monthly loan tapes (Form ABS-EE) |
| Aerial photos | NYS GIS Program Office orthoimagery, 2024 |

Loan due dates are tagged **Reported** (from a loan-level filing) or **Estimated** (recording date plus a typical term
for that kind of lender). Bank balance-sheet loans have no public maturity, so most stay estimated.

## Setup

Needs a Mac (the photo step uses Swift), Python 3 and Node. The Python scripts use the standard library only, so
there's nothing to `pip install`.

Private files, never committed (see `.gitignore`):

- `.fred_key`: one line, your free FRED API key (https://fred.stlouisfed.org/docs/api/api_key.html)
- `.sec_user_agent`: one line, `Your Name you@example.com` (the SEC requires a contact for automated downloads)
- `agency_files/`: Fannie Mae / Freddie Mac loan exports, with "fannie" or "freddie" in the file name

## Build it

Run from this folder, in order. The first full pull takes 30 to 60 minutes (ACRIS is slow); later runs can use `--cached`.

```bash
python3 refresh_nyc.py              # all city, ACRIS, FDIC and FRED data → nyc_data.json
python3 extras.py                   # district shapes and sale comps → geo.json, comps.json
python3 loan_facts.py               # HUD (+ Fannie/Freddie files) reported maturities → loan_facts.json
python3 cmbs_tapes.py               # optional, needs .sec_user_agent → cmbs.json
python3 build_page.py               # → site/ (index.html, data.js, detail/, aer/)
```

Aerial photos (optional, about 15 minutes the first time):

```bash
mkdir -p .cache && node aerial_pick.js site/data.js 1500 > .cache/aerial_pick.json
python3 aerials.py
python3 lots.py          # tax lot outlines for the "Lot outline" view
python3 build_page.py               # tiles the photos into site/aer/N.jpg contact sheets
```

Preview locally:

```bash
cd site && python3 -m http.server 8770
```

then open http://localhost:8770.

## Code map

| File | What it does |
|---|---|
| `refresh_nyc.py` | Pulls and joins every public source per building |
| `extras.py` | Community district map shapes and multifamily sale comps |
| `loan_facts.py`, `xlsx_lite.py` | HUD and agency loan files → reported maturities |
| `cmbs_tapes.py` | CMBS loan tapes from SEC EDGAR |
| `lots.py` | Tax lot outline for each photographed building, from City Planning's MapPLUTO |
| `aerial_pick.js`, `aerials.py`, `imgtools.py`, `sheets.swift` | Which buildings get a photo, fetching them, packing them into sheets. Mac uses its built-in tools; Windows and Linux need `pip install pillow` |
| `build_page.py` | Assembles the page into `site/` |
| `page_style.html`, `page_body.html` | Page CSS and layout |
| `page_app.js` | Building model, signals, stages, scoring |
| `page_app2.js` | Call list, case files, filters, property photos |
| `page_app3.js` | The Wall, facts and the Method tab |
| `page_app4.js` | Skyline, neighborhoods, what's new |
| `page_demo.js` | Presentation walkthrough: add `?demo` to the address, then Space steps through the script |
| `page_extras.js` | Loan-to-building match check, value check, owner portfolio, skip-trace list, data age |
| `tests/test_logic.py` | Known cases for the rules behind the page (payoffs, lenders, loan terms, tapes) |

## Working together

1. Pull the latest: `git pull`
2. Make a branch for your change: `git checkout -b your-change`
3. Edit, run the checks (`python3 -m unittest discover tests`), rebuild (`python3 build_page.py` is enough for page-only changes), preview, then commit
4. Push the branch and open a pull request on GitHub for the group to review
5. After it's merged, the owner rebuilds and republishes the shared link, so there's one official version

The shared page is a claude.ai artifact. To publish your own test copy, ask Claude Code to publish `site/`
as a new artifact.
