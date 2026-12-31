// OCR-aware batch matcher. Mirrors pipeline/matcher.py (the eval runs on that copy).
// MATCH = batch (exact or look-alike) + product + manufacturer agree.
// NEAR MATCH = within one OCR slip, short code, or product/manufacturer unconfirmed.
// NOT LISTED = nothing close. Never "safe".

const CONFUSABLE = { O: "0", Q: "0", D: "0", I: "1", L: "1", "|": "1", S: "5", B: "8", Z: "2", G: "6" };
const LOOKALIKE_COST = 0.3;
const SHORT_CODE = 4;
const STOP = new Set(("TABLETS TABLET CAPSULES CAPSULE INJECTION SYRUP IP BP USP AND WITH ORAL SUSPENSION " +
  "SOLUTION CREAM GEL TABS MG ML FILM COATED RELEASE PROLONGED EXTENDED SUSTAINED DISPERSIBLE PVT LTD " +
  "LIMITED PRIVATE PHARMA PHARMACEUTICALS LABORATORIES LABS HEALTHCARE THE FOR UNIT INDIA BIOTECH " +
  "PHARMACEUTICAL MANUFACTURER MANUFACTURERS LABORATORY LIFESCIENCES SCIENCES SCIENCE CARE DRUGS REMEDIES FORMULATIONS").split(" "));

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
  if (hits >= Math.max(1, Math.round(want.length * 0.5))) return true;
  // Brand names: "Coldrif Syrup (Paracetamol, Phenylephrine ...)" should agree with "Coldrif". The first
  // word of a product / manufacturer is usually the brand, so a confident hit on it counts.
  const lead = want[0];
  return lead.length >= 5 && (set.has(lead) || have.some((h) => h.length >= 5 && Math.abs(lead.length - h.length) <= 1 && weightedDistance(lead, h, 1) <= 0.6));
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
      // short codes (<= 4 chars, e.g. "SR13") need an exact hit; longer codes also accept look-alike swaps
      const batchOk = q.length > SHORT_CODE ? (top.distance === 0 || lookalikeOnly) : top.distance === 0;
      verdict = batchOk && top.productOk && top.manufacturerOk ? "MATCH" : "NEAR MATCH";
    }
    return { verdict, batch: q, candidates: cands.slice(0, 5), ms: performance.now() - t0 };
  }
}

// ---------- reading a real label ----------
// Real strips print the batch in many ways: "B.No.", "B. No:", "Batch No.", "BATCH", "Lot No.", "BN", "B.N."
// and OCR often turns them into "8.No", "B.N0", "BNo". Values are often glued to the next field
// ("B.No.CS4521MFG.06/25"), so we cut them at the next label.
const BATCH_LABEL = String.raw`(?:\b[B8]\s*[.,:]?\s*N\s*[O0o]?\s*[.,:]?|\bBatch\s*(?:N[o0]\.?|Number|#)?|\bBATCH\b|\bLot\s*(?:N[o0]\.?)?|\bB\s*\.?\s*N\b\.?)`;
const NEXT_LABEL = /(MFG|MFD|MANUF|EXP|USE\s*BEFORE|BEST\s*BEFORE|MRP|M\.R\.P|PRICE|RS\b|DATE|LIC|DT\b)/i;
const MONTHS = { JAN: 1, FEB: 2, MAR: 3, APR: 4, MAY: 5, JUN: 6, JUL: 7, AUG: 8, SEP: 9, SEPT: 9, OCT: 10, NOV: 11, DEC: 12 };

function cleanBatch(v) {
  if (!v) return "";
  v = v.toUpperCase().replace(/[^A-Z0-9\-\/\.]/g, "");
  const cut = v.search(NEXT_LABEL);
  if (cut > 0) v = v.slice(0, cut);
  v = v.replace(/^[\.\-\/:]+|[\.\-\/:]+$/g, "");
  return v;
}
const looksLikeBatch = (v) => v.length >= 2 && v.length <= 16 && /[0-9]/.test(v) && !/^(19|20)\d\d$/.test(v);

// "06/2025", "06-25", "JUN 2025", "JUN.25", "6/2025" -> { m, y }
const DIGITISH = { O: "0", Q: "0", D: "0", I: "1", L: "1", "|": "1", Z: "2", S: "5", B: "8", G: "6", g: "9", "'": "" };
export function parseMonthYear(s) {
  if (!s) return null;
  // OCR turns digits next to digits into look-alike letters ("APR.Z9", "2O28"): fix those first
  let S = s.replace(/[OQDILZSBGg|](?=[0-9OQDILZSBGg|]*\d)|(?<=\d[0-9OQDILZSBGg|]*)[OQDILZSBGg|]/g, (c) => DIGITISH[c] ?? c).toUpperCase();
  S = S.replace(/([A-Z]{3,5})[\.\-\/,\s']*([0-9OQDILZSBG]{2,4})\b/g, (m, mon, yr) => MONTHS[mon.slice(0, 3)] ? `${mon} ${yr.replace(/[A-Z]/g, (c) => DIGITISH[c] ?? c)}` : m);
  let m, y;
  S = S.replace(/\b[6896]([1-9])(?=\s*[\/\-\.]\s*(?:20)?\d{2}\b)/g, "0$1"); // "65/2028": OCR read the 0 as 6/8/9
  let r = S.match(/\b(20\d{2})\s*[\/\-\.]\s*(0?[1-9]|1[0-2])\b/);
  if (r) { y = +r[1]; m = +r[2]; }
  else if ((r = S.match(/\b(0?[1-9]|1[0-2])\s*[\/\-\.\s]\s*(\d{4}|\d{2})\b/))) { m = +r[1]; y = +r[2]; }
  else if ((r = S.match(/\b(JAN|FEB|MAR|APR|MAY|JUNE?|JULY?|AUG|SEPT?|OCT|NOV|DEC)[A-Z]*\s*[\.\-\/,\s]?\s*(\d{4}|\d{2})\b/))) {
    m = MONTHS[r[1].slice(0, 3)] || MONTHS[r[1]]; y = +r[2];
  } else return null;
  if (y < 100) y += 2000;
  if (y > 2045 && y < 3000) y = 2000 + (y % 100);   // OCR slip: "2628" for "2028"
  if (y < 2000 || y > 2045) return null;
  return { m, y };
}
const ym = (d) => (d ? `${d.y}-${String(d.m).padStart(2, "0")}` : "");

// Pull batch / mfg / exp / MRP / licence / manufacturer out of raw OCR text, or out of typed text.
export function extractFields(text) {
  const raw = (text || "").replace(/[ \t]+/g, " ").replace(/[|]/g, "I");
  const lines = raw.split(/\n/).map((l) => l.trim()).filter(Boolean);
  const T = lines.join("\n");
  const grab = (re) => { const m = T.match(re); return m ? m[1].trim() : ""; };

  // 1) batch after a batch label, on the same line or the next one
  let batch = "", batchHow = "";
  const re = new RegExp(BATCH_LABEL + String.raw`\s*[:.\-=]?\s*\n?\s*([A-Z0-9][A-Z0-9\-\/\. ]{1,20})`, "gi");
  for (const m of T.matchAll(re)) {
    const before = T.slice(Math.max(0, m.index - 6), m.index).toUpperCase();
    if (/LIC|REG|L\.\s*$|M\.L\.?\s*$/.test(before)) continue; // "Mfg. Lic. No." is not a batch
    // keep only the first word, but allow "AB 1234" style split codes
    let v = m[1].trim();
    const parts = v.split(" ");
    v = parts[0];
    if (parts[1] && /^[A-Z]{1,4}$/i.test(parts[0]) && /^\d{2,}/.test(parts[1])) v = parts[0] + parts[1];
    v = cleanBatch(v);
    if (looksLikeBatch(v)) { batch = v; batchHow = "label"; break; }
  }
  // 2) no label found: best alphanumeric code on the pack that isn't a date, price, strength or licence
  if (!batch) {
    const skip = /(MG|ML|MCG|GM|KG|IU|TAB|CAP|RS|MRP|LIC|NO)$/i;
    const cands = [];
    for (const l of lines) {
      if (/LIC|M\.?R\.?P|PRICE|RS\.|₹|PIN|TEL|PH\b|WWW|@/i.test(l)) continue;
      for (const w of l.toUpperCase().split(/[\s,;:]+/)) {
        const v = cleanBatch(w);
        if (v.length >= 5 && v.length <= 12 && /[A-Z]/.test(v) && /\d/.test(v) && !skip.test(v) && !/\//.test(v) && !/^(EXP|MFD|MFG|MRP|USE|BEST)/.test(v) && !parseMonthYear(v)) cands.push(v);
      }
    }
    if (cands.length) { batch = cands.sort((a, b) => b.length - a.length)[0]; batchHow = "guess"; }
  }

  const NOT_LIC = String.raw`(?!\s*\.?\s*(?:Lic|L\.|by))`;
  const mfgS = grab(new RegExp(String.raw`(?:(?<![A-Z])(?:Mfg|MFD|Mfd|MFG|Manufactur(?:ing|ed)|Mf|DOM|M\.D))` + NOT_LIC + String.raw`\.?\s*(?:Date|Dt|On)?\.?\s*[:.\-]?\s*([0-9A-Z]{1,4}\s*[\/\-\.\s,']{0,2}\s*[0-9ZSOIlgB]{2,4})`, "i"));
  const expS = grab(/(?:(?<![A-Z])(?:Exp(?:iry)?|EXP|Use\s*(?:before|by)|Best\s*before|E\.D))\.?\s*(?:Date|Dt)?\.?\s*[:.\-]?\s*([0-9A-Z]{1,4}\s*[\/\-\.\s,']{0,2}\s*[0-9ZSOIlgB]{2,4})/i);
  const mfgD = parseMonthYear(mfgS), expD = parseMonthYear(expS);
  const mrpRs = grab(/(?:M\s*\.?\s*R\s*\.?\s*P|MRP)[\s\S]{0,80}?(?:Rs\.?|₹|INR)\s*(\d{1,5}(?:[.,]\d{1,2})?)/i) || grab(/(?:Rs\.?|₹)\s*(\d{1,5}[.,]\d{2})\b/i);
  const mrpS = mrpRs || grab(/(?:M\s*\.?\s*R\s*\.?\s*P|MRP|Max(?:imum)?\.?\s*Retail\s*Price)[^0-9\n]{0,25}(\d{1,5}(?:[.,]\d{1,2})?)/i);
  const licence = grab(/(?:Mfg\.?\s*Lic(?:ence|ense)?\.?|M\.?\s*L\.?|Lic(?:ence|ense)?\.?)\s*No\.?\s*[:.\-]?\s*([A-Z0-9][A-Z0-9\/\-\.]{2,25})/i);
  const manufacturer = grab(/(?:\bMfd\.?|\bManufactured|\bMfg\.?|\bMarketed|\bMkd\.?|\bMkt\.?|\bDistributed)\s*(?:by|By|BY)\s*[:.\-]?\s*([^\n]{3,70})/i)
    .replace(/\s*(At|at|AT)\s*:.*/, "");
  const firstLine = lines.find((l) => /[A-Za-z]{4,}/.test(l) && !/^(Rx|Schedule|Each|Keep|Store)/i.test(l)) || "";
  return {
    batch, batchHow, mfg: mfgD ? ym(mfgD) : mfgS, exp: expD ? ym(expD) : expS,
    mfgDate: mfgD, expDate: expD, mrp: mrpS ? parseFloat(mrpS.replace(",", ".")) : null,
    licence, manufacturer, product: firstLine,
  };
}

// ---------- label rule checks (separate from the CDSCO verdict) ----------
// expiry passed · mfg/exp dates impossible · price charged above printed MRP · mandatory label details missing
export function ruleChecks(f, opts = {}) {
  const now = opts.now || new Date();
  const cur = { m: now.getMonth() + 1, y: now.getFullYear() };
  const idx = (d) => d.y * 12 + d.m;
  const out = [];
  const exp = f.expDate || parseMonthYear(f.exp), mfg = f.mfgDate || parseMonthYear(f.mfg);
  if (exp) {
    // a medicine marked "Exp 06/2026" may be used up to the end of June 2026
    if (idx(exp) < idx(cur)) out.push({ id: "expired", level: "bad", value: ym(exp) });
    else if (idx(exp) - idx(cur) <= 2) out.push({ id: "expSoon", level: "warn", value: ym(exp) });
    else out.push({ id: "expOk", level: "ok", value: ym(exp) });
  } else if (f.exp) out.push({ id: "expUnread", level: "warn", value: f.exp });
  if (mfg && idx(mfg) > idx(cur)) out.push({ id: "mfgFuture", level: "bad", value: ym(mfg) });
  if (mfg && exp && idx(exp) <= idx(mfg)) out.push({ id: "expBeforeMfg", level: "bad", value: `${ym(mfg)} → ${ym(exp)}` });
  const mrp = f.mrp ?? null, paid = opts.paid ?? null;
  if (mrp != null && paid != null && paid > mrp + 0.009) out.push({ id: "overMrp", level: "bad", value: `₹${paid} > ₹${mrp}` });
  else if (mrp != null && paid != null) out.push({ id: "mrpOk", level: "ok", value: `₹${paid} ≤ ₹${mrp}` });
  // Drugs Rules 1945 (Rule 96): batch, mfg date, exp date, manufacturer and Mfg. Lic. No. must be on the label; MRP under DPCO.
  if (opts.typed) return out; // typed checks: nothing to say about what the label is missing
  const need = opts.typed
    ? [["batch", f.batch], ["exp", f.exp], ["manufacturer", f.manufacturer]]
    : [["batch", f.batch], ["mfg", f.mfg], ["exp", f.exp], ["manufacturer", f.manufacturer], ["mrp", f.mrp], ["licence", f.licence]];
  const missing = need.filter(([, v]) => v == null || v === "").map(([k]) => k);
  if (missing.length) out.push({ id: "missing", level: "warn", value: missing });
  else out.push({ id: "complete", level: "ok", value: [] });
  return out;
}

// Brand spotting on a photo: words in the OCR text that are rare in the ledger (a brand like COLDRIF),
// allowing one OCR slip ("OOLDRIF"). Returns the ledger's spelling, or "".
export function scanBrand(ledger, text) {
  if (!ledger._tokFreq) productHits(ledger, "X");
  if (!ledger._rare) {
    // rare words that are not just misspellings of common ones ("PARCETAMOL" is PARACETAMOL, not a brand)
    const common = [...ledger._tokFreq].filter(([, n]) => n > 30).map(([t]) => t);
    ledger._rare = [...ledger._tokFreq].filter(([t, n]) => n <= 30 && t.length >= 5 && !LOOKUP_SKIP.has(t) &&
      !common.some((c) => Math.abs(c.length - t.length) <= 2 && weightedDistance(t, c, 2) <= 2)).map(([t]) => t);
    ledger._rareSet = new Set(ledger._rare);
  }
  const found = new Set();
  for (const w of new Set(tokens(text))) {
    if (w.length < 5 || LOOKUP_SKIP.has(w)) continue;
    if (ledger._rareSet.has(w)) { found.add(w); continue; }
    if (ledger._tokFreq.has(w)) continue; // a known common word
    if (w.length < 6) continue;
    const hit = ledger._rare.find((r) => Math.abs(r.length - w.length) <= 1 && weightedDistance(w, r, 1) <= 1);
    if (hit) found.add(hit);
  }
  return [...found].join(" ");
}

// Product look-up: other batches of the same product / brand that are on CDSCO alerts.
// Used when the batch itself is NOT LISTED (or no batch was given), so a real pack still gets context.
const LOOKUP_SKIP = new Set(("ORANGE LEMON MINT MENTHOL HONEY GINGER STRAWBERRY MANGO PINEAPPLE CHERRY FLAVOUR FLAVOURED FLAVOR " +
  "SUGAR FREE LOZENGES LOZENGE STRIP STRIPS PACK EACH CONTAINS COMPOSITION KEEP STORE CHILDREN REACH DOSAGE DIRECTED " +
  "PHYSICIAN SCHEDULE DRUG WARNING TAXES INCL ALL BATCH EXP MFD MFG PRICE").split(" "));
export function productHits(ledger, product, manufacturer = "", strict = false) {
  if (!ledger._tokFreq) {
    ledger._tokFreq = new Map();
    for (const r of ledger.rows) for (const t of new Set(tokens(r.product))) ledger._tokFreq.set(t, (ledger._tokFreq.get(t) || 0) + 1);
  }
  const want = tokens(product).filter((t) => !LOOKUP_SKIP.has(t) && (!strict || t.length >= 5));
  if (!want.length) return [];
  const mt = tokens(manufacturer);
  const hits = [];
  const W = new Set(want);
  if (!ledger._tokFreq) {
    ledger._tokFreq = new Map();
    for (const r of ledger.rows) for (const t of new Set(tokens(r.product))) ledger._tokFreq.set(t, (ledger._tokFreq.get(t) || 0) + 1);
  }
  const rare = [...W].some((t) => (ledger._tokFreq.get(t) || 0) > 0 && ledger._tokFreq.get(t) <= 30);
  for (const r of ledger.rows) {
    const have = new Set(tokens(r.product));
    let n = 0;
    for (const t of W) if (have.has(t) || [...have].some((h) => h.length >= 5 && Math.abs(h.length - t.length) <= 1 && weightedDistance(t, h, 1) <= 1)) n++;
    if (!n) continue;
    const jac = n / (W.size + have.size - n);
    if (n < Math.ceil(W.size * 0.6) || (jac < (strict ? 0.5 : 0.34) && !rare)) continue;
    const mOk = mt.length ? agrees(manufacturer, r.manufacturer) : false;
    hits.push({ row: r, score: jac + (mOk ? 1 : 0), mOk });
  }
  return hits.sort((a, b) => b.score - a.score || b.row.month.localeCompare(a.row.month));
}
