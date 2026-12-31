import { Ledger, extractFields, ruleChecks, productHits, scanBrand } from "./matcher.js";

const $ = (id) => document.getElementById(id);
const I18N = {
  en: {
    tagline: "Offline batch check for substandard medicines", loading: "Loading ledger…",
    online: "Online", offline: "Offline: works fully", ready: (n, v) => `${n.toLocaleString("en-IN")} flagged batches · alerts to ${v}`,
    tabCheck: "Check", tabLog: "Quarantine log", tabAbout: "How it works",
    scanTitle: "Scan a pack", scanHelp: "Photograph the side with the batch number. Everything runs on this phone.",
    scanBtn: "📷 Scan with camera", uploadBtn: "🖼️ Choose photo", demoTitle: "Demo packs (mock labels + a real photo):",
    typeTitle: "⌨️ Type it in instead", fBatch: "Batch no.", fProduct: "Product", fMfr: "Manufacturer", checkBtn: "Check",
    logTitle: "Quarantine log", logHelp: "Packs you set aside. Show this to the drug inspector, or export it.",
    exportBtn: "⬇️ Export CSV", clearBtn: "Clear",
    footer: "NOT LISTED ≠ SAFE. This app only says whether a batch is on official CDSCO alert lists.",
    ocrLoad: "Loading on-device OCR…", ocrRead: "Reading the label…",
    MATCH: "MATCH", "NEAR MATCH": "NEAR MATCH", "NOT LISTED": "NOT LISTED",
    msgMATCH: "This batch is on a CDSCO alert as not of standard quality. Do not sell or use it. Keep it aside and report it.",
    "msgNEAR MATCH": "A very similar batch is on a CDSCO alert. Check the printed batch number and product name by eye before selling.",
    "msgNOT LISTED": "This batch is not on any CDSCO alert we hold. This does not mean the medicine is safe.",
    readBatch: "Batch read", recheck: "Re-check", product: "Product", mfr: "Manufacturer", alert: "Alert", reason: "Reason",
    mfgexp: "Mfg / Exp", flagged: "Flagged batch", whyNear: "Why NEAR MATCH", short: "very short batch code: confirm the product",
    prodNo: "product name does not match", mfrNo: "manufacturer not confirmed", slip: "one character differs (possible OCR slip)",
    quarantine: "🚫 Quarantine", report: "📝 Report", speak: "🔊 Speak", time: (ms) => `Verdict in ${ms} ms · no internet used`,
    noBatch: "Couldn't find a batch number on this photo. Type it below.", added: "Added to quarantine log",
    copied: "Complaint text copied. Paste it into your state drug controller's complaint page.", empty: "Nothing quarantined yet.",
    fExp: "Expiry (MM/YYYY)", fMrp: "Printed MRP (₹)", fPaid: "Price charged (₹)", more: "More details (optional)",
    typeHelp: "Type the batch number exactly as printed after B.No. / Batch / Lot. Product and manufacturer make a MATCH possible.",
    rulesTitle: "Label checks", paidLbl: "Price charged ₹", guessNote: "No \"B.No.\" label found, so this code was picked from the photo. Check it against the pack and edit it if needed.",
    rotate: "↻ Rotate & re-read",
    r_expired: "Expired", r_expSoon: "Expires within 2 months", r_expOk: "Expiry date not passed", r_mfgFuture: "Mfg date is in the future",
    r_expBeforeMfg: "Expiry is before the mfg date", r_overMrp: "Charged above printed MRP", r_mrpOk: "Price within printed MRP",
    r_expUnread: "Expiry could not be read, check it by eye", r_missing: "Not found on the label", r_complete: "Batch, dates, manufacturer, MRP and licence no. all found",
    f_batch: "batch no.", f_mfg: "mfg date", f_exp: "expiry", f_manufacturer: "manufacturer", f_mrp: "MRP", f_licence: "Mfg. Lic. No.",
    missingHint: "(may be on another side of the pack: photograph it too)",
    phTitle: "Same product on CDSCO alerts", phNone: "No batch of this product name is on the CDSCO alerts we hold.",
    phSome: (n) => `${n.toLocaleString("en-IN")} other batch${n === 1 ? "" : "es"} of this product name ${n === 1 ? "is" : "are"} on CDSCO alerts. Your batch number is not one of them.`,
    phNoBatch: (n) => `${n.toLocaleString("en-IN")} batch${n === 1 ? "" : "es"} of this product name ${n === 1 ? "is" : "are"} on CDSCO alerts. Enter the batch number to check yours.`,
    needBatch: "Enter the batch number (printed after B.No. / Batch / Lot) to check it against CDSCO alerts.",
    spoken: { MATCH: "Match. This batch is on a government alert. Do not sell it.", "NEAR MATCH": "Near match. Please check the batch number by eye.", "NOT LISTED": "Not listed. This batch is not on any alert. This does not mean it is safe." },
  },
  hi: {
    tagline: "घटिया दवाओं की ऑफ़लाइन बैच जाँच", loading: "लेजर लोड हो रहा है…",
    online: "ऑनलाइन", offline: "ऑफ़लाइन: पूरी तरह चलता है", ready: (n, v) => `${n.toLocaleString("en-IN")} फ़्लैग बैच · ${v} तक के अलर्ट`,
    tabCheck: "जाँचें", tabLog: "क्वारंटीन लॉग", tabAbout: "यह कैसे काम करता है",
    scanTitle: "पैक स्कैन करें", scanHelp: "बैच नंबर वाली साइड की फ़ोटो लें। सब कुछ इसी फ़ोन पर चलता है।",
    scanBtn: "📷 कैमरे से स्कैन करें", uploadBtn: "🖼️ फ़ोटो चुनें", demoTitle: "डेमो पैक (नकली लेबल + एक असली फ़ोटो):",
    typeTitle: "⌨️ टाइप करके जाँचें", fBatch: "बैच नंबर", fProduct: "दवा का नाम", fMfr: "निर्माता", checkBtn: "जाँचें",
    logTitle: "क्वारंटीन लॉग", logHelp: "अलग रखे गए पैक। ड्रग इंस्पेक्टर को दिखाएँ या एक्सपोर्ट करें।",
    exportBtn: "⬇️ CSV एक्सपोर्ट", clearBtn: "साफ़ करें",
    footer: "सूची में नहीं ≠ सुरक्षित। यह ऐप केवल बताता है कि बैच CDSCO अलर्ट सूची में है या नहीं।",
    ocrLoad: "ऑन-डिवाइस OCR लोड हो रहा है…", ocrRead: "लेबल पढ़ा जा रहा है…",
    MATCH: "मैच", "NEAR MATCH": "लगभग मैच", "NOT LISTED": "सूची में नहीं",
    msgMATCH: "यह बैच CDSCO अलर्ट में घटिया गुणवत्ता का है। इसे न बेचें, न इस्तेमाल करें। अलग रखें और रिपोर्ट करें।",
    "msgNEAR MATCH": "इससे मिलता-जुलता बैच CDSCO अलर्ट में है। बेचने से पहले बैच नंबर और दवा का नाम आँख से जाँचें।",
    "msgNOT LISTED": "यह बैच हमारे पास मौजूद किसी CDSCO अलर्ट में नहीं है। इसका मतलब यह नहीं कि दवा सुरक्षित है।",
    readBatch: "पढ़ा गया बैच", recheck: "फिर जाँचें", product: "दवा", mfr: "निर्माता", alert: "अलर्ट", reason: "कारण",
    mfgexp: "निर्माण / समाप्ति", flagged: "फ़्लैग बैच", whyNear: "लगभग मैच क्यों", short: "बहुत छोटा बैच कोड: दवा की पुष्टि करें",
    prodNo: "दवा का नाम मेल नहीं खाता", mfrNo: "निर्माता की पुष्टि नहीं", slip: "एक अक्षर अलग (OCR की गलती हो सकती है)",
    quarantine: "🚫 क्वारंटीन", report: "📝 रिपोर्ट", speak: "🔊 सुनें", time: (ms) => `${ms} ms में नतीजा · इंटरनेट नहीं लगा`,
    noBatch: "फ़ोटो में बैच नंबर नहीं मिला। नीचे टाइप करें।", added: "क्वारंटीन लॉग में जोड़ा गया",
    copied: "शिकायत का टेक्स्ट कॉपी हो गया। राज्य ड्रग कंट्रोलर के शिकायत पेज पर पेस्ट करें।", empty: "अभी कुछ क्वारंटीन नहीं हुआ।",
    fExp: "समाप्ति (MM/YYYY)", fMrp: "छपा MRP (₹)", fPaid: "लिया गया दाम (₹)", more: "और जानकारी (वैकल्पिक)",
    typeHelp: "B.No. / Batch / Lot के बाद छपा बैच नंबर वैसा ही टाइप करें। दवा और निर्माता डालने पर ही मैच संभव है।",
    rulesTitle: "लेबल जाँच", paidLbl: "लिया गया दाम ₹", guessNote: "\"B.No.\" लेबल नहीं मिला, इसलिए यह कोड फ़ोटो से चुना गया। पैक से मिलाएँ और ज़रूरत हो तो बदलें।",
    rotate: "↻ घुमाकर फिर पढ़ें",
    r_expired: "एक्सपायर हो चुकी", r_expSoon: "2 महीने में एक्सपायर", r_expOk: "समाप्ति तिथि नहीं निकली", r_mfgFuture: "निर्माण तिथि भविष्य की है",
    r_expBeforeMfg: "समाप्ति तिथि निर्माण से पहले", r_overMrp: "छपे MRP से ज़्यादा दाम", r_mrpOk: "दाम MRP के भीतर",
    r_expUnread: "समाप्ति तिथि पढ़ी नहीं गई, आँख से जाँचें", r_missing: "लेबल पर नहीं मिला", r_complete: "बैच, तिथियाँ, निर्माता, MRP और लाइसेंस नंबर सब मिले",
    f_batch: "बैच नंबर", f_mfg: "निर्माण तिथि", f_exp: "समाप्ति", f_manufacturer: "निर्माता", f_mrp: "MRP", f_licence: "लाइसेंस नंबर",
    missingHint: "(पैक की दूसरी तरफ़ हो सकता है: उसकी भी फ़ोटो लें)",
    phTitle: "यही दवा CDSCO अलर्ट में", phNone: "इस नाम की दवा का कोई बैच हमारे CDSCO अलर्ट में नहीं है।",
    phSome: (n) => `इस नाम की दवा के ${n.toLocaleString("en-IN")} दूसरे बैच CDSCO अलर्ट में हैं। आपका बैच नंबर उनमें नहीं है।`,
    phNoBatch: (n) => `इस नाम की दवा के ${n.toLocaleString("en-IN")} बैच CDSCO अलर्ट में हैं। अपना बैच जाँचने के लिए बैच नंबर डालें।`,
    needBatch: "CDSCO अलर्ट से जाँचने के लिए बैच नंबर (B.No. / Batch / Lot के बाद छपा) डालें।",
    spoken: { MATCH: "मैच। यह बैच सरकारी अलर्ट में है। इसे न बेचें।", "NEAR MATCH": "लगभग मैच। कृपया बैच नंबर आँख से जाँचें।", "NOT LISTED": "सूची में नहीं। यह बैच किसी अलर्ट में नहीं है। इसका मतलब यह नहीं कि दवा सुरक्षित है।" },
  },
  mr: {
    tagline: "निकृष्ट औषधांची ऑफलाइन बॅच तपासणी", loading: "लेजर लोड होत आहे…",
    online: "ऑनलाइन", offline: "ऑफलाइन: पूर्ण चालते", ready: (n, v) => `${n.toLocaleString("en-IN")} फ्लॅग बॅच · ${v} पर्यंतचे अलर्ट`,
    tabCheck: "तपासा", tabLog: "क्वारंटाइन लॉग", tabAbout: "हे कसे काम करते",
    scanTitle: "पॅक स्कॅन करा", scanHelp: "बॅच नंबर असलेल्या बाजूचा फोटो घ्या. सर्व काही याच फोनवर चालते.",
    scanBtn: "📷 कॅमेऱ्याने स्कॅन करा", uploadBtn: "🖼️ फोटो निवडा", demoTitle: "डेमो पॅक (नकली लेबल + एक खरा फोटो):",
    typeTitle: "⌨️ टाइप करून तपासा", fBatch: "बॅच नंबर", fProduct: "औषधाचे नाव", fMfr: "उत्पादक", checkBtn: "तपासा",
    logTitle: "क्वारंटाइन लॉग", logHelp: "बाजूला ठेवलेले पॅक. ड्रग इन्स्पेक्टरला दाखवा किंवा एक्सपोर्ट करा.",
    exportBtn: "⬇️ CSV एक्सपोर्ट", clearBtn: "साफ करा",
    footer: "यादीत नाही ≠ सुरक्षित. हे अ‍ॅप फक्त बॅच CDSCO अलर्ट यादीत आहे की नाही ते सांगते.",
    ocrLoad: "ऑन-डिव्हाइस OCR लोड होत आहे…", ocrRead: "लेबल वाचत आहे…",
    MATCH: "मॅच", "NEAR MATCH": "जवळपास मॅच", "NOT LISTED": "यादीत नाही",
    msgMATCH: "ही बॅच CDSCO अलर्टमध्ये निकृष्ट दर्जाची आहे. विकू नका, वापरू नका. बाजूला ठेवा आणि तक्रार करा.",
    "msgNEAR MATCH": "यासारखी बॅच CDSCO अलर्टमध्ये आहे. विकण्यापूर्वी बॅच नंबर आणि औषधाचे नाव डोळ्यांनी तपासा.",
    "msgNOT LISTED": "ही बॅच आमच्याकडील कोणत्याही CDSCO अलर्टमध्ये नाही. याचा अर्थ औषध सुरक्षित आहे असा नाही.",
    readBatch: "वाचलेली बॅच", recheck: "पुन्हा तपासा", product: "औषध", mfr: "उत्पादक", alert: "अलर्ट", reason: "कारण",
    mfgexp: "उत्पादन / मुदत", flagged: "फ्लॅग बॅच", whyNear: "जवळपास मॅच का", short: "खूप लहान बॅच कोड: औषधाची खात्री करा",
    prodNo: "औषधाचे नाव जुळत नाही", mfrNo: "उत्पादकाची खात्री नाही", slip: "एक अक्षर वेगळे (OCR चूक असू शकते)",
    quarantine: "🚫 क्वारंटाइन", report: "📝 तक्रार", speak: "🔊 ऐका", time: (ms) => `${ms} ms मध्ये निकाल · इंटरनेट वापरले नाही`,
    noBatch: "फोटोमध्ये बॅच नंबर सापडला नाही. खाली टाइप करा.", added: "क्वारंटाइन लॉगमध्ये जोडले",
    copied: "तक्रारीचा मजकूर कॉपी झाला. राज्य ड्रग कंट्रोलरच्या तक्रार पेजवर पेस्ट करा.", empty: "अजून काहीही क्वारंटाइन नाही.",
    fExp: "मुदत (MM/YYYY)", fMrp: "छापलेली MRP (₹)", fPaid: "घेतलेली किंमत (₹)", more: "अधिक माहिती (ऐच्छिक)",
    typeHelp: "B.No. / Batch / Lot नंतर छापलेला बॅच नंबर जसाच्या तसा टाइप करा. औषध आणि उत्पादक दिल्यावरच मॅच शक्य आहे.",
    rulesTitle: "लेबल तपासणी", paidLbl: "घेतलेली किंमत ₹", guessNote: "\"B.No.\" लेबल सापडले नाही, म्हणून हा कोड फोटोतून निवडला. पॅकशी जुळवा आणि गरज असल्यास बदला.",
    rotate: "↻ फिरवून पुन्हा वाचा",
    r_expired: "मुदत संपली", r_expSoon: "2 महिन्यांत मुदत संपते", r_expOk: "मुदत संपलेली नाही", r_mfgFuture: "उत्पादन तारीख भविष्यातील आहे",
    r_expBeforeMfg: "मुदत उत्पादनाच्या आधी", r_overMrp: "छापलेल्या MRP पेक्षा जास्त किंमत", r_mrpOk: "किंमत MRP च्या आत",
    r_expUnread: "मुदत वाचता आली नाही, डोळ्यांनी तपासा", r_missing: "लेबलवर सापडले नाही", r_complete: "बॅच, तारखा, उत्पादक, MRP आणि परवाना क्रमांक सर्व सापडले",
    f_batch: "बॅच नंबर", f_mfg: "उत्पादन तारीख", f_exp: "मुदत", f_manufacturer: "उत्पादक", f_mrp: "MRP", f_licence: "परवाना क्रमांक",
    missingHint: "(पॅकच्या दुसऱ्या बाजूला असू शकते: त्याचाही फोटो घ्या)",
    phTitle: "हेच औषध CDSCO अलर्टमध्ये", phNone: "या नावाच्या औषधाची कोणतीही बॅच आमच्याकडील CDSCO अलर्टमध्ये नाही.",
    phSome: (n) => `या नावाच्या औषधाच्या ${n.toLocaleString("en-IN")} इतर बॅच CDSCO अलर्टमध्ये आहेत. तुमचा बॅच नंबर त्यात नाही.`,
    phNoBatch: (n) => `या नावाच्या औषधाच्या ${n.toLocaleString("en-IN")} बॅच CDSCO अलर्टमध्ये आहेत. तुमची बॅच तपासण्यासाठी बॅच नंबर टाका.`,
    needBatch: "CDSCO अलर्टशी तपासण्यासाठी बॅच नंबर (B.No. / Batch / Lot नंतर छापलेला) टाका.",
    spoken: { MATCH: "मॅच. ही बॅच सरकारी अलर्टमध्ये आहे. विकू नका.", "NEAR MATCH": "जवळपास मॅच. कृपया बॅच नंबर डोळ्यांनी तपासा.", "NOT LISTED": "यादीत नाही. ही बॅच कोणत्याही अलर्टमध्ये नाही. याचा अर्थ औषध सुरक्षित आहे असा नाही." },
  },
};
const VOICE_LANG = { en: "en-IN", hi: "hi-IN", mr: "mr-IN" };
let lang = localStorage.getItem("lmr-lang") || "en";
const t = (k) => I18N[lang][k] ?? I18N.en[k] ?? k;

let ledger = null;
let last = null; // last check, for quarantine / report
let worker = null;

// ---------- language ----------
function applyLang() {
  document.documentElement.lang = lang;
  $("lang").value = lang;
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const v = t(el.dataset.i18n);
    if (typeof v !== "string") return;
    const pill = el.querySelector(".pill");
    el.textContent = v;
    if (pill) el.append(" ", pill);
  });
  updateStatus();
  if (last) renderResult(last);
  renderLog();
}
$("lang").addEventListener("change", (e) => { lang = e.target.value; localStorage.setItem("lmr-lang", lang); applyLang(); });

// ---------- status ----------
function updateStatus() {
  const on = navigator.onLine;
  $("netDot").className = "dot " + (on ? "on" : "off");
  $("netText").textContent = on ? t("online") : t("offline");
  if (ledger) $("ledgerText").textContent = t("ready")(ledger.meta.count, monthName(ledger.meta.version));
}
const monthName = (ym) => { const [y, m] = ym.split("-"); return new Date(+y, +m - 1).toLocaleString("en-IN", { month: "short", year: "numeric" }); };
addEventListener("online", updateStatus); addEventListener("offline", updateStatus);

// ---------- tabs ----------
document.querySelectorAll(".tab").forEach((b) => b.addEventListener("click", () => {
  document.querySelectorAll(".tab").forEach((x) => x.classList.toggle("active", x === b));
  document.querySelectorAll(".panel").forEach((p) => p.classList.toggle("active", p.id === "tab-" + b.dataset.tab));
}));

// ---------- OCR ----------
async function getWorker() {
  if (worker) return worker;
  const base = new URL("vendor/tesseract/", location.href).href;
  worker = await Tesseract.createWorker("eng", 1, {
    workerPath: base + "worker.min.js", corePath: base + "core/", langPath: base + "lang/", gzip: false,
    workerBlobURL: false, cacheMethod: "none",
    logger: (m) => { if (m.status === "recognizing text") progress(m.progress, t("ocrRead")); },
  });
  return worker;
}
function progress(p, label) {
  $("progress").hidden = p === null;
  if (p === null) return;
  $("bar").style.width = Math.round(p * 100) + "%";
  $("progText").textContent = label;
}

// Phone photos are big, tilted and low-contrast. Resize, greyscale and stretch contrast before OCR.
function loadImg(src) { return new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; }); }
async function prepare(src, rotate = 0) {
  const img = await loadImg(src);
  let w = img.naturalWidth, h = img.naturalHeight;
  const long = Math.max(w, h), target = long > 2200 ? 2200 : long < 1200 ? 1400 : long;
  const k = target / long; w = Math.round(w * k); h = Math.round(h * k);
  const c = document.createElement("canvas");
  const swap = rotate % 180 !== 0;
  c.width = swap ? h : w; c.height = swap ? w : h;
  const g = c.getContext("2d", { willReadFrequently: true });
  g.translate(c.width / 2, c.height / 2); g.rotate((rotate * Math.PI) / 180); g.drawImage(img, -w / 2, -h / 2, w, h);
  const d = g.getImageData(0, 0, c.width, c.height), p = d.data;
  const hist = new Uint32Array(256);
  for (let i = 0; i < p.length; i += 4) { const y = (p[i] * 299 + p[i + 1] * 587 + p[i + 2] * 114) / 1000 | 0; p[i] = y; hist[y]++; }
  // stretch between the 2nd and 98th percentile (helps foil glare and faded inkjet batch prints)
  const n = p.length / 4; let lo = 0, hi = 255, acc = 0;
  for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc > n * 0.02) { lo = v; break; } }
  acc = 0; for (let v = 255; v >= 0; v--) { acc += hist[v]; if (acc > n * 0.02) { hi = v; break; } }
  const span = Math.max(1, hi - lo);
  for (let i = 0; i < p.length; i += 4) { const y = Math.max(0, Math.min(255, ((p[i] - lo) * 255) / span)); p[i] = p[i + 1] = p[i + 2] = y; }
  g.setTransform(1, 0, 0, 1, 0, 0); g.putImageData(d, 0, 0);
  return c;
}

async function ocr(w, canvas, psm) {
  await w.setParameters({ tessedit_pageseg_mode: psm, preserve_interword_spaces: "1" });
  const { data } = await w.recognize(canvas, { rotateAuto: true });
  return data.text || "";
}

let lastSrc = null, lastRot = 0;
async function scanImage(src, rotate = 0) {
  lastSrc = src; lastRot = rotate;
  $("preview").src = src; $("preview").hidden = false;
  $("result").hidden = true;
  const t0 = performance.now();
  progress(0.05, t("ocrLoad"));
  const w = await getWorker();
  progress(0.1, t("ocrRead"));
  const canvas = await prepare(src, rotate);
  let text = await ocr(w, canvas, "3");          // 3 = auto page layout
  let f = extractFields(text);
  if (f.batchHow !== "label") {                   // no "B.No." found: try sparse-text mode, common on strips
    const text2 = await ocr(w, canvas, "11");
    const f2 = extractFields(text2);
    if (f2.batchHow === "label" || (!f.batch && f2.batch)) { text = text2; f = f2; }
  }
  if (f.batchHow !== "label" && rotate === 0) {   // photo taken sideways? try the two quarter turns
    for (const r of [90, 270]) {
      const t3 = await ocr(w, await prepare(src, r), "3");
      const f3 = extractFields(t3);
      if (f3.batchHow === "label") { text = t3; f = f3; lastRot = r; break; }
    }
  }
  progress(null);
  const brand = scanBrand(ledger, text);        // e.g. "COLDRIF" even when OCR read "OOLDRIF"
  const ctx = brand ? `${text}\n${brand}` : text;
  const res = ledger.check(f.batch, ctx);
  res.ctx = ctx; res.ocrText = text; res.fields = f; res.totalMs = performance.now() - t0; res.source = "scan";
  last = res; renderResult(res, true);
}

const onFile = (e) => { const file = e.target.files[0]; if (file) scanImage(URL.createObjectURL(file)); e.target.value = ""; };
$("camera").addEventListener("change", onFile);
$("upload").addEventListener("change", onFile);

$("manualForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const batch = $("mBatch").value.trim(), product = $("mProduct").value.trim(), mfr = $("mMfr").value.trim();
  const exp = $("mExp").value.trim(), mrp = $("mMrp").value, paid = $("mPaid").value;
  // Let people paste a whole label line too ("B.No. CS4521 Exp 05/2028"): pull the fields out of it.
  const parsed = extractFields(`${batch}\n${exp ? "Exp " + exp : ""}`);
  const bn = parsed.batchHow === "label" ? parsed.batch : batch.toUpperCase().replace(/\s+/g, "");
  const res = ledger.check(bn, `${product}\n${mfr}`);
  res.fields = { batch: bn, product, manufacturer: mfr, exp: parsed.exp || exp, expDate: parsed.expDate,
    mrp: mrp === "" ? null : +mrp };
  res.paid = paid === "" ? null : +paid;
  res.source = "typed"; res.ocrText = ""; res.totalMs = res.ms;
  $("preview").hidden = true;
  last = res; renderResult(res, true);
});

// ---------- result ----------
const cls = { MATCH: "match", "NEAR MATCH": "near", "NOT LISTED": "none" };
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

function renderResult(res, speakNow = false) {
  const el = $("result");
  el.hidden = false;
  el.className = "card result " + cls[res.verdict];
  const top = res.candidates[0];
  let html = `<p class="verdict">${esc(t(res.verdict))}</p><p class="vmsg">${esc(t("msg" + res.verdict))}</p>`;
  if (!res.batch) html = `<p class="vmsg">${esc(t(res.source === "typed" ? "needBatch" : "noBatch"))}</p>`;
  html += `<div class="edit"><span>${esc(t("readBatch"))}:</span><input id="batchEdit" value="${esc(res.batch)}"><button class="btn" id="recheck">${esc(t("recheck"))}</button></div>`;
  if (top && res.verdict !== "NOT LISTED") {
    const r = top.row;
    html += `<div class="kv"><b>${esc(t("flagged"))}</b><span>${esc(r.batch)}</span>
      <b>${esc(t("product"))}</b><span>${esc(r.product)}</span>
      <b>${esc(t("mfr"))}</b><span>${esc(r.manufacturer)}</span>
      <b>${esc(t("mfgexp"))}</b><span>${esc(r.mfg || "–")} / ${esc(r.exp || "–")}</span>
      <b>${esc(t("alert"))}</b><span>CDSCO ${esc(monthName(r.month))} (${esc(r.source)})</span>
      <b>${esc(t("reason"))}</b><span>${esc(r.reason_cat || "–")}</span></div>`;
    if (res.verdict === "NEAR MATCH") {
      const why = [];
      if (res.batch.length <= 4) why.push(t("short"));
      if (top.distance > 0) why.push(t("slip"));
      if (!top.productOk) why.push(t("prodNo"));
      if (!top.manufacturerOk) why.push(t("mfrNo"));
      html += `<p class="muted"><b>${esc(t("whyNear"))}:</b> ${esc(why.join(" · "))}</p>`;
      if (res.candidates.length > 1) html += `<ul class="cands">${res.candidates.slice(1).map((c) => `<li>${esc(c.row.batch)} · ${esc(c.row.product)} · ${esc(c.row.manufacturer)}</li>`).join("")}</ul>`;
    }
  }
  if (res.fields?.batchHow === "guess") html += `<p class="muted">⚠️ ${esc(t("guessNote"))}</p>`;
  html += renderExtras(res);
  html += `<div class="row">`;
  const labelBad = ruleChecks(res.fields || {}, { paid: res.paid ?? null, typed: res.source === "typed" }).some((c) => c.level === "bad");
  if (res.verdict !== "NOT LISTED" || labelBad) html += `<button class="btn danger" id="qBtn">${esc(t("quarantine"))}</button><button class="btn" id="rBtn">${esc(t("report"))}</button>`;
  html += `<button class="btn" id="sBtn">${esc(t("speak"))}</button>`;
  if (res.source === "scan" && lastSrc) html += `<button class="btn" id="rotBtn">${esc(t("rotate"))}</button>`;
  html += `</div>`;
  html += `<p class="timing">${esc(t("time")(Math.round(res.totalMs)))}</p>`;
  if (res.ocrText) html += `<details><summary class="muted">OCR text</summary><pre class="ocr">${esc(res.ocrText)}</pre></details>`;
  el.innerHTML = html;
  $("recheck").onclick = () => {
    const ctx = res.ctx || res.ocrText || `${res.fields.product}\n${res.fields.manufacturer}`;
    const r2 = ledger.check($("batchEdit").value, ctx);
    const fields = { ...res.fields, batch: r2.batch, batchHow: "typed" };
    Object.assign(r2, { ocrText: res.ocrText, ctx: res.ctx, fields, source: res.source, totalMs: r2.ms, paid: res.paid });
    last = r2; renderResult(r2, true);
  };
  $("sBtn").onclick = () => speak(res.verdict);
  if ($("rotBtn")) $("rotBtn").onclick = () => scanImage(lastSrc, (lastRot + 90) % 360);
  if ($("paidIn")) $("paidIn").onchange = (e) => { res.paid = e.target.value === "" ? null : +e.target.value; renderResult(res); };
  if ($("qBtn")) $("qBtn").onclick = () => quarantine(res);
  if ($("rBtn")) $("rBtn").onclick = () => report(res);
  if (speakNow) { speak(res.verdict); el.scrollIntoView({ behavior: "smooth", block: "start" }); }
}

// Label rule checks + same-product look-up. Shown under the CDSCO verdict, never instead of it.
function renderExtras(res) {
  const f = res.fields || {};
  let html = "";
  const checks = ruleChecks(f, { paid: res.paid ?? null, typed: res.source === "typed" });
  const icon = { bad: "⛔", warn: "⚠️", ok: "✔︎" };
  if (checks.length || f.mrp != null) {
  html += `<div class="rules"><p class="rtitle">${esc(t("rulesTitle"))}</p><ul>`;
  for (const c of checks) {
    let v = Array.isArray(c.value) ? c.value.map((k) => t("f_" + k)).join(", ") : c.value;
    if (c.id === "missing" && res.source === "scan") v += " " + t("missingHint");
    html += `<li class="${c.level}"><span>${icon[c.level]}</span> <b>${esc(t("r_" + c.id))}</b>${v ? ": " + esc(v) : ""}</li>`;
  }
  html += `</ul>`;
  if (f.mrp != null) html += `<label class="paid">${esc(t("paidLbl"))} <input id="paidIn" type="number" min="0" step="0.01" inputmode="decimal" value="${res.paid ?? ""}"> <span class="muted">MRP ₹${esc(f.mrp)}</span></label>`;
  html += `</div>`;
  }
  if (res.verdict === "NOT LISTED" || !res.batch) {
    let query = f.product;
    if (res.source === "scan") { const brand = scanBrand(ledger, res.ocrText || ""); if (brand) query = brand; }
    // also tell the user which brand we spotted
    const hits = query ? productHits(ledger, query, f.manufacturer || "", res.source === "scan") : [];
    if (query) {
      html += `<div class="rules"><p class="rtitle">${esc(t("phTitle"))}</p>`;
      if (!hits.length) html += `<p class="muted">${esc(t("phNone"))}</p>`;
      else {
        html += `<p class="muted">${esc(t(res.batch ? "phSome" : "phNoBatch")(hits.length))}</p><ul class="cands">`;
        html += hits.slice(0, 3).map((h) => `<li><b>${esc(h.row.batch)}</b> · ${esc(h.row.product.slice(0, 70))} · ${esc(h.row.manufacturer)} · CDSCO ${esc(monthName(h.row.month))}</li>`).join("");
        html += `</ul>`;
      }
      html += `</div>`;
    }
  }
  return html;
}

function speak(verdict) {
  if (!("speechSynthesis" in window)) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(t("spoken")[verdict]);
  u.lang = VOICE_LANG[lang];
  const v = speechSynthesis.getVoices().find((x) => x.lang === u.lang) || speechSynthesis.getVoices().find((x) => x.lang.startsWith(lang));
  if (v) u.voice = v;
  u.rate = 0.95;
  speechSynthesis.speak(u);
}

// ---------- quarantine log + report ----------
const LOG_KEY = "lmr-quarantine";
const getLog = () => JSON.parse(localStorage.getItem(LOG_KEY) || "[]");
function quarantine(res) {
  const r = res.candidates[0]?.row || {};
  const log = getLog();
  log.unshift({ at: new Date().toISOString(), verdict: res.verdict, batch: res.batch, product: res.fields.product || r.product,
    manufacturer: res.fields.manufacturer || r.manufacturer, mfg: res.fields.mfg || r.mfg, exp: res.fields.exp || r.exp,
    alert: r.month ? `CDSCO ${r.month}` : "", reason: r.reason_cat || ruleChecks(res.fields || {}, { paid: res.paid ?? null, typed: res.source === "typed" }).filter((c) => c.level === "bad").map((c) => c.id).join(" ") });
  localStorage.setItem(LOG_KEY, JSON.stringify(log));
  renderLog(); toast(t("added"));
}
function renderLog() {
  const log = getLog();
  $("logCount").textContent = log.length;
  $("logList").innerHTML = log.length ? log.map((x) => `<div class="logitem"><span class="tag ${cls[x.verdict]}">${esc(t(x.verdict))}</span>
    <b>${esc(x.batch)}</b> · ${esc(x.product)}<br><span class="muted">${esc(x.manufacturer)} · ${esc(x.alert)} · ${new Date(x.at).toLocaleString("en-IN")}</span></div>`).join("")
    : `<p class="muted">${esc(t("empty"))}</p>`;
}
$("exportLog").onclick = () => {
  const log = getLog();
  const cols = ["at", "verdict", "batch", "product", "manufacturer", "mfg", "exp", "alert", "reason"];
  const csv = [cols.join(","), ...log.map((x) => cols.map((c) => `"${String(x[c] ?? "").replace(/"/g, '""')}"`).join(","))].join("\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" })); a.download = "quarantine-log.csv"; a.click();
};
$("clearLog").onclick = () => { localStorage.removeItem(LOG_KEY); renderLog(); };

async function report(res) {
  const r = res.candidates[0]?.row || {};
  // Fields the DCGI (10 Dec 2026) asked every state complaint page to collect.
  const text = [
    "Complaint: suspected Not of Standard Quality / spurious medicine",
    `Brand / product: ${res.fields.product || r.product}`,
    `Manufacturer: ${res.fields.manufacturer || r.manufacturer}`,
    `Batch no.: ${res.batch}`,
    `Mfg date: ${res.fields.mfg || r.mfg || ""}   Exp date: ${res.fields.exp || r.exp || ""}`,
    `Matches CDSCO alert: ${r.month || ""} (${r.reason_cat || ""}), verdict ${res.verdict}`,
    "Pack quarantined at: [shop / location]",
    "Checked with Last-Mile Recall (offline CDSCO ledger).",
  ].join("\n");
  try { if (navigator.share) { await navigator.share({ title: "Medicine complaint", text }); return; } } catch {}
  try { await navigator.clipboard.writeText(text); toast(t("copied")); } catch { prompt("Copy:", text); }
}

function toast(msg) {
  const d = document.createElement("div"); d.className = "toast"; d.textContent = msg;
  document.body.append(d); setTimeout(() => d.remove(), 2600);
}

// ---------- demo packs ----------
async function loadDemo() {
  const packs = await (await fetch("demo/packs.json")).json();
  $("demoPacks").innerHTML = packs.map((p, i) => `<button data-src="${p.file}" title="${esc(p.product)}"><img src="${p.file}" alt="">${p.real ? "Real photo" : "Pack " + (i + 1)}</button>`).join("");
  $("demoPacks").querySelectorAll("button").forEach((b) => b.onclick = () => scanImage(b.dataset.src));
}

// ---------- boot ----------
async function boot() {
  applyLang();
  const json = await (await fetch("ledger.json")).json();
  ledger = new Ledger(json);
  window.ledger = ledger;
  updateStatus();
  loadDemo();
  renderLog();
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js");
  if ("speechSynthesis" in window) speechSynthesis.getVoices();
}
boot();
