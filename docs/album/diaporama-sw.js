/* 📺 Écran en direct hors ligne : garde sur l'ordinateur la page, ses scripts et chaque photo déjà affichée.
   Si Internet coupe, le diaporama continue avec ces copies (et même après un rechargement de la page) ;
   les nouvelles photos reviennent toutes seules au retour du réseau.
   Ne s'applique qu'à diaporama.html (portée limitée à la page). */
const QR = "https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.min.js";
const PAGE = "diapo-page-v2", IMG = "diapo-img-v1", MAX_IMG = 2000;   // ~2000 photos gardées, les plus anciennes sont oubliées

self.addEventListener("install", e => { self.skipWaiting();
  e.waitUntil(caches.open(PAGE).then(c => Promise.all(["./diaporama.html", "/court.js?v=1", "/album/carte-qr.js?v=2", "/album/cubes-ecran.js?v=38", "/album/cubes-devant.js?v=2", "/album/cubes-moteur.js?v=18", "/album/cubes-equerres.js?v=6", "/album/cubes-reglage.js?v=10", "/album/mes-fonds.js?v=1", "/album/cube-menu.js?v=19", "/album/cube-virtuel.js?v=9", "/espace/generer.js?v=8", "/album/nuit-noel.js?v=2", "/album/fond.js?v=7", "/espace/cube-motifs.js?v=3", "/espace/cube.js?v=14", "/album/polices/carte-titre.woff2", "/album/polices/carte-texte.woff2", QR].map(u => c.add(u).catch(() => {}))))); });
self.addEventListener("activate", e => e.waitUntil((async () => {
  const garder = [PAGE, IMG]; for(const n of await caches.keys()) if(n.startsWith("diapo-") && !garder.includes(n)) await caches.delete(n);
  await self.clients.claim(); })()));

const estPhoto = u => u.hostname === "lh3.googleusercontent.com" && u.pathname.startsWith("/d/");
const estAnnexe = p => p === "/court.js" || p === "/album/carte-qr.js" || p === "/album/mes-fonds.js" || /^\/album\/cube(s-(ecran|moteur|equerres|reglage)|-menu|-virtuel)\.js$|^\/espace\/(generer|cube|cube-motifs)\.js$/.test(p) || p.startsWith("/album/polices/");   // ce que la page charge à côté
const estPage = u => u.origin === location.origin && (/\/album\/diaporama(\.html)?$/.test(u.pathname) || estAnnexe(u.pathname));
const estLib = u => u.hostname === "cdn.jsdelivr.net";

let nAjouts = 0;
async function rogner(){ const c = await caches.open(IMG), k = await c.keys(); for(let j = 0; j < k.length - MAX_IMG; j++) await c.delete(k[j]); }

/* photo : la copie gardée d'abord (aucune donnée 4G dépensée quand elle repasse), sinon Internet puis on la garde */
async function photo(req){
  const c = await caches.open(IMG), url = req.url, deja = await c.match(url); if(deja) return deja;
  let r; try{ r = await fetch(url, { mode: "cors", credentials: "omit" }); }catch(e){ r = null; }
  if(r && r.ok){ c.put(url, r.clone()).then(() => { if(++nAjouts % 50 === 0) rogner(); }).catch(() => {}); return r; }
  /* refusée sans compte Google (photo non publique) ou réponse illisible : la demande d'origine, telle quelle (avec la session Google du navigateur) */
  try{ return await fetch(req); }catch(e){ return Response.error(); } }

/* page et scripts : Internet d'abord (toujours la dernière version), la copie gardée si le réseau ne répond pas */
async function page(req){
  const c = await caches.open(PAGE), cle = req.url.split("?")[0].replace(/\/diaporama$/, "/diaporama.html");
  const minuteur = new Promise(ok => setTimeout(ok, 6000, null));
  const net = fetch(req).then(r => { if(r.ok) c.put(estAnnexe(new URL(req.url).pathname) ? req.url : cle, r.clone()).catch(() => {}); return r; }).catch(() => null);
  const r = await Promise.race([net, minuteur]);
  if(r) return r;
  return (await c.match(req.url)) || (await c.match(cle)) || (await net) || Response.error(); }

async function lib(req){ const c = await caches.open(PAGE), deja = await c.match(req.url); if(deja) return deja;
  const r = await fetch(req); if(r.ok || r.type === "opaque") c.put(req.url, r.clone()).catch(() => {}); return r; }

self.addEventListener("fetch", e => { const req = e.request; if(req.method !== "GET") return;
  let u; try{ u = new URL(req.url); }catch(err){ return; }
  if(estPhoto(u)) e.respondWith(photo(req));
  else if(estPage(u)) e.respondWith(page(req));
  else if(estLib(u)) e.respondWith(lib(req)); });

/* la page signale les photos qu'elle a chargées avant que ce gardien soit actif : on les garde aussi */
self.addEventListener("message", e => { const d = e.data || {}; if(d.garde && Array.isArray(d.urls)) e.waitUntil((async () => {
  const c = await caches.open(IMG);
  for(const url of d.urls.slice(0, 200)){ try{ if(await c.match(url)) continue; const r = await fetch(url, { mode: "cors", credentials: "omit" }); if(r.ok) await c.put(url, r); }catch(err){} } })()); });
