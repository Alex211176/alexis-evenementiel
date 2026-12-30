#!/usr/bin/env node
/* Essai du QR personnel du photobooth et de la page /p/ (vraies pages, fausse caméra, faux serveur et faux Drive ; rien n'est touché en ligne).
     node scripts/essai-photobooth-qr.js <cadre portrait.jpg> <cadre paysage.jpg> <qrcode.js de qrcode-generator 1.4.4> [dossier des captures]      (il faut Playwright)
   PARTIE=1…3 : une partie seulement, à lancer en parallèle (1 téléphones debout, 2 téléphones couchés et iPad, 3 page de l'invité et cas particuliers)
   Le QR est relu sur une vraie capture d'écran (jsqr.js), puis son adresse est ouverte comme sur le téléphone de l'invité. */
const fs = require("fs"), path = require("path"), http = require("http"), assert = require("assert"), { chromium } = require("playwright");
const [, , PO, PA, QRC, SORTIE = "/tmp"] = process.argv, R = path.join(__dirname, "../docs"), ALB = "1AbCdEfGhIjKlMnOpQrStUvWxYz012345", err = [], co = { "access-control-allow-origin": "*" };
const mob = (width, height, dpr) => ({ viewport: { width, height }, deviceScaleFactor: dpr, isMobile: true, hasTouch: true });
const E = { "iphone17-portrait": [402, 874, 3], "iphone17-safari-portrait": [402, 690, 3], "iphone17-paysage": [874, 402, 3], "iphone17-safari-paysage": [750, 290, 3], "iphone17-safari-onglets": [750, 272, 3], "ipad-paysage": [1080, 810, 2], "ipad-portrait": [810, 1080, 2] };
(async () => {
  const srv = http.createServer((q, r) => { let f = path.join(R, path.normalize(decodeURIComponent(q.url.split("?")[0]))); if(/\/$/.test(f)) f += "index.html"; if(/\.js$/.test(f)) r.setHeader("content-type", "text/javascript"); if(/\.html$/.test(f)) r.setHeader("content-type", "text/html; charset=utf-8");
    fs.existsSync(f) && fs.statSync(f).isFile() ? r.end(fs.readFileSync(f)) : (r.statusCode = 404, r.end()); }); await new Promise(ok => srv.listen(0, ok));
  const base = "http://localhost:" + srv.address().port, nav = await chromium.launch({ args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] });
  let envois = [], bloque = false, visible = true;
  const contexte = async (e, plus = {}) => { const cx = await nav.newContext({ ...mob(...e), permissions: ["camera"], ...plus }), p = await cx.newPage(); p.on("pageerror", x => err.push(x.message)); await p.addInitScript(() => { Element.prototype.requestFullscreen = Element.prototype.webkitRequestFullscreen = undefined; });
    await cx.route(u => !/^http:\/\/localhost/.test(u.href), async rt => { const q = rt.request(), u = new URL(q.url()), json = j => rt.fulfill({ status: 200, contentType: "application/json", headers: co, body: JSON.stringify(j) }).catch(() => {}), jpg = b => rt.fulfill({ status: 200, contentType: "image/jpeg", headers: co, body: b }).catch(() => {});
      if(/qrcode-generator/.test(u.href)) return rt.fulfill({ status: 200, contentType: "text/javascript", headers: co, body: fs.readFileSync(QRC) });
      const im = u.pathname.match(/\/d\/([\w-]+)=/); if(im){ const e = envois.find(x => x.id === im[1]); return jpg(e ? Buffer.from(e.data, "base64") : fs.readFileSync(/PA$/.test(im[1]) ? PA : PO)); }
      if(/drive\/v3\/files$/.test(u.pathname)) return json({ files: /name='Photobooth'/.test(u.searchParams.get("q")) ? (envois.length ? [{ id: "DOSSIER_PB_01", name: "Photobooth" }] : []) : visible ? envois.filter(x => x.pb).map(x => ({ id: x.id, name: "Photobooth - " + x.who + " - " + x.name })).reverse() : [] });
      if(u.searchParams.get("alt") === "media"){ const e = envois.find(x => x.id === u.pathname.split("/").pop()); return e && !e.panne ? jpg(Buffer.from(e.data, "base64")) : rt.fulfill({ status: 403, headers: co, body: "{}" }); }
      if(/drive\/v3\/files\//.test(u.pathname)) return json({ name: "2027-01-02 Repas de Noël" });
      if(q.method() !== "POST" || !q.postData()) return rt.abort(); if(bloque && /guestput/.test(q.postData())) return rt.abort(); const b = JSON.parse(q.postData());
      if(b.action === "guestcheck") return json({ ok: true, roles: [], defis: [], tpl: [{ id: "CADRE_ESSAI_" + (e.pa ? "PA" : "PO"), slots: e.n3 ? [0, 1, 2].map(i => [.05, .03 + i * .31, .9, .29]) : [[.05, .05, .9, .75]], w: 900, h: 600 }] });
      if(b.action === "guestput"){ const id = "ENVOI_00000" + envois.length; envois.push({ ...b, id }); return json({ ok: true, id, name: b.name }); }
      json({ ok: false, error: "x" }); });
    return { cx, p, cap: x => p.screenshot({ path: path.join(SORTIE, x + ".png") }) }; };
  const booth = async (e, plus = "") => { const x = await contexte(e); await x.p.goto(`${base}/album/envoi.html?g=${ALB}&k=abcdef&pb=1&delai=1${plus}`); await x.p.waitForSelector("#pbGo:not([disabled])"); await x.p.waitForTimeout(300); return x; };
  const photo = async x => { await x.p.click("#pbGo"); assert.equal(await x.p.locator(".qpc").count(), 0, "le QR disparaît au déclenchement"); await x.p.waitForSelector(".qpc", { timeout: 30000 }); await x.p.waitForTimeout(400); };
  const lis = async (x, sel) => { const b = await x.p.locator(sel).screenshot(); await x.p.addScriptTag({ url: base + "/album/jsqr.js" }).catch(() => {});
    return x.p.evaluate(async d => { const i = new Image(); i.src = "data:image/png;base64," + d; await i.decode(); const c = document.createElement("canvas"); c.width = i.width; c.height = i.height; const g = c.getContext("2d"); g.drawImage(i, 0, 0); const r = window.jsQR(g.getImageData(0, 0, c.width, c.height).data, c.width, c.height); return r && r.data; }, b.toString("base64")); };
  const dedans = async (x, sel) => assert.deepEqual(await x.p.evaluate(s => [...document.querySelectorAll(s)].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.left < 0 || r.top < 0 || r.bottom > innerHeight + .5 || r.right > innerWidth + .5); }).map(e => e.className + e.textContent), sel), [], "hors de l'écran");
  const croise = (x, a, b) => x.p.evaluate(([a, b]) => { const R = s => [...document.querySelectorAll(s)].map(e => e.getBoundingClientRect()).filter(r => r.width); return R(a).some(r => R(b).some(o => o.left < r.right - 1 && o.right > r.left + 1 && o.top < r.bottom - 1 && o.bottom > r.top + 1)); }, [a, b]);
  let dernier = "";
  try{
    for(const [nom, dim] of Object.entries(E)) for(const n3 of [false, true]){ if(n3 && !/portrait/.test(nom)) continue; const pt = +process.env.PARTIE; if(pt === 1 && !/^iphone.*portrait/.test(nom) || pt === 2 && /^iphone.*portrait/.test(nom) || pt === 3 && (nom !== "iphone17-portrait" || n3)) continue; envois = []; const e = [...dim]; e.pa = /paysage|onglets/.test(nom); e.n3 = n3;
      const x = await booth(e, /ipad/.test(nom) ? "&verrou=1" : ""); if(n3) for(;;){ await x.p.click("#pbGo"); await x.p.waitForSelector(".qpc", { timeout: 60000 }); await x.p.waitForTimeout(400); break; } else await photo(x);
      const tag = nom + (n3 ? "-3poses" : ""); await x.cap("qr-coin-" + tag); await dedans(x, ".qpc,.qpc button,.qpc svg"); assert(!await croise(x, ".qpc,.qpc .fe", "#pbm .bar .b,#pbm .bar .go,#pbEn"), tag + " : QR sur un bouton");
      const t = await lis(x, ".qpc svg"); assert(/^https:\/\/alexisevenementiel\.fr\/p\/\?/.test(t || ""), tag + " : QR illisible"); assert(t.length <= 78, "QR trop dense : " + t.length);
      await x.p.click(".qpc .ou"); await x.p.waitForTimeout(300); await x.cap("qr-grand-" + tag); await dedans(x, ".qpg *"); assert.equal(await lis(x, ".qpg svg"), t); await x.p.click(".qpg .b"); assert.equal(await x.p.locator(".qpg").count(), 0);
      await x.p.click("#pbLa"); await x.p.waitForSelector("#pbHq"); await dedans(x, "#pbm .bar .b"); await x.p.waitForTimeout(100); await x.cap("qr-revoir-" + tag); await x.p.click("#pbHq"); await x.p.waitForSelector(".qpg"); await x.p.click(".qpg .b"); await x.p.click("#pbBa"); await x.p.waitForSelector(".qpc"); await x.p.click(".qpc .fe"); assert.equal(await x.p.locator(".qpc").count(), 0);
      assert(envois[0].name === "photobooth-" + parseInt(t.split(".").pop(), 36) + ".jpg", "le QR désigne la bonne photo"); dernier = t; await x.cx.close(); console.log("✓ " + tag + " : QR lisible en petit et en grand, rien de coupé ni de superposé"); }

    /* la page de l'invité */
    if(process.env.PARTIE && +process.env.PARTIE !== 3) return assert.deepEqual(err, []);
    const garde = envois; const ouvre = async (dim, plus) => { const x = await contexte(dim, plus); await x.p.goto(base + dernier.replace("https://alexisevenementiel.fr", "")); return x; };
    for(const [nom, d] of [["portrait", [402, 690, 3]], ["paysage", [750, 290, 3]], ["ipad", [1080, 810, 2]]]) for(const c of ["PO", "PA"]){ envois = garde.map(x => x.pb ? { ...x, data: fs.readFileSync(c === "PA" ? PA : PO).toString("base64") } : x); const x = await ouvre(d); await x.p.waitForSelector("#en:visible"); await x.p.waitForTimeout(300); await x.cap("page-" + nom + "-" + c); await dedans(x, "#ph,#en,#al,#ti,#st"); assert.equal(await x.p.getAttribute("#al", "href"), "/album/?g=" + ALB); if(nom === "portrait"){ const [dl] = await Promise.all([x.p.waitForEvent("download"), x.p.click("#en")]); assert.equal(dl.suggestedFilename(), garde[0].name); } await x.cx.close(); }
    envois = envois.map(x => ({ ...x, panne: true })); visible = false; let x = await ouvre([402, 690, 3]);   // fichier d'origine refusé : la copie de secours prend le relais
     await x.p.waitForTimeout(800); await x.cap("page-attente"); assert(await x.p.isHidden("#en")); visible = true; await x.p.waitForSelector("#en:visible", { timeout: 8000 }); await x.cx.close(); console.log("✓ page de l'invité : attend la photo, l'affiche seule, l'enregistre");
    x = await contexte([402, 690, 3], { colorScheme: "dark" }); await x.p.goto(base + "/p/?abc"); assert(/incomplet/.test(await x.p.textContent("#ti"))); await x.cx.close();

    /* iPhone : partage natif, fichier prêt avant le toucher */
    x = await contexte([402, 690, 3], { userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 Version/19.0 Mobile/15E148 Safari/604.1" }); await x.p.addInitScript(() => { navigator.canShare = () => true; navigator.share = async d => { window.__p = [d.files[0].name, d.files[0].size, navigator.userActivation.isActive]; }; }); await x.p.goto(base + dernier.replace("https://alexisevenementiel.fr", "")); await x.p.click("#en"); const s = await x.p.evaluate(() => window.__p); assert(s && s[1] > 1000 && s[2]); await x.cx.close(); console.log("✓ iPhone : « Enregistrer l'image » proposé");

    /* refaire : jamais de QR d'une photo jetée ; sans réseau : le QR est là quand même */
    envois = []; const e = [402, 874, 3]; x = await booth(e, "&delai=4"); await x.p.click("#pbGo"); await x.p.click("#pbRe", { timeout: 15000 }); await x.p.waitForTimeout(500); assert.equal(await x.p.locator(".qpc").count(), 0); assert.equal(envois.length, 0); await x.cx.close(); console.log("✓ Refaire : aucun QR");
    bloque = true; x = await booth(e); await x.p.click("#pbGo"); await x.p.waitForSelector(".qpc,#pbRg", { timeout: 20000 }); await x.p.waitForTimeout(500); if(await x.p.locator("#pbRg").count()){ await x.p.waitForSelector("#pbRc:visible", { timeout: 15000 }); await x.p.click("#pbRc"); } await x.p.waitForSelector(".qpc"); await x.p.click(".qpc .ou"); assert(/réseau est coupé/.test(await x.p.textContent(".qpg"))); await x.cap("qr-hors-ligne"); await x.cx.close(); bloque = false; console.log("✓ sans réseau : QR affiché, l'attente est expliquée");
    assert.deepEqual(err, []);
  } finally { await nav.close(); srv.close(); }
})().catch(e => { console.error(e); process.exit(1); });
