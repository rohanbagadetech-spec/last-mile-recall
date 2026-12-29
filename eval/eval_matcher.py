"""Reproducible accuracy + speed test for the matcher.

1. Recall under OCR slips: take 1,000 real flagged batches, introduce one
   OCR-style character error, and check whether exact lookup vs our matcher
   still flags the batch.
2. False alarms: 1,000 batch codes that are NOT in the ledger (same shape as
   real codes) and count how many get flagged.
3. Speed: median time per check on this machine, no network.

Usage: python eval/eval_matcher.py   (writes eval/results.json)
"""
import json, random, statistics, string, sys, time
from pathlib import Path
ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "pipeline"))
from matcher import Ledger, norm, CONFUSABLE

random.seed(2027)
data = json.loads((ROOT / "web" / "ledger.json").read_text())
F = data["fields"]
rows = [dict(zip(F, r)) for r in data["rows"]]
L = Ledger(rows)
listed = {r["_n"] for r in rows}
REV = {}
for a, b in CONFUSABLE.items():
    REV.setdefault(b, []).append(a); REV.setdefault(a, []).append(b)
ALNUM = string.ascii_uppercase + string.digits

def ocr_slip(code):
    """Swap one character for a look-alike (what OCR actually does); if the code has
    no look-alike characters, substitute a random one."""
    idx = [i for i, c in enumerate(code) if c in REV]
    if idx:
        i = random.choice(idx); return code[:i] + random.choice(REV[code[i]]) + code[i + 1:]
    i = random.randrange(len(code)); return code[:i] + random.choice(ALNUM.replace(code[i], "")) + code[i + 1:]

# 1. recall under OCR slips (codes of 5+ characters, as printed on strips)
pool = [r for r in rows if len(r["_n"]) >= 5]
sample = random.sample(pool, 1000)
exact_hits = ours_hits = ours_match = 0
for r in sample:
    bad = ocr_slip(r["_n"])
    ctx = f"{r['product']} {r['manufacturer']}"
    exact_hits += bad in listed and bad == r["_n"]
    res = L.check(bad, ctx)
    found = any(c["row"] is r for c in res["candidates"])
    ours_hits += found and res["verdict"] != "NOT LISTED"
    ours_match += found and res["verdict"] == "MATCH"

# 2. false alarms on unlisted codes of the same shape
def shape_like(code):
    return "".join(random.choice(string.digits) if c.isdigit() else random.choice(string.ascii_uppercase) for c in code)
unlisted = []
while len(unlisted) < 1000:
    c = shape_like(random.choice(pool)["_n"])
    if c not in listed:
        unlisted.append(c)
fa_any = fa_match = 0
for c in unlisted:
    res = L.check(c, "Paracetamol Tablets IP 500 mg  Mfd by: Example Remedies Pvt Ltd")
    fa_any += res["verdict"] != "NOT LISTED"; fa_match += res["verdict"] == "MATCH"

# 3. speed
times = []
for c in random.sample(unlisted, 200) + [r["_n"] for r in random.sample(pool, 200)]:
    t = time.perf_counter(); L.check(c, ""); times.append((time.perf_counter() - t) * 1000)

res = {
    "ledger_batches": len(rows), "ledger_months": f"{data['from']} to {data['version']}",
    "ocr_slip_tests": 1000,
    "exact_lookup_recall_pct": round(exact_hits / 10, 1),
    "our_matcher_recall_pct": round(ours_hits / 10, 1),
    "our_matcher_full_match_pct": round(ours_match / 10, 1),
    "unlisted_tests": 1000,
    "false_alarm_any_flag_pct": round(fa_any / 10, 1),
    "false_alarm_match_pct": round(fa_match / 10, 1),
    "median_ms_per_check": round(statistics.median(times), 2),
}
(ROOT / "eval" / "results.json").write_text(json.dumps(res, indent=2))
print(json.dumps(res, indent=2))
