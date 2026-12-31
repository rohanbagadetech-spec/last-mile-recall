# Last-Mile Recall

**Scan a medicine strip and check it offline against every CDSCO "Not of Standard Quality" (NSQ) and spurious batch alert, in Hindi, Marathi or English.**

INCURSION 2027 · Final Hour (Open Innovation) · **FH-2** · Team **Chole Bhature**, Vishwakarma University, Pune

**▶ Live demo:** https://rohanbagadetech-spec.github.io/last-mile-recall/ (open once online, then it works in airplane mode)
· **Demo video (4 min):** https://drive.google.com/file/d/1lKk_kmb_TVa7IkLh_d4bll-4ITdZsZbb/view

<p align="center">
  <img src="docs/screen-match.png" width="230" alt="MATCH verdict">
  <img src="docs/screen-near-match.png" width="230" alt="NEAR MATCH verdict">
  <img src="docs/screen-offline-hindi.png" width="230" alt="Offline, in Hindi">
</p>

---

## The problem

- **330** drug batches failed government lab tests in September 2026 alone. Failures rose **4.7x** from 2019 to 2025.
- A failure is **batch-specific**: the rest of the brand is fine, so the batch number on the pack is the only thing that tells a bad strip from a good one.
- In 2025, one batch of Coldrif syrup (SR-13, 48.6% diethylene glycol) killed **24 children**.
- CDSCO publishes these alerts as monthly PDF tables. A chemist or ASHA worker can't search months of PDFs at the counter, offline, in Hindi or Marathi.

**Our question:** can any phone check a pack against every flagged batch in seconds, with no internet?

## What it does

1. **Scan** a strip, bottle or carton with the camera (or type the batch in).
2. **Read:** on-device OCR pulls out the batch number, product, manufacturer and dates. No image leaves the phone.
3. **Check offline** against a ledger of every CDSCO-flagged batch, stored on the phone.
4. **Label checks:** expiry passed, impossible mfg/expiry dates, price charged above the printed MRP, and mandatory label details missing (batch, mfg date, expiry, manufacturer, MRP, Mfg. Lic. No.).
5. **Same-product look-up:** when the batch is NOT LISTED, it shows whether other batches of the same product name are on alerts.
6. **Verdict + voice**, with the next step:

| Verdict | When | What the user should do |
|---|---|---|
| 🟥 **MATCH** | Batch (exact or look-alike) **and** product **and** manufacturer agree with an alert | Don't sell or use it. Quarantine and report. |
| 🟧 **NEAR MATCH** | One OCR slip away, a very short code (≤ 4 chars) without an exact batch + product + manufacturer agreement, or the batch is flagged but under a different product/manufacturer | Check the printed code and product by eye |
| ⬜ **NOT LISTED** | Nothing close in the ledger | Proceed as usual. **This is not a "safe" verdict.** |

> **NOT LISTED ≠ SAFE.** The app never shows "safe" or "verified". It only says whether a batch is on the official alert lists.

Also: one-tap **quarantine log** (export CSV for the drug inspector) and a **complaint text pre-filled** with brand, manufacturer, batch and mfg/exp dates, the fields DCGI's 10 Dec 2026 order asks every state complaint page to collect.

## Results

All numbers are reproducible: `python eval/eval_matcher.py` writes [`eval/results.json`](eval/results.json).

| Test | Result |
|---|---|
| Ledger | **6,954** flagged batches from CDSCO NSQ/spurious alerts, Jan 2019 to Sep 2026 |
| Ledger size | `ledger.json` 216 KB gzipped · `ledger.db` 1.2 MB SQLite |
| 1,000 real flagged batches with one simulated OCR slip (O/0, I/1, S/5, B/8…) | Exact lookup still flags **0%** · our matcher flags **99.8%** (94.2% as a full MATCH) |
| 1,000 unlisted batch codes of the same shape | **0.6%** flagged as NEAR MATCH · **0%** false MATCH |
| Must-show demo, airplane mode: 5 packs (2 flagged, 3 not listed) | **5/5 correct** (MATCH, MATCH, NOT LISTED ×3) |
| Bonus pack 6: flagged batch no. on a different product | NEAR MATCH (batch alone is never a MATCH) |
| Real photo: Coldrif syrup bottles (news photo, batch printed on the side) | Brand spotted from the label, flagged batch **SR-13** listed; typing SR-13 + Coldrif + Sresan gives **MATCH** |
| Pack 7: expired carton, batch not on any alert | NOT LISTED + label check **Expired** |
| Pack 8: foil-strip style label with a real Aug 2026 flagged batch | **MATCH** |
| Median time to verdict, photo → OCR → verdict, offline (laptop browser, 8 demo packs) | **~0.5 s** (matcher alone: a few ms) |

Demo pack labels are mock labels in [`web/demo/`](web/demo). Packs 1-2 carry real flagged batch numbers from the Sep 2026 CDSCO alert and pack 8 one from the Aug 2026 alert; packs 3-5 and 7 carry invented batch numbers that are not on any list. The last pack is a real photo (see below).

## Real-world example: Coldrif syrup

![Real photo of Coldrif syrup scanned in Last-Mile Recall](docs/real-coldrif.jpg)

Coldrif syrup batch **SR-13** (Sresan Pharmaceutical) was found adulterated with diethylene glycol and recalled in October 2025 after child deaths. The *Real photo* demo pack is a real news photo of the bottles. The batch number is printed on the side label, so OCR can't see it, but the app spots the brand (even when OCR reads `OOLDRIF`) and shows that batch SR-13 of this product is on a CDSCO alert. Typing the batch, product and manufacturer gives a full MATCH.

**Trying it on a real pack:** a strip from your own medicine cabinet will almost always come back **NOT LISTED**. That is the correct answer: only a few thousand batches out of crores are ever flagged. The label checks (expiry, MRP, missing details) and the same-product look-up still run on it. To see a MATCH by typing, open *Type it in instead* and enter batch `T60093`, product `Paracetamol Tablets IP 650 mg`, manufacturer `Zenith Drugs`.

## How it works

![Architecture](docs/architecture.png)

**Ledger pipeline (server, monthly).** [`pipeline/parse_cdsco_pdf.py`](pipeline/parse_cdsco_pdf.py) turns a CDSCO alert PDF into rows (tolerant of multi-line cells and mixed date formats). [`pipeline/build_ledger.py`](pipeline/build_ledger.py) normalises batch codes and builds the SQLite + JSON ledger the phone downloads.

**OCR-aware matching.** [`web/matcher.js`](web/matcher.js) (and its Python twin [`pipeline/matcher.py`](pipeline/matcher.py), used by the eval):
- normalises codes (`AS-6367` → `AS6367`) and maps look-alikes to one class (O/Q/D→0, I/L→1, S→5, B→8, Z→2, G→6);
- weighted edit distance: a look-alike swap costs 0.3, any other slip costs 1; candidates within one slip are kept;
- **96%** of batch codes in the ledger contain look-alike characters, so plain OCR + exact search would miss them.

**Fewer false alarms.** The same batch number can appear under two or more manufacturers, so a MATCH needs batch **+ product + manufacturer** to agree. 422 codes are only 1-4 characters (e.g. `02`, `SR-13`), so they need an exact batch hit **and** product **and** manufacturer to give MATCH; anything less is NEAR MATCH.

**Reading real labels.** [`extractFields`](web/matcher.js) finds the batch after any of `B.No.`, `B. No:`, `Batch No.`, `BATCH`, `Lot No.`, `BN`, including OCR slips such as `8.No` and `B.N0`, cuts codes glued to the next field (`B.NO.CS4521MFG.06/25`), skips `Mfg. Lic. No.`, and reads dates as `06/2025`, `06-25`, `JUN.2025` or `JUN 25`. Before OCR the photo is resized, turned greyscale and contrast-stretched; if no batch label is found it re-reads in sparse-text mode and then tries the photo turned 90° both ways. [`scanBrand`](web/matcher.js) spots brand names that are rare in the ledger (e.g. COLDRIF), allowing one OCR slip, and adds them to the product check.

**Label checks.** [`ruleChecks`](web/matcher.js) flags an expiry that has passed (or is within 2 months), a mfg date in the future or after expiry, a price charged above the printed MRP, and any of batch, mfg date, expiry, manufacturer, MRP or Mfg. Lic. No. (Drugs Rules 1945, Rule 96) missing from the photo. These sit under the CDSCO verdict and never change it.

**Offline.** A service worker caches the app, the ledger and the OCR engine on first visit. After that the check works in airplane mode.

## Tech stack

| Layer | Prototype (this repo) | Field build (finale) |
|---|---|---|
| App | Installable PWA (HTML/JS), works offline | Android (Flutter) |
| OCR | Tesseract.js (WASM, on-device) | Google ML Kit / PaddleOCR (TFLite) |
| Ledger | JSON + SQLite, cached on device | SQLite FTS5 |
| Matching | OCR-aware weighted Levenshtein | same |
| Voice | Web Speech API (hi-IN, mr-IN, en-IN) | Android TTS |
| Pipeline | Python, pdfplumber / Camelot | same, scheduled monthly |

## Run it locally

```bash
git clone https://github.com/rohanbagadetech-spec/last-mile-recall.git
cd last-mile-recall
pip install -r requirements.txt

python pipeline/build_ledger.py     # data/cdsco_nsq.csv -> web/ledger.json + data/ledger.db
python eval/eval_matcher.py         # reproduces the results table

cd web && python -m http.server 8000
# open http://localhost:8000, tap a demo pack, then turn off Wi-Fi and try again
```

Add a new month: `python pipeline/parse_cdsco_pdf.py alert.pdf 2026-10 >> data/cdsco_nsq.csv && python pipeline/build_ledger.py`

## Repo layout

```
web/        the app: index.html, app.js, matcher.js, sw.js (offline), ledger.json, demo packs, vendored OCR
pipeline/   CDSCO PDF parser, ledger builder, matcher (Python)
eval/       accuracy + speed test, demo pack generator, results.json
data/       cdsco_nsq.csv (source ledger), ledger.db
docs/       architecture diagram, screenshots
```

## Limitations

- NOT LISTED only means the batch is not on an alert we hold. An unlisted batch can still be substandard.
- Alerts lag testing by weeks, so a very recent failure may not be in the ledger yet.
- OCR struggles with foil glare, curved strips and embossed batch codes; NEAR MATCH plus an editable batch field handles that.
- The MRP check compares the price charged with the MRP printed on the pack. It does not check NPPA ceiling prices.
- Prototype, not a medical device.

## Roadmap

- **Jan 2027:** metrics on the organisers' common test set (recall at 1% false alerts), Schedule H2 QR scan, Flutter build with ML Kit
- **30-31 Jan 2027:** 24-hour finale at DYPIT, field-ready build
- **Next:** pilot with Pune pharmacies and an ASHA group

## Data and references

- CDSCO monthly NSQ / spurious drug alerts, Jan 2019 to Sep 2026, compiled at blacklisted.co.in/medicines/nsq (free to reuse with credit)
- Incursion 2027 Final Hour PS book, FH-2 "Last-Mile Recall"
- Reuters (9 Oct 2025), The Hindu (11 Oct 2025): Coldrif batch SR-13
- Lok Sabha Unstarred Q. 967, 24 Jul 2026 · Mint, 11 Dec 2026: DCGI order on state complaint pages · New Indian Express, 23 Oct 2026

## Team Chole Bhature

Rayhaan Shaikh (lead) · Rohan Bagade · Arnav Kale · Mahin Oswal, Vishwakarma University, Pune

## License

MIT. OCR by [Tesseract.js](https://github.com/naptha/tesseract.js) (Apache-2.0).
