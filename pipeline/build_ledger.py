"""Build the offline ledger from the CDSCO NSQ/spurious CSV.

Outputs
  data/ledger.db     SQLite table + index on the normalised batch (the phone copy)
  web/ledger.json    compact JSON the web app loads and caches for offline use

Usage: python pipeline/build_ledger.py [data/cdsco_nsq.csv]
"""
import csv, json, sqlite3, sys, gzip, os
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
from matcher import norm, canon

ROOT = Path(__file__).resolve().parent.parent
src = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "data" / "cdsco_nsq.csv"
FIELDS = ["month", "product", "batch", "mfg", "exp", "manufacturer", "state", "reason_cat", "source"]

rows = []
with open(src, encoding="utf-8-sig") as f:
    for r in csv.DictReader(f):
        if not norm(r.get("batch")):
            continue
        rows.append({k: (r.get(k) or "").strip() for k in FIELDS})

db_path = ROOT / "data" / "ledger.db"
db_path.unlink(missing_ok=True)
con = sqlite3.connect(db_path)
con.execute("CREATE TABLE ledger (month, product, batch, bnorm, bcanon, mfg, exp, manufacturer, state, reason_cat, source)")
con.executemany("INSERT INTO ledger VALUES (?,?,?,?,?,?,?,?,?,?,?)",
                [(r["month"], r["product"], r["batch"], norm(r["batch"]), canon(r["batch"]), r["mfg"], r["exp"],
                  r["manufacturer"], r["state"], r["reason_cat"], r["source"]) for r in rows])
con.execute("CREATE INDEX i_canon ON ledger(bcanon)")
con.commit(); con.execute("VACUUM"); con.close()

# Compact JSON: dictionary-encode repeated strings to keep the download small.
months = sorted({r["month"] for r in rows})
out = {
    "version": months[-1],
    "count": len(rows),
    "from": months[0],
    "fields": FIELDS,
    "rows": [[r[k] for k in FIELDS] for r in rows],
}
js = json.dumps(out, ensure_ascii=False, separators=(",", ":"))
(ROOT / "web" / "ledger.json").write_text(js, encoding="utf-8")

db_kb = db_path.stat().st_size / 1024
gz_kb = len(gzip.compress(js.encode())) / 1024
print(f"{len(rows)} flagged batches, {months[0]} to {months[-1]}")
print(f"ledger.db {db_kb:.0f} KB | ledger.json {len(js)/1024:.0f} KB raw, {gz_kb:.0f} KB gzipped")
