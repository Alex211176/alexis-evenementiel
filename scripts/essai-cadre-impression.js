#!/usr/bin/env node
/* Essai : 🖨 de la galerie, cadre blanc ou noir réservé à Alexis (vraie page, faux Drive et faux service ; rien n'est imprimé).
     node scripts/essai-cadre-impression.js <photo.jpg> [dossier des captures]      (il faut Playwright ; PSWP=dossier du paquet photoswipe si pas d'Internet ; SEUL=nom d'un cas) */
const fs = require("fs"), path = require("path"), http = require("http"), assert = require("assert/strict"), { chromium } = require("playwright");
const R = path.join(__dirname, "../docs"), JPG = fs.readFileSync(process.argv[2]), OUT = process.argv[3] || "/tmp", ALB = "1AbCdEfGhIjKlMnOpQrStUvWxYz012345", co = { "access-control-allow-origin": "*" };
const dos = (id, name) => ({ id, name, mimeType: "application/vnd.google-apps.folder" });
const PH = [["PHOTO_DEBOUT_01", 1200, 1800], ["PHOTO_COUCHEE_1", 1800, 1200], ["PHOTO_BANDE_001", 600, 1800]].map(([id, w, h], i) => ({ id, name: `20h000${i} Alexis.jpg`, mimeType: "image/jpeg", createdTime: `2026-12-31T00:00:0${i}Z`, imageMediaMetadata: { width: w, height: h } }));
(async () => {
  const srv = http.createServer((q, r) => { let f = path.join(R, path.normalize(decodeURIComponent(q.url.split("?")[0])).replace(/\/$/, "/index.html")); if(!fs.existsSync(f)){ r.statusCode = 404; return r.end(); } r.setHeader("content-type", /\.js$/.test(f) ? "text/javascript" : /\.html$/.test(f) ? "text/html; charset=utf-8" : "application/octet-stream"); r.end(fs.readFileSync(f)); });
  await new Promise(ok => srv.listen(0, ok)); const nav = await chromium.launch(), base = `http://localhost:${srv.address().port}`;
  try{ for(const [nom, role, cadres, apres, vw, vh] of [["alexis", "admin", 2, "", 402, 740], ["alexis-couche", "admin", 2, "", 756, 330], ["ancien-service", "admin", 0, "", 402, 740], ["apres", "admin", 2, "&apres=1", 402, 740], ["bord-evenement", "admin", 2, "", 402, 740], ["invite", "", 2, "", 402, 740]].filter(x => !process.env.SEUL || x[0] === process.env.SEUL)){
    const cx = await nav.newContext({ viewport: { width: vw, height: vh }, isMobile: true, hasTouch: true }), err = [], imp = []; cx.setDefaultTimeout(8000);
    await cx.route(u => !/^(http:\/\/localhost|blob:|data:)/.test(u.href), async rt => { const q = rt.request(), u = new URL(q.url()), js = j => rt.fulfill({ status: 200, contentType: "application/json", headers: co, body: JSON.stringify(j) }).catch(() => {});
      const m = u.href.match(/photoswipe[^/]*\/(?:dist\/)?(.+)$/); if(m && process.env.PSWP){ const f = path.join(process.env.PSWP, "dist", m[1]); if(fs.existsSync(f)) return rt.fulfill({ status: 200, contentType: /css$/.test(f) ? "text/css" : "text/javascript", headers: co, body: fs.readFileSync(f) }); }
      if(/googleapis\.com\/drive/.test(u.href)){ const s = u.searchParams.get("q") || ""; if(!s) return js({ id: ALB, name: "2099-12-31 Réveillon" }); return js({ files: /DOSSIER_AL/.test(s) ? PH : s.includes(ALB) ? [dos("DOSSIER_AL_0001", "Alexis")] : [] }); }
      if(/googleusercontent|drive\.google\.com\/thumb/.test(u.href)) return rt.fulfill({ status: 200, contentType: "image/jpeg", headers: co, body: JPG });
      if(q.method() !== "POST" || !q.postData()) return rt.abort(); let b = {}; try{ b = JSON.parse(q.postData()); }catch(e){}
      if(b.action === "login") return js({ ok: true, role, favs: [], bw: [] }); if(b.action === "impgal") return js({ ok: true, on: true, nb: 1, libre: false, max: 2, ...(cadres ? { cadres, bord: nom === "bord-evenement" ? 1 : 0 } : {}) });
      if(b.action === "impdemg"){ imp.push(b); return js({ ok: true, n: b.n, ...(b.cadre === 2 ? { maj: 1 } : {}) }); } js({ ok: false, error: "x" }); });
    const p = await cx.newPage(); p.on("pageerror", e => err.push(e.message)); p.on("dialog", d => d.dismiss());
    await p.addInitScript(r => { if(r) localStorage.setItem("bo_admin", "motdepasse"); localStorage.setItem("invite_nom", "Zoé"); }, role);
    await p.goto(`${base}/album/?g=${ALB}${apres}`); await p.waitForSelector("#grid img[data-pid]"); if(role) await p.waitForFunction(() => window.ALB && ALB.BO.role);
    await p.waitForLoadState("networkidle"); await p.waitForTimeout(400);
    const ouvre = async i => { await p.locator("#grid .ph").nth(i).click(); await p.waitForSelector(".pswp__button--imp"); await p.waitForTimeout(700); await p.evaluate(() => document.querySelector(".pswp__button--imp").click()); await p.waitForTimeout(200); };
    await ouvre(0); const C = p.locator(".pswp [data-c]");
    if(nom === "invite"){ assert.equal(await C.count(), 0); assert(imp.length === 1 && !("cadre" in imp[0])); }
    else if(nom === "ancien-service"){ assert.equal(await C.count(), 0); assert(await p.locator(".pswp [data-n]").count() === 5); }
    else if(nom === "bord-evenement"){ assert.equal(await C.nth(1).getAttribute("aria-pressed"), "true", "bord de l'événement au départ"); await p.locator(".pswp [data-n='1']").click(); await p.waitForTimeout(300); assert.equal(imp[0].cadre, 1);
      await p.evaluate(() => document.querySelector(".pswp__button--imp").click()); await C.nth(0).click(); await p.locator(".pswp [data-n='1']").click(); await p.waitForTimeout(300); assert.equal(imp[1].cadre, 0, "enlevé pour ce tirage"); }
    else { assert.equal(await C.count(), 3);
      for(const c of [1, 2]){ await C.nth(c).click(); await p.waitForTimeout(150); await p.screenshot({ path: `${OUT}/${nom}-${c}.png` }); }
      const hors = await p.$$eval(".pswp [data-c],.pswp [data-n],.pswp [data-x],.pswp [data-go],.pswp [data-ap]", L => L.filter(b => { const r = b.getBoundingClientRect(); return r.top < 0 || r.left < 0 || r.bottom > innerHeight || r.right > innerWidth || (b.tagName === "BUTTON" && r.height < 40); }).length); assert.equal(hors, 0, nom + " : tout tient à l'écran");
      if(nom === "apres"){ const [w] = await Promise.all([cx.waitForEvent("page"), p.locator(".pswp [data-go]").click()]); await w.evaluate(d => { document.querySelector("img").src = d; }, "data:image/jpeg;base64," + JPG.toString("base64")); await w.waitForFunction(() => (document.querySelector("img") || {}).naturalWidth > 0);
        const g = await w.evaluate(() => { const i = document.querySelector("img"), s = getComputedStyle(i), r = i.getBoundingClientRect(); return { c: s.borderTopColor, b: parseFloat(s.borderTopWidth), w: r.width, h: r.height, iw: innerWidth, ih: innerHeight, nr: i.naturalWidth / i.naturalHeight }; }); console.log(g);
        assert.equal(g.c, "rgb(0, 0, 0)"); assert(g.b >= 18 && g.w <= g.iw + 1 && g.h <= g.ih + 1); await w.pdf({ path: `${OUT}/chez-soi.pdf` }).catch(() => {}); assert.equal(imp.length, 0); }
      else { await p.locator(".pswp [data-n='2']").click(); await p.waitForTimeout(300); assert(imp[0].cadre === 2 && imp[0].n === 2 && imp[0].pw); assert(/Mets à jour/.test(await p.locator(".pswp").innerText()));
        await p.evaluate(() => document.querySelector(".pswp__button--close").click()); await p.waitForTimeout(700); await ouvre(1); await p.waitForTimeout(100); await C.nth(1).click(); await p.waitForTimeout(100); await p.screenshot({ path: `${OUT}/${nom}-photo2.png` });
        await p.locator(".pswp [data-x]").click(); await p.evaluate(() => document.querySelector(".pswp__button--close").click()); await p.waitForTimeout(700); await ouvre(2); assert.equal(await C.count(), 0, "bande : pas de cadre"); } }
    assert.deepEqual(err, []); console.log("✓", nom); await cx.close(); }
  } finally { await nav.close(); srv.close(); }
})().catch(e => { console.error(e); process.exit(1); });
