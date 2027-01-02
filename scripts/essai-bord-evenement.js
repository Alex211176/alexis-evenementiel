#!/usr/bin/env node
/* Essai : bord blanc ou noir de tous les tirages d'un événement (fiche, télécommande) et choix à l'impression manuelle. Serveur simulé, rien n'est imprimé.
     node scripts/essai-bord-evenement.js <photo.jpg> [dossier des captures]      (Playwright ; SEUL=tel|couche|ancien|fiche) */
const fs = require("fs"), path = require("path"), http = require("http"), assert = require("assert/strict"), { chromium } = require("playwright");
const R = path.join(__dirname, "../docs"), JPG = fs.readFileSync(process.argv[2]), S = process.argv[3] || "/tmp", ALB = "1AbCdEfGhIjKlMnOpQrStUvWxYz012345", T = { ".js": "text/javascript", ".html": "text/html; charset=utf-8" };
(async () => {
  const srv = http.createServer((q, r) => { let f = path.join(R, path.normalize(decodeURIComponent(q.url.split("?")[0]))); if(f.endsWith("/")) f += "index.html"; fs.readFile(f, (e, b) => { if(e){ r.statusCode = 404; return r.end(); } r.setHeader("content-type", T[path.extname(f)] || "application/octet-stream"); r.end(b); }); }).listen(0);
  const nav = await chromium.launch(), base = "http://localhost:" + srv.address().port;
  for(const [nom, url, w, h] of [["tel", "/album/telecommande.html?t=Repas&g=", 402, 740], ["couche", "/album/telecommande.html?t=Repas&g=", 756, 330], ["ancien", "/album/telecommande.html?t=Repas&g=", 402, 740], ["fiche", "/espace/?g=", 402, 740], ["fiche-ancien", "/espace/?g=", 402, 740]].filter(x => !process.env.SEUL || x[0].startsWith(process.env.SEUL))){
    const c = await nav.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1.5, hasTouch: true }), p = await c.newPage(), err = [], env = []; p.setDefaultTimeout(8000); p.on("pageerror", e => err.push(e.message));
    await p.addInitScript(() => localStorage.setItem("bo_admin", "x"));
    const conf = { mode: "demande", nb: 1, libre: true, max: 5, galerie: false, lim: 0, apps: {}, ...(/ancien/.test(nom) ? {} : { bord: 0 }) }, et = () => ({ ok: true, apps: [], pers: { tel: 0, n: 0, max: 0 }, conf, evt: null, q: [], hist: [], mac: { s: 2, etat: "✅ prête", imp: "DNP" }, dnp: [] });
    const res = Array.from({ length: 4 }, (_, i) => ({ id: "A".repeat(27) + i, name: "p" + i + ".jpg", k: "photobooth", t: "", who: "Zoé", le: "2027-01-02T10:00:00Z" })), ecr = { ok: [], ko: [], mod: false, qr: false, mode: "plein", theme: "nuit", src: {} };
    const rep = { guestlink: () => ({ ok: true, k: "cle" }), gstlist: () => ({ ok: true, res, ecr, parties: [], ecl: [] }), chatadm: () => ({ ok: true, l: [], bl: {}, off: false }), tpllist: () => ({ ok: true, tpl: [] }), impget: et, impset: b => { Object.assign(conf, b.set); return et(); }, impadd: et,
      espget: () => ({ ok: true, role: "admin", fiche: { titre: "Repas de Noël", date: "2027-01-02", type: "Autre", prenoms: "Léa", prestations: ["Photobooth"] }, rep: {}, jeux: {}, statut: "accepte", hist: [] }) };
    await p.route(u => !/localhost/.test(u.host), r => { const u = r.request().url(); if(/googleusercontent/.test(u)) return r.fulfill({ contentType: "image/jpeg", body: JPG }); if(!/script\.google/.test(u)) return r.abort(); const b = JSON.parse(r.request().postData() || "{}"); env.push(b); const x = rep[b.action]; return r.fulfill({ json: x ? x(b) : { ok: false, error: "essai" }, headers: { "access-control-allow-origin": "*" } }); });
    await p.goto(base + url + ALB); const large = async () => assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "déborde");
    if(url.includes("espace")){
      await p.waitForSelector("#app .card h2"); await p.waitForTimeout(700); const K = p.locator("#bordt");
      if(nom === "fiche-ancien"){ assert.equal(await K.count(), 0, "service pas à jour : pas de réglage"); }
      else { await K.locator("[data-b='1']").click(); await p.waitForTimeout(200); assert.equal(conf.bord, 1); assert.equal(await K.locator(".on").textContent(), "Blanc"); await K.evaluate(x => x.closest(".card").scrollIntoView({ block: "center" })); await p.waitForTimeout(300); await p.screenshot({ path: `${S}/bord-fiche.png` });
        const t = p.locator("h2.tir-t", { hasText: "Bord des tirages" }); await t.click({ position: { x: 60, y: 15 } }); assert.equal(await t.getAttribute("data-r"), "Blanc"); } }
    else {
      await p.waitForSelector("#app:not([hidden])"); await p.waitForSelector("#imcard:not([hidden])"); await p.waitForSelector(".ph [data-imp]");
      const ouvre = async i => { await p.locator(".ph [data-imp]").nth(i).click(); await p.waitForSelector("#dmd[open]"); await p.waitForTimeout(200); };
      if(nom === "ancien"){ assert.equal(await p.locator("[data-imb]").count(), 0); await ouvre(0); assert.equal(await p.locator("#dmd [data-c]").count(), 0); await p.click("#dmd [data-go]"); await p.waitForTimeout(200); const e = env.find(x => x.action === "impadd"); assert(e.n === 1 && !("cadre" in e)); }
      else { await p.click("[data-imb='1']"); await p.waitForTimeout(200); assert.equal(conf.bord, 1); assert.equal(await p.locator("[data-imb].on").textContent(), "Blanc"); await p.locator("[data-imb='1']").evaluate(x => x.scrollIntoView({ block: "center" })); await p.waitForTimeout(1800); await p.screenshot({ path: `${S}/bord-${nom}-reglage.png` });
        await ouvre(0); assert.equal(await p.locator("#dmd .on").textContent(), "Blanc", "bord de l'événement au départ"); await p.screenshot({ path: `${S}/bord-${nom}-tirage.png` });
        assert(await p.evaluate(() => [...document.querySelectorAll("#dmd button")].every(b => b.getBoundingClientRect().height >= 40)), "boutons trop petits");
        assert(await p.evaluate(() => document.querySelector("#dmd [data-go]").getBoundingClientRect().bottom <= innerHeight), "Imprimer visible sans défiler"); await p.click("#dmd [data-c='0']"); await p.click("#dmd [data-p='1']"); await p.click("#dmd [data-go]"); await p.waitForTimeout(200); let e = env.filter(x => x.action === "impadd"); assert(e.length === 1 && e[0].n === 2 && e[0].cadre === 0);
        await ouvre(1); await p.click("#dmd [data-x]"); await p.waitForTimeout(150); assert.equal(env.filter(x => x.action === "impadd").length, 1, "annuler n'imprime rien");
        await p.click("[data-sel]"); await p.locator(".ph").nth(0).click(); await p.locator(".ph").nth(1).click(); await p.click("[data-sela='imp']"); await p.waitForSelector("#dmd[open]"); await p.click("#dmd [data-c='2']"); await p.click("#dmd [data-go]"); await p.waitForTimeout(600); e = env.filter(x => x.action === "impadd"); assert(e.length === 3 && e[2].cadre === 2 && e[2].n === 1);
        await p.locator("#imcard > b").click(); const r = await p.locator("#imcard > b").getAttribute("data-r"); assert(/À la demande · bord blanc/.test(r), r); } }
    await large(); assert.deepEqual(err, []); console.log("✓", nom); await c.close(); }
  await nav.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
