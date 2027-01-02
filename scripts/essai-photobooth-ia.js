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
const racine = dossier("Photos"), album = dossier("album"), ALB = "ALBUM_ESSAI_01"; let demandes = [], reponse = null, cle = "x"; const props = {}, cache = {};
const ctx = vm.createContext({ console, DriveApp: { getFolderById: id => id === ALB ? album : racine }, LockService: { getScriptLock: () => ({ waitLock(){}, releaseLock(){} }) },
  PropertiesService: { getScriptProperties: () => ({ getProperty: k => k === "GEMINI_KEY" ? cle : k in props ? props[k] : null, setProperty: (k, v) => { props[k] = v; }, deleteProperty: k => { delete props[k]; } }) },
  CacheService: { getScriptCache: () => ({ get: k => cache[k] || null, put: (k, v) => { cache[k] = v; }, remove: k => { delete cache[k]; } }) },
  UrlFetchApp: { fetch: (u, o) => { demandes.push({ u, b: JSON.parse(o.payload) }); const r = reponse(demandes.length); return { getResponseCode: () => r.code, getContentText: () => JSON.stringify(r.j) }; } } });
vm.runInContext(gs, ctx); ctx.pbOn_ = () => true;
const appel = q => q.action === "iaget" ? { ok: true, cle: !!cle, bib: ctx.iaBib_(), conf: ctx.iaConf_(ALB) } : q.action === "iaset" ? ctx.iaConfPut_(ALB, q.conf) : q.action === "iabib" ? ctx.iaBibPut_(q.prompts) : q.action === "iaessai" ? ctx.iaEssai_(ALB, q) : q.action === "iaetat" ? ctx.iaEtat_(ALB) : q.action === "iaon" ? ctx.iaActive_(ALB, q.on, q.cube === true) : q.action === "iapb" ? ctx.iaInvite_(ALB, q) : { ok: false, error: "action" };
const photo = fs.readFileSync(PHOTO).toString("base64"), bonne = () => ({ code: 200, j: { steps: [{ type: "user_input", content: [{ type: "image", data: "NON" }] }, { type: "model_output", content: [{ type: "image", mime_type: "image/jpeg", data: photo }] }] } });

/* 1. le serveur */
const P = JSON.parse(fs.readFileSync(BIB, "utf8")).prompts, ess = o => appel(Object.assign({ action: "iaessai", theme: "pixar", mime: "image/jpeg", data: photo, ratio: "3:2" }, o));
assert.equal(appel({ action: "iabib", prompts: [{ id: "a", name: "x" }] }).ok, false); assert(appel({ action: "iabib", prompts: P }).ok); assert.equal(ctx.iaBib_().length, P.length);
appel({ action: "iaset", conf: { themes: ["pixar", "<b>"], ouv: ["FOND", "ZZ"], max: 2 } }); let c = appel({ action: "iaget" }).conf; assert.deepEqual([[...c.themes], [...c.ouv], c.max, c.n], [["pixar"], ["FOND"], 2, 0]);
reponse = bonne; let x = ess({ picks: { FOND: "1758569c" } }); assert(x.ok && x.data === photo && x.n === 1); assert.equal(demandes[0].b.store, false); assert(/néon/i.test(demandes[0].b.input[0].text) && !/\[\[|\*/.test(demandes[0].b.input[0].text));
demandes = []; reponse = n => n === 1 ? { code: 400, j: { error: { message: "PROHIBITED_CONTENT" } } } : bonne(); x = ess(); assert(x.ok && x.repli && x.n === 2); assert(/Pixar/.test(demandes[0].b.input[0].text) && !/Pixar/.test(demandes[1].b.input[0].text));
assert(/maximum/.test(ess().error)); appel({ action: "iaset", conf: { themes: ["pixar"], max: 50 } }); assert.equal(appel({ action: "iaget" }).conf.n, 2);
reponse = () => ({ code: 429, j: { error: { message: "quota" } } }); x = ess(); assert(!x.ok && x.genre === "quota" && x.n === 2); reponse = () => { throw new Error("Timeout"); }; x = ess(); assert(!x.ok && x.n === 2);
/* interrupteur : fermé par défaut, jamais sans thème ; les invités n'ont que les thèmes cochés, les options ouvertes, et jamais les textes */
const inv = o => ess(Object.assign({ action: "iapb" }, o)); reponse = bonne; demandes = [];
assert.equal(appel({ action: "iaetat" }).on, false); assert.equal(ctx.iaPub_(ALB), null); assert.equal(inv().genre, "off");
appel({ action: "iaset", conf: { themes: [], max: 4 } }); assert(!appel({ action: "iaon", on: true }).ok); appel({ action: "iaset", conf: { themes: ["pixar"], ouv: ["FOND"], max: 4, champs: {} } });
assert(appel({ action: "iaon", on: true }).on); let pub = ctx.iaPub_(ALB); assert.deepEqual([...pub.themes].map(t => t.id), ["pixar"]); assert.deepEqual(Object.keys(pub.opts), ["FOND"]); assert(!/text|\[\[/.test(JSON.stringify(pub)));
assert.equal(inv({ theme: "annees80" }).genre, "off"); assert.equal(demandes.length, 0); x = inv({ picks: { FOND: "1758569c" }, champs: { "Couleur du néon": "INTRUS" } }); assert(x.ok && !("n" in x)); assert(/néon/i.test(demandes[0].b.input[0].text) && !/INTRUS/.test(demandes[0].b.input[0].text));
assert(inv().ok); assert.equal(ctx.iaPub_(ALB), null, "maximum atteint : plus proposé"); assert.equal(inv().genre, "max"); appel({ action: "iaset", conf: { themes: ["pixar"], max: 50 } }); assert(ctx.iaPub_(ALB));
reponse = () => ({ code: 403, j: { error: { message: "clé SECRETE" } } }); x = inv(); assert(!x.ok && x.error === "IA"); assert.equal(appel({ action: "iaon", on: false }).on, false); assert.equal(ctx.iaPub_(ALB), null); assert.equal(inv().genre, "off");
console.log("✓ interrupteur : fermé par défaut, thèmes et options filtrés, maximum, coupure immédiate");
console.log("✓ serveur : import, réglages, essai, repli, maximum, erreurs non comptées");

/* 2. la fenêtre, sur un iPhone simulé */
(async () => {
  const { chromium, devices } = require("playwright"), css = lis("docs/espace/index.html").match(/<style>[\s\S]*?<\/style>/g).join("");
  const srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split("?")[0]);
    if(u === "/api"){ let b = ""; q.on("data", d => b += d); q.on("end", () => setTimeout(() => r.end(JSON.stringify(appel(JSON.parse(b)))), 150)); return; }
    if(u === "/essai"){ r.setHeader("content-type", "text/html; charset=utf-8"); return r.end(`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">${css}<main id="app"></main><script src="/ia/vignettes.js"></script><script src="/espace/ia-moteur.js"></script><script src="/espace/ia.js"></script><script>
      const E = { G: "${ALB}", pw: "x", esc: s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]), toast: t => (window.T = window.T || []).push(t), call: b => fetch("/api", { method: "POST", body: JSON.stringify(b) }).then(r => r.json()) };
      const J = { fiche: { titre: "Soirée d'essai" } }; if(location.search){ app.innerHTML = '<div class="card priv"><h2>✨ Photobooth IA</h2><div id="c"></div></div>'; PBIAREG.carte(E, J, document.getElementById("c")); } else PBIAREG.ouvrir(E, J);</script>`); }
    const f = path.join(R, "docs", path.normalize(u)); /\.js$/.test(f) && r.setHeader("content-type", "text/javascript"); fs.existsSync(f) && fs.statSync(f).isFile() ? r.end(fs.readFileSync(f)) : (r.statusCode = 404, r.end()); });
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
    /* 3. l'interrupteur sur la carte */
    await p.goto(`http://localhost:${srv.address().port}/essai?carte`); await p.waitForFunction(() => /désactivée/.test(document.querySelector("#iaOn").textContent)); await p.click("#iaOn");
    await p.waitForFunction(() => (window.T || []).length); assert.equal(ctx.iaEtat_(ALB).on, true); assert.equal(await p.getAttribute("#iaOn", "aria-checked"), "true"); await p.screenshot({ path: path.join(SORTIE, "ia-4-interrupteur.png") });
    await p.click("#iaOn"); await p.waitForFunction(() => T.length > 1); assert.equal(ctx.iaEtat_(ALB).on, false); console.log("✓ carte : activer, désactiver");
    /* interrupteur du cube, à part */
    assert.equal(ctx.iaPub_(ALB), null); await p.click("#iaCu"); await p.waitForFunction(() => T.length > 2); let se = ctx.iaEtat_(ALB); assert(se.cube && !se.on); let sp = ctx.iaPub_(ALB); assert(sp.cube && !sp.pb); assert.equal(ctx.iaInvite_(ALB, { theme: "pixar", data: photo, mime: "image/jpeg" }).genre, "off", "cube seul : photobooth refusé");
    assert.match(await p.textContent("#iaCu"), /activée.*montage de 4/); await p.screenshot({ path: path.join(SORTIE, "ia-4-deux.png") }); await p.click("#iaOn"); await p.waitForFunction(() => T.length > 3); se = ctx.iaEtat_(ALB); assert(se.cube && se.on); await p.click("#iaCu"); await p.waitForFunction(() => T.length > 4); se = ctx.iaEtat_(ALB); assert(!se.cube && se.on); assert.equal(ctx.iaInvite_(ALB, { cube: 1, theme: "pixar", data: photo, mime: "image/jpeg" }).genre, "off", "photobooth seul : cube refusé"); await p.click("#iaOn"); await p.waitForFunction(() => T.length > 5); console.log("✓ photobooth et cube : deux interrupteurs indépendants");
    /* 4. le photobooth des invités (vraie page envoi.html, fausse caméra) */
    const nav2 = await chromium.launch({ args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] }); try{
      for(const [cases, app] of [[1, "iPhone 13"], [3, "iPhone 13"], [2, "iPad (gen 7) landscape"]]){ appel({ action: "iaset", conf: { themes: ["pixar", "annees80", "salsa"].filter(i => P.some(q => q.id === i)), ouv: ["FOND"], max: 80 } }); appel({ action: "iaon", on: true }); demandes = []; reponse = bonne; const envois = [];
        const cx = await nav2.newContext({ ...devices[app], defaultBrowserType: undefined, permissions: ["camera"] }), g = await cx.newPage(); g.on("pageerror", e => err.push(e.message));
        const slots = cases === 1 ? [[.05, .05, .9, .75]] : Array.from({ length: cases }, (x, i) => [.05 + (i % 2) * .47, .05 + (i >> 1) * .47, .42, .42]);
        await cx.route(u => !/^http:\/\/localhost/.test(u.href), async rt => { const q = rt.request(); if(q.method() !== "POST" || !q.postData()) return rt.abort(); const b = JSON.parse(q.postData()); let j;
          if(b.action === "guestcheck") j = { ok: true, roles: [], defis: [], tpl: [{ id: "CADRE_ESSAI_1", slots, w: 600, h: 900 }], ia: ctx.iaPub_(ALB) }; else if(b.action === "tplget") j = { ok: true, mime: "image/jpeg", data: photo };
          else if(b.action === "iapb"){ await new Promise(k => setTimeout(k, 600)); j = appel(b); } else if(b.action === "guestput"){ envois.push(b); j = { ok: true, id: "ENVOI" + envois.length, name: b.name }; } else j = { ok: false, error: "x" };
          rt.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(j) }).catch(() => {}); });
        const url = `http://localhost:${srv.address().port}/album/envoi.html?g=${ALB}&k=abcdef&pb=1&delai=1`, prise = async () => { await g.waitForSelector("#pbGo:not([disabled])"); await g.click("#pbGo"); await g.waitForSelector("#pbRe", { timeout: 40000 }); };   // plusieurs cases : elles s'enchaînent seules
        await g.goto(url); await prise(); await g.click("#pbIA"); await g.waitForSelector(".iag"); assert.equal(await g.locator(".iag button").count(), ctx.iaPub_(ALB).themes.length);
        assert(await g.evaluate(() => document.querySelector("#pbm").scrollWidth <= innerWidth), "déborde"); if(cases === 1){ await g.waitForTimeout(400); await g.screenshot({ path: path.join(SORTIE, "ia-5-invite.png") }); }
        const cap = async n => { await g.waitForTimeout(300); await g.screenshot({ path: path.join(SORTIE, `ia-7-${n}-${cases}.png`) }); }, posees = () => g.locator("[data-z]").evaluateAll(L => L.map(x => x.getAttribute("aria-label").replace(/^Case \d+ : /, "")));
        if(cases > 1){ assert.equal(await g.locator('[data-p][aria-pressed="true"]').count(), cases); await g.click('[data-p="0"]'); await cap("poses"); }   // toutes cochées ; on garde la 1re telle quelle
        await g.click('[data-t="pixar"]'); await g.waitForSelector("#iaS"); await cap("attente");
        assert(await g.evaluate(() => { const L = [...document.querySelectorAll(".iaq img")], b = document.querySelector("#iaN").getBoundingClientRect(), p = document.querySelector("#pbB").getBoundingClientRect(); return b.bottom <= innerHeight && L.reduce((a, x) => a + x.getBoundingClientRect().width * x.getBoundingClientRect().height, 0) > .6 * p.width * p.height; }), "photo trop petite pendant la transformation"); const faites = cases > 1 ? cases - 1 : 1;
        if(cases > 1){ await g.waitForSelector(".iat"); assert.equal(demandes.length, faites); let L = await posees(); assert.equal(L[0], "Photo 1"); assert(L.slice(1).every((x, i) => x.startsWith("Photo " + (i + 2) + ", Pixar")), L.join()); await cap("montage");
          assert(await g.evaluate(() => { const r = document.querySelector("#pbm").getBoundingClientRect(); return [...document.querySelectorAll(".iaf,.iab button,.iav")].every(x => { const q = x.getBoundingClientRect(); return q.width > 20 && q.left >= -1 && q.right <= r.right + 1 && q.bottom <= r.bottom + 1 && q.top >= -1; }); }), "montage hors de l'écran");
          await g.click('[data-z="1"]'); await g.click('[data-v="o1"]'); assert.equal((await posees())[1], "Photo 2");   // toucher une case puis une image
          const b0 = await g.locator('[data-z="0"]').boundingBox(), b1 = await g.locator('[data-z="1"]').boundingBox(), m = b => [b.x + b.width / 2, b.y + b.height / 2];
          await g.mouse.move(...m(b0)); await g.mouse.down(); await g.mouse.move(...m(b1), { steps: 6 }); await g.mouse.up(); L = await posees(); assert.deepEqual(L.slice(0, 2), ["Photo 2", "Photo 1"]); await g.waitForTimeout(450);   // glisser une case sur l'autre : échange
          const t0 = await g.locator('[data-v^="a"]').first().boundingBox(); await g.mouse.move(...m(t0)); await g.mouse.down(); await g.mouse.move(...m(await g.locator('[data-z="0"]').boundingBox()), { steps: 6 }); await g.mouse.up(); assert(/Pixar/.test((await posees())[0])); await g.waitForTimeout(450);
          await g.click("#iaO"); assert((await posees()).every(x => /^Photo \d$/.test(x))); await g.click("#iaA"); await g.waitForSelector(".iag"); assert.equal(await g.locator('[data-p][aria-pressed="true"]').count(), 1);   // « Tout en IA » : ne propose que ce qui manque
          await g.click('[data-t="annees80"]'); await g.waitForSelector(".iat"); assert.equal(demandes.length, faites + 1); assert((await posees()).every(x => /Pixar|Disco/.test(x))); await cap("tout-ia");
          /* une transformation ratée n'enlève rien */ reponse = () => ({ code: 429, j: { error: { message: "quota" } } }); await g.click("#iaT"); await g.click('[data-t="pixar"]'); await g.waitForSelector("#iaR"); await g.click("#iaN"); await g.waitForSelector(".iat"); assert((await posees()).every(x => /Pixar|Disco/.test(x))); reponse = bonne;
          await g.click("#iaK"); await g.waitForFunction(() => /Modifier/.test((document.querySelector("#pbIA") || {}).textContent)); await g.click("#pbIA"); await g.waitForSelector(".iat"); assert.equal(await g.locator("[data-v]").count(), cases * 2); await g.click("#iaK"); }
        else { await g.waitForFunction(() => /Autre/.test((document.querySelector("#pbIA") || {}).textContent)); assert.equal(demandes.length, 1); }
        if(cases === 1) await g.screenshot({ path: path.join(SORTIE, "ia-6-resultat.png") });
        await g.waitForSelector("#pbGo", { timeout: 9000 }); await g.waitForTimeout(1500); assert.equal(envois.filter(e => e.pb).length, 1, "un seul montage envoyé"); assert.equal(envois.filter(e => !e.pb && !e.pbia).length, cases, "prises d'origine gardées");
        const ias = envois.filter(e => e.pbia); assert.equal(ias.length, cases === 1 ? 1 : cases, "versions IA seules envoyées"); assert.equal(new Set(ias.map(e => e.name)).size, ias.length); assert(ias.every(e => e.data === photo && e.iaT && e.pbsrc === 1));
        if(cases === 1){ /* refus de l'IA → photo normale */ reponse = () => ({ code: 429, j: { error: { message: "quota" } } }); await prise(); await g.click("#pbIA"); await g.click('[data-t="pixar"]'); await g.waitForSelector("#iaR"); await g.click("#iaN"); await g.waitForSelector("#pbGo", { timeout: 9000 }); await g.waitForTimeout(1500); assert.equal(envois.filter(e => e.pb).length, 2);
          /* coupée par Alexis pendant la soirée */ appel({ action: "iaon", on: false }); await prise(); await g.click("#pbIA"); await g.click('[data-t="pixar"]'); await g.waitForFunction(() => /plus disponible/.test(document.querySelector("#pbB").textContent)); await g.click("#iaN"); await g.waitForSelector("#pbRe"); assert.equal(await g.locator("#pbIA").count(), 0);
          await g.goto(url); await prise(); assert.equal(await g.locator("#pbIA").count(), 0, "désactivée : aucun bouton"); }
        await cx.close(); } } finally { await nav2.close(); } console.log("✓ invités : bouton, thèmes, image dans le cadre (1, 2 et 3 cases), montage case par case, échec, coupure, désactivée");
    assert.deepEqual(err, []); console.log("✓ fenêtre : import, thèmes, options, textes, essai, enregistrement à la fermeture");
  } finally { await nav.close(); srv.close(); }
})().catch(e => { console.error(e); process.exit(1); });
