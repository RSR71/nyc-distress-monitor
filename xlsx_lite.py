"""Minimal .xlsx reader (first sheet → list of row lists), standard library only."""
import re, zipfile
import xml.etree.ElementTree as ET
NS = {"m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}


def _col(ref):
    n = 0
    for ch in re.match(r"[A-Z]+", ref).group():
        n = n * 26 + ord(ch) - 64
    return n - 1


def rows(path, sheet=1):
    z = zipfile.ZipFile(path)
    ss = []
    if "xl/sharedStrings.xml" in z.namelist():
        for si in ET.fromstring(z.read("xl/sharedStrings.xml")).findall("m:si", NS):
            ss.append("".join(t.text or "" for t in si.iter("{%s}t" % NS["m"])))
    out = []
    for r in ET.fromstring(z.read(f"xl/worksheets/sheet{sheet}.xml")).iter("{%s}row" % NS["m"]):
        row = []
        for c in r.findall("m:c", NS):
            i = _col(c.get("r"))
            while len(row) < i: row.append("")
            v = c.find("m:v", NS)
            t = c.get("t")
            if t == "s": val = ss[int(v.text)] if v is not None else ""
            elif t == "inlineStr": val = "".join(x.text or "" for x in c.iter("{%s}t" % NS["m"]))
            else: val = v.text if v is not None else ""
            row.append(val)
        out.append(row)
    return out
