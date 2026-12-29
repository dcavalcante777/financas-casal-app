// Cache para funcionar offline. Com internet, usa sempre a versão publicada e renova a cópia offline.
const V = "financas-v10", FILES = ["./", "index.html", "style.css", "themes.css", "themes.js", "views.js", "extras.js", "pdf.js", "house.js", "save.js", "person.js", "app.js", "sync.js", "scan.js", "firebase-config.js", "icon.svg", "manifest.webmanifest"];
self.addEventListener("install", e => e.waitUntil(caches.open(V).then(c => c.addAll(FILES.map(f => new Request(f, { cache: "reload" })))).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith("financas-v") && x !== V).map(x => caches.delete(x)))).then(() => clients.claim())));
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return; // Firebase e OCR vão direto à rede
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(V).then(c => c.put(e.request, copy))); }
    return r;
  }).catch(async () => (await caches.match(e.request)) || Response.error()));
});
