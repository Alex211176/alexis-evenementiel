/* 📅 Jeu des 12 mois sans Internet : garde la page et ses fichiers. Ne s'applique qu'à jeu12.html.
   Les musiques, les photos et la partie sont gardées à part par la page (IndexedDB). */
const NOM = "jeu12-page-v5", F = ["jeu12.html", "jeu12-ecran.css?v=2", "jeu12.css?v=2", "jeu12-moteur.js?v=3", "jeu12-son.js?v=2", "jeu12-lien.js?v=4", "jeu12-invite.js?v=1", "jeu12-pilote.js?v=3", "jeu12-qr.js?v=2", "jeu12.js?v=5"];
self.addEventListener("install", e => { self.skipWaiting(); e.waitUntil(caches.open(NOM).then(c => c.addAll(F.map(u => new Request(u, { cache: "reload" }))))); });
self.addEventListener("activate", e => e.waitUntil((async () => { for(const n of await caches.keys()) if(n.startsWith("jeu12-") && n !== NOM) await caches.delete(n); await self.clients.claim(); })()));
/* Internet d'abord pour avoir la dernière version, la copie gardée si rien ne répond en 4 s */
self.addEventListener("fetch", e => { const u = new URL(e.request.url); if(e.request.method !== "GET" || u.origin !== location.origin || !/\/album\/jeu12[\w-]*(\.(html|js|css))?$/.test(u.pathname)) return;
  const page = /\/jeu12(\.html)?$/.test(u.pathname), cle = page ? new URL("jeu12.html", location).href : e.request.url;
  e.respondWith((async () => { const c = await caches.open(NOM), net = fetch(e.request).then(r => { if(r.ok) c.put(cle, r.clone()); return r; }).catch(() => null), r = await Promise.race([net, new Promise(ok => setTimeout(ok, 4000, null))]); return r || await c.match(cle) || await net || Response.error(); })()); });
