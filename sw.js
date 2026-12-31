// Caches the whole app, the ledger and the OCR engine so checks work in airplane mode.
const CACHE = "lmr-v4"; // bump on every release so phones pick up the new app
const ASSETS = [
  "./", "index.html", "style.css", "app.js", "matcher.js", "ledger.json", "manifest.json", "icon.svg",
  "demo/packs.json", "demo/pack1.jpg", "demo/pack2.jpg", "demo/pack3.jpg", "demo/pack4.jpg", "demo/pack5.jpg", "demo/pack6.jpg", "demo/pack7.jpg", "demo/pack8.jpg", "demo/pack9.jpg",
  "vendor/tesseract/tesseract.min.js", "vendor/tesseract/worker.min.js",
  "vendor/tesseract/core/tesseract-core-lstm.wasm.js", "vendor/tesseract/core/tesseract-core-simd-lstm.wasm.js",
  "vendor/tesseract/core/tesseract-core-lstm.js", "vendor/tesseract/core/tesseract-core-simd-lstm.js",
  "vendor/tesseract/core/tesseract-core-lstm.wasm", "vendor/tesseract/core/tesseract-core-simd-lstm.wasm",
  "vendor/tesseract/lang/eng.traineddata",
];
self.addEventListener("install", (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  const url = new URL(e.request.url);
  // Ledger: network first (to pick up monthly updates), cache fallback when offline.
  if (url.pathname.endsWith("ledger.json")) {
    e.respondWith(fetch(e.request).then((r) => { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); return r; })
      .catch(() => caches.match(e.request)));
    return;
  }
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || fetch(e.request)));
});
