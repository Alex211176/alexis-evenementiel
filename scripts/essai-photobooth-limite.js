#!/usr/bin/env node
/* Essai de la limite de tirages par personne et des appareils d'Alexis (vraies pages, fausse caméra, faux serveur ; rien n'est touché en ligne).
     node scripts/essai-photobooth-limite.js <cadre portrait.jpg> <cadre paysage.jpg> [dossier des captures]      (il faut Playwright ; PARTIE=2 : sans les six formats d'écran) */
const fs = require("fs"), path = require("path"), http = require("http"), vm = require("vm"), crypto = require("crypto"), assert = require("assert"), { chromium } = require("playwright");
const [, , PO, PA, SORTIE = "/tmp"] = process.argv, R = path.join(__dirname, "../docs"), ALB = "1AbCdEfGhIjKlMnOpQrStUvWxYz012345", err = [], co = { "access-control-allow-origin": "*" };
const E = { "iphone17-portrait": [402, 874, 3], "iphone17-safari-portrait": [402, 690, 3], "iphone17-paysage": [874, 402, 3], "iphone17-safari-onglets": [750, 272, 3], "ipad-paysage": [1080, 810, 2], "ipad-portrait": [810, 1080, 2] };
const IOS = "Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 Version/19.0 Mobile/15E148 Safari/604.1";
/* la logique de Code.gs, avec de faux services Google */
function serveur(){
  const P = {}, K = {}; let u = 0; const nul = () => ({ waitLock(){}, releaseLock(){} });
  const cx = { console, PropertiesService: { getScriptProperties: () => ({ getProperty: k => k in P ? P[k] : null, setProperty: (k, v) => { assert(String(v).length < 9000, "propriété trop longue"); P[k] = String(v); }, deleteProperty: k => delete P[k] }) },
    CacheService: { getScriptCache: () => ({ get: k => K[k] || null, put: (k, v) => { K[k] = v; }, remove: k => delete K[k], getAll: () => ({}) }) }, LockService: { getScriptLock: nul },
    Utilities: { DigestAlgorithm: { SHA_256: "sha256" }, computeDigest: (a, t) => [...crypto.createHash(a).update(t).digest()].map(b => b > 127 ? b - 256 : b), getUuid: () => String(1e9 + u++).padEnd(36, "0"), formatDate: () => "2026-12-31 21:00", sleep(){} },
    DriveApp: { getFolderById: () => ({ getName: () => "Essai" }) } };
  vm.createContext(cx); vm.runInContext(fs.readFileSync(path.join(__dirname, "../apps-script/best-of/Code.gs"), "utf8"), cx); return { cx, P };
}
function logique(){
  const { cx, P } = serveur(), A = "ALBUM_ESSAI_1", s = i => "telephone-essai-" + i, tire = (i, n, ip) => { const r = cx.impAdd_(A, "PHOTO", n, "Léa", cx.impPers_(A, Object.assign({ s: s(i) }, ip))); const q = cx.impQ_(); return Object.assign({ x: q[q.length - 1] }, r); };
  P.BOOTH_C = "cle-secrete"; cx.impSet_(A, { mode: "demande" });
  let r = tire(1, 2); assert(r.ok && r.n === 2 && r.rest === null); assert.equal(cx.impPub_(A, { s: s(1) }).rest, null);
  cx.impSet_(A, { lim: 3 }); assert.equal(cx.impPub_(A, { s: s(1) }).rest, 1); r = tire(1, 2); assert(r.ok && r.n === 1 && r.rest === 0, "ramené à ce qui reste");
  r = tire(1, 1); assert(!r.ok && r.error === "limite"); r = tire(2, 1); assert(r.ok && r.rest === 2, "chacun son compte");
  cx.impFait_({ j: cx.impQ_()[1].j, ok: false }); assert.equal(cx.impPub_(A, { s: s(1) }).rest, 1, "tirage raté rendu"); cx.impFait_({ j: cx.impQ_()[0].j, ok: true }); assert.equal(cx.impPub_(A, { s: s(1) }).rest, 1, "tirage réussi gardé");
  assert(!cx.impPers_(A, undefined)); assert(cx.impAdd_(A, "P", 3, "Alexis").ok, "Alexis et anciennes pages : jamais bloqués");
  const ap = cx.impAp_(); assert(ap.length === 20 && !ap.includes("cle")); assert.equal(cx.impPers_(A, { s: s(3), a: "faux", t: "iPhone" }).app, "", "fausse clé : simple invité");
  for(let i = 0; i < 8; i++){ r = tire(9, 1, { a: ap, t: "iPhone" }); assert(r.ok && r.rest === null); } assert.equal(r.x.who, "Léa · Mobilebooth");
  assert.equal(tire(10, 1, { a: ap, t: "iPad" }).x.who, "Léa · iPad convives"); const e = cx.impEtat_(A), mb = e.apps.find(a => a.nom === "Mobilebooth"); assert.equal(mb.n, 8); assert.deepEqual([e.pers.tel, e.pers.n], [2, 3]);
  cx.impAppSet_(A, { id: mb.id, q: 9, nom: "Mon iPhone" }); assert.equal(tire(9, 5).n, 1, "reconnu ensuite sans la clé, quota de la soirée"); assert.equal(tire(9, 1).error, "limite"); assert.equal(cx.impPers_("AUTRE", { s: s(9) }).lim, 0, "quota propre à l'événement");
  cx.impSet_(A, { raz: true }); assert.equal(cx.impPub_(A, { s: s(1) }).rest, 3); cx.impAppSet_(A, { id: mb.id, oubli: 1 }); assert.equal(cx.impPub_(A, { s: s(9) }).rest, 3);
  cx.impSet_(A, { lim: 2 }); for(let i = 100; i < 600; i++){ cx.impQSave_([]); assert(tire(i, 1).ok); } assert(P["impl_" + A].length < 9000, "500 téléphones tiennent"); console.log("✓ script : limite, partage des comptes, tirages rendus, Mobilebooth, quota, 500 téléphones");
}
(async () => {
  logique();
  const srv = http.createServer((q, r) => { const f = path.join(R, path.normalize(decodeURIComponent(q.url.split("?")[0]))); if(/\.js$/.test(f)) r.setHeader("content-type", "text/javascript"); if(/\.html$/.test(f)) r.setHeader("content-type", "text/html; charset=utf-8");
    fs.existsSync(f) && fs.statSync(f).isFile() ? r.end(fs.readFileSync(f)) : (r.statusCode = 404, r.end()); }); await new Promise(ok => srv.listen(0, ok));
  const nav = await chromium.launch({ args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] }), base = `http://localhost:${srv.address().port}`;
  const dedans = async (p, s, nom) => assert.deepEqual(await p.evaluate(s => [...document.querySelectorAll(s)].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.left < 0 || r.top < 0 || r.bottom > innerHeight + .5 || r.right > innerWidth + .5); }).map(e => e.textContent), s), [], nom + " : hors de l'écran");
  const booth = async (nom, imp, { adr = "", delai = 5 } = {}) => { const [width, height, deviceScaleFactor] = E[nom], pa = width > height, req = [], cx = await nav.newContext({ viewport: { width, height }, deviceScaleFactor, isMobile: true, hasTouch: true, permissions: ["camera"], userAgent: IOS }), p = await cx.newPage(); p.on("pageerror", x => err.push(nom + " : " + x.message));
    await cx.route(u => !/^http:\/\/localhost/.test(u.href), rt => { const q = rt.request(), u = new URL(q.url()); if(/\/d\/[\w-]+=/.test(u.pathname)) return rt.fulfill({ status: 200, contentType: "image/jpeg", headers: co, body: fs.readFileSync(pa ? PA : PO) }).catch(() => {});
      if(q.method() !== "POST" || !q.postData()) return rt.abort(); const b = JSON.parse(q.postData()); req.push(b); let j = { ok: false, error: "x" };
      if(b.action === "guestcheck") j = { ok: true, roles: [], defis: [], imp, tpl: [{ id: "CADRE_ESSAI", slots: [[.05, .05, .9, .75]], w: 900, h: 600 }] };
      if(b.action === "guestput"){ j = { ok: true, id: "ENVOI_0000001", name: b.name }; if(b.pb && b.imp && imp.rest != null){ const n = Math.min(b.imp, imp.rest); imp.rest -= n; j.tirage = { n, rest: imp.rest }; } }
      rt.fulfill({ status: 200, contentType: "application/json", headers: co, body: JSON.stringify(j) }).catch(() => {}); });
    await p.goto(`${base}/album/envoi.html?g=${ALB}&k=abcdef&pb=1&delai=${delai}${adr}`); const photo = async () => { await p.click("#pbGo:not([disabled])", { timeout: 25000 }); await p.waitForSelector("#pbRe", { timeout: 30000 }); }; await photo();
    return { p, cx, req, photo, cap: x => p.screenshot({ path: path.join(SORTIE, x + ".png") }), t: s => p.locator(s).innerText() }; };
  try{
    const un = async nom => { const imp = { mode: "demande", nb: 1, libre: true, max: 3, lim: 3, rest: 2, app: "" }, x = await booth(nom, imp); assert.match(await x.t("#pbIm"), /Imprimer\s+reste 2/); await dedans(x.p, "#pbm .bar > *", nom); await x.cap("limite-reste-" + nom);
      await x.p.click("#pbIm"); assert.equal(await x.p.locator("#pbm .bar .b:visible", { hasText: /^🖨 \d$/ }).count(), 2, "pas plus que ce qui reste"); await x.p.locator("#pbm .bar .b", { hasText: "🖨 2" }).click();
      await x.photo(); assert.equal(await x.p.locator("#pbIm").count(), 0); assert.match(await x.t("#pbFi"), /Vos 3 tirages sont faits/); await dedans(x.p, "#pbFi", nom); await x.cap("limite-atteinte-" + nom);
      const M = x.req.filter(b => b.action === "guestput" && b.pb); assert.equal(M[0].imp, 2); assert(M[0].ip.s.length >= 12); await x.cx.close(); console.log("✓ " + nom); };
    const L = process.env.PARTIE === "2" ? [] : Object.keys(E); for(let i = 0; i < L.length; i += 3) await Promise.all(L.slice(i, i + 3).map(un));
    await Promise.all([
      (async () => { const x = await booth("iphone17-paysage", { mode: "demande", nb: 1, libre: false, max: 2, lim: 0, rest: null, app: "Mobilebooth" }, { adr: "&verrou=1&ap=CLEAP" }); assert.equal((await x.t("#pbIm")).trim(), "🖨 Imprimer", "illimité : rien de plus à l'écran"); const g = x.req.find(b => b.action === "guestcheck"); assert.equal(g.ip.a, "CLEAP"); assert.equal(g.ip.t, "iPhone"); await x.cx.close(); console.log("✓ Mobilebooth illimité : écran inchangé"); })(),
      (async () => { const x = await booth("iphone17-portrait", { mode: "demande", nb: 1, libre: false, max: 2 }); assert.equal((await x.t("#pbIm")).trim(), "🖨 Imprimer"); await x.cx.close(); console.log("✓ script pas encore à jour : comme avant"); })(),
      (async () => { const x = await booth("iphone17-portrait", { mode: "auto", nb: 1, libre: false, max: 2, lim: 2, rest: 1, app: "" }); assert.match(await x.t("#pbAu"), /Impression dans \d s · encore 1 tirage/); await dedans(x.p, "#pbAu", "auto"); await x.cx.close(); const y = await booth("iphone17-portrait", { mode: "auto", nb: 1, libre: false, max: 2, lim: 2, rest: 0, app: "" }); assert.equal(await y.p.locator("#pbAu").count(), 0); assert.match(await y.t("#pbFi"), /gardée dans l'album/); await y.cx.close(); console.log("✓ impression automatique"); })(),
      (async () => { const cx = await nav.newContext({ viewport: { width: 402, height: 874 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }), p = await cx.newPage(), env = []; p.on("pageerror", x => err.push("télécommande : " + x.message)); await p.addInitScript(() => localStorage.setItem("bo_admin", "essai"));
        const S = { ok: true, conf: { mode: "demande", nb: 1, libre: true, max: 2, galerie: false, lim: 0 }, q: [], hist: [], mac: null, dnp: null, pers: { tel: 0, n: 0, max: 0 }, apps: [{ id: "aa", nom: "Mobilebooth", t: "iPhone", q: 0, n: 42 }, { id: "bb", nom: "iPad convives", t: "iPad", q: 50, n: 8 }] };
        await cx.route(u => !/^http:\/\/localhost/.test(u.href), rt => { const q = rt.request(); if(q.method() !== "POST") return rt.abort(); const b = JSON.parse(q.postData()); let j = { ok: false, error: "x" }; if(/^imp/.test(b.action)){ if(b.action !== "impget") env.push(b); if(b.set && "lim" in b.set){ S.conf.lim = b.set.lim; S.pers = { tel: 14, n: 23, max: 3 }; } if(b.action === "impapp" && "q" in b) S.apps[0].q = b.q; j = S; } if(b.action === "guestlink") j = { ok: true, k: "abcdef" }; if(b.action === "ecrget") j = { ok: true, ecr: {}, nv: [] }; rt.fulfill({ status: 200, contentType: "application/json", headers: co, body: JSON.stringify(j) }).catch(() => {}); });
        await p.goto(`${base}/album/telecommande.html?g=${ALB}&k=abcdef`); await p.waitForSelector("[data-lim]", { state: "attached", timeout: 20000 }).catch(() => {}); if(!await p.locator("[data-lim]").count()) throw new Error("carte impression absente : " + (await p.locator("body").innerText()).slice(0, 300));
        await p.click('[data-lim="2"]'); await p.waitForSelector('[data-lim="2"].on'); await p.click('[data-aq="aa|100"]'); await p.waitForSelector('[data-aq="aa|100"].on'); assert.deepEqual(env.map(b => b.set || [b.id, b.q]), [{ lim: 2 }, ["aa", 100]]);
        assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); for(const h of await p.locator("[data-lim],[data-aq],[data-anom]").evaluateAll(B => B.map(b => b.getBoundingClientRect().height))) assert(h >= 42); await p.waitForTimeout(2500); await p.locator("#imcard").screenshot({ path: path.join(SORTIE, "limite-telecommande.png") }); await cx.close(); console.log("✓ télécommande : limite et mes appareils"); })()]);
    assert.deepEqual(err, []);
  } finally { await nav.close(); srv.close(); }
})().catch(e => { console.error(e); process.exit(1); });
