#!/usr/bin/env node
/* Essai de l'enchaînement des poses du photobooth (vraie page envoi.html, fausse caméra, faux serveur ; rien n'est touché en ligne).
     node scripts/essai-photobooth-poses.js <cadre.jpg> [dossier des captures]      (il faut Playwright) */
const fs = require("fs"), path = require("path"), http = require("http"), assert = require("assert"), { chromium, devices } = require("playwright");
const [, , CADRE, SORTIE = "/tmp"] = process.argv, cadre = fs.readFileSync(CADRE).toString("base64"), R = path.join(__dirname, "../docs"), ALB = "ALBUM_ESSAI_01", err = [];
const SLOTS = { 1: [[.05, .05, .9, .75]], 2: [[.05, .03, .9, .4], [.05, .46, .9, .4]], 3: [0, 1, 2].map(i => [.05, .03 + i * .31, .9, .29]) };
const TEL = devices["iPhone 13"], PAYS = devices["iPhone 13 landscape"], IPAD = devices["iPad (gen 7) landscape"], net = ({ defaultBrowserType, ...d }) => d;
(async () => {
  const srv = http.createServer((q, r) => { const f = path.join(R, path.normalize(decodeURIComponent(q.url.split("?")[0]))); if(/\.js$/.test(f)) r.setHeader("content-type", "text/javascript"); if(/\.html$/.test(f)) r.setHeader("content-type", "text/html; charset=utf-8");
    fs.existsSync(f) && fs.statSync(f).isFile() ? r.end(fs.readFileSync(f)) : (r.statusCode = 404, r.end()); }); await new Promise(ok => srv.listen(0, ok));
  const nav = await chromium.launch({ args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] });
  const ouvre = async (n, app, plus = "") => { const envois = [], cx = await nav.newContext({ ...net(app), permissions: ["camera"] }), p = await cx.newPage(); p.on("pageerror", e => err.push(e.message));
    await cx.route(u => !/^http:\/\/localhost/.test(u.href), async rt => { const q = rt.request(); if(q.method() !== "POST" || !q.postData()) return rt.abort(); const b = JSON.parse(q.postData()); let j = { ok: false, error: "x" };
      if(b.action === "guestcheck") j = { ok: true, roles: [], defis: [], tpl: [{ id: "CADRE_ESSAI_1", slots: SLOTS[n], w: 600, h: 900 }] }; else if(b.action === "tplget") j = { ok: true, mime: "image/jpeg", data: cadre }; else if(b.action === "guestput"){ envois.push(b); j = { ok: true, id: "E" + envois.length, name: b.name }; }
      rt.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(j) }).catch(() => {}); });
    await p.goto(`http://localhost:${srv.address().port}/album/envoi.html?g=${ALB}&k=abcdef&pb=1&delai=2${plus}`); await p.waitForSelector("#pbGo:not([disabled])");
    return { p, envois, cx, go: () => p.click("#pbGo:not([disabled])"), cap: x => p.screenshot({ path: path.join(SORTIE, x + ".png") }), compte: async (m, o) => { await p.waitForTimeout(1500); assert.deepEqual([envois.filter(e => e.pb).length, envois.filter(e => !e.pb).length], [m, o]); } }; };
  const VU = "#pbVu", RES = "#pbRe";
  /* paysage : aucun bouton sur le cadre, aucun coupé, même dans Safari avec les onglets (272 px de haut) */
  const colonne = async (p, nom) => { await p.evaluate(() => { const b = document.querySelector("#pbLa"); b.hidden = false; if(!b.firstChild){ const c = document.createElement("canvas"); c.width = 90; c.height = 60; b.innerHTML = `<img src="${c.toDataURL()}">`; } }); await p.waitForTimeout(150);
    const m = await p.evaluate(() => { const cv = document.querySelector("#pbC").getBoundingClientRect(), L = [...document.querySelectorAll("#pbm .bar > *")].filter(x => x.getClientRects().length).map(x => ({ n: x.id || x.textContent, r: x.getBoundingClientRect() }));
      return L.filter(({ r }) => r.top < 0 || r.bottom > innerHeight || r.right > innerWidth || (r.left < cv.right && r.right > cv.left && r.top < cv.bottom && r.bottom > cv.top) || L.some(o => o.r !== r && o.r.left < r.right - 1 && o.r.right > r.left + 1 && o.r.top < r.bottom - 1 && o.r.bottom > r.top + 1)).map(x => x.n); });
    assert.deepEqual(m, [], nom + " : boutons coupés ou superposés"); assert.equal(await p.locator(".bar #pbEn").count(), 1); };
  try{
    let x = await ouvre(1, TEL); assert(await x.p.isHidden("#pbEn")); await x.go(); await x.p.waitForSelector(RES, { timeout: 5000 }); await x.p.waitForSelector("#pbGo"); await x.compte(1, 1); await x.cx.close(); console.log("✓ 1 pose : comme avant, sans case ni aperçu");

    x = await ouvre(2, TEL); assert(await x.p.isChecked("#pbEnC")); await x.cap("poses-1-case"); await x.go(); await x.p.waitForSelector(VU); assert(await x.p.isHidden("#pbEn")); await x.p.waitForTimeout(500); await x.cap("poses-2-apercu"); assert(/Photo 2 sur 2 dans/.test(await x.p.textContent(VU)));
    await x.p.click("#pbVr"); assert.equal(await x.p.locator(VU).count(), 0); await x.p.waitForFunction(() => /1 sur 2/.test(document.querySelector("#pbM").textContent)); await x.p.waitForSelector(VU); assert(/Photo 2 sur 2 dans/.test(await x.p.textContent(VU)), "refaire garde le numéro");
    const t = Date.now(); await x.p.waitForSelector(VU, { state: "detached" }); assert(Date.now() - t > 4000, "5 s pour refaire"); await x.p.waitForTimeout(500); await x.cap("poses-3-decompte"); await x.p.waitForSelector(VU); assert(/montage/.test(await x.p.textContent(VU))); await x.p.click("#pbVs"); await x.p.waitForSelector(RES); await x.p.waitForSelector("#pbGo"); await x.compte(1, 2); await x.cx.close(); console.log("✓ 2 poses : enchaînées, refaire, continuer, un seul montage");

    x = await ouvre(3, TEL); assert.equal(await x.p.locator("#pbS #pbEn").count(), 1); for(const [w, h] of [[844, 390], [844, 272], [667, 331]]){ await x.p.setViewportSize({ width: w, height: h }); await colonne(x.p, w + "×" + h); await x.cap("poses-paysage-" + h); }
    await x.p.setViewportSize({ width: 390, height: 664 }); await x.p.waitForTimeout(200); assert.equal(await x.p.locator("#pbS #pbEn").count(), 1); assert(await x.p.isVisible("#pbEn .lg")); await x.cx.close(); console.log("✓ paysage : case dans la colonne, tout visible même dans Safari ; portrait inchangé");

    x = await ouvre(3, PAYS); await x.cap("poses-4-paysage"); await x.go(); await x.p.waitForSelector(VU); await x.p.waitForTimeout(500); await x.cap("poses-5-paysage-apercu"); await x.p.waitForSelector(RES, { timeout: 40000 }); await x.p.waitForSelector("#pbGo"); await x.compte(1, 3);
    await x.go(); await x.p.waitForSelector(VU); await x.p.click("#pbSw", { force: true }).catch(() => {}); await x.p.waitForTimeout(9000); assert.equal(await x.p.locator(RES + "," + VU).count(), 0, "enchaînement arrêté"); assert(await x.p.isEnabled("#pbGo")); await x.compte(1, 3); console.log("✓ 3 poses sans rien toucher ; changer de caméra arrête la série proprement");
    await x.p.uncheck("#pbEnC"); await x.p.reload(); await x.p.waitForSelector("#pbGo:not([disabled])"); assert(!await x.p.isChecked("#pbEnC"), "choix gardé"); for(let i = 0; i < 3; i++){ await x.go(); await x.p.waitForTimeout(3300); assert.equal(await x.p.locator(VU).count(), 0); if(i < 2) assert(await x.p.isEnabled("#pbGo")); } await x.p.waitForSelector(RES); await x.cx.close(); console.log("✓ case décochée : une touche par pose, choix gardé");

    x = await ouvre(2, IPAD, "&verrou=1"); await x.cap("poses-6-ipad"); await x.p.uncheck("#pbEnC"); for(let i = 0; i < 2; i++){ await x.go(); await x.p.waitForTimeout(3300); } await x.p.waitForSelector("#pbGo:not([disabled])"); assert(await x.p.isChecked("#pbEnC"), "recochée pour les suivants"); await x.go(); await x.p.waitForSelector(VU); await x.p.waitForTimeout(500); await x.cap("poses-7-ipad-apercu"); await x.cx.close(); console.log("✓ iPad verrouillé : recochée après chaque montage");
    assert.deepEqual(err, []);
  } finally { await nav.close(); srv.close(); }
})().catch(e => { console.error(e); process.exit(1); });
