#!/usr/bin/env node
/* Essai des planches de cartes QR (vraie galerie, faux Drive et faux serveur : rien n'est touché en ligne, rien n'est imprimé).
     QRGEN=<qrcode-generator/qrcode.js> node scripts/essai-planche-qr.js [dossier des captures]      (il faut Playwright) */
const fs = require("fs"), path = require("path"), http = require("http"), assert = require("assert"), { chromium } = require("playwright"), jsQR = require("../docs/album/jsqr.js");
const R = path.join(__dirname, "../docs"), OUT = process.argv[2] || "/tmp", ALB = "1AbCdEfGhIjKlMnOpQrStUvWxYz012345", QR = "HTTPS://ALEXISEVENEMENTIEL.FR/L/AB12CD", co = { "access-control-allow-origin": "*" };
(async () => {
  const srv = http.createServer((q, r) => { const f = path.join(R, path.normalize(decodeURIComponent(q.url.split("?")[0])).replace(/\/$/, "/index.html")); r.setHeader("content-type", /\.js$/.test(f) ? "text/javascript" : /\.html$/.test(f) ? "text/html; charset=utf-8" : "application/octet-stream"); fs.existsSync(f) && fs.statSync(f).isFile() ? r.end(fs.readFileSync(f)) : (r.statusCode = 404, r.end()); });
  await new Promise(ok => srv.listen(0, ok)); const nav = await chromium.launch({ executablePath: process.env.CHROME || undefined }), base = `http://localhost:${srv.address().port}`;
  const ouvre = async (width, height, ios, echec) => { const req = [], err = [], file = [], etat = { mac: { s: 2, etat: "DNP : 🖨 prête" }, sorti: false }, cx = await nav.newContext({ viewport: { width, height }, deviceScaleFactor: 2, isMobile: ios, hasTouch: ios });
    await cx.addInitScript(() => { try { localStorage.setItem("bo_admin", "x"); } catch(e) {} window.print = () => { window.__imprime = (window.__imprime || 0) + 1; }; });
    await cx.route(u => !/^http:\/\/localhost/.test(u.href), rt => { const q = rt.request(), u = new URL(q.url()), js = j => rt.fulfill({ status: 200, contentType: "application/json", headers: co, body: JSON.stringify(j) }).catch(() => {});
      if(/qrcode-generator/.test(u.href)) return rt.fulfill({ status: 200, contentType: "text/javascript", headers: co, body: fs.readFileSync(process.env.QRGEN) });
      if(/googleapis\.com\/drive/.test(u.href)) return js(u.searchParams.get("q") ? { files: [{ id: "DOSSIER_COULEUR_1", name: "Couleur", mimeType: "application/vnd.google-apps.folder" }] } : { id: ALB, name: "2026-12-31 Réveillon du Nouvel An", files: [] });
      if(q.method() !== "POST" || !q.postData()) return rt.abort(); const b = JSON.parse(q.postData()); req.push(b);
      if(b.action === "login") return js({ ok: true, role: "admin", favs: [], bw: [], settings: {} }); if(b.action === "guestlink") return js({ ok: true, k: "abcdef123456" }); if(b.action === "short") return js({ ok: true, id: "AB12CD" });
      if(b.action === "portmodele") return js({ ok: true, id: "PLANCHE_000" + req.filter(x => x.action === "portmodele").length });
      if(b.action === "impdemg"){ if(echec) return js({ ok: false, error: echec }); file.push(b.id); return js({ ok: true, n: b.n }); }
      if(b.action === "impget") return js({ ok: true, q: etat.sorti ? [] : file.map(id => ({ id })), hist: etat.sorti ? file.map(id => ({ id, ok: true })) : [], mac: etat.mac });
      js({ ok: false, error: "x" }); });
    const p = await cx.newPage(); p.on("pageerror", e => err.push(e.message)); await p.goto(`${base}/album/index.html?g=${ALB}`); await p.waitForSelector("#bo.on", { state: "attached", timeout: 8000 }).catch(async e => { throw new Error("galerie : " + err.join(" | ") + " · " + (await p.locator("body").innerText()).slice(0, 300) + " · " + req.map(b => b.action)); });
    await p.evaluate(() => { document.getElementById("bo").click(); const d = document.getElementById("boGs").closest("details"); d.open = true; }); await p.waitForSelector("#boGsPl [data-go]:not([disabled])", { timeout: 15000 }); await p.waitForTimeout(400);
    return { p, cx, req, err, etat, st: () => p.locator("#boGsPl [data-st]").innerText(), n: () => p.locator("#boGsPl [data-vn]").innerText() }; };
  /* chaque QR de la feuille est relu, case par case, au grain d'impression */
  const relit = async (x, url, n, papier) => { const im = await x.p.evaluate(async ([u, n, papier]) => { const i = new Image(); i.src = u; await i.decode(); const c = document.createElement("canvas"); c.width = i.width; c.height = i.height; const g = c.getContext("2d"); g.drawImage(i, 0, 0);
      const M = PLANCHEQR.mesure({ haut: "Votre soirée\nest cachée ici\u00a0!!!", bas: document.querySelector("#boGsQr cq-bas").textContent }), G = PLANCHEQR.grilles(PLANCHEQR.PAPIERS[papier], M.h / 100).find(q => q.n === n), [co, li] = G.couche ? [G.l, G.c] : [G.c, G.l], L = [];
      for(let k = 0; k < n; k++){ const w = Math.floor(c.width / co), h = Math.floor(c.height / li), d = g.getImageData((k % co) * w, Math.floor(k / co) * h, w, h).data; let s = ""; for(let z = 0; z < d.length; z += 4) s += String.fromCharCode(d[z]); L.push({ w, h, b: btoa(s) }); } return { w: c.width, h: c.height, L }; }, [url, n, papier]); let lus = 0;
    for(const q of im.L){ const g = Buffer.from(q.b, "base64"), px = new Uint8ClampedArray(q.w * q.h * 4).fill(255); g.forEach((v, i) => { px[4 * i] = px[4 * i + 1] = px[4 * i + 2] = v; }); const r = jsQR(px, q.w, q.h); if(r && r.data === QR) lus++; } return { lus, w: im.w, h: im.h }; };
  const tel = async () => {
    const x = await ouvre(402, 874, true), pl = x.p.locator("#boGsPl"); assert.equal(await x.n(), "4");
    const vus = []; while(await pl.locator('[data-n="-1"]').isEnabled()) await pl.locator('[data-n="-1"]').click(); for(;;){ vus.push(await x.n()); if(!await pl.locator('[data-n="1"]').isEnabled()) break; await pl.locator('[data-n="1"]').click(); } console.log("10×15 :", vus.join(" "));
    const larg = await x.p.evaluate(() => [document.documentElement.scrollWidth, innerWidth]); assert(larg[0] <= larg[1], "déborde");
    for(const b of await pl.locator("button").all()){ const r = await b.boundingBox(); assert(r.height >= 44 && r.x >= 0 && r.x + r.width <= 402); }
    for(const n of vus){ while(+await x.n() > +n) await pl.locator('[data-n="-1"]').click(); while(+await x.n() < +n) await pl.locator('[data-n="1"]').click();
      const k = x.req.length; await pl.locator("[data-go]").click(); await x.p.waitForFunction(() => /✓/.test(document.querySelector("#boGsPl [data-st]").textContent)); const e = x.req.slice(k).find(b => b.action === "portmodele"), r = await relit(x, "data:image/jpeg;base64," + e.data, +n, "dnp");
      fs.writeFileSync(path.join(OUT, `planche-dnp-${n}.jpg`), Buffer.from(e.data, "base64")); assert.deepEqual([r.lus, r.w, r.h], [+n, 1200, 1800]); }
    console.log("✓ 10×15 : tous les QR relus sur chaque planche"); while(+await x.n() > 4) await pl.locator('[data-n="-1"]').click();
    let k = x.req.length; await pl.locator('[data-e="1"]').click(); await pl.locator('[data-e="1"]').click(); await pl.locator("[data-go]").click(); await x.p.waitForFunction(() => /3 planches, 12 cartes/.test(document.querySelector("#boGsPl [data-st]").textContent)); const d = x.req.slice(k);
    assert(!d.some(b => b.action === "portmodele"), "même planche : pas renvoyée"); assert.equal(d.find(b => b.action === "impdemg").n, 3);
    x.etat.mac.s = 900; await x.p.waitForFunction(() => /programme d'impression du Mac/.test(document.querySelector("#boGsPl [data-st]").textContent), null, { timeout: 9000 }); x.etat.sorti = true; await x.p.waitForFunction(() => /3 planches transmises/.test(document.querySelector("#boGsPl [data-st]").textContent), null, { timeout: 9000 });
    await pl.scrollIntoViewIfNeeded(); await x.p.screenshot({ path: path.join(OUT, "planche-iphone17.png") }); await pl.screenshot({ path: path.join(OUT, "planche-bloc.png") });
    await pl.locator('[data-p="a4"]').click(); const va = []; while(await pl.locator('[data-n="-1"]').isEnabled()) await pl.locator('[data-n="-1"]').click(); for(;;){ va.push(await x.n()); if(!await pl.locator('[data-n="1"]').isEnabled()) break; await pl.locator('[data-n="1"]').click(); } console.log("A4 :", va.join(" "));
    const [f] = await Promise.all([x.cx.waitForEvent("page"), pl.locator("[data-go]").click()]); await f.waitForFunction(() => window.__imprime || document.images.length === 3); const u = await f.evaluate(() => document.images[0].src), r = await relit(x, u, +va[va.length - 1], "a4"); assert.equal(r.lus, +va[va.length - 1]); assert(r.h > r.w);
    fs.writeFileSync(path.join(OUT, "planche-a4.pdf"), await f.pdf({ preferCSSPageSize: true })); fs.writeFileSync(path.join(OUT, "planche-a4.png"), Buffer.from(u.split(",")[1], "base64")); assert.deepEqual(x.err, []); await x.cx.close(); console.log("✓ A4 : tous les QR relus, 3 pages");
  }, ordi = async () => {
    const y = await ouvre(1280, 800, false, "file pleine"); await y.p.locator("#boGsPl [data-go]").click(); await y.p.waitForFunction(() => /file de l'imprimante est pleine/.test(document.querySelector("#boGsPl [data-st]").textContent)); await y.p.locator("#boGsPl").scrollIntoViewIfNeeded(); await y.p.screenshot({ path: path.join(OUT, "planche-ordinateur.png") }); assert.deepEqual(y.err, []); console.log("✓ ordinateur, file pleine expliquée");
  };
  try { await Promise.all([tel(), ordi()]); } finally { await nav.close(); srv.close(); }
})().catch(e => { console.error("✗", e); process.exit(1); });
