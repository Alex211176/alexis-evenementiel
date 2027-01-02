#!/usr/bin/env node
/* Essai : les montages de cubes (orig « cm-… ») sont dans « Cubes photos » et plus dans « Photobooth », pour tout le monde ; les fichiers ne bougent pas (vraie page, faux Drive).
     node scripts/essai-cube-montages.js <photo.jpg> [dossier des captures]      (il faut Playwright) */
const fs = require("fs"), path = require("path"), http = require("http"), assert = require("assert/strict"), { chromium } = require("playwright");
const R = path.join(__dirname, "../docs"), JPG = fs.readFileSync(process.argv[2]), OUT = process.argv[3] || "/tmp", ALB = "1AbCdEfGhIjKlMnOpQrStUvWxYz012345", co = { "access-control-allow-origin": "*" }, T = 1798674307542;
const dos = (id, name) => ({ id, name, mimeType: "application/vnd.google-apps.folder" }), ph = (id, name, d) => ({ id, name, mimeType: "image/jpeg", createdTime: "2026-12-31T00:00:00Z", description: JSON.stringify(d), imageMediaMetadata: { width: 1200, height: 1800 } });
const CADRE = ph("CADRE_0000000", `Photobooth - Paul - photobooth-${T}.jpg`, { pb: 1, orig: "1iLkJG2vF26XIzDo" }), M = [1, 2].map(i => ph("MONTAGE_00000" + i, `Photobooth - Paul - photobooth-${T + i * 1e5}.jpg`, { pb: 1, orig: "cm-mydhjg4t-" + i })), MUR = ph("MUR_0000000000", "Repas - cubes 2027-01-01 23h45m09.jpg", {});
(async () => {
  const srv = http.createServer((q, r) => { let f = path.join(R, path.normalize(decodeURIComponent(q.url.split("?")[0])).replace(/\/$/, "/index.html")); if(!fs.existsSync(f)){ r.statusCode = 404; return r.end(); } r.setHeader("content-type", /\.js$/.test(f) ? "text/javascript" : /\.html$/.test(f) ? "text/html; charset=utf-8" : "application/octet-stream"); r.end(fs.readFileSync(f)); });
  await new Promise(ok => srv.listen(0, ok)); const nav = await chromium.launch();
  const CAS = { melange: [[CADRE, ...M], [MUR], ["Cubes photos (3)", "Photobooth (1)"]], "sans dossier": [[CADRE, ...M], null, ["Cubes photos (2)", "Photobooth (1)"]], "que des montages": [M, [MUR], ["Cubes photos (3)"]], "rien que ça": [M, null, ["Cubes photos (2)"]] };
  try{ await Promise.all(Object.entries(CAS).flatMap(([cas, [PB, CP, voulu]]) => ["admin", "couple", "invite"].map(async role => {
    const cx = await nav.newContext({ viewport: { width: 402, height: 740 }, isMobile: true, hasTouch: true }), err = []; cx.setDefaultTimeout(20000);
    await cx.route(u => !/^(http:\/\/localhost|blob:|data:)/.test(u.href), rt => { const q = rt.request(), u = new URL(q.url()), js = j => rt.fulfill({ status: 200, contentType: "application/json", headers: co, body: JSON.stringify(j) }).catch(() => {});
      if(/googleapis\.com\/drive/.test(u.href)){ const s = u.searchParams.get("q") || ""; if(!s) return js({ id: ALB, name: new Date(Date.now() + 864e5).toISOString().slice(0, 10) + " Repas" }); return js({ files: /DOSSIER_PB/.test(s) ? PB : /DOSSIER_CP/.test(s) ? CP : s.includes(ALB) ? [...(CP ? [dos("DOSSIER_CP_0001", "Cubes photos")] : []), dos("DOSSIER_PB_0001", "Photobooth")] : [] }); }
      if(/googleusercontent|drive\.google\.com\/thumb/.test(u.href)) return rt.fulfill({ status: 200, contentType: "image/jpeg", headers: co, body: JPG }); if(q.method() !== "POST" || !q.postData()) return rt.abort(); let b = {}; try{ b = JSON.parse(q.postData()); }catch(e){}
      if(b.action === "login") return js({ ok: true, role: role === "invite" ? "" : role, favs: [], bw: [] }); if(b.action === "ecrset") return js({ ok: true, ecr: { ko: ["MONTAGE_000001"] } }); js({ ok: false, error: "x" }); });
    if(role !== "invite") await cx.addInitScript(([r, a]) => localStorage.setItem(r === "admin" ? "bo_admin" : "bo_" + a, "motdepasse"), [role, ALB]);
    const p = await cx.newPage(); p.on("pageerror", e => err.push(e.message)); await p.goto(`http://localhost:${srv.address().port}/album/?g=${ALB}`); await p.waitForSelector("#grid img[data-pid]"); if(role !== "invite") await p.waitForFunction(() => window.ALB && ALB.BO.role); await p.waitForTimeout(400);
    const o = await p.evaluate(() => ALB.onglets().filter(x => /cube|photobooth/i.test(x.name)).map(x => `${x.name} (${x.photos.length})`).sort()); assert.deepEqual(o, voulu, cas + " " + role);
    const t = p.locator("#tabs .tab", { hasText: "Cubes photos" }); if(await t.count()) await t.click(); await p.waitForTimeout(300); const v = await p.$$eval("#grid img[data-pid]", L => L.map(i => i.dataset.pid).sort()); assert.deepEqual(v, [...M, ...(CP || [])].map(x => x.id).sort());
    assert.equal(await p.evaluate(() => ALB.dossier("MONTAGE_000001")), "DOSSIER_PB_0001", "panier et retouches : le vrai dossier"); assert.equal(await p.locator("#zip").getAttribute("href"), "#");
    assert.equal(await p.locator("#grid .ecrb").count(), role === "admin" ? 2 : 0, "masquer de l'écran : les montages seulement"); if(role === "admin"){ await p.waitForFunction(() => [...document.querySelectorAll(".ecrb")].filter(b => /Masquée/.test(b.textContent)).length === 1); if(cas === "melange") await p.screenshot({ path: path.join(OUT, "montages.png") }); }
    assert.deepEqual(err, []); console.log("✓", cas, role); await cx.close(); }))); }
  finally{ await nav.close(); srv.close(); }
})().catch(e => { console.error("✗", e); process.exit(1); });
