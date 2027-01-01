#!/usr/bin/env node
/* Essai de la vignette « cube » appareil par appareil : télécommande → photobooth (vraies pages, fausse caméra, faux serveur ; rien n'est touché en ligne).
     node scripts/essai-cube-appareils.js <cadre.jpg> [dossier des captures]      (il faut Playwright) */
const fs = require("fs"), path = require("path"), http = require("http"), crypto = require("crypto"), assert = require("assert"), { chromium } = require("playwright");
const [, , CADRE, SORTIE = "/tmp"] = process.argv, cadre = fs.readFileSync(CADRE).toString("base64"), R = path.join(__dirname, "../docs"), ALB = "1AbCdEfGhIjKlMnOpQrStUvWxYz012345", err = [], co = { "access-control-allow-origin": "*" };
const sec = n => ("telephone-essai-" + n).padEnd(24, "0"), num = n => crypto.createHash("sha256").update("imp|" + sec(n)).digest("hex").slice(0, 8);
const noms = ["cube-c-5-1.jpg"], ecrits = [], APPS = [{ id: num("ipad"), nom: "iPad du cube", t: "iPad", n: 0, q: 0 }, { id: num("iphone"), nom: "Mobilebooth", t: "iPhone", n: 0, q: 0 }];
(async () => {
  const srv = http.createServer((q, r) => { const f = path.join(R, path.normalize(decodeURIComponent(q.url.split("?")[0]))); if(/\.js$/.test(f)) r.setHeader("content-type", "text/javascript"); if(/\.html$/.test(f)) r.setHeader("content-type", "text/html; charset=utf-8");
    fs.existsSync(f) && fs.statSync(f).isFile() ? r.end(fs.readFileSync(f)) : (r.statusCode = 404, r.end()); }); await new Promise(ok => srv.listen(0, ok));
  const nav = await chromium.launch({ args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] }), base = "http://localhost:" + srv.address().port;
  const page = async (vp, init) => { const cx = await nav.newContext({ viewport: vp, deviceScaleFactor: 2, permissions: ["camera"] }), p = await cx.newPage(); p.on("pageerror", e => err.push(e.message)); await cx.addInitScript(init[0], init[1]);
    await cx.route(u => !/^http:\/\/localhost/.test(u.href), rt => { const q = rt.request(), rep = j => rt.fulfill({ status: 200, contentType: "application/json", headers: co, body: JSON.stringify(j) }).catch(() => {});
      if(/googleapis\.com\/drive/.test(q.url())) return rep({ files: /folder/.test(decodeURIComponent(q.url())) ? [{ id: "DOS", name: "_cubes" }] : noms.map(name => ({ name })) });
      if(q.method() !== "POST" || !q.postData()) return rt.abort(); const b = JSON.parse(q.postData());
      if(b.action === "putfiles"){ assert.equal(b.folderName, "_cubes"); assert.equal(b.pw, "mdp"); b.items.forEach(i => { noms.push(i.name); ecrits.push(i.name); }); return rep({ ok: true, items: [] }); }
      if(b.action === "impget") return rep({ ok: true, conf: { mode: "off", nb: 1, max: 1 }, apps: APPS, q: [], hist: [], mac: null });
      if(b.action === "guestlink") return rep({ ok: true, k: "abcdef" }); if(b.action === "tplget") return rep({ ok: true, mime: "image/jpeg", data: cadre }); if(b.action === "guestput") return rep({ ok: true, id: "E", name: b.name });
      if(b.action === "guestcheck") return rep({ ok: true, roles: [], defis: [], tpl: ["CADRE_ESSAI_1", "CADRE_ESSAI_2"].map(id => ({ id, slots: [[.05, .05, .9, .75]], w: 600, h: 900 })) }); rep({ ok: false, error: "x" }); });
    return { p, cx }; };
  const booth = async (n, vp, plus) => { const x = await page(vp, [s => { localStorage.setItem("chat_sec", s); const now = Date.now, si = setInterval; window.saut = 0; Date.now = () => now() + saut; window.setInterval = (f, t, ...a) => si(f, t === 61000 ? 700 : t, ...a); }, sec(n)]   /* la minute d'attente passe tout de suite */); await x.p.goto(`${base}/album/envoi.html?g=${ALB}&k=abcdef&pb=1&delai=2${plus}`); await x.p.waitForSelector("#pbB .ch [data-t]"); return x; };
  const relit = p => p.evaluate(() => { saut += 61000; }), voit = (x, oui) => x.p.waitForSelector("#pbCuT", { state: oui ? "attached" : "detached", timeout: 8000 });
  try{
    const [T, ipad, iphone, invite] = await Promise.all([page({ width: 402, height: 874 }, [() => localStorage.setItem("bo_admin", "mdp"), 0]), booth("ipad", { width: 1080, height: 810 }, "&verrou=1&ap=cle"), booth("iphone", { width: 402, height: 874 }, "&ap=cle"), booth("invite", { width: 402, height: 874 }, "")]);
    await Promise.all([ipad, iphone, invite].map(x => voit(x, true))); console.log("✓ sans réglage : vignette partout, comme avant");
    await ipad.p.click("#pbCuT"); await iphone.p.click("#pbCuT"); await Promise.all([ipad, iphone].map(x => x.p.waitForSelector("#pbGo:not([disabled])")));
    await T.p.goto(`${base}/album/telecommande.html?g=${ALB}`); const b = id => T.p.locator(`[data-ca="${id}"]`); await b(num("iphone")).waitFor(); assert.equal(await T.p.locator("[data-ca].on").count(), 3); assert.equal(await T.p.locator("[data-ca]").count(), 3);
    await b(num("iphone")).click(); await T.p.waitForFunction(() => document.querySelectorAll("[data-ca].on").length === 2 && !document.querySelector("[data-ca][disabled]")); assert(new RegExp(`^cube-a-\\d+-${num("iphone")}-0\\.jpg$`).test(ecrits[0]));
    await T.p.waitForTimeout(2600); assert(await T.p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); await T.p.locator("#cacard").screenshot({ path: path.join(SORTIE, "telecommande-cube.png") });
    await Promise.all([ipad, iphone, invite].map(x => relit(x.p))); await iphone.p.waitForSelector("#pbB .ch [data-t]"); await voit(iphone, false); await invite.p.waitForTimeout(1800); assert.equal(await invite.p.locator("#pbCuT").count(), 1); assert.equal(await ipad.p.textContent("#pbBk"), "↩ Retour"); console.log("✓ iPhone coupé : il quitte le mode cube, l'iPad y reste, les invités gardent la vignette");
    await iphone.p.screenshot({ path: path.join(SORTIE, "iphone-sans-cube.png") }); await iphone.p.reload(); await iphone.p.waitForSelector("#pbB .ch [data-t]"); await iphone.p.waitForTimeout(1200); assert.equal(await iphone.p.locator("#pbCuT").count(), 0);
    await b("invites").click(); await T.p.waitForFunction(() => document.querySelectorAll("[data-ca].on").length === 1 && !document.querySelector("[data-ca][disabled]")); await Promise.all([relit(invite.p), relit(ipad.p)]); await voit(invite, false); await ipad.p.waitForTimeout(1800); assert.equal(await ipad.p.textContent("#pbBk"), "↩ Retour"); console.log("✓ invités coupés : seul l'iPad propose le cube");
    await b(num("iphone")).click(); await T.p.waitForFunction(() => document.querySelectorAll("[data-ca].on").length === 2 && !document.querySelector("[data-ca][disabled]")); await relit(iphone.p); await voit(iphone, true); await T.p.reload(); await b("invites").waitFor(); await T.p.waitForTimeout(500); assert.equal(await T.p.locator("[data-ca].on").count(), 2); console.log("✓ remis sur l'iPhone, réglages retrouvés après rechargement");
    assert.deepEqual(err, []); console.log("tout est réussi");
  }finally{ await nav.close(); srv.close(); }
})().catch(e => { console.error("✗", e, err); process.exit(1); });
