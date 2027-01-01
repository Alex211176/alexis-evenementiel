#!/usr/bin/env node
/* Essai des images individuelles des cubes, créées toutes seules (vraies pages, vrai moteur, faux Drive et faux service ; rien n'est touché en ligne).
     node scripts/essai-cubes-seuls.js <dossier de prises du photobooth dans le cube> <une photo sans cube.jpg> [dossier des images] */
const fs = require("fs"), path = require("path"), http = require("http"), assert = require("assert"), { chromium } = require("playwright");
const [, , AVEC, SANS, SORTIE = "/tmp"] = process.argv, R = path.join(__dirname, "../docs"), ALB = "1AbCdEfGhIjKlMnOpQrStUvWxYz012345", co = { "access-control-allow-origin": "*" }, err = [];
const F = fs.readdirSync(AVEC).filter(x => /\.jpe?g$/i.test(x)).sort().map(x => path.join(AVEC, x)), D = { "Photobooth (originaux)": [], _cubes: [] }, envois = [];
const photo = i => ({ id: "PHOTO_ESSAI_" + String(i).padStart(3, "0"), name: `Photobooth - cube-booth-${1798740000000 + i * 60000}.jpg`, createdTime: "2026-12-31T18:00:00Z" }), fichier = id => +id.slice(-3) < F.length ? F[+id.slice(-3)] : SANS;
(async () => {
  const srv = http.createServer((q, r) => { const f = path.join(R, path.normalize(decodeURIComponent(q.url.split("?")[0]))); if(q.url === "/vide"){ r.setHeader("content-type", "text/html"); return r.end("<p>essai</p>"); } if(/\.js$/.test(f)) r.setHeader("content-type", "text/javascript"); if(/\.html$/.test(f)) r.setHeader("content-type", "text/html; charset=utf-8"); fs.existsSync(f) && fs.statSync(f).isFile() ? r.end(fs.readFileSync(f)) : (r.statusCode = 404, r.end()); }); await new Promise(ok => srv.listen(0, ok));
  const nav = await chromium.launch(), base = "http://localhost:" + srv.address().port; let panne = 0;
  const page = async (date = "2026-12-31T22:30:00") => { const cx = await nav.newContext({ viewport: { width: 402, height: 874 }, timezoneId: "Europe/Paris" }), p = await cx.newPage(); p.on("pageerror", e => err.push(e.message));
    await cx.addInitScript(t => { const dec = new Date(t).getTime() - Date.now(), V = Date; window.Date = class extends V { constructor(...a){ a.length ? super(...a) : super(V.now() + dec); } static now(){ return V.now() + dec; } }; }, date);
    await cx.route(u => !/^(http:\/\/localhost|blob:|data:)/.test(u.href), rt => { const u = rt.request().url(), rep = j => rt.fulfill({ status: 200, contentType: "application/json", headers: co, body: JSON.stringify(j) }).catch(() => {});
      const x = /PHOTO_ESSAI_\d{3}/.exec(u); if(x && !/drive\/v3/.test(u)) return rt.fulfill({ status: 200, contentType: "image/jpeg", headers: co, body: fs.readFileSync(fichier(x[0])) }).catch(() => {});
      if(/drive\/v3\/files/.test(u)){ const q = new URL(u).searchParams.get("q"), m = /^'([^']+)' in parents/.exec(q); return rep({ files: m[1] === ALB ? Object.keys(D).map(name => ({ id: "DOS:" + name, name, mimeType: "application/vnd.google-apps.folder" })) : D[m[1].slice(4)] || [] }); }
      rt.abort(); });
    await p.exposeFunction("service", b => { if(panne && b.items && b.items.length && b.folderName === "Cubes individuels"){ panne--; return { ok: false, error: "coupure" }; } envois.push(b); if(b.action === "putfiles"){ const L = D[b.folderName] = D[b.folderName] || []; b.items.forEach(i => { if(!L.some(x => x.name === i.name)) L.push({ id: "F" + Math.random(), name: i.name, data: i.data }); }); return { ok: true, folderId: "DOS:" + b.folderName }; } return { ok: true }; });
    await p.goto(base + "/vide"); return { p, cx, va: (relit = 0) => p.evaluate(([ALB, relit]) => import("/album/cubes-seuls.js").then(m => m.lance({ album: ALB, pw: "mdp", appel: b => window.service(b), attente: 0, pause: 0, relit })), [ALB, relit]) }; };
  const seuls = () => D["Cubes individuels"] || [];
  try{
    const n = F.length - 1; for(let i = 0; i < n; i++) D["Photobooth (originaux)"].push(photo(i)); D["Photobooth (originaux)"].push({ ...photo(995), name: "Lea - cube-booth-1798745615889.jpg" });   // selfie pris avec la vignette « cube », sans cube
    D["Photobooth (originaux)"].push({ id: "PHOTO_ESSAI_990", name: "Photobooth - booth-1798749000000.jpg", createdTime: "2026-12-31T18:00:00Z" });
    const a = await page(); panne = 1; await a.va(); assert.equal(seuls().length, n - 1, "une coupure n'arrête pas les autres"); await a.va(); assert.equal(seuls().length, n, "la photo ratée est reprise");
    assert.deepEqual([envois[0].action, envois[0].folderName, envois[0].items.length, envois[1].action, envois[1].ecran, envois[1].visages], ["putfiles", "Cubes individuels", 0, "tabopt", false, false], "retiré de l'écran avant la première image"); assert(envois.every(b => b.pw === "mdp")); assert.equal(D._cubes.length, n);
    seuls().forEach((x, i) => { assert.match(x.name, /^Cube 2026-12-31 \d\dh\d\dm\d\d .{6}\.jpg$/); fs.writeFileSync(path.join(SORTIE, `seul-${String(i).padStart(2, "0")}.jpg`), Buffer.from(x.data, "base64")); }); console.log(`✓ ${n} prises : ${n} images, la photo habituelle est laissée`);
    seuls().splice(2, 1); D["Photobooth (originaux)"].push(photo(n)); const e = envois.length; await a.va(); assert.equal(seuls().length, n, "seule la nouvelle est ajoutée"); assert.equal(envois.length, e + 2); await a.cx.close(); console.log("✓ nouvelle prise ajoutée, image supprimée non recréée");
    D._cubes = D._cubes.slice(1); const m = await page("2026-12-31T23:50:00"), e2 = envois.length; m.va(2000).catch(() => {}); await m.p.waitForTimeout(2500); assert.equal(envois.length, e2, "rien autour de minuit"); await m.cx.close(); console.log("✓ au repos autour de minuit le 31");
    assert.deepEqual(err, []); console.log("tout est réussi");
  }finally{ await nav.close(); srv.close(); }
})().catch(e => { console.error("✗", e, err); process.exit(1); });
