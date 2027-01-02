/* Essai des préconisations musicales du jeu des 12 mois (client, puis Alexis), faux serveur avec la vraie règle du script, format iPhone 17 :
   SCRIPT=/chemin/Code.gs NODE_PATH=$(npm root -g) SORTIE=/dossier node scripts/essai-jeu12-preconisations.js */
const { chromium } = require("playwright"), http = require("http"), fs = require("fs"), path = require("path"), D = path.join(__dirname, "../docs"), PORT = 8203, SORTIE = process.env.SORTIE || "/tmp";
http.createServer((q, r) => { let f = path.join(D, q.url.split("?")[0]); if(f.endsWith("/")) f += "index.html"; fs.readFile(f, (e, b) => e ? r.writeHead(404).end() : r.writeHead(200, { "Content-Type": { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" }[path.extname(f)] || "application/octet-stream" }).end(b)); }).listen(PORT);
const regle = process.env.SCRIPT ? new Function(fs.readFileSync(process.env.SCRIPT, "utf8").match(/function m12Pre_[\s\S]*?\n}/)[0] + "return m12Pre_")() : () => {};
const mu = t => ({ p: "/Musique/Playlists 320 kbps/" + t + ".mp3", titre: t, artiste: "Artiste", d: 3 }), M = Array.from({ length: 12 }, (_, i) => i);
let m12 = { reglages: { titre: "T", perso: "Laura", occasion: "Anniversaire", contenu: "Objet + gage", choix: "2 gages au choix", public: "Tous publics", type: "Sur place", cadeau: "Cadeaux cochés" }, cal: M.map(i => ({ o: "Un gant " + i, g: ["Gage " + i, "Autre " + i] })), objets: [], gages: [], cadeaux: ["Fleurs"], plus: { objets: [], gages: [], cadeaux: [] } }, sons = null, resume = [];
const carte = { objets: { "Un gant 0": mu("Reco gant") }, gages: { "Gage 0": mu("Reco gage") }, finale: mu("Reco finale") };
const api = role => b => { switch(b.action){
  case "espget": return { ok: true, role, fiche: { titre: "Anniversaire de Laura", date: "2027-05-02", type: "Anniversaire", prenoms: "Laura" }, rep: { m12: "Oui" }, jeux: { m12: JSON.parse(JSON.stringify(m12)), choix: { m12: "oui" } }, hist: [], statut: "signe", complices: [] };
  case "jeucat": return { ok: true, objets: [], gages: [], cadeaux: [], binomes: [], defis: [] };
  case "muspre": return { ok: true, map: carte };
  case "musiques": return { ok: true, dbx: true, base: JSON.stringify({ dirs: ["/Musique/Playlists 320 kbps"], tags: [], t: [[0, "x.mp3", "Morceau client", "X", 100, 5]], map: role === "admin" ? carte : {} }), course: { l: [] }, sons: {} };
  case "dbxlink": return { ok: true, link: "https://dl.faux/1" };
  case "espjeu": { const nv = b.data; if(role !== "admin") regle(m12, nv); m12 = nv; if(b.resume) resume.push(b.resume); return { ok: true }; }
  case "j12lien": return { ok: true, t: "0123456789abcdef" };
  case "sonsdef": sons = b.sons; return { ok: true }; } return { ok: true, events: [], l: [], res: [] }; };
let rate = 0; const ok = (c, t) => { console.log((c ? "✅ " : "❌ ") + t); if(!c) rate++; }, dort = ms => new Promise(r => setTimeout(r, ms)), K = "o|Un gant 0";
(async () => { const n = await chromium.launch({ args: ["--no-sandbox"] }), er = [];
  const ouvre = async role => { const c = await n.newContext({ viewport: { width: 402, height: 874 }, hasTouch: true }); await c.addInitScript(() => localStorage.setItem("bo_admin", "secret"));
    await c.route(/^https?:\/\/(?!localhost)/, r => /script\.google/.test(r.request().url()) ? r.fulfill({ json: api(role)(JSON.parse(r.request().postData())), headers: { "access-control-allow-origin": "*" } }) : r.abort());
    const p = await c.newPage(); p.setDefaultTimeout(6000); p.on("pageerror", e => er.push(e.message)); await p.goto(`http://localhost:${PORT}/espace/?g=ALB`); await dort(1200); await p.evaluate(() => document.querySelector("#jopen").click()); await dort(500); await p.evaluate(() => document.querySelector("a[data-g=m12]").click()); await p.waitForSelector("#jxcal"); await dort(1800); return p; };
  const txt = (p, k) => p.textContent(`[data-mp="${k}"]`), modif = async (p, k) => { await p.evaluate(k => document.querySelector(`[data-mu="${k}"]`).click(), k); await p.waitForSelector(".jx-pc #mud"); };
  let p = await ouvre("couple");
  ok(/Reco gant/.test(await txt(p, K)) && /Reco finale/.test(await txt(p, "finale")) && m12.mus[K] && !m12.mus[K].cl, "client : les préconisations sont proposées d'office");
  ok(!await p.locator("#jxinv").count(), "client : pas de lien invité de la télécommande");
  await modif(p, K); ok(/Proposé par Alexis/.test(await p.textContent(".jx-pc")) && !await p.locator(".jx-pc [data-clear]").count(), "client : « Proposé par Alexis », pas de retrait possible");
  await p.evaluate(() => { DISCO.open = (E, o) => o.onPick({ p: "/Musique/Playlists 320 kbps/x.mp3", titre: "Morceau client", artiste: "X" }); }); await p.click(".jx-pc [data-disco]"); await dort(1400);
  ok(m12.mus[K].titre === "Morceau client" && m12.mus[K].cl && m12.pre[K].titre === "Reco gant", "client : son morceau remplace, la préconisation reste gardée"); ok(/musique « Un gant 0 » → Morceau client/.test(resume.join()), "changement noté dans l'historique");
  await modif(p, K); await p.screenshot({ path: SORTIE + "/preco-client.png" }); ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "rien ne dépasse à 402 px"); await p.click("[data-prec]"); await dort(1400); ok(m12.mus[K].titre === "Reco gant" && !m12.mus[K].cl && !m12.pre[K], "client : retour à la proposition en un geste");
  await modif(p, K); await p.click(".jx-pc [data-disco]"); await p.evaluate(() => document.querySelector('[data-mu="finale"]').click()); await p.waitForSelector(".jx-pc #mud"); await p.click(".jx-pc [data-disco]"); await dort(1400);
  p = await ouvre("admin"); ok(/👤 Morceau client/.test(await txt(p, K)), "Alexis : le choix du client est signalé"); await p.click("#jxsons").catch(() => {}); await dort(500); ok(sons && sons.finale.titre === "Reco finale", "sons habituels : la préconisation, jamais le choix du client");
  await modif(p, K); ok(/Ta préconisation : Reco gant/.test(await p.textContent(".jx-pc")), "Alexis : sa préconisation est affichée"); await p.screenshot({ path: SORTIE + "/preco-alexis.png" }); await p.click("[data-prec]"); await dort(1400); ok(m12.mus[K].titre === "Reco gant" && m12.pre.finale, "Alexis : reprise en un geste, le reste ne bouge pas");
  await p.evaluate(() => document.querySelector("#jxinv").click()); await p.waitForSelector(".j12i .q svg"); ok(/#t=0123456789abcdef$/.test(await p.textContent(".j12i .u")), "espace : lien invité de la télécommande"); await p.screenshot({ path: SORTIE + "/invite-espace.png" }); await p.click(".j12i .x");
  ok(!er.length, "aucune erreur " + er.join(" | ")); await n.close(); process.exit(rate ? 1 : 0); })().catch(e => { console.log("❌", e.message.slice(0, 500)); process.exit(1); });
