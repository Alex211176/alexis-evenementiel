#!/usr/bin/env node
/* Essai des cubes photos : vraie page de la galerie, vrai moteur, faux service (rien n'est touché en ligne).
     node scripts/essai-cubes.js <dossier de photos prises dans le cube> <dossier de photos sans cube> [dossier des captures] */
const fs = require("fs"), path = require("path"), http = require("http"), assert = require("assert"), { chromium } = require("playwright");
const [, , AVEC, SANS, SORTIE = "/tmp"] = process.argv, R = path.join(__dirname, "../docs"), lire = d => fs.readdirSync(d).filter(x => /\.jpe?g$/i.test(x)).sort().map(x => path.join(d, x));
(async () => {
  const avec = lire(AVEC), sans = lire(SANS), srv = http.createServer((q, r) => { const f = path.join(R, path.normalize(decodeURIComponent(q.url.split("?")[0]))); if(/\.js$/.test(f)) r.setHeader("content-type", "text/javascript"); if(/\.html$/.test(f)) r.setHeader("content-type", "text/html"); fs.readFile(f, (e, d) => { if(e){ r.statusCode = 404; r.end(); } else r.end(d); }); });
  await new Promise(r => srv.listen(0, r)); const nav = await chromium.launch(), err = [];
  const ouvre = async (w, h, liste) => { const cx = await nav.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: w < 1000, hasTouch: true, acceptDownloads: true }), p = await cx.newPage(), envois = []; p.on("pageerror", e => err.push(e.message)); if(process.env.BAVARD) p.on("console", c => console.log("·", c.text().slice(0, 200))); p.on("dialog", d => d.accept());
    await cx.route(u => !/^(http:\/\/localhost|blob:|data:)/.test(u.href), rt => { const x = rt.request().url().match(/PHOTO_ESSAI_(\d+)/); return x ? rt.fulfill({ status: 200, contentType: "image/jpeg", headers: { "access-control-allow-origin": "*" }, body: fs.readFileSync(liste[+x[1]]) }) : rt.abort(); });
    await p.exposeFunction("envoi", b => { envois.push(b); }); await p.goto(`http://localhost:${srv.address().port}/album/index.html`); await p.waitForFunction(() => window.ALB && document.getElementById("boCub"));
    await p.evaluate(n => { const A = window.ALB; A.BO.role = "admin"; document.getElementById("title").textContent = "18 ans de Léonie"; A.styleSets = () => [{ name: "Couleur", photos: Array.from({ length: n }, (_, i) => ({ id: "PHOTO_ESSAI_" + i, name: `IMG_${String(i).padStart(3, "0")}.jpg`, mimeType: "image/jpeg" })) }]; A.gedInfo = () => ({}); A.boCall = async b => { await window.envoi(b); return { ok: true }; }; }, liste.length);
    await p.evaluate(() => { import("/album/cubes.js").then(m => m.ouvrir()); }); await p.waitForSelector("#cbP .v canvas", { timeout: 60000 }).catch(async e => { console.log("BLOQUÉ :", await p.evaluate(() => (document.querySelector("#cbP") || document.body).innerText.slice(0, 300)), err); throw e; }); return { p, envois, cx }; };
  const coches = p => p.locator("#cbP .c[aria-pressed=true]").count();
  const fait = x => !process.env.PARTIE || process.env.PARTIE === x;   // PARTIE = iphone, murs ou paysage : à lancer en parallèle
  try{
    if(fait("iphone")){ const { p, envois, cx } = await ouvre(402, 874, [...sans, ...avec]); assert.equal(await coches(p), avec.length, "tous les cubes trouvés et cochés, aucun autre"); console.log("trouvées", avec.length, "sur", avec.length, "· sans cube", sans.length, "· à confirmer", await p.locator("#cbP .c[aria-pressed=false]").count());
      assert.ok(await p.evaluate(() => document.querySelector("#cbP").scrollWidth <= innerWidth), "déborde"); await p.screenshot({ path: path.join(SORTIE, "cubes-iphone-1.png") });
      await p.locator("#cbP .v").scrollIntoViewIfNeeded(); await p.evaluate(() => { document.querySelector("#cbP").scrollTop = 1e6; }); await p.screenshot({ path: path.join(SORTIE, "cubes-iphone-2.png") });
      const petit = await p.evaluate(() => [...document.querySelectorAll("#cbP .btn,#cbP input,#cbP select,#cbP .c")].filter(x => x.getClientRects().length && x.getBoundingClientRect().height < 44).length); assert.equal(petit, 0, "bouton trop petit");
      await p.locator("#cbP .c[aria-pressed=true]").first().click(); assert.equal(await coches(p), avec.length - 1); await p.locator("#cbP .c").first().click(); assert.equal(await coches(p), avec.length);
      await p.click("#cbP [data-a]"); await p.waitForFunction(() => /✓ Ajouté/.test(document.querySelector("#cbP [data-f]").textContent), null, { timeout: 180000 }); assert.equal(envois.length, 1); assert.equal(envois[0].action, "putfiles"); assert.equal(envois[0].folderName, "Cubes photos");
      const b = Buffer.from(envois[0].items[0].data, "base64"); fs.writeFileSync(path.join(SORTIE, "mur.jpg"), b); console.log("mur en grand", Math.round(b.length / 1024) + " Ko"); await cx.close(); }
    if(fait("murs")) await Promise.all([[1, {}], [5, {}], [avec.length - 1, { libres: "mot", mots: "Merci" }], [23, { sous: "6 décembre 2025" }], [40, { format: "p32", libres: "mot", mots: "Léonie, 18 ans" }], [7, { format: "ecran", titre: "" }]].map(async ([n, o]) => { const L = Array.from({ length: n }, (_, i) => avec[i % avec.length]), { p, cx } = await ouvre(1200, 850, L);
      for(const [k, v] of Object.entries(o)) await p.evaluate(([k, v]) => { const x = document.querySelector(`#cbP [data-o=${k}]`); x.value = v; x.dispatchEvent(new Event("input")); }, [k, v]); await p.waitForTimeout(900);
      fs.writeFileSync(path.join(SORTIE, `mur-${n}.jpg`), Buffer.from((await p.evaluate(() => document.querySelector("#cbP .v canvas").toDataURL("image/jpeg", .9))).split(",")[1], "base64")); console.log(n, await p.textContent("#cbP [data-i]")); await cx.close(); }));
    if(fait("paysage")){ const { p, cx } = await ouvre(874, 402, avec); assert.ok(await p.evaluate(() => document.querySelector("#cbP").scrollWidth <= innerWidth)); await p.screenshot({ path: path.join(SORTIE, "cubes-paysage.png") }); await cx.close(); }
    assert.deepEqual(err, []); console.log("tout est réussi");
  } finally { await nav.close(); srv.close(); }
})().catch(e => { console.error(e); process.exit(1); });
