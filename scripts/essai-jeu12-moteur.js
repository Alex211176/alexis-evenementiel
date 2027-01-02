/* Essai du déroulé du jeu des 12 mois : node scripts/essai-jeu12-moteur.js */
const A = require("assert"), J = require("../docs/album/jeu12-moteur.js");
const p = (t, q, r) => A.strictEqual(J.personnaliser(t, q), r);
p("un souvenir avec la personne fêtée", "Alexis", "un souvenir avec Alexis"); p("trois qualités de la personne fêtée", "Alexis", "trois qualités d'Alexis");
p("un conseil à la personne fêtée", "les mariés", "un conseil aux mariés"); p("le même mois que la personne fêtée", "Alexis", "le même mois qu'Alexis"); p("La personne fêtée danse", "le marié", "Le marié danse"); p("de la personne fêtée", "Léa et Tom", "de Léa et Tom"); p("à la personne fêtée", "Laura", "à Laura"); p("x", "", "x");
const d = { fiche: { titre: "Test" }, jeux: { m12: { reglages: { perso: "Alexis", occasion: "Anniversaire" }, cadeaux: ["Une plante"], cal: J.MOIS.map((m, i) => ({ o: "Objet " + i, g: ["Gage A" + i, "Imiter la personne fêtée " + i] })),
  mus: { "o|Objet 0": { p: "/o0.mp3", d: 3 }, course: { mode: "alternance", l: [{ p: "/c1.mp3" }, { p: "/c2.mp3" }] }, "g|Gage A0": { liste: { n: 30 }, l: Array.from({ length: 30 }, (_, i) => ({ p: "/l" + i })) }, gage: { p: "/gd.mp3" }, finale: { dz: 5, titre: "Champions" } } } } };
const jeu = J.jeuDepuis(d, { gages: [{ nom: "Chanter pour la personne fêtée", def: true }, { nom: "Gage A3", def: true }, { nom: "Osé", pub: "Adulte" }] });
A.deepStrictEqual(jeu.bloque, []); A(jeu.dore); A.strictEqual(jeu.manches[1].g[1], "Imiter Alexis 1"); A.strictEqual(jeu.gages.length, 2);
let t = 100; const P = new J.Partie(jeu), O = new J.Orchestre(jeu, null, x => x !== "/l3", () => .1);
A.strictEqual(O.contexte(P), null); P.suivant(t); A.strictEqual(P.phase, "ACCUEIL"); A(!P.attente);
P.suivant(t); A.strictEqual(P.phase, "ANNONCE"); P.suivant(t); A.strictEqual(P.phase, "COURSE"); A.strictEqual(O.tirer(O.contexte(P), P.i).p, "/o0.mp3");
A.strictEqual(P.vue(t + 5).chrono.t, 5); P.basculerPause(t + 5); A.strictEqual(P.temps(t + 50), 5); P.basculerPause(t + 60); A.strictEqual(P.temps(t + 62), 7);
P.suivant(t + 70); A.strictEqual(P.phase, "ELIMINATION"); A.strictEqual(P.temps(t + 99), 15); P.retour(t + 200); A.strictEqual(P.phase, "COURSE"); A.strictEqual(P.temps(t + 201), 16); P.suivant(t + 210);
P.prenom("Léa", t); A.strictEqual(P.phase, "ELIMINATION"); P.photo("ph1", t); A.strictEqual(P.phase, "GAGE");
const g = O.tirer(O.ctxGage(P, 1), 0); A(/^\/l/.test(g.p) && g.p !== "/l3"); A.strictEqual(O.tirer(O.ctxGage(P, 1), 0).p, g.p); A.strictEqual(O.tirer(O.ctxGage(P, 2), 0).p, "/gd.mp3");
const h = P.tirer(() => .9); A.strictEqual(h.t, "Chanter pour Alexis"); A(P.proposer(h.t, h.o, t)); A(!P.retenu); A(P.gage(3, t)); A.strictEqual(P.m.choix, 3); A(!P.gage(3, t)); A(P.gage(1, t));
P.suivant(t); A.strictEqual(P.phase, "TRANSITION"); P.suivant(t); P.suivant(t); A.strictEqual(P.i, 1); A.strictEqual(O.tirer(O.contexte(P), 1).p, "/c2.mp3");
const Q = new J.Partie(jeu, JSON.parse(JSON.stringify(P.sauver()))); A.strictEqual(Q.phase, "COURSE"); A.strictEqual(Q.manches[0].perdant, "Léa"); A.strictEqual(Q.temps(t + 9), 9);
let n = 0; while(!Q.termine && n++ < 99){ if(Q.phase === "GAGE") Q.gage(1, t); const av = Q.prochain(t); Q.suivant(t); A.strictEqual(Q.libelle().slice(0, 6), av.slice(0, 6)); if(Q.phase === "FINALE" && !Q.termine) Q.prenom("Tom", t); }
A(Q.termine); A.strictEqual(Q.gagnant, "Tom"); A(Q.manches.every(m => m.jouee && m.choix)); A(!Q.suivant(t));
const M = J.morceaux(jeu); A.strictEqual(M.l.length, 1 + 2 + 12 + 1); A.deepStrictEqual(M.sans, ["Finale : Champions"]); A(M.vides.includes("Accueil et règle"));
/* objet seul, sans récapitulatif ; compte à rebours */
const s = JSON.parse(JSON.stringify(d)); Object.assign(s.jeux.m12.reglages, { contenu: "Objet seul", recap: "Non", chrono: "Compte à rebours", duree: "30" }); const js = J.jeuDepuis(s, {}), S = new J.Partie(js); n = 0; const vu = new Set(); while(!S.termine && n++ < 99){ S.suivant(t); vu.add(S.phase); }
A(S.termine); A(!vu.has("GAGE") && !vu.has("TRANSITION")); const T = new J.Partie(js); T.suivant(0); T.suivant(0); T.suivant(0); T.plus(30, 40); A.strictEqual(T.duree, 70);
A(J.jeuDepuis({ jeux: {} }, null).bloque.length === 1);
/* ✎ changer en direct */
{ const E = new J.Partie(jeu), OE = new J.Orchestre(jeu); E.suivant(0); E.suivant(0); E.suivant(0); A.strictEqual(E.phase, "COURSE"); const av = OE.tirer(OE.contexte(E), 0), obj = E.m.objet; A(E.modifier(0, "o", "Un clou", "", 50)); A.strictEqual(E.temps(53), 3); A.strictEqual(E.m.objet, "Un clou"); A.notStrictEqual(OE.contexte(E).k, "0:course");
  E.retour(60); A.strictEqual(E.m.objet, obj); A.strictEqual(OE.contexte(E).k, "0:course"); A.strictEqual(OE.tirer(OE.contexte(E), 0).p, av.p); A(E.modifier(5, "g2", "Danser", "", 60)); A.strictEqual(E.manches[5].g[1], "Danser"); A.strictEqual(OE.ctxGage(E, 2, 5).k, "5:g2:danser"); A(!E.modifier(5, "g2", "Danser", "", 60)); A(!E.modifier(5, "o", " ", "", 60));
  E.manches[0].jouee = true; A(!E.modifier(0, "o", "Autre", "", 60)); }
{ const Q = new J.Partie(P.jeu); Q.attente = false; let t = 0; while(Q.phase !== "GAGE") Q.suivant(++t); while(Q.phase !== "COURSE") Q.suivant(++t); const v = Q.ver;   // photo de janvier arrivée pendant la course de février
  A.ok(Q.photoDe("tard", 0, t)); A.strictEqual(Q.manches[0].photo, "tard"); A.strictEqual(Q.manches[1].photo, ""); A.strictEqual(Q.phase, "COURSE"); A.strictEqual(Q.ver, v); Q.retour(t); Q.retour(t); A.strictEqual(Q.manches[0].photo, "tard"); }
console.log("✅ Déroulé du jeu : tout est bon");
