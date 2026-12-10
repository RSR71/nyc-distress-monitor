#!/usr/bin/env python3
"""Known cases for the rules that decide what the page says about a building.

    python3 -m unittest discover tests        (from the repo folder; no network, no data files needed)

Run before publishing. Each case is a situation that was once wrong or is easy to break.
"""
import os, sys, unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import build_page, cmbs_tapes, loan_facts, refresh_nyc


def doc(t, rec, p1="", p2="", amt=0, nb=1):
    return {"id": "x", "t": t, "amt": amt, "rec": rec, "dd": rec, "p1": [p1] if p1 else [], "p2": [p2] if p2 else [], "nb": nb}


class Acris(unittest.TestCase):
    def test_refinance_is_not_a_payoff(self):
        """The old loan's satisfaction lands weeks after the new mortgage: the new loan is still open."""
        s = refresh_nyc.summarize_acris([doc("MTGE", "2015-01-05", "OWNER LLC", "OLD BANK", 1_000_000),
                                         doc("MTGE", "2024-03-03", "OWNER LLC", "NEW BANK", 2_000_000),
                                         doc("SAT", "2024-03-20")])
        self.assertFalse(s["paid"])
        self.assertEqual(s["lender"], "NEW BANK")
        self.assertEqual(s["debt"], 2_000_000)

    def test_later_satisfaction_is_a_payoff(self):
        s = refresh_nyc.summarize_acris([doc("MTGE", "2020-03-03", "OWNER LLC", "NEW BANK", 2_000_000), doc("SAT", "2021-06-20")])
        self.assertTrue(s["paid"])

    def test_agreement_recorded_lender_first(self):
        s = refresh_nyc.summarize_acris([doc("AGMT", "2014-12-15", "THE DIME SAVINGS BANK OF WILLIAMSBURGH", "WPR REALTY ASSOCIATES LLC", 1_850_000)])
        self.assertEqual(s["lender"], "THE DIME SAVINGS BANK OF WILLIAMSBURGH")

    def test_agreement_recorded_borrower_first(self):
        s = refresh_nyc.summarize_acris([doc("AGMT", "2020-06-01", "WPR REALTY ASSOCIATES LLC", "DIME COMMUNITY BANK", 1_600_000)])
        self.assertEqual(s["lender"], "DIME COMMUNITY BANK")

    def test_assignment_with_no_new_loan_is_a_note_sale(self):
        s = refresh_nyc.summarize_acris([doc("MTGE", "2020-06-01", "OWNER LLC", "DIME COMMUNITY BANK", 1_600_000),
                                         doc("ASST", "2025-02-03", "DIME COMMUNITY BANK", "SURFSIDE FUNDING SOLUTIONS LLC")])
        self.assertEqual([x["to"] for x in s["sold"]], ["SURFSIDE FUNDING SOLUTIONS LLC"])
        self.assertEqual(s["holder"], "SURFSIDE FUNDING SOLUTIONS LLC")

    def test_assignment_into_a_cmbs_trust_is_not_a_note_sale(self):
        s = refresh_nyc.summarize_acris([doc("MTGE", "2019-06-01", "OWNER LLC", "CITI REAL ESTATE FUNDING INC", 9_000_000),
                                         doc("ASST", "2019-09-01", "CITI REAL ESTATE FUNDING INC",
                                             "WILMINGTON TRUST AS TRUSTEE FOR THE REGISTERED HOLDERS OF BENCHMARK 2019-B12")])
        self.assertEqual(s["sold"], [])
        self.assertTrue(s["cmbs"])


class LoanTerms(unittest.TestCase):
    """build_page.term_of() must give the same term as lenderInfo() / TERMS in page_app.js."""
    banks = {"DIME COMMUNITY BANK": {"name": "Dime Community Bank"}, "SIGNATURE BANK": {"failed": "Failed March 2023."}}

    def term(self, lender, **k):
        return build_page.term_of(dict(lender=lender, **k), self.banks)

    def test_terms(self):
        cases = [(("MORTGAGE ELECTRONIC REGISTRATION SYSTEMS INC", {}), 5),       # MERS is not a private lender
                 (("CAPITAL ONE MULTIFAMILY FINANCE LLC", {}), 10),               # agency lender
                 (("XYZ FUNDING LLC", {}), 3),
                 (("NYC HDC", {}), 30),
                 (("DIME COMMUNITY BANK", {"lk": "DIME COMMUNITY BANK"}), 5),
                 (("SIGNATURE BANK", {"lk": "SIGNATURE BANK"}), 5),
                 (("SOME SAVINGS BANK", {"cmbs": "BENCHMARK 2019-B12"}), 10),     # now in a CMBS trust
                 (("ANY LENDER", {"agency": "FNMA"}), 10),
                 (("MUNICIPAL CREDIT UNION", {}), 5),
                 (("JOHN SMITH", {}), 5)]
        for (lender, extra), want in cases:
            with self.subTest(lender=lender):
                self.assertEqual(self.term(lender, **extra), want)


class Tapes(unittest.TestCase):
    def test_dates_become_iso(self):
        self.assertEqual(cmbs_tapes.iso("11-06-2036"), "2036-11-06")
        self.assertEqual(cmbs_tapes.iso("3/5/2029"), "2029-03-05")
        self.assertEqual(cmbs_tapes.iso("2026-01-02"), "2026-01-02")
        self.assertIsNone(cmbs_tapes.iso(""))

    def test_long_island_is_not_nyc(self):
        for z in ("11561", "11570", "11021", "11501", "10550", "10701"):   # Long Beach, Rockville Centre, Great Neck, Mineola, Mount Vernon, Yonkers
            with self.subTest(zip=z):
                self.assertFalse(cmbs_tapes.nyc_zip(z))
                self.assertIsNone(loan_facts.NYC_ZIP.match(z))
        for z in ("10001", "10467", "11226", "11375", "11691", "10301", "11004", "11005"):
            with self.subTest(zip=z):
                self.assertTrue(cmbs_tapes.nyc_zip(z))
                self.assertIsNotNone(loan_facts.NYC_ZIP.match(z))

    def test_zip_decides_over_city_name(self):
        self.assertFalse(cmbs_tapes.in_nyc({"propertyState": "NY", "propertyCity": "Brooklyn", "propertyZip": "11570"}))
        self.assertTrue(cmbs_tapes.in_nyc({"propertyState": "NY", "propertyCity": "Brooklyn", "propertyZip": ""}))
        self.assertFalse(cmbs_tapes.in_nyc({"propertyState": "NJ", "propertyCity": "New York", "propertyZip": "10001"}))

    def test_zip_borough(self):
        self.assertEqual([cmbs_tapes.zip_boro(z) for z in ("10001", "10467", "11226", "11375", "10301", "11005")], ["1", "2", "3", "4", "5", "4"])

    def test_tidy_keeps_workout_and_iso_dates(self):
        rec = {"trust": "T", "filed": "2026-11-20", "nprops": 1,
               "asset": {"assetNumber": "7", "originationDate": "06-01-2018", "maturityDate": "06-01-2028", "workoutStrategyCode": "2",
                         "mostRecentSpecialServicerTransferDate": "04-20-2021", "reportingPeriodEndDate": "11-12-2026",
                         "reportPeriodEndActualBalanceAmount": "5000000"},
               "props": [{"propertyAddress": "26 Prince Street", "propertyZip": "10012", "propertyTypeCode": "MF"}]}
        t = cmbs_tapes.tidy(rec)
        self.assertEqual((t["mat"], t["ss"], t["asOf"], t["wo"], t["bal"]), ("2028-06-01", "2021-04-20", "2026-11-12", "2", 5_000_000.0))

    def test_paid_off_loan_does_not_take_the_building(self):
        """A zero-balance loan on an old trust's tape must not be matched in place of the live one."""
        prop = {"addr": "1 MAIN ST", "name": "", "bbl": "1000010001", "units": 20}
        old = {"trust": "OLD 2017", "id": "1", "orig": "2017-01-01", "mat": "2027-01-01", "bal": 0, "amt0": 5e6, "asOf": "2026-11-12", "props": [prop]}
        new = {"trust": "NEW 2024", "id": "2", "orig": "2024-01-01", "mat": "2034-01-01", "bal": 6e6, "amt0": 6e6, "asOf": "2026-11-12", "props": [prop]}
        saved = build_page.load
        build_page.load = lambda name, default=None: {"loans": [old, new], "trusts": 2, "pulled": "2026-12-08"} if name == "cmbs.json" else default
        try:
            tapes, matched, meta = build_page.tapes_block({"1000010001": {}})
        finally:
            build_page.load = saved
        self.assertEqual(len(tapes), 1)
        self.assertEqual(tapes[matched["1000010001"]][0], "NEW 2024")
        self.assertEqual(meta["trusts"], 2)


class CityExtras(unittest.TestCase):
    """Tax breaks and arrears, with the network calls swapped for canned rows."""

    def setUp(self):
        self.get, self.soql = refresh_nyc.get, refresh_nyc.soql

    def tearDown(self):
        refresh_nyc.get, refresh_nyc.soql = self.get, self.soql

    def test_exemption_last_year(self):
        refresh_nyc.get = lambda url: [{"year": "2026", "n": "1"}, {"year": "2027", "n": "1"}]
        refresh_nyc.soql = lambda *a, **k: [
            {"parid": "1", "exmp_code": "1920", "benftstart": "+2017", "no_years": "14", "curexmptot": "5662"},
            {"parid": "1", "exmp_code": "1920", "benftstart": "+2010", "no_years": "14", "curexmptot": "10"},
            {"parid": "1", "exmp_code": "5117", "benftstart": "+2008", "no_years": "20", "curexmptot": "900"},
            {"parid": "2", "exmp_code": "5110", "benftstart": "", "no_years": "10"}]
        E = refresh_nyc.exemptions()
        self.assertEqual(E["_year"], {"y": "2027"})
        self.assertEqual(E["1"], [["421-a", 2008, 2027, 900], ["J-51", 2017, 2030, 5662]])   # 14 years from 2017 ends with 2030
        self.assertNotIn("2", E)                                                             # no start year: nothing to say

    def test_arrears_keeps_only_our_lots(self):
        refresh_nyc.get = lambda url: [{"x": "2026-11-15T00:00:00.000"}]
        refresh_nyc.soql = lambda *a, **k: [
            {"parid": "1", "bal": "369329.71", "oldest": "2022-07-01T00:00:00.000", "n": "9"},
            {"parid": "9", "bal": "5000", "oldest": "2026-07-01T00:00:00.000", "n": "1"}]
        A = refresh_nyc.arrears(["1", "2"])
        self.assertEqual(A, {"1": {"bal": 369329, "since": "2022-07-01", "n": 9}, "_asof": {"d": "2026-11-15"}})


if __name__ == "__main__":
    unittest.main()
