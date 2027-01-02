#!/usr/bin/env node
/* Essai : onglet « Cube originaux » de la galerie, vu par Alexis seul (vraie page, faux Drive ; rien n'est touché en ligne).
     node scripts/essai-cube-originaux.js <photo.jpg> [dossier des captures]      (il faut Playwright) */
const fs = require("fs"), path = require("path"), http = require("http"), assert = require("assert/strict"), { chromium } = require("playwright");
const R = path.join(__dirname, "../docs"), JPG = fs.readFileSync(process.argv[2]), OUT = process.argv[3] || "/tmp", ALB = "1AbCdEfGhIjKlMnOpQrStUvWxYz012345", co = { "access-control-allow-origin": "*" };
const dos = (id, name) => ({ id, name, mimeType: "application/vnd.google-apps.folder" }), T = 1798674307542;
const ph = (id, name, w, h, d) => ({ id, name, mimeType: "image/jpeg", createdTime: "2026-12-31T00:00:00Z", description: JSON.stringify({ invite: "Photobooth", ...d }), imageMediaMetadata: { width: w, height: h } });
const PB = [ph("MONTAGE_000000", `Photobooth - Photobooth - photobooth-${T}.jpg`, 1800, 1200, { pb: 1, orig: "x" }), ph("COPIE_ANCIENNE", `Photobooth - Photobooth - photobooth-${T + 1e5}.jpg`, 1918, 1078, { pb: 1, orig: "x" }),
  ph("COPIE_MARQUEE_", `Photobooth - Photobooth - photobooth-${T + 2e5}.jpg`, 1918, 1078, { pb: 1, orig: "cube" }), ph("COPIE_SEULE_00", `Photobooth - Photobooth - photobooth-${T + 3e5}.jpg`, 0, 0, { pb: 1, orig: "cube" })];
PB.push(ph("COPIE_ORPHELINE", `Photobooth - Photobooth - photobooth-${T + 4e5}.jpg`, 1438, 1078, { pb: 1, orig: "x" }));   // prise d'origine supprimée
const PO = [0, 1e5, 2e5].map((d, i) => ph("BRUTE_0000000" + i, `Photobooth - booth-${T + d - 1}.jpg`, 1920, 1080, { pbsrc: 1 }));
PO.push(ph("BRUTE_ANCIENNE", `Photobooth - booth-${T - 5e5}.jpg`, 1920, 1080, { pbsrc: 1 }), ph("BRUTE_NOMMEE_0", `Photobooth - cube-booth-${T - 6e5}.jpg`, 1920, 1080, { pbsrc: 1 }));   // notée dans « _cubes » ; marquée par son nom
const NOTES = [ph("NOTE_000000001", `cube-o-${T}-BRUTE_ANCIENNE.jpg`, 60, 60, {}), ph("NOTE_000000002", `cube-m-${T}-MODELE_SUPPRIME-1000_1000_9000_1000_9000_9000_1000_9000.jpg`, 60, 60, {})];   // photo modèle supprimée depuis : le repérage marche sans elle
PB.push(ph("CADRE_SANS_CUBE", `Photobooth - Photobooth - photobooth-${T + 5e5}.jpg`, 1800, 1200, { pb: 1, orig: "cube" })); PO.push(ph("BRUTE_PAS_CUBE", `Photobooth - cube-booth-${T + 5e5 - 1}.jpg`, 1920, 1080, { pbsrc: 1 })); NOTES.push(ph("NOTE_000000003", `cube-n-${T}-BRUTE_PAS_CUBE.jpg`, 60, 60, {}));   // selfie pris en mode cube : photo habituelle
(async () => {
  const srv = http.createServer((q, r) => { let f = path.join(R, path.normalize(decodeURIComponent(q.url.split("?")[0])).replace(/\/$/, "/index.html")); if(!fs.existsSync(f)){ r.statusCode = 404; return r.end(); } r.setHeader("content-type", /\.js$/.test(f) ? "text/javascript" : /\.html$/.test(f) ? "text/html; charset=utf-8" : "application/octet-stream"); r.end(fs.readFileSync(f)); });
  await new Promise(ok => srv.listen(0, ok)); const nav = await chromium.launch(), base = `http://localhost:${srv.address().port}`;
  try{ for(const role of ["invite", "couple", "admin"]) for(const [vw, vh] of role === "admin" ? [[402, 740], [874, 402]] : [[402, 740]]){
    const cx = await nav.newContext({ viewport: { width: vw, height: vh }, isMobile: true, hasTouch: true }), err = [], env = []; cx.setDefaultTimeout(8000);
    await cx.route(u => !/^(http:\/\/localhost|blob:|data:)/.test(u.href), rt => { const q = rt.request(), u = new URL(q.url()), js = j => rt.fulfill({ status: 200, contentType: "application/json", headers: co, body: JSON.stringify(j) }).catch(() => {});
      if(/googleapis\.com\/drive/.test(u.href)){ const s = u.searchParams.get("q") || ""; if(u.searchParams.get("alt") === "media") return rt.fulfill({ status: 200, contentType: "image/jpeg", headers: co, body: JPG }); if(!s) return js({ id: ALB, name: new Date(Date.now() + 864e5).toISOString().slice(0, 10) + " Réveillon" });
        return js({ files: /DOSSIER_PB/.test(s) ? PB : /DOSSIER_PO/.test(s) ? PO : /DOSSIER_CU/.test(s) ? NOTES : s.includes(ALB) ? [dos("DOSSIER_PB_0001", "Photobooth"), dos("DOSSIER_PO_0001", "Photobooth (originaux)"), dos("DOSSIER_CU_0001", "_cubes")] : [] }); }
      if(/MODELE_SUPPRIME/.test(u.href)) return rt.abort(); if(/googleusercontent|drive\.google\.com\/thumb/.test(u.href)) return rt.fulfill({ status: 200, contentType: "image/jpeg", headers: co, body: JPG });
      if(q.method() !== "POST" || !q.postData()) return rt.abort(); let b = {}; try{ b = JSON.parse(q.postData()); }catch(e){} env.push(b);
      if(b.action === "login") return js({ ok: true, role: role === "invite" ? "" : role, favs: [], bw: [] }); if(b.action === "ecrset") return js({ ok: true, ecr: { ko: ["COPIE_MARQUEE_"] } });
      if(b.action === "putfiles") return js({ ok: true, items: [] }); if(b.action === "delete") return js({ ok: true, favs: [], bw: [] }); if(b.action === "activite") return js({ ok: true, l: [] }); js({ ok: false, error: "x" }); });
    const p = await cx.newPage(); p.on("pageerror", e => err.push(e.message)); p.on("dialog", d => d.dismiss());
    await p.goto(`${base}/album/?g=${ALB}`); await p.waitForSelector("#tabs .tab"); const onglets = () => p.$$eval("#tabs .tab", L => L.map(x => x.textContent).filter(t => /cube|photobooth/i.test(t)));
    assert.deepEqual(await onglets(), ["Photobooth (2)", "Photobooth (originaux) (2)"], "avant connexion");
    const vu = () => p.evaluate(() => ALB.PH.size && [...document.querySelectorAll("#grid img[data-pid]")].map(i => i.dataset.pid));
    if(role !== "invite"){ await p.evaluate(([r, a]) => localStorage.setItem(r === "admin" ? "bo_admin" : "bo_" + a, "motdepasse"), [role, ALB]); await p.reload(); await p.waitForFunction(() => window.ALB && ALB.BO.role); await p.waitForTimeout(300); }
    if(role === "admin"){
      assert.deepEqual(await onglets(), ["Photobooth (2)", "Photobooth (originaux) (2)", "Cube originaux (6)"]); await p.locator("#tabs .tab", { hasText: "Cube originaux" }).click();
      assert.deepEqual((await vu()).sort(), ["BRUTE_00000001", "BRUTE_00000002", "BRUTE_ANCIENNE", "BRUTE_NOMMEE_0", "COPIE_ORPHELINE", "COPIE_SEULE_00"]); await p.waitForFunction(() => [...document.querySelectorAll(".ecrb")].filter(b => /Masquée/.test(b.textContent)).length === 1); assert.equal(await p.locator(".ecrb").count(), 6);
      assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), "rien ne dépasse"); await p.locator("#tabs").scrollIntoViewIfNeeded(); await p.waitForTimeout(500); await p.screenshot({ path: path.join(OUT, `cube-originaux-${vw}.png`) });
      assert(await p.evaluate(() => ALB.styleSets().some(x => x.photos.some(q => q.id === "BRUTE_00000001"))), "montage : la prise d'origine reste trouvée"); assert(await p.evaluate(() => !ALB.onglets().some(x => x.cube)), "courrier aux clients");
      for(const v of ["", "couple"]){ await p.locator(`#vue [data-vue="${v}"]`).click(); assert.deepEqual(await onglets(), ["Photobooth (2)", "Photobooth (originaux) (2)"], "vue " + v); } await p.locator('#vue [data-vue="admin"]').click(); assert.equal((await onglets()).length, 3);
      await p.evaluate(() => ALB.askDelete("BRUTE_00000001")); await p.locator("#delGo").click(); await p.waitForTimeout(200); const d = env.find(e => e.action === "delete"); assert.deepEqual([d.fileId, d.twinId], ["BRUTE_00000001", "COPIE_ANCIENNE"]); assert.equal((await onglets())[2], "Cube originaux (5)");
      /* une prise du cube gardée avec le cadre : reconnue par l'écran « Cubes photos », elle change d'onglet ; son montage reste dans « Photobooth » */
      await p.evaluate(() => document.querySelector("#boCub").firstChild.click()); await p.waitForFunction(() => [...document.querySelectorAll("#tabs .tab")].some(x => x.textContent === "Cube originaux (6)"), null, { timeout: 30000 }); assert.deepEqual(await onglets(), ["Photobooth (2)", "Photobooth (originaux) (1)", "Cube originaux (6)"]);
      { const l = env.filter(e => e.action === "putfiles").flatMap(e => e.items.map(x => x.name)); assert.equal(l.length, 1); assert.match(l[0], /^cube-o-\d+-BRUTE_00000000\.jpg$/); }
    } else { assert.deepEqual(await onglets(), ["Photobooth (2)", "Photobooth (originaux) (2)"]); for(const t of await p.locator("#tabs .tab").all()){ await t.click(); await p.waitForTimeout(150); const h = await p.content(); assert(!/BRUTE_0000000[12]|BRUTE_[AN]|COPIE_/.test(h), "aucune photo du cube : " + await t.textContent()); }
      await p.locator("#tabs .tab", { hasText: /^Photobooth \(2/ }).click(); assert.equal(await p.locator("#zip").getAttribute("href"), "#"); }
    assert.deepEqual(err, []); console.log("✓ " + role + " " + vw + " × " + vh); await cx.close(); } }
  finally{ await nav.close(); srv.close(); }
})().catch(e => { console.error("✗", e); process.exit(1); });
