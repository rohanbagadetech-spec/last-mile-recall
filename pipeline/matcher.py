"""OCR-aware batch matcher for Last-Mile Recall.

Same logic as web/matcher.js, so the evaluation numbers describe the app.

Verdicts
  MATCH       batch agrees (exact or look-alike) AND product AND manufacturer agree
  NEAR MATCH  a flagged batch is within one OCR slip, or the code is very short,
              or batch agrees but product/manufacturer could not be confirmed
  NOT LISTED  nothing in the ledger is close. This is never shown as "safe".
"""
import re

# Characters OCR commonly confuses on medicine strips. Each maps to one class.
CONFUSABLE = {
    "O": "0", "Q": "0", "D": "0",
    "I": "1", "L": "1", "|": "1",
    "S": "5", "B": "8", "Z": "2", "G": "6",
}
LOOKALIKE_COST = 0.3  # substitution cost between look-alike characters
SHORT_CODE = 4        # codes this short need an exact hit + product + manufacturer for MATCH

STOP = {
    "TABLETS", "TABLET", "CAPSULES", "CAPSULE", "INJECTION", "SYRUP", "IP", "BP",
    "USP", "AND", "WITH", "ORAL", "SUSPENSION", "SOLUTION", "CREAM", "GEL", "TABS",
    "MG", "ML", "FILM", "COATED", "RELEASE", "PROLONGED", "EXTENDED", "SUSTAINED",
    "DISPERSIBLE", "PVT", "LTD", "LIMITED", "PRIVATE", "PHARMA", "PHARMACEUTICALS",
    "LABORATORIES", "LABS", "HEALTHCARE", "THE", "FOR", "UNIT", "INDIA", "BIOTECH",
    "PHARMACEUTICAL", "MANUFACTURER", "MANUFACTURERS", "LABORATORY", "LIFESCIENCES",
    "SCIENCES", "SCIENCE", "CARE", "DRUGS", "REMEDIES", "FORMULATIONS",
}


def norm(s: str) -> str:
    return re.sub(r"[^A-Z0-9]", "", (s or "").upper())


def canon(s: str) -> str:
    return "".join(CONFUSABLE.get(c, c) for c in norm(s))


def _sub_cost(a: str, b: str) -> float:
    if a == b:
        return 0.0
    if CONFUSABLE.get(a, a) == CONFUSABLE.get(b, b):
        return LOOKALIKE_COST
    return 1.0


def weighted_distance(a: str, b: str, cap: float = 2.0) -> float:
    """Levenshtein distance where look-alike swaps cost 0.3 instead of 1."""
    a, b = norm(a), norm(b)
    if abs(len(a) - len(b)) > cap:
        return cap + 1
    prev = [float(j) for j in range(len(b) + 1)]
    for i in range(1, len(a) + 1):
        cur = [float(i)] + [0.0] * len(b)
        for j in range(1, len(b) + 1):
            cur[j] = min(prev[j] + 1, cur[j - 1] + 1,
                         prev[j - 1] + _sub_cost(a[i - 1], b[j - 1]))
        prev = cur
        if min(prev) > cap:
            return cap + 1
    return prev[-1]


def tokens(s: str):
    return [t for t in re.findall(r"[A-Z][A-Z0-9]{2,}", (s or "").upper()) if t not in STOP]


def agrees(field: str, text: str) -> bool:
    """True when the main words of a ledger field appear in the scanned text."""
    want = tokens(field)
    if not want:
        return False
    have = set(tokens(text))
    hits = sum(1 for t in want if t in have or any(weighted_distance(t, h, 1) <= 1 for h in have if abs(len(t) - len(h)) <= 1))
    if hits >= max(1, round(len(want) * 0.5)):
        return True
    # Brand names: the first word of a product / manufacturer is usually the brand.
    lead = want[0]
    return len(lead) >= 5 and (lead in have or any(
        len(h) >= 5 and abs(len(lead) - len(h)) <= 1 and weighted_distance(lead, h, 1) <= 0.6 for h in have))


class Ledger:
    def __init__(self, rows):
        self.rows = rows
        self.by_canon = {}
        self.by_len = {}
        for r in rows:
            r["_n"] = norm(r["batch"])
            r["_c"] = canon(r["batch"])
            self.by_canon.setdefault(r["_c"], []).append(r)
            self.by_len.setdefault(len(r["_n"]), []).append(r)

    def candidates(self, batch: str):
        q = norm(batch)
        if not q:
            return []
        out = []
        for r in self.by_canon.get(canon(q), []):
            out.append((r, 0.0 if r["_n"] == q else weighted_distance(q, r["_n"])))
        seen = {id(r) for r, _ in out}
        near = [r for n in (len(q) - 1, len(q), len(q) + 1) for r in self.by_len.get(n, [])]
        for r in near:  # one-slip search over codes of similar length
            if id(r) in seen:
                continue
            d = weighted_distance(q, r["_n"], 1.0)
            if d <= 1.0:
                out.append((r, d))
        return sorted(out, key=lambda x: x[1])

    def check(self, batch: str, context: str = ""):
        """context = full OCR text (or typed product + manufacturer)."""
        q = norm(batch)
        cands = self.candidates(q)
        if not cands:
            return {"verdict": "NOT LISTED", "candidates": []}
        best = []
        for r, d in cands:
            p, m = agrees(r["product"], context), agrees(r["manufacturer"], context)
            best.append({"row": r, "distance": d, "product_ok": p, "manufacturer_ok": m})
        best.sort(key=lambda c: (-(c["product_ok"] + c["manufacturer_ok"]), c["distance"]))
        top = best[0]
        lookalike_only = top["distance"] <= 2 * LOOKALIKE_COST + 1e-9 and canon(q) == top["row"]["_c"]
        # short codes (<= 4 chars) need an exact hit; longer codes also accept look-alike swaps
        batch_ok = (top["distance"] == 0 or lookalike_only) if len(q) > SHORT_CODE else top["distance"] == 0
        if batch_ok and top["product_ok"] and top["manufacturer_ok"]:
            return {"verdict": "MATCH", "candidates": best[:5]}
        return {"verdict": "NEAR MATCH", "candidates": best[:5]}
