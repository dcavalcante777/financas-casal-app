// Cache simples para funcionar offline. Aumente a versão ao atualizar os arquivos.
const V = "financas-v1", FILES = ["./", "index.html", "style.css", "views.js", "extras.js", "house.js", "save.js", "person.js","app.js", "sync.js", "scan.js", "firebase-config.js", "icon.svg", "manifest.webmanifest"];
self.addEventListener("install", e => e.waitUntil(caches.open(V).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== V).map(x => caches.delete(x)))).then(() => clients.claim())));
self.addEventListener("fetch", e => e.respondWith(fetch(e.request).catch(() => caches.match(e.request))));
