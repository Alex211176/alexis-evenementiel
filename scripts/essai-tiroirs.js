#!/usr/bin/env node
/* Essai des tiroirs (docs/tiroirs.js) : télécommande et fiche de l'espace, serveur simulé. Fermer, rouvrir, état gardé au rechargement, mot d'alerte sur un tiroir fermé, tout fermer, aucun tiroir pour les clients.
     node scripts/essai-tiroirs.js [dossier des captures]      (Chromium de Playwright) */
const fs = require("fs"), path = require("path"), http = require("http"), assert = require("assert"), { chromium } = require("playwright");
const R = path.join(__dirname, "../docs"), S = process.argv[2] || "/tmp", ALB = "1AbCdEfGhIjKlMnOpQrStUvWxYz012345";
const TYPES = { ".js": "text/javascript", ".html": "text/html; charset=utf-8" };

(async () => {
  const srv = http.createServer((q, r) => {
    let f = path.join(R, path.normalize(decodeURIComponent(q.url.split("?")[0]))); if(f.endsWith("/")) f += "index.html";
    fs.readFile(f, (e, b) => { if(e){ r.statusCode = 404; return r.end(); } r.setHeader("content-type", TYPES[path.extname(f)] || "application/octet-stream"); r.end(b); });
  }).listen(0);
  const nav = await chromium.launch(), base = "http://localhost:" + srv.address().port;

  const page = async (w, h, role, rep) => {
    const c = await nav.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1.5, hasTouch: true }), p = await c.newPage(); p.err = [];
    p.on("pageerror", e => p.err.push(e.message));
    await p.addInitScript(([r, a]) => { if(r === "admin") localStorage.setItem("bo_admin", "x"); else localStorage.setItem("bo_" + a, "c"); }, [role, ALB]);
    await p.route(u => !/localhost/.test(u.host), r => {
      if(!/script\.google/.test(r.request().url())) return r.abort();
      const b = JSON.parse(r.request().postData() || "{}"), x = rep[b.action];
      return r.fulfill({ json: x ? x(b) : { ok: false, error: "essai" }, headers: { "access-control-allow-origin": "*" } }); });
    p.large = async () => assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "déborde");
    return p; };

  const tel = async (nom, w, h) => {
    const res = Array.from({ length: 5 }, (_, i) => ({ id: "A".repeat(27) + i, name: "p" + i + ".jpg", mime: "image/jpeg", t: Date.now() - i * 1e5, cat: "inv" }));
    const ecr = { ok: [], ko: [], mod: true, qr: false, mode: "plein", theme: "nuit", src: {}, cmd: { n: 7, a: "ann", txt: "vieille annonce" } };
    const p = await page(w, h, "admin", { guestlink: () => ({ ok: true, k: "cle" }), gstlist: () => ({ ok: true, res, ecr, parties: [], ecl: [] }), chatadm: () => ({ ok: true, l: [], bl: {}, off: false }),
      ecrset: b => { if(b.cmd) ecr.cmd = Object.assign({ n: ecr.cmd.n + 1 }, b.cmd); if(b.set) Object.assign(ecr, b.set, { src: Object.assign({}, ecr.src, b.set.src) }); return { ok: true, ecr }; } });
    await p.goto(base + "/album/telecommande.html?g=" + ALB + "&t=Repas"); await p.waitForSelector("#app:not([hidden])"); await p.waitForTimeout(300);
    const montre = () => p.evaluate(() => { const g = id => document.getElementById(id); g("imcard").hidden = false; g("imMac").textContent = "❌ aucune DNP vue par le Mac"; g("cacard").hidden = false;
      g("caL").innerHTML = '<div class="sw"><div>📱 iPad</div><button class="tg on"></button></div><div class="sw"><div>👥 Téléphones des invités</div><button class="tg"></button></div>'; });
    await montre(); await p.screenshot({ path: S + "/tir-" + nom + "-ouvert.png" });
    const t = id => p.locator("#" + id + " > b");
    await t("cacard").click(); assert(!await p.isVisible("#caL")); assert.equal(await t("cacard").getAttribute("data-r"), "1 appareil sur 2");
    await t("imcard").click(); assert.equal(await t("imcard").getAttribute("data-r"), "⚠️");
    await p.reload(); await p.waitForSelector("#app:not([hidden])"); await p.waitForTimeout(300); await montre();
    assert(!await p.isVisible("#caL"), "gardé au rechargement"); await t("cacard").click(); assert(await p.isVisible("#caL"));
    await p.click(".tir-b"); assert.equal(await p.textContent(".tir-b"), "▾ Tout ouvrir");
    assert(await p.isVisible("#pp"), "les commandes restent"); assert(!await p.isVisible("#ann"));
    /* l'état de chaque bloc est dans sa ligne, et suit les réglages */
    const et = async () => p.evaluate(() => Object.fromEntries([...document.querySelectorAll("#app > .card:not([hidden]) > .tir-t")].map(t => [t.textContent.replace(/^[^A-ZÀ-Ý]+/, "").slice(0, 9), t.dataset.r || ""])));
    let e = await et(); assert.deepEqual([e["ANNONCE À"], e["CHAT DES "], e["CE QUI PA"], e["AFFICHAGE"], e["MODÉRATIO"], e["PHOTOS"]], ["rien à l'écran", "✓ ouvert", "tout sauf Mur de cubes", "🖼 Plein écran · 🌙 Nuit", "🛡 oui · QR non", "5 photos · ⏳ 5 à valider"]);
    await p.evaluate(() => { document.querySelector("[data-src=photos]").click(); document.querySelector("[data-theme=or]").click(); document.querySelector("[data-t=mod]").click(); document.getElementById("ann").value = "Le gâteau arrive dans cinq minutes, tous à table !"; document.getElementById("annok").click(); }); await p.waitForTimeout(500);
    e = await et(); assert.deepEqual([e["ANNONCE À"], e["CE QUI PA"], e["AFFICHAGE"], e["MODÉRATIO"], e["PHOTOS"]], ["📺 « Le gâteau arrive dans cinq minutes, tous à table ! »", "tout sauf Photos des invités, Mur de cubes", "🖼 Plein écran · ✨ Or", "🛡 non · QR non", "5 photos"]);
    await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(1900); await p.screenshot({ path: S + "/tir-" + nom + "-ferme.png", fullPage: true }); await p.large();
    for(const b of await p.$$(".tir-t")) if(await b.isVisible()) assert((await b.boundingBox()).height >= 43, "titre trop petit");
    await p.evaluate(() => document.getElementById("ann").scrollIntoView()); assert(await p.isVisible("#ann"), "s'ouvre quand un écran y amène");
    assert.deepEqual(p.err, []); console.log("✓ télécommande", nom); };

  const esp = async (nom, w, h, role) => {
    const j = () => ({ ok: true, role, fiche: { titre: "Repas de Noël", date: "2027-01-02", type: "Autre", prenoms: "Léa", prestations: ["Photobooth"] }, rep: {}, jeux: {}, statut: "accepte", hist: [] });
    const p = await page(w, h, role, { espget: j, tpllist: () => ({ ok: true, tpl: [] }), guestlink: () => ({ ok: true, k: "cle" }) });
    await p.goto(base + "/espace/?g=" + ALB); await p.waitForSelector("#app .card h2"); await p.waitForTimeout(700);
    if(role !== "admin"){ assert.equal(await p.locator(".tir-t, .tir-b").count(), 0, "aucun tiroir pour les clients"); assert.deepEqual(p.err, []); return console.log("✓ espace client inchangé"); }
    const n = await p.locator("#app .tir-t").count(); assert(n > 2); await p.screenshot({ path: S + "/tir-" + nom + "-fiche.png", fullPage: true });
    await p.locator("#app h2.tir-t", { hasText: "Fiche client" }).click({ position: { x: 60, y: 15 } }); assert(!await p.isVisible("#fiche"));
    await p.click(".tir-b"); assert.equal(await p.locator("#app h2.tir-t", { hasText: "Fiche client" }).getAttribute("data-r"), "Photobooth"); await p.screenshot({ path: S + "/tir-" + nom + "-fiche-ferme.png", fullPage: true }); await p.large();
    await p.evaluate(() => document.getElementById("fiche").scrollIntoView()); assert(await p.isVisible("#fiche"));
    assert(await p.$("#pbopen"), "page Photobooth absente"); await p.evaluate(() => document.getElementById("pbopen").click()); await p.waitForSelector("#opthm"); await p.waitForTimeout(300);
    await p.screenshot({ path: S + "/tir-" + nom + "-pb.png" }); await p.click(".tir-b"); assert(!await p.isVisible("#opthm")); await p.screenshot({ path: S + "/tir-" + nom + "-pb-ferme.png", fullPage: true }); await p.large();
    assert.deepEqual(p.err, []); console.log("✓ fiche", nom, n, "tiroirs"); };

  await Promise.all([tel("tel", 402, 740), tel("couche", 756, 330), esp("esp", 402, 740, "admin"), esp("espc", 756, 330, "admin"), esp("client", 402, 740, "client")]);
  await nav.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
