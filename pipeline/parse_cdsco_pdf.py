"""Turn a CDSCO monthly NSQ/spurious alert PDF into ledger rows.

CDSCO publishes each month's alert as a PDF table (columns vary a little:
S.No, Name of Drug, Batch No., Mfg date, Exp date, Manufactured by, Reason, Lab).
This parser is tolerant of multi-line cells and mixed date formats.

Usage: python pipeline/parse_cdsco_pdf.py alert.pdf 2026-10 >> data/cdsco_nsq.csv
Then re-run build_ledger.py to ship the update.
"""
import csv, re, sys
import pdfplumber

MONTHS = {m: i for i, m in enumerate(["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"], 1)}


def clean(s):
    return re.sub(r"\s+", " ", (s or "").replace("\n", " ")).strip()


def ym(s):
    """'Mar-2025', '03/2025', 'March 2025', '2025-03' -> '2025-03'."""
    s = clean(s).lower()
    m = re.search(r"(20\d\d)[-/.](\d{1,2})", s)
    if m:
        return f"{m.group(1)}-{int(m.group(2)):02d}"
    m = re.search(r"(\d{1,2})[-/.](20\d\d|\d\d)\b", s)
    if m:
        y = m.group(2); y = y if len(y) == 4 else "20" + y
        return f"{y}-{int(m.group(1)):02d}"
    m = re.search(r"([a-z]{3})[a-z]*[\s\-/.,]*(20\d\d|\d\d)", s)
    if m and m.group(1) in MONTHS:
        y = m.group(2); y = y if len(y) == 4 else "20" + y
        return f"{y}-{MONTHS[m.group(1)]:02d}"
    return ""


def find(header, *keys):
    for i, h in enumerate(header):
        if any(k in h for k in keys):
            return i
    return None


def parse(pdf_path, month):
    out = []
    with pdfplumber.open(pdf_path) as pdf:
        cols = None
        for page in pdf.pages:
            for table in page.extract_tables():
                for raw in table:
                    row = [clean(c) for c in raw]
                    low = [c.lower() for c in row]
                    if any("batch" in c for c in low):  # header row (repeats on some pages)
                        cols = dict(product=find(low, "name of", "drug", "product"), batch=find(low, "batch"),
                                    mfg=find(low, "mfg", "manufactur date", "date of m"), exp=find(low, "exp"),
                                    manufacturer=find(low, "manufactured by", "manufacturer", "firm"),
                                    reason=find(low, "reason", "result", "not of standard"))
                        continue
                    if not cols or cols["batch"] is None or len(row) <= cols["batch"] or not row[cols["batch"]]:
                        continue
                    g = lambda k: row[cols[k]] if cols.get(k) is not None and cols[k] < len(row) else ""
                    out.append({"month": month, "product": g("product"), "batch": g("batch"), "mfg": ym(g("mfg")),
                                "exp": ym(g("exp")), "manufacturer": g("manufacturer"), "state": "",
                                "reason": g("reason"), "reason_cat": "", "source": "central"})
    return out


if __name__ == "__main__":
    rows = parse(sys.argv[1], sys.argv[2])
    w = csv.DictWriter(sys.stdout, fieldnames=["month", "product", "batch", "mfg", "exp", "manufacturer", "state", "reason", "reason_cat", "source"])
    w.writerows(rows)
    print(f"{len(rows)} rows parsed", file=sys.stderr)
