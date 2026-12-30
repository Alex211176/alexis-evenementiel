#!/usr/bin/env node
/* Essai : après la fin du créneau, la carte QR mène à la galerie (vraies pages, vraie logique de Code.gs, faux Drive ; rien n'est touché en ligne).
     node scripts/essai-fin-creneau.js [dossier des captures]      (il faut Playwright) */
const fs = require("fs"), path = require("path"), http = require("http"), vm = require("vm"), assert = require("assert"), { chromium } = require("playwright");
const R = path.join(__dirname, "../docs"), OUT = process.argv[2] || "/tmp", ALB = "1AbCdEfGhIjKlMnOpQrStUvWxYz012345", co = { "access-control-allow-origin": "*" }, H = 3600e3;
(async () => {
  const cx0 = { console }; vm.createContext(cx0); vm.runInContext(fs.readFileSync(path.join(__dirname, "../apps-script/best-of/Code.gs"), "utf8"), cx0); let evt = null;
  cx0.PropertiesService = { getScriptProperties: () => ({ getProperty: k => k === "evt_" + ALB ? evt && JSON.stringify(evt) : k === "L_AB12CD" ? lien : null }) }; let lien = "";
  const srv = http.createServer((q, r) => { let f = path.join(R, path.normalize(decodeURIComponent(q.url.split("?")[0])).replace(/\/$/, "/index.html")); if(!fs.existsSync(f)) f = path.join(R, "404.html"); r.setHeader("content-type", /\.js$/.test(f) ? "text/javascript" : /\.html$/.test(f) ? "text/html; charset=utf-8" : "application/octet-stream"); let t = fs.readFileSync(f); if(/404\.html$/.test(f)) t = String(t).replace(": j.url + (", ': j.url.replace("https://alexisevenementiel.fr", "") + ('); r.end(t); });   // reste sur le serveur d'essai
  await new Promise(ok => srv.listen(0, ok)); const nav = await chromium.launch({ executablePath: process.env.CHROME || undefined }), base = `http://localhost:${srv.address().port}`, iso = d => new Date(Date.now() + d).toISOString();
  const jour = d => new Date(Date.now() + d).toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" });
  const ouvre = async () => { const err = [], cx = await nav.newContext({ viewport: { width: 402, height: 740 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }), X = { cx, err, nom: jour(0) + " Réveillon", vieux: false };
    await cx.route(u => !/^http:\/\/localhost/.test(u.href), rt => { const q = rt.request(), u = new URL(q.url()), js = j => rt.fulfill({ status: 200, contentType: "application/json", headers: co, body: JSON.stringify(j) }).catch(() => {});
      if(/googleapis\.com\/drive/.test(u.href)) return js(u.searchParams.get("q") ? { files: [{ id: "DOSSIER_COULEUR_1", name: "Couleur", mimeType: "application/vnd.google-apps.folder" }] } : { id: ALB, name: X.nom });
      if(q.method() !== "POST" || !q.postData()) return rt.abort(); const b = JSON.parse(q.postData());
      if(b.action === "unshort"){ const j = cx0.handle_({ action: "unshort", id: b.id }); if(X.vieux) delete j.fini; return js(j); }
      if(b.action === "guestcheck") return js(Object.assign({ ok: true, roles: [], defis: [], tpl: [], livre: true }, X.vieux ? {} : { fin: (evt || {}).to || "" })); js({ ok: false, error: "x" }); });
    X.p = await cx.newPage(); cx.setDefaultTimeout(7000); X.p.on("pageerror", e => err.push(e.message)); return X; };
  const page = "/album/envoi.html?g=" + ALB + "&k=abcdef123456", fin = async (X, u) => { await X.p.goto(base + u); await X.p.waitForFunction(() => /^\/album\/(index\.html)?$/.test(location.pathname) || document.querySelector("#f, #voc, #gsQr, .scr"), null, { timeout: 9000 }); await X.p.waitForTimeout(300); return /envoi\.html/.test(X.p.url()) ? "page" : "galerie"; };
  const court = (X, u) => { lien = "https://alexisevenementiel.fr" + u; return fin(X, "/L/AB12CD"); };
  const cas = async (nom, f) => { const X = await ouvre(); try { await f(X); assert.deepEqual(X.err, []); console.log("✓ " + nom); } finally { X.cx.close().catch(() => {}); } };
  const E = (a, b) => { evt = { code: "ABCD", from: iso(a), to: iso(b) }; };
  try {
    await cas("pendant le créneau : page invités (scan et lien)", async X => { E(-H, H); assert.equal(await fin(X, page), "page"); assert.equal(await court(X, page), "page"); });
    await cas("après la fin : galerie dès le scan, même téléphone déjà venu, retour par « Ajouter mes photos »", async X => { E(-H, H); assert.equal(await fin(X, page), "page"); E(-9 * H, -60e3);
      assert.equal(await court(X, page), "galerie"); await X.p.waitForSelector("#invB:visible"); const r = await X.p.locator("#invB").boundingBox(); assert(r.height >= 44 && r.x + r.width <= 402); await X.p.locator("#invB").scrollIntoViewIfNeeded(); await X.p.screenshot({ path: path.join(OUT, "fin-creneau-iphone17.png") });
      await X.p.click("#invB"); await X.p.waitForSelector("#f"); assert.match(X.p.url(), /rester=1/); });
    await cas("après la fin, adresse complète : galerie", async X => { E(-9 * H, -60e3); assert.equal(await fin(X, page), "galerie"); });
    await cas("après la fin, photobooth, livre d'or, activité : inchangés", async X => { E(-9 * H, -60e3); for(const s of ["&livre=1", "&rester=1", "#livre-dor"]){ await X.p.goto("about:blank"); assert.equal(await fin(X, page + s), "page", s); } await X.p.goto(base + page + "&pb=1&verrou=1"); await X.p.waitForTimeout(1500); assert.match(X.p.url(), /envoi\.html/); });
    await cas("envois en attente : la page reste ouverte pour les terminer", async X => { E(-H, H); await fin(X, page); await X.p.evaluate(a => new Promise((ok, ko) => { const r = indexedDB.open("envois_invites", 1); r.onupgradeneeded = () => r.result.createObjectStore("q", { keyPath: "id" }); r.onsuccess = () => { const t = r.result.transaction("q", "readwrite"); t.objectStore("q").put({ id: "o1", album: a, k: "abcdef123456", le: Date.now(), b: { action: "guestput" } }); t.oncomplete = () => { r.result.close(); ok(); }; }; r.onerror = ko; }), ALB); E(-9 * H, -60e3); assert.equal(await court(X, page), "page"); });
    await cas("événement reporté, ancien créneau : page invités", async X => { X.nom = jour(5 * 24 * H) + " Réveillon"; E(-9 * H, -60e3); assert.equal(await court(X, page), "page"); });
    await cas("script pas encore à jour ou sans créneau : lendemain midi", async X => { X.vieux = true; evt = null; X.nom = jour(-3 * 24 * H) + " Fête"; assert.equal(await court(X, page), "galerie"); });
    assert.equal(cx0.evtFini_("https://alexisevenementiel.fr/album/?g=" + ALB), false); await cas("visiteur ordinaire de la galerie : pas de bouton en plus", async X => { await X.p.goto(base + "/album/?g=" + ALB); await X.p.waitForSelector("#moiB"); assert(!await X.p.locator("#invB").isVisible()); });
  } catch(e) { console.error("✗", e); process.exitCode = 1; }
  await Promise.race([nav.close(), new Promise(ok => setTimeout(ok, 3000))]); process.exit();
})().catch(e => { console.error("✗", e); process.exit(1); });
