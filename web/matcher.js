// OCR-aware batch matcher. Mirrors pipeline/matcher.py (the eval runs on that copy).
// MATCH = batch (exact or look-alike) + product + manufacturer agree.
// NEAR MATCH = within one OCR slip, short code, or product/manufacturer unconfirmed.
// NOT LISTED = nothing close. Never "safe".

const CONFUSABLE = { O: "0", Q: "0", D: "0", I: "1", L: "1", "|": "1", S: "5", B: "8", Z: "2", G: "6" };
const LOOKALIKE_COST = 0.3;
const SHORT_CODE = 4;
const STOP = new Set(("TABLETS TABLET CAPSULES CAPSULE INJECTION SYRUP IP BP USP AND WITH ORAL SUSPENSION " +
  "SOLUTION CREAM GEL TABS MG ML FILM COATED RELEASE PROLONGED EXTENDED SUSTAINED DISPERSIBLE PVT LTD " +
  "LIMITED PRIVATE PHARMA PHARMACEUTICALS LABORATORIES LABS HEALTHCARE THE FOR UNIT INDIA BIOTECH").split(" "));

export const norm = (s) => (s || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
export const canon = (s) => [...norm(s)].map((c) => CONFUSABLE[c] || c).join("");

function subCost(a, b) {
  if (a === b) return 0;
  return (CONFUSABLE[a] || a) === (CONFUSABLE[b] || b) ? LOOKALIKE_COST : 1;
}

export function weightedDistance(a, b, cap = 2) {
  a = norm(a); b = norm(b);
  if (Math.abs(a.length - b.length) > cap) return cap + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + subCost(a[i - 1], b[j - 1]));
      if (cur[j] < rowMin) rowMin = cur[j];
    }
    if (rowMin > cap) return cap + 1;
    prev = cur;
  }
  return prev[b.length];
}

const tokens = (s) => ((s || "").toUpperCase().match(/[A-Z][A-Z0-9]{2,}/g) || []).filter((t) => !STOP.has(t));

function agrees(field, text) {
  const want = tokens(field);
  if (!want.length) return false;
  const have = tokens(text);
  const set = new Set(have);
  const hits = want.filter((t) => set.has(t) ||
    have.some((h) => Math.abs(t.length - h.length) <= 1 && weightedDistance(t, h, 1) <= 1)).length;
  return hits >= Math.max(1, Math.round(want.length * 0.5));
}

export class Ledger {
  constructor(json) {
    const F = json.fields;
    this.meta = { count: json.count, from: json.from, version: json.version };
    this.rows = json.rows.map((r) => {
      const o = Object.fromEntries(F.map((k, i) => [k, r[i]]));
      o._n = norm(o.batch); o._c = canon(o.batch);
      return o;
    });
    this.byCanon = new Map();
    this.byLen = new Map();
    for (const r of this.rows) {
      if (!this.byCanon.has(r._c)) this.byCanon.set(r._c, []);
      this.byCanon.get(r._c).push(r);
      if (!this.byLen.has(r._n.length)) this.byLen.set(r._n.length, []);
      this.byLen.get(r._n.length).push(r);
    }
  }

  candidates(batch) {
    const q = norm(batch);
    if (!q) return [];
    const out = [];
    const seen = new Set();
    for (const r of this.byCanon.get(canon(q)) || []) {
      out.push({ row: r, distance: r._n === q ? 0 : weightedDistance(q, r._n) });
      seen.add(r);
    }
    for (const n of [q.length - 1, q.length, q.length + 1]) {
      for (const r of this.byLen.get(n) || []) {
        if (seen.has(r)) continue;
        const d = weightedDistance(q, r._n, 1);
        if (d <= 1) out.push({ row: r, distance: d });
      }
    }
    return out.sort((a, b) => a.distance - b.distance);
  }

  check(batch, context = "") {
    const t0 = performance.now();
    const q = norm(batch);
    const cands = this.candidates(q).map((c) => ({
      ...c, productOk: agrees(c.row.product, context), manufacturerOk: agrees(c.row.manufacturer, context),
    }));
    let verdict = "NOT LISTED";
    if (cands.length) {
      cands.sort((a, b) => (b.productOk + b.manufacturerOk) - (a.productOk + a.manufacturerOk) || a.distance - b.distance);
      const top = cands[0];
      const lookalikeOnly = canon(q) === top.row._c && top.distance <= 2 * LOOKALIKE_COST + 1e-9;
      verdict = (top.distance === 0 || lookalikeOnly) && top.productOk && top.manufacturerOk && q.length > SHORT_CODE
        ? "MATCH" : "NEAR MATCH";
    }
    return { verdict, batch: q, candidates: cands.slice(0, 5), ms: performance.now() - t0 };
  }
}

// Pull batch / mfg / exp out of raw OCR text from a strip or carton.
export function extractFields(text) {
  const T = (text || "").replace(/[ \t]+/g, " ");
  const grab = (re) => { const m = T.match(re); return m ? m[1].trim() : ""; };
  let batch = grab(/(?:B\.?\s*No\.?|Batch\s*(?:No\.?|Number)?|Lot\s*(?:No\.?)?|BN)\s*[:.\-]?\s*([A-Z0-9][A-Z0-9\-\/]{1,15})/i);
  const mfg = grab(/(?:Mfg\.?|MFD\.?|Mfd\.?|Manufacturing)\s*(?:Date|Dt\.?)?\s*[:.\-]?\s*([0-9A-Z]{2,3}[\s\/\-\.]{1,2}[0-9]{2,4})/i);
  const exp = grab(/(?:Exp\.?|Expiry|Use\s*before)\s*(?:Date|Dt\.?)?\s*[:.\-]?\s*([0-9A-Z]{2,3}[\s\/\-\.]{1,2}[0-9]{2,4})/i);
  const manufacturer = grab(/(?:Mfd\.?|Manufactured|Mfg\.?|Marketed)\s*by\s*[:.\-]?\s*([^\n]{3,60})/i);
  const firstLine = T.split("\n").map((l) => l.trim()).find((l) => /[A-Za-z]{4,}/.test(l)) || "";
  return { batch, mfg, exp, manufacturer, product: firstLine };
}
