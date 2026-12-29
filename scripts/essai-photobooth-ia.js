#!/usr/bin/env node
/* Essai de la fenêtre « ✨ Photobooth IA » sans rien toucher en ligne : le vrai Code.gs tourne ici avec un faux Drive et une fausse IA.
     node scripts/essai-photobooth-ia.js <prompts.json de la borne> <photo.jpg> [dossier des captures]
   Il faut Playwright (npm i -g playwright). Vérifie aussi que Code.gs contient le même moteur que docs/espace/ia-moteur.js. */
const fs = require("fs"), path = require("path"), vm = require("vm"), http = require("http"), assert = require("assert");
const R = path.join(__dirname, ".."), [, , BIB, PHOTO, SORTIE = "/tmp"] = process.argv, lis = f => fs.readFileSync(path.join(R, f), "utf8");
const gs = lis("apps-script/best-of/Code.gs"), moteur = lis("docs/espace/ia-moteur.js").split("if(typeof module")[0].trim();
assert(gs.includes("/* >>> ia-moteur */\n" + moteur + "\n/* <<< ia-moteur */"), "moteur différent dans Code.gs");

/* faux Drive : des dossiers et des fichiers en mémoire */
const iter = L => { let i = 0; return { hasNext: () => i < L.length, next: () => L[i++] }; };
const dossier = nom => { const D = { nom, d: [], f: [], getFoldersByName: n => iter(D.d.filter(x => x.nom === n)), createFolder: n => { const x = dossier(n); D.d.push(x); return x; }, getFilesByName: n => iter(D.f.filter(x => x.nom === n)),
  createFile: (n, t) => { const F = { nom: n, t, getBlob: () => ({ getDataAsString: () => F.t }), setContent: v => { F.t = v; }, getParents: () => iter([D]), makeCopy: (m, ou) => ou.createFile(m, F.t) }; D.f.push(F); return F; } }; return D; };
const racine = dossier("Photos"), album = dossier("album"), ALB = "ALBUM_ESSAI_01"; let demandes = [], reponse = null, cle = "x";
const ctx = vm.createContext({ console, DriveApp: { getFolderById: id => id === ALB ? album : racine }, LockService: { getScriptLock: () => ({ waitLock(){}, releaseLock(){} }) },
  PropertiesService: { getScriptProperties: () => ({ getProperty: k => k === "GEMINI_KEY" ? cle : null }) },
  UrlFetchApp: { fetch: (u, o) => { demandes.push({ u, b: JSON.parse(o.payload) }); const r = reponse(demandes.length); return { getResponseCode: () => r.code, getContentText: () => JSON.stringify(r.j) }; } } });
vm.runInContext(gs, ctx);
const appel = q => q.action === "iaget" ? { ok: true, cle: !!cle, bib: ctx.iaBib_(), conf: ctx.iaConf_(ALB) } : q.action === "iaset" ? ctx.iaConfPut_(ALB, q.conf) : q.action === "iabib" ? ctx.iaBibPut_(q.prompts) : q.action === "iaessai" ? ctx.iaEssai_(ALB, q) : { ok: false, error: "action" };
const photo = fs.readFileSync(PHOTO).toString("base64"), bonne = () => ({ code: 200, j: { steps: [{ type: "user_input", content: [{ type: "image", data: "NON" }] }, { type: "model_output", content: [{ type: "image", mime_type: "image/jpeg", data: photo }] }] } });

/* 1. le serveur */
const P = JSON.parse(fs.readFileSync(BIB, "utf8")).prompts, ess = o => appel(Object.assign({ action: "iaessai", theme: "pixar", mime: "image/jpeg", data: photo, ratio: "3:2" }, o));
assert.equal(appel({ action: "iabib", prompts: [{ id: "a", name: "x" }] }).ok, false); assert(appel({ action: "iabib", prompts: P }).ok); assert.equal(ctx.iaBib_().length, P.length);
appel({ action: "iaset", conf: { themes: ["pixar", "<b>"], ouv: ["FOND", "ZZ"], max: 2 } }); let c = appel({ action: "iaget" }).conf; assert.deepEqual([[...c.themes], [...c.ouv], c.max, c.n], [["pixar"], ["FOND"], 2, 0]);
reponse = bonne; let x = ess({ picks: { FOND: "1758569c" } }); assert(x.ok && x.data === photo && x.n === 1); assert.equal(demandes[0].b.store, false); assert(/néon/i.test(demandes[0].b.input[0].text) && !/\[\[|\*/.test(demandes[0].b.input[0].text));
demandes = []; reponse = n => n === 1 ? { code: 400, j: { error: { message: "PROHIBITED_CONTENT" } } } : bonne(); x = ess(); assert(x.ok && x.repli && x.n === 2); assert(/Pixar/.test(demandes[0].b.input[0].text) && !/Pixar/.test(demandes[1].b.input[0].text));
assert(/maximum/.test(ess().error)); appel({ action: "iaset", conf: { themes: ["pixar"], max: 50 } }); assert.equal(appel({ action: "iaget" }).conf.n, 2);
reponse = () => ({ code: 429, j: { error: { message: "quota" } } }); x = ess(); assert(!x.ok && x.genre === "quota" && x.n === 2); reponse = () => { throw new Error("Timeout"); }; x = ess(); assert(!x.ok && x.n === 2);
console.log("✓ serveur : import, réglages, essai, repli, maximum, erreurs non comptées");

/* 2. la fenêtre, sur un iPhone simulé */
(async () => {
  const { chromium, devices } = require("playwright"), css = lis("docs/espace/index.html").match(/<style>[\s\S]*?<\/style>/g).join("");
  const srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split("?")[0]);
    if(u === "/api"){ let b = ""; q.on("data", d => b += d); q.on("end", () => setTimeout(() => r.end(JSON.stringify(appel(JSON.parse(b)))), 150)); return; }
    if(u === "/essai"){ r.setHeader("content-type", "text/html; charset=utf-8"); return r.end(`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">${css}<main id="app"></main><script src="/espace/ia-moteur.js"></script><script src="/espace/ia.js"></script><script>
      const E = { G: "${ALB}", pw: "x", esc: s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]), toast: t => (window.T = window.T || []).push(t), call: b => fetch("/api", { method: "POST", body: JSON.stringify(b) }).then(r => r.json()) };
      PBIAREG.ouvrir(E, { fiche: { titre: "Soirée d'essai" } });</script>`); }
    const f = path.join(R, "docs", path.normalize(u)); fs.existsSync(f) && fs.statSync(f).isFile() ? r.end(fs.readFileSync(f)) : (r.statusCode = 404, r.end()); });
  await new Promise(ok => srv.listen(0, ok)); const nav = await chromium.launch(), err = [];
  try{
    racine.d.length = 0; album.d.length = 0; reponse = bonne; demandes = [];
    const p = await (await nav.newContext({ ...devices["iPhone 13"] })).newPage(); p.on("pageerror", e => err.push(e.message)); p.on("console", m => m.type() === "error" && err.push(m.text()));
    await p.goto(`http://localhost:${srv.address().port}/essai`); await p.setInputFiles("#iaF", BIB); await p.waitForSelector(".iaG");
    for(const t of ["pixar", "annees80", "6e5a1306"]) await p.check(`[data-th="${t}"]`); await p.check('[data-ouv="FOND"]');
    await p.fill('[data-champ="Texte de la banderole"]', "Joyeux 40 ans Julie"); await p.fill("#iaM", "80"); await p.waitForFunction(() => document.querySelector("#iaSv").textContent.includes("enregistré"));
    c = appel({ action: "iaget" }).conf; assert.equal(c.themes.length, 3); assert.equal(c.champs["Texte de la banderole"], "Joyeux 40 ans Julie"); assert.equal(c.max, 80);
    await p.screenshot({ path: path.join(SORTIE, "ia-1-themes.png") });
    await p.selectOption("#iaE", "6e5a1306"); await p.selectOption('[data-pick="FOND"]', "1758569c"); const neon = p.locator('[data-champ="Couleur du néon"]'); let coul = "rose";
    if(await neon.evaluate(x => x.tagName) === "SELECT"){ coul = await neon.evaluate(x => x.options[1].value); await neon.selectOption(coul); } else await neon.fill(coul); await p.setInputFiles("#iaPh", PHOTO); await p.click("#iaGo"); await p.waitForSelector(".iaR figure:nth-child(2)");
    const t = demandes[0].b.input[0].text; assert(/Joyeux 40 ans Julie/.test(t) && t.includes(coul)); assert((await p.textContent("#iaMx")).includes("1 déjà faite"));
    assert(await p.evaluate(() => document.querySelector("dialog").scrollWidth <= document.querySelector("dialog").clientWidth), "déborde");
    await p.locator('#iaC').scrollIntoViewIfNeeded(); await p.screenshot({ path: path.join(SORTIE, "ia-2-options.png") }); await p.locator("#iaRs").scrollIntoViewIfNeeded(); await p.screenshot({ path: path.join(SORTIE, "ia-3-essai.png") });
    await p.fill("#iaM", "60"); await p.click("#iaX"); await p.waitForTimeout(500); assert.equal(appel({ action: "iaget" }).conf.max, 60, "fermer juste après un réglage doit l'enregistrer");
    assert.deepEqual(err, []); console.log("✓ fenêtre : import, thèmes, options, textes, essai, enregistrement à la fermeture");
  } finally { await nav.close(); srv.close(); }
})().catch(e => { console.error(e); process.exit(1); });
