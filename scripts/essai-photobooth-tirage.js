#!/usr/bin/env node
/* Essai du tirage demandé au photobooth : sans choix du nombre, confirmation du serveur, miniature (vraie page, fausse caméra, faux serveur ; rien en ligne, rien n'est imprimé).
     node scripts/essai-photobooth-tirage.js <cadre portrait.jpg> <cadre paysage.jpg> [dossier des captures]      (il faut Playwright ; CHROMIUM=<programme> pour un autre Chromium, PAGE=<dossier docs> pour une autre version, CAS=<mot> pour un seul cas) */
const fs = require("fs"), path = require("path"), http = require("http"), vm = require("vm"), crypto = require("crypto"), assert = require("assert"), { chromium } = require("playwright");
const [, , PO, PA, SORTIE = "/tmp"] = process.argv, R = process.env.PAGE || path.join(__dirname, "../docs"), ALB = "1AbCdEfGhIjKlMnOpQrStUvWxYz012345", err = [], co = { "access-control-allow-origin": "*" };
const E = { portrait: [402, 874], paysage: [874, 402], ipad: [1080, 810] };
/* règles de Code.gs pour la miniature : seulement si le script est à jour (sinon passé, et dit) */
function script(){
  const src = fs.readFileSync(path.join(__dirname, "../apps-script/best-of/Code.gs"), "utf8"); if(!/req\.pb === 1/.test(src)) return console.log("– script sans la correction : règles de la miniature non essayées");
  const P = { ADMIN_PW: "essai", gst_ALB: "cle" }; let u = 0, nom = "Photobooth - Léa - photobooth-1.jpg", pb = true;
  const cx = { console, PropertiesService: { getScriptProperties: () => ({ getProperty: k => k in P ? P[k] : null, setProperty: (k, v) => { P[k] = String(v); }, deleteProperty: k => delete P[k] }) },
    CacheService: { getScriptCache: () => ({ get: () => null, put(){}, remove(){}, getAll: () => ({}) }) }, LockService: { getScriptLock: () => ({ waitLock(){}, releaseLock(){} }) },
    Utilities: { DigestAlgorithm: { SHA_256: "sha256" }, computeDigest: (a, t) => [...crypto.createHash(a).update(t).digest()].map(b => b > 127 ? b - 256 : b), getUuid: () => String(1e9 + u++).padEnd(36, "0"), formatDate: () => "2026-12-31 21:00", sleep(){} }, DriveApp: { getFolderById: () => ({ getName: () => "Essai" }) } };
  vm.createContext(cx); vm.runInContext(src, cx); cx.inAlbum_ = () => ({ getName: () => nom, getMimeType: () => "image/jpeg" }); cx.pbOn_ = () => pb; cx.evtGet_ = () => null;
  const d = (o = {}) => { cx.impQSave_([]); return cx.impDemG_("ALB", Object.assign({ id: "PHOTO_ESSAI_1", n: 1, k: "cle", pb: 1, name: "Léa", ip: { s: "telephone-essai-1" } }, o)); };
  cx.impSet_("ALB", { mode: "demande", libre: true, max: 5, galerie: false });
  assert(d().ok, "miniature du photobooth"); assert.equal(d({ pb: 0 }).error, "impression fermée", "galerie coupée"); assert.equal(d({ k: "faux" }).error, "impression fermée"); assert.equal(d({ k: "" }).error, "impression fermée"); assert(d({ pw: "essai", pb: 0 }).ok, "Alexis toujours");
  nom = "Léa - vacances.jpg"; assert.equal(d().error, "impression fermée", "seulement les montages"); cx.impSet_("ALB", { galerie: true }); assert(d({ pb: 0, k: "" }).ok, "galerie ouverte : comme avant"); cx.impSet_("ALB", { galerie: false }); nom = "Photobooth - x.jpg";
  pb = false; assert.equal(d().error, "impression fermée"); pb = true; cx.impSet_("ALB", { mode: "off" }); assert.equal(d().error, "impression fermée"); cx.impSet_("ALB", { mode: "demande", lim: 1, raz: true }); assert(d().ok); assert.equal(d().error, "limite", "la limite par personne compte");
  cx.impSet_("ALB", { lim: 0 }); d(); assert.equal(cx.impDemG_("ALB", { id: "PHOTO_ESSAI_1", k: "cle", pb: 1 }).error, "déjà en cours", "jamais de double"); console.log("✓ script : miniature du photobooth, galerie coupée, limite, pas de double");
}
(async () => {
  script();
  const srv = http.createServer((q, r) => { const f = path.join(R, path.normalize(decodeURIComponent(q.url.split("?")[0]))); if(/\.js$/.test(f)) r.setHeader("content-type", "text/javascript"); if(/\.html$/.test(f)) r.setHeader("content-type", "text/html; charset=utf-8");
    fs.existsSync(f) && fs.statSync(f).isFile() ? r.end(fs.readFileSync(f)) : (r.statusCode = 404, r.end()); }); await new Promise(ok => srv.listen(0, "127.0.0.1", ok));
  const nav = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined, args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] }), base = `http://localhost:${srv.address().port}`;
  /* mode du faux serveur : ok | perdu (photo enregistrée, pas le tirage) | saute (réponse perdue puis renvoi) */
  const booth = async (taille, serv, { android = false, imp = {}, dem = { ok: true, n: 1, rest: null } } = {}) => { const [width, height] = E[taille], pa = width > height, req = [], cx = await nav.newContext({ userAgent: android ? "Mozilla/5.0 (Linux; Android 16; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36" : undefined, viewport: { width, height }, isMobile: true, hasTouch: true, permissions: ["camera"] }), p = await cx.newPage(); p.on("pageerror", x => err.push(serv + " : " + x.message));
    const I = Object.assign({ mode: "demande", nb: 1, libre: true, max: 5, lim: 0, rest: null, app: "" }, imp);
    await cx.route(u => !/^http:\/\/localhost/.test(u.href), rt => { const q = rt.request(), u = new URL(q.url()); if(/\/d\/[\w-]+=/.test(u.pathname)) return rt.fulfill({ status: 200, contentType: "image/jpeg", headers: co, body: fs.readFileSync(pa ? PA : PO) }).catch(() => {});
      if(q.method() !== "POST" || !q.postData()) return rt.abort(); const b = JSON.parse(q.postData()); req.push(b); let j = { ok: false, error: "x" };
      if(b.action === "guestcheck") j = { ok: true, roles: [], defis: [], imp: I, tpl: [{ id: "CADRE_ESSAI", slots: [[.05, .05, .9, .75]], w: 900, h: 600 }] };
      if(b.action === "guestput") j = Object.assign({ ok: true, id: "ENVOI_0000001", name: b.name }, b.pb && b.imp && serv === "ok" ? { tirage: { n: b.imp, rest: null } } : {}, serv === "saute" ? { skipped: true } : {});
      if(b.action === "impdemg") j = dem; rt.fulfill({ status: 200, contentType: "application/json", headers: co, body: JSON.stringify(j) }).catch(() => {}); });
    await p.goto(`${base}/album/envoi.html?g=${ALB}&k=abcdef&pb=1&delai=20`); await p.click("#pbGo:not([disabled])", { timeout: 25000 }); await p.waitForSelector("#pbIm", { timeout: 30000 });
    const avis = async rx => { await p.waitForSelector("#pbAv", { timeout: 20000 }); assert.match(await p.locator("#pbAv").innerText(), rx); const r = await p.locator("#pbAv").boundingBox(); assert(r.x >= 0 && r.x + r.width <= width && r.y >= 0 && r.y + r.height <= height, "avis hors de l'écran"); };
    return { p, req, avis, cap: x => p.screenshot({ path: path.join(SORTIE, "tirage-" + x + ".png") }), put: () => req.find(b => b.action === "guestput" && b.pb), dem: () => req.filter(b => b.action === "impdemg"), fin: () => cx.close() }; };
  const nb = (x, n) => x.p.locator("#pbm .bar .b", { hasText: new RegExp("^🖨 " + n + "$") }).click();
  try{
    const cas = Object.keys(E).map(t => async () => { const x = await booth(t, "ok"), t0 = Date.now(); await x.p.click("#pbIm"); assert.match(await x.p.locator("#pbM").innerText(), /Sans choix : 1 dans \d s/); await x.cap("choix-" + t);
      const d = await x.p.evaluate(() => [...document.querySelectorAll("#pbm .bar .b")].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.left < 0 || r.right > innerWidth + .5 || r.top < 0 || r.bottom > innerHeight + .5); }).map(e => e.textContent)); assert.deepEqual(d, [], t + " : hors de l'écran");
      await x.avis(/✅ Tirage enregistré/); assert(Date.now() - t0 > 7500); assert.equal(x.put().imp, 1, "sans choix : 1 tirage"); assert.equal(x.dem().length, 0); await x.cap("confirme-" + t); await x.fin(); console.log("✓ " + t + " : sans choix, 1 tirage, confirmé"); });
    cas.push(async () => { const x = await booth("portrait", "ok"); await x.p.click("#pbIm"); await nb(x, 3); await x.avis(/3 tirages enregistrés/); await x.p.waitForTimeout(9000); assert.equal(x.req.filter(b => b.action === "guestput" && b.pb).length, 1); assert.equal(x.put().imp, 3); await x.fin(); console.log("✓ nombre choisi : 3, une seule fois"); });
    cas.push(async () => { const x = await booth("portrait", "ok"); await x.p.click("#pbIm"); await x.p.click("#pbNon"); await x.p.waitForSelector("#pbGo"); await x.p.waitForTimeout(9000); assert.equal(x.put().imp, 0); assert.equal(await x.p.locator("#pbAv").count(), 0); await x.fin(); console.log("✓ « Sans tirage » : aucun tirage"); });
    cas.push(async () => { const x = await booth("portrait", "perdu"); await x.p.click("#pbIm"); await nb(x, 2); await x.avis(/✅/); assert.equal(x.dem().length, 1); assert.equal(x.dem()[0].n, 2); assert.equal(x.dem()[0].pb, 1); await x.fin(); console.log("✓ tirage perdu par le serveur : redemandé une fois"); });
    cas.push(async () => { const x = await booth("paysage", "perdu", { dem: { ok: false, error: "impression fermée" } }); await x.p.click("#pbIm"); await nb(x, 1); await x.avis(/⚠️ Tirage non enregistré/); await x.cap("perdu"); assert.equal(x.dem().length, 1); await x.fin(); console.log("✓ refusé : dit clairement"); });
    cas.push(async () => { const x = await booth("portrait", "saute"); await x.p.click("#pbIm"); await nb(x, 1); await x.avis(/Photo envoyée/); assert.equal(x.dem().length, 0, "dans le doute, pas de double"); await x.fin(); console.log("✓ réponse perdue : pas de double"); });
    cas.push(async () => { const x = await booth("portrait", "ok", { imp: { libre: false } }); await x.p.click("#pbIm"); await x.avis(/✅ Tirage enregistré/); assert.equal(x.put().imp, 1);
    await x.p.click("#pbLa"); await x.p.click("#pbHi"); await x.p.waitForSelector(".hm"); await x.p.waitForTimeout(500); assert.equal(x.dem()[0].pb, 1); assert.match(await x.p.locator(".hm").innerText(), /C'est parti/); await x.fin(); console.log("✓ nombre fixe : un seul appui ; miniature : demande marquée photobooth"); });
    /* 🤖 le téléphone d'un invité : 🖨, puis 1, puis l'écran se met en veille ou change d'appli */
    cas.push(async () => { const x = await booth("portrait", "ok", { android: true }); await x.p.tap("#pbIm"); await x.p.locator("#pbm .bar .b", { hasText: /^🖨 1$/ }).tap(); await x.p.evaluate(() => { Object.defineProperty(document, "hidden", { value: true, configurable: true }); document.dispatchEvent(new Event("visibilitychange")); }); for(let i = 0; i < 100 && !x.put(); i++) await x.p.waitForTimeout(200); assert.equal(x.put().imp, 1); assert(x.put().ip.s.length >= 12); await x.fin(); console.log("✓ Android : 🖨 puis 1, demande bien envoyée"); });
    const suite = cas.filter(c => !process.env.CAS || String(c).includes(process.env.CAS)); await Promise.all([0, 1, 2, 3].map(async () => { for(let c; (c = suite.shift());) await c(); }));
    assert.deepEqual(err, []);
  } finally { await nav.close(); srv.close(); }
})().catch(e => { console.error(e); process.exit(1); });
