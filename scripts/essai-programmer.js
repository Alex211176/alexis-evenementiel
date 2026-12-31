/* Essai de l'écran « ⏰ Lancer la musique automatiquement » (Déroulé de l'espace), faux serveur, format iPhone 17 :
   NODE_PATH=$(npm root -g) SORTIE=/dossier node scripts/essai-programmer.js */
const http = require("http"), fs = require("fs"), path = require("path"), { chromium } = require("playwright");
const DOCS = path.join(__dirname, "../docs"), SORTIE = process.env.SORTIE || "/tmp", PORT = 8131, TY = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" };
/* 60 s de son (WAV) pour l'écoute */
const N = 8000 * 60, wav = Buffer.alloc(44 + N, 128); wav.write("RIFF", 0); wav.writeUInt32LE(36 + N, 4); wav.write("WAVEfmt ", 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(8000, 24); wav.writeUInt32LE(8000, 28); wav.writeUInt16LE(1, 32); wav.writeUInt16LE(8, 34); wav.write("data", 36); wav.writeUInt32LE(N, 40);
http.createServer((q, r) => { if(/son\.wav/.test(q.url)){ const m = (q.headers.range || "").match(/(\d+)-(\d*)/), a = m ? +m[1] : 0, b = m && m[2] ? +m[2] : wav.length - 1; return r.writeHead(m ? 206 : 200, { "Content-Type": "audio/wav", "Accept-Ranges": "bytes", "Content-Range": `bytes ${a}-${b}/${wav.length}`, "Content-Length": b - a + 1 }).end(wav.subarray(a, b + 1)); }
  let f = path.join(DOCS, decodeURIComponent(q.url.split("?")[0])); if(f.endsWith("/")) f += "index.html"; fs.readFile(f, (e, b) => e ? r.writeHead(404).end() : r.writeHead(200, { "Content-Type": TY[path.extname(f)] || "application/octet-stream" }).end(b)); }).listen(PORT);
let rate = 0; const ok = (c, t) => { console.log((c ? "✅ " : "❌ ") + t); if(!c) rate++; }, dort = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const nav = await chromium.launch({ args: ["--no-sandbox", "--autoplay-policy=no-user-gesture-required"] });
  const ouvre = async (role, date) => { const c = await nav.newContext({ viewport: { width: 402, height: 740 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }), p = await c.newPage(), S = { envois: [], err: [] };
    const esp = { ok: true, role, fiche: { titre: "Réveillon", date, type: "autre", prestations: ["DJ"] }, statut: "valide", rep: {}, jeux: { musique: { repasV1: true, moments: [{ id: "a1", l: "Slow de la soirée", h: "23:00", perso: true, t: [] }], styles: ["Disco"], eviter: "", playlist: "", coeur: [], notes: "" } }, complices: [], hist: [], prog: {}, secret: [] };
    p.on("pageerror", e => S.err.push(e.message)); p.on("dialog", d => d.accept());
    await c.route(u => !/localhost/.test(u.host), async r => { let b = {}; try{ b = JSON.parse(r.request().postData()) || {}; }catch(e){} if(b.action === "espjeu") S.envois.push(b.data);
      const R = { espget: esp, dbxlink: { ok: true, link: `http://localhost:${PORT}/son.wav` }, musidees: { ok: true, idees: null } }[b.action] || (b.action ? { ok: true } : null);
      return R ? r.fulfill({ json: R, headers: { "access-control-allow-origin": "*" } }) : r.abort(); });
    await p.goto(`http://localhost:${PORT}/espace/`); await dort(500);
    await p.evaluate(j => { window.__j = j; MUSIQUE.view({ app: document.getElementById("app"), G: "ALB", pw: "x", esc: t => String(t == null ? "" : t).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]), toast: t => window.__t = t, back: () => {}, call: b => fetch("https://faux.test/", { method: "POST", body: JSON.stringify(b) }).then(r => r.json()) }, j, "deroule"); }, esp);
    await dort(1200); return { p, S }; };
  const { p, S } = await ouvre("admin", "2026-12-31"), msg = () => p.textContent(".pg .pgm");
  const NA = p.locator(".mo-l", { hasText: "Nouvelle année" }); ok(await NA.count() === 1 && /00h00/.test(await NA.textContent()), "moment « Nouvelle année » créé à 00h00"); ok(S.envois.length && S.envois.at(-1).moments.some(m => m.lien === "nouvelan" && m.h === "J+1 00:00"), "enregistré dans l'espace");
  await NA.locator("[data-open]").click(); ok(/Ajoute le morceau/.test(await msg()), "sans morceau : " + await msg());
  await p.evaluate(() => { __j.jeux.musique.moments.find(m => m.lien === "nouvelan").t.push({ src: "alexis", p: "/Musique/x.mp3", titre: "Mon morceau de minuit", artiste: "Artiste", dur: 200 }); });
  const refaire = async () => { const o = p.locator(".mo-l", { hasText: "Nouvelle année" }).locator("[data-open]"); await o.click(); await o.click(); }; await refaire();
  ok(/Indique l'instant/.test(await msg()), "réglage demandé : " + await msg());
  await p.fill("[data-pgr]", "1:23,5"); await p.locator("[data-pgr]").blur(); ok(/23:58:36,5/.test(await msg()), await msg());
  await p.click("[data-pgn='0.1']"); ok(/1:23,6/.test(await msg()) && await p.inputValue("[data-pgr]") === "1:23,6", "＋0,1 seconde");
  await p.fill("[data-pgr]", "abc"); await p.locator("[data-pgr]").blur(); ok(await p.inputValue("[data-pgr]") === "1:23,6", "saisie illisible refusée");
  await p.fill("[data-pgr]", "0:20"); await p.locator("[data-pgr]").blur(); await p.click("[data-pgp]"); await dort(2500); await p.click("[data-pgi]"); const v = await p.inputValue("[data-pgr]"); ok(/^0:1[6-9]/.test(v), "écoute 5 s avant, puis 📍 pendant l'écoute : " + v);
  ok(!(await p.evaluate(() => document.getElementById("muau").paused)), "l'écoute continue");
  await p.locator(".pg .chip", { hasText: "Le Mac" }).click(); await dort(1200); const d = S.envois.at(-1).moments.find(m => m.lien === "nouvelan"); ok(d.pg.on && d.pg.avec === "mac" && d.pg.r > 15, "enregistré : " + JSON.stringify(d.pg));
  await p.locator(".pg .chip", { hasText: "VirtualDJ" }).click(); await p.fill("[data-pgr]", "1:23,5"); await p.locator("[data-pgr]").blur();
  await p.fill("[data-pgs]", "0:50"); await p.locator("[data-pgs]").blur(); ok(/L'autre platine baisse à 23:59:26,5/.test(await msg()), await msg()); await dort(1000); ok(S.envois.at(-1).moments.find(m => m.lien === "nouvelan").pg.s === 50, "instant du relais enregistré");
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll(".pg *")].every(x => { const r = x.getBoundingClientRect(); return !r.width || r.right <= innerWidth; })), "rien ne dépasse (402 px)");
  await p.evaluate(() => document.querySelector(".pg").scrollIntoView({ block: "center" })); await p.screenshot({ path: SORTIE + "/ecran-iphone.png" });
  await p.locator(".pg .chip", { hasText: "Lancer la musique" }).click(); ok(await p.locator("[data-pgr]").count() === 0, "programmation coupée : les réglages disparaissent");
  await p.locator(".pg .chip", { hasText: "Lancer la musique" }).click(); ok(/1:23,5/.test(await p.inputValue("[data-pgr]")), "réactivée : le réglage est toujours là");
  p.locator(".mo-l", { hasText: "Nouvelle année" }).locator("[data-delm]").click(); await dort(300); await p.evaluate(() => LIENS_MUS.lier(__j)); ok(await p.evaluate(() => !__j.jeux.musique.moments.some(m => m.lien === "nouvelan")), "retiré : ne revient pas tout seul");
  const c = await ouvre("client", "2026-12-31"); await c.p.locator(".mo-l", { hasText: "Nouvelle année" }).locator("[data-open]").click(); ok(await c.p.locator(".pg").count() === 0, "client : pas de réglage visible");
  const a = await ouvre("admin", "2027-06-12"); ok(await a.p.locator(".mo-l", { hasText: "Nouvelle année" }).count() === 0, "autre date : pas de moment « Nouvelle année »");
  const E = [...S.err, ...c.S.err, ...a.S.err]; ok(!E.length, "aucune erreur de page " + E.join(" | ")); await nav.close(); console.log(rate ? rate + " raté(s)" : "Tout est bon."); process.exit(rate ? 1 : 0);
})().catch(e => { console.log("❌", e.message.slice(0, 700)); process.exit(1); });
