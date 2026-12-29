"""Generate the mock pack labels used in the airplane-mode demo (web/demo/).
Packs 1-2 carry real CDSCO-flagged batches; 3-5 are invented, unlisted batches;
pack 6 reuses a flagged batch number on a different product (batch alone is not enough).
These are mock labels for testing, not real products."""
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from pathlib import Path
import json, random
OUT = Path(__file__).resolve().parent.parent / "web" / "demo"
F = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"; FB = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
PACKS = [
  ("pack1", "Telmisartan Tablets IP 40 mg", "Each tablet contains Telmisartan IP 40 mg", "CHPLT1346", "02/2026", "01/2028", "Cureza Healthcare Pvt. Ltd", "flagged"),
  ("pack2", "Ursodeoxycholic Acid Tablets IP 300 mg", "Each film coated tablet contains Ursodiol 300 mg", "DT605068", "05/2026", "04/2028", "Renowed Lifesciences", "flagged"),
  ("pack3", "Paracetamol Tablets IP 500 mg", "Each uncoated tablet contains Paracetamol IP 500 mg", "PCT24117", "08/2026", "07/2029", "Sahyadri Remedies Pvt. Ltd", "unlisted"),
  ("pack4", "Cetirizine Tablets IP 10 mg", "Each film coated tablet contains Cetirizine 10 mg", "CTZ25102", "06/2026", "05/2028", "Indrayani Pharma", "unlisted"),
  ("pack5", "Amoxicillin Capsules IP 500 mg", "Each capsule contains Amoxicillin Trihydrate 500 mg", "AMX2409", "09/2026", "08/2028", "Pavana Labs Pvt. Ltd", "unlisted"),
  ("pack6", "Ambroxol Hydrochloride Syrup", "Each 5 ml contains Ambroxol HCl 15 mg", "AS-6367", "07/2026", "06/2028", "Medisafe Formulations", "batch-only"),
]
COLORS = ["#d8e6f5", "#f5e3d8", "#e3f5d8", "#efe0f5", "#f5f0d8", "#d8f5ef"]
meta = []
for i, (fid, prod, comp, batch, mfg, exp, mfr, kind) in enumerate(PACKS):
    W, H = 1100, 620
    im = Image.new("RGB", (W, H), "#c9ccd1"); d = ImageDraw.Draw(im)
    d.rounded_rectangle((30, 30, W - 30, H - 30), 28, fill=COLORS[i], outline="#8a9099", width=4)
    d.rectangle((30, 100, W - 30, 112), fill="#5b7fa6")
    d.text((70, 45), "Rx", font=ImageFont.truetype(FB, 40), fill="#b22")
    y = 140
    d.text((70, y), prod, font=ImageFont.truetype(FB, 44 if len(prod) < 32 else 36), fill="#111"); y += 80
    d.text((70, y), comp, font=ImageFont.truetype(F, 28), fill="#222"); y += 70
    for line in [f"B.No.: {batch}", f"Mfg.Date: {mfg}", f"Exp.Date: {exp}"]:
        d.text((70, y), line, font=ImageFont.truetype(FB, 38), fill="#000"); y += 56
    y += 14
    d.text((70, y), f"Mfd. by: {mfr}", font=ImageFont.truetype(F, 30), fill="#111"); y += 42
    d.text((70, y), "Store below 25°C. Keep out of reach of children.", font=ImageFont.truetype(F, 24), fill="#333")
    d.text((W - 330, H - 70), "MOCK LABEL · DEMO", font=ImageFont.truetype(F, 20), fill="#777")
    im = im.rotate(random.Random(i).uniform(-2, 2), expand=False, fillcolor="#c9ccd1").filter(ImageFilter.GaussianBlur(0.6))
    im.save(OUT / f"{fid}.jpg", quality=85)
    meta.append({"id": fid, "file": f"demo/{fid}.jpg", "product": prod, "batch": batch, "expected": kind})
(OUT / "packs.json").write_text(json.dumps(meta, indent=1))
print("ok", len(meta))
