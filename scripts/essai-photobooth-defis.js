#!/usr/bin/env node
/* Essai des défis du photobooth (vraie page envoi.html, vrai détecteur de visages, fausse caméra, faux serveur ; rien n'est touché en ligne).
     node scripts/essai-photobooth-defis.js <cadre.jpg> <dossier onnxruntime-web/dist> <caméras : n=fichier.y4m,…> [dossier des captures] [dossier des modèles <id>.jpg]      (il faut Playwright)
   PARTIE=1…4 : une partie seulement, à lancer en parallèle (1 comptages, 2 téléphone, 3 paysage et 3 poses, 4 secours) */
const fs = require("fs"), path = require("path"), http = require("http"), assert = require("assert"), { chromium, devices } = require("playwright");
const [, , CADRE, ORT, CAMS, SORTIE = "/tmp", MODELES = ""] = process.argv, cadre = fs.readFileSync(CADRE), R = path.join(__dirname, "../docs"), ALB = "ALBUM_ESSAI_01", err = [], fait = n => !process.env.PARTIE || +process.env.PARTIE === n;
const cams = CAMS.split(",").map(x => x.split("=")).map(([n, f]) => ({ n: +n, f }));
const src = fs.readFileSync(path.join(R, "album/defis-nb.js"), "utf8"), DEFIS = [...src.matchAll(/"([\w-]{20,})": \[(\d+), (\d+), (\w+|"")\],?\s*\/\/ \d+ ([^(\n]+)/g)].map(m => ({ id: m[1], t: m[5].trim(), min: +m[2], max: +m[3], non: m[4] !== '""' }));
const SLOTS = { 1: [[.05, .05, .9, .75]], 3: [0, 1, 2].map(i => [.05, .03 + i * .31, .9, .29]) }, net = ({ defaultBrowserType, ...d }) => d;
const TEL = devices["iPhone 13"], PAYS = devices["iPhone 13 landscape"], IPAD = devices["iPad (gen 7) landscape"];
(async () => {
  assert.equal(DEFIS.length, 28);
  const srv = http.createServer((q, r) => { const f = path.join(R, path.normalize(decodeURIComponent(q.url.split("?")[0]))); if(/\.js$/.test(f)) r.setHeader("content-type", "text/javascript"); if(/\.html$/.test(f)) r.setHeader("content-type", "text/html; charset=utf-8");
    fs.existsSync(f) && fs.statSync(f).isFile() ? r.end(fs.readFileSync(f)) : (r.statusCode = 404, r.end()); }); await new Promise(ok => srv.listen(0, ok));
  let nav;
  const ouvre = async (cam, n, app, o = {}) => { if(nav) await nav.close(); nav = await chromium.launch({ args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", "--use-file-for-fake-video-capture=" + cam] });
    const envois = [], cx = await nav.newContext({ ...net(app), permissions: ["camera"] }), p = await cx.newPage(); p.on("pageerror", e => err.push(e.message)); await p.addInitScript(() => { Element.prototype.requestFullscreen = Element.prototype.webkitRequestFullscreen = undefined; });
    await cx.route(u => !/^http:\/\/localhost/.test(u.href), async rt => { const q = rt.request(), u = q.url(), co = { "access-control-allow-origin": "*" };
      if(/onnxruntime-web/.test(u)){ if(o.sansIA) return rt.abort(); const f = path.join(ORT, path.basename(new URL(u).pathname)); return rt.fulfill({ status: 200, contentType: /\.wasm$/.test(f) ? "application/wasm" : "text/javascript", headers: co, body: fs.readFileSync(f) }); }
      const im = u.match(/\/d\/([\w-]+)=/); if(im){ const f = path.join(MODELES, im[1] + ".jpg"); return rt.fulfill({ status: 200, contentType: "image/jpeg", headers: co, body: MODELES && fs.existsSync(f) ? fs.readFileSync(f) : cadre }); }
      if(q.method() !== "POST" || !q.postData()) return rt.abort(); const b = JSON.parse(q.postData()); let j = { ok: false, error: "x" };
      if(b.action === "guestcheck") j = { ok: true, roles: [], defis: o.defis || DEFIS.map(({ id, t }) => ({ id, t })), ...(o.pb ? { defisPb: DEFIS.map(({ id, t }) => ({ id, t })) } : {}), tpl: [{ id: "CADRE_ESSAI_1", slots: SLOTS[n], w: 900, h: 600 }] }; else if(b.action === "tplget") j = { ok: true, mime: "image/jpeg", data: cadre.toString("base64") }; else if(b.action === "guestput"){ envois.push(b); j = { ok: true, id: "E" + envois.length, name: b.name }; }
      rt.fulfill({ status: 200, contentType: "application/json", headers: co, body: JSON.stringify(j) }).catch(() => {}); });
    await p.goto(`http://localhost:${srv.address().port}/album/envoi.html?g=${ALB}&k=abcdef&pb=1&delai=2${o.plus || ""}`); await p.waitForSelector("#pbGo:not([disabled])"); if(!o.vite) await p.waitForTimeout(4000);
    return { p, envois, cap: x => p.screenshot({ path: path.join(SORTIE, x + ".png") }), defi: async () => { await p.click("#pbDf"); await p.waitForSelector("#dfP [data-a=go]:visible", { timeout: 12000 }); return +(await p.textContent("#dfN")); },
      titre: async () => (await p.textContent("#dfT")).replace("🎯 ", "") }; };
  const D = t => DEFIS.find(d => d.t === t);
  try{
    let x;
    if(fait(1)) for(const c of cams){ const x = await ouvre(c.f, 1, IPAD), t = Date.now(), n = await x.defi(); console.log("comptage", path.basename(c.f), "attendu", c.n, "compté", n, Date.now() - t + " ms"); assert.equal(n, c.n); await x.p.waitForTimeout(300); await x.cap("defi-ipad-" + n);
      const vus = new Set(); for(let i = 0; i < 25; i++){ const d = D(await x.titre()); assert(d && !d.non, "défi infaisable proposé"); if(DEFIS.some(q => !q.non && n >= q.min && n <= q.max)) assert(n >= d.min && n <= d.max, d.t); vus.add(d.t); await x.p.click("#dfP [data-a=autre]"); } console.log("  tirés à " + n + " :", [...vus].join(" · ")); }

    if(fait(2)){ x = await ouvre(cams[0].f, 1, TEL); await x.cap("defi-tel-direct"); await x.defi(); await x.p.waitForTimeout(300); await x.cap("defi-tel-propose"); const t1 = await x.titre(); await x.p.click("#dfP [data-a=go]"); await x.p.waitForTimeout(500); assert(+(await x.p.textContent("#pbD")) >= 9, "10 s pour se placer"); await x.cap("defi-tel-decompte");
    await x.p.waitForSelector("#pbRe", { timeout: 15000 }); await x.p.waitForSelector("#pbGo:not([disabled])"); await x.p.waitForTimeout(2500);
    assert.deepEqual(x.envois.map(e => [!!e.pb, e.defiT || ""]), [[true, ""], [false, t1]]); assert.equal(await x.p.locator(".dfm,.dfs").count(), 0, "défi terminé"); console.log("✓ défi relevé : montage envoyé, pose rangée dans les défis relevés, défi effacé pour les suivants");

    await x.p.click("#pbGo"); await x.p.waitForTimeout(300); assert.equal(await x.p.textContent("#pbD"), "3"); await x.p.waitForSelector(".dfs", { timeout: 12000 }); await x.p.waitForTimeout(300); await x.cap("defi-tel-suggestion"); const nom = (await x.p.textContent(".dfs b")).replace("🎯 ", ""); await x.p.click(".dfs"); assert.equal(await x.titre(), nom); assert.equal(+(await x.p.textContent("#dfN")), cams[0].n); await x.p.click("#dfP [data-a=non]"); assert.equal(await x.p.locator("#dfP").count(), 0); assert(await x.p.isEnabled("#pbGo"));
    await x.p.waitForTimeout(1500); assert.equal(x.envois.length, 4); assert(/^booth-/.test(x.envois[3].name)); console.log("✓ photo normale : 3 s, puis défi suggéré au bon nombre ; refus sans conséquence"); }

    if(fait(3)){ x = await ouvre(cams[0].f, 3, PAYS); for(const [w, h] of [[844, 390], [844, 272], [667, 331]]){ await x.p.setViewportSize({ width: w, height: h }); await x.p.waitForTimeout(200); await x.cap("defi-paysage-" + h);
      const m = await x.p.evaluate(() => { const b = document.querySelector("#pbLa"); b.hidden = false; const cv = document.querySelector("#pbC").getBoundingClientRect(), L = [...document.querySelectorAll("#pbm .bar > *")].filter(x => x.getClientRects().length).map(x => ({ n: x.id || x.textContent, r: x.getBoundingClientRect() }));
        return L.filter(({ r }) => r.top < 0 || r.bottom > innerHeight || r.right > innerWidth || (r.left < cv.right && r.right > cv.left) || L.some(o => o.r !== r && o.r.left < r.right - 1 && o.r.right > r.left + 1 && o.r.top < r.bottom - 1 && o.r.bottom > r.top + 1)).map(x => x.n); }); assert.deepEqual(m, [], w + "×" + h);
      await x.defi(); await x.p.waitForTimeout(200); await x.cap("defi-paysage-propose-" + h); const hors = await x.p.evaluate(() => [...document.querySelectorAll("#dfP button,#dfP h2,#dfP p")].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.top < 0 || r.bottom > innerHeight || r.right > innerWidth); }).map(e => e.textContent)); assert.deepEqual(hors, [], "fenêtre du défi " + w + "×" + h); if(h !== 331) await x.p.click("#dfP [data-a=non]"); }
    await x.p.click("#dfP [data-a=go]"); await x.p.waitForSelector("#pbVu", { timeout: 15000 }); assert.equal(await x.p.locator(".dfm").count(), 0); await x.p.click("#pbVr"); await x.p.waitForTimeout(400); assert.equal(await x.p.locator(".dfm").count(), 1, "refaire garde le défi"); assert(+(await x.p.textContent("#pbD")) >= 9);
    await x.p.waitForSelector("#pbRe", { timeout: 60000 }); await x.p.waitForSelector("#pbGo"); await x.p.waitForTimeout(3000); assert.deepEqual(x.envois.map(e => e.pb ? "montage" : e.defi ? "defi" : "original"), ["montage", "defi", "original", "original"]); console.log("✓ 3 poses : défi sur la première, refaire le garde, colonne et fenêtre entières même à 272 px de haut"); }

    if(fait(4)){ x = await ouvre(cams[0].f, 1, IPAD, { sansIA: true, vite: true, plus: "&verrou=1" }); const t0 = Date.now(); assert.equal(await x.defi(), 2); assert(Date.now() - t0 < 8000); assert(/indiquez/.test(await x.p.textContent("#dfI"))); for(let i = 0; i < 2; i++) await x.p.click("#dfP [data-a=plus]"); const d4 = D(await x.titre()); assert(d4.min <= 4 && d4.max >= 4); await x.p.click("#dfP [data-a=moins]"); await x.p.click("#dfP [data-a=moins]"); await x.p.click("#dfP [data-a=moins]"); assert(/encore 1 complice/.test(await x.p.textContent("#dfI"))); assert.equal(D(await x.titre()).min, 2); await x.cap("defi-seul"); console.log("✓ détecteur injoignable : l'invité indique le nombre ; seul : on lui demande un complice");
    x = await ouvre(cams[0].f, 1, TEL, { defis: [], vite: true }); assert.equal(await x.p.locator("#pbDf").count(), 0); console.log("✓ ni défis ni photobooth autorisé à en proposer : aucun bouton");
    x = await ouvre(cams[0].f, 1, TEL, { defis: [], pb: 1, vite: true }); await x.p.locator("#pbDf").waitFor(); assert.equal(await x.p.locator(".dfg").count(), 0); console.log("✓ « Non » des clients : rien sur la page invités, défis gardés au photobooth"); }
    assert.deepEqual(err, []);
  } finally { if(nav) await nav.close(); srv.close(); }
})().catch(e => { console.error(e); process.exit(1); });
