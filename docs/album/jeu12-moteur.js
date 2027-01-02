/* 📅 Jeu des 12 mois : règles et déroulé, sans écran ni son (essai : scripts/essai-jeu12-moteur.js).
   Pour chaque mois : ANNONCE -> COURSE -> ELIMINATION -> GAGE (choix, puis retenu) -> TRANSITION.
   Au 12e mois : on fête d'abord le gagnant (FINALE), puis il choisit le dernier gage.
   L'heure est toujours donnée par l'appelant (en secondes) : la partie se rejoue à l'identique dans les essais. */
(function(racine){ "use strict";
const MOIS = ["Janvier", "Février", "Mars", "Avril", "Mai", "Juin", "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"];
const EMOJIS = ["❄️", "💘", "🍀", "🐣", "🌷", "☀️", "🎆", "🏖️", "🍂", "🎃", "🍁", "🎄"];
const SAISONS = ["#3A86FF", "#E63973", "#2A9D8F", "#06A77D", "#E56BA0", "#F2A007", "#F77F00", "#E76F51", "#BC6C25", "#D9480F", "#8D5524", "#1D3557"];
const THEMES = { "Disco": ["#7B2CBF", "#FFD60A"], "Mariage": ["#B76E79", "#F4D9D0"], "Noël": ["#B3001B", "#E9C46A"], "Anniversaire": ["#D4AF37", "#F5D78E"] };
const REGLE = "13 joueurs montent sur scène. À chaque mois, un objet à rapporter : le dernier revenu est éliminé et fait un gage. Après les 12 mois, le 13e joueur gagne et repart avec son cadeau.";
const propre = t => String(t == null ? "" : t).replace(/\s+/g, " ").trim();
const cle = t => propre(t).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/’/g, "'");
const copie = x => JSON.parse(JSON.stringify(x));

/* « la personne fêtée » -> son prénom, avec les élisions (d'Alexis, qu'Alexis, aux mariés, du marié) */
function personnaliser(texte, personne){
  const p = propre(personne); if(!texte || !p) return texte || "";
  const a = p.match(/^(les|le|la|l['’])\s*(.+)$/i), art = a && (/^l['’]$/i.test(a[1]) || /\s/.test(p)) ? a[1].toLowerCase().replace("’", "'") : "", nom = art ? a[2] : p, voy = /^[aàâäeéèêëiîïoôöuùûüyœæh]/i.test(nom);
  return String(texte).replace(/(^|[^\p{L}])(?:(de|à|que)\s+)?(l)a personne fêtée(?!\p{L})/giu, (tout, avant, prep, l) => {
    const d = (prep || "").toLowerCase(), maj = (prep || l)[0]; let g;
    if(art === "les") g = ({ "de": "des", "à": "aux", "que": "que les" }[d] || "les") + " " + nom;
    else if(art === "le") g = ({ "de": "du", "à": "au", "que": "que le" }[d] || "le") + " " + nom;
    else if(art) g = (d ? d + " " : "") + (art === "l'" ? "l'" : "la ") + nom;
    else if(voy && d === "de") g = "d'" + nom; else if(voy && d === "que") g = "qu'" + nom; else g = (d ? d + " " : "") + nom;
    return avant + (maj === maj.toUpperCase() ? g[0].toUpperCase() + g.slice(1) : g); }); }

/* le jeu tel qu'il est rempli dans l'espace (jeux.m12) ; alertes = ce qui manque, dit simplement */
function jeuDepuis(d, cat){
  const m12 = (d.jeux || {}).m12 || {}, R = m12.reglages || {}, f = d.fiche || {}, cal = m12.cal || [], bloque = [], alertes = [];
  const personne = propre(R.perso || (R.gens || []).map(g => g.n).filter(Boolean).join(" et ")), p = t => personnaliser(propre(t), personne);
  const avecO = R.contenu !== "Gage seul", avecG = R.contenu !== "Objet seul", nb = R.choix === "1 seul gage" ? 1 : 2;
  if(cal.length !== 12) bloque.push("Le calendrier des 12 mois n'est pas encore rempli dans l'espace.");
  const th = R.theme || (["Anniversaire", "Mariage"].includes(R.occasion) ? R.occasion : "Saisons"), T = th === "Personnalisé" ? [R.c1 || "#7B2CBF", R.c2 || "#FFD60A"] : THEMES[th];
  const manches = MOIS.map((mois, i) => { const c = cal[i] || {}, o = avecO ? propre(c.o) : "", g = avecG ? (c.g || []).map(propre).filter(Boolean).slice(0, nb) : [];
    if(cal.length === 12){ if(avecO && !o) bloque.push(mois + " : pas d'objet."); if(avecG && !g.length) bloque.push(mois + " : pas de gage."); else if(avecG && g.length < nb) alertes.push(mois + " : un seul gage."); }
    return { mois, emoji: EMOJIS[i], coul: T ? T[0] : SAISONS[i], oo: o, objet: p(o), go: g, g: g.map(p), choix: 0, has: "", hasO: "", perdant: "", photo: "", jouee: false }; });
  const cadeau = (m12.cadeaux || []).concat((m12.plus || {}).cadeaux || []).map(p).filter(Boolean).join(" · ");
  if(!cadeau && R.cadeau !== "Ligne vide à remplir") alertes.push("Aucun cadeau choisi : rien ne s'affichera en finale.");
  const pub = R.public === "Adultes", objets = ((cat || {}).objets || []).filter(x => (pub || x.pub !== "Adulte") && (!x.occ || x.occ === "Toutes" || x.occ === R.occasion)).map(x => ({ o: propre(x.nom), t: p(x.nom), def: !!x.def })), gages = ((cat || {}).gages || []).filter(x => (pub || x.pub !== "Adulte") && (!x.occ || x.occ === "Toutes" || x.occ === R.occasion) && x.type !== "Dans l'année").map(x => ({ o: propre(x.nom), t: p(x.nom), def: !!x.def }));
  return { titre: propre(R.titre) || propre(f.titre) || "Le jeu des 12 mois", sous: propre(R.sous), regle: propre(R.regle) || REGLE, cadeau, date: propre(f.date), evt: propre(f.titre), dore: th === "Anniversaire", accent: T ? T[1] : "",
    minuteur: R.chrono === "Compte à rebours", duree: Math.min(600, Math.max(10, +R.duree || 60)), recap: R.recap !== "Non", manches, gages, objets, personne, avecO, avecG, mus: m12.mus || {}, bloque, alertes }; }

const ETAT = ["phase", "retenu", "i", "ecoule", "ref", "duree", "pause", "gagnant", "photoG", "manches", "attente"];
class Partie {
  constructor(jeu, etat){ this.jeu = jeu;
    Object.assign(this, { phase: "ACCUEIL", retenu: false, i: 0, ecoule: 0, ref: null, duree: jeu.duree, pause: false, gagnant: "", photoG: "", manches: copie(jeu.manches), attente: true, ver: 1, hist: [] }, etat || {}); }
  get m(){ return this.manches[this.i]; }
  get derniere(){ return this.i >= this.manches.length - 1; }
  get termine(){ return this.phase === "FINALE" && this.m.jouee; }
  get dernierGage(){ return this.phase === "GAGE" && this.derniere; }
  texteGage(n){ return n === 3 ? this.m.has : this.m.g[n - 1] || ""; }
  sauver(){ return copie(Object.assign(this.cliche(), { ver: this.ver, hist: this.hist })); }
  cliche(){ const o = {}; ETAT.forEach(k => o[k] = this[k]); return copie(o); }
  /* geste annulable : l'état d'avant est gardé, chrono figé à l'instant du geste */
  geste(now){ const c = this.cliche(); if(c.ref != null){ c.ecoule = this.temps(now); c.marche = 1; c.ref = null; } this.hist.push(c); this.hist = this.hist.slice(-40); }
  temps(now){ return this.ecoule + (this.ref != null ? Math.max(0, now - this.ref) : 0); }
  stop(now){ this.ecoule = this.temps(now); this.ref = null; }
  change(){ this.ver++; return true; }
  va(phase){ this.phase = phase; this.retenu = false; this.pause = false; }
  annonce(i){ this.i = i; this.ecoule = 0; this.ref = null; this.duree = this.jeu.duree; this.va("ANNONCE"); }
  finManche(){ this.m.jouee = true; if(this.derniere) this.va("FINALE"); else if(this.jeu.recap) this.va("TRANSITION"); else this.annonce(this.i + 1); }
  apresElim(){ if(this.derniere) this.va("FINALE"); else if(this.m.g.length) this.va("GAGE"); else this.finManche(); if(this.phase === "FINALE" && !this.m.g.length) this.m.jouee = true; }
  avance(now){ const p = this.phase;
    if(p === "ACCUEIL") this.annonce(0);
    else if(p === "ANNONCE"){ if(this.m.objet){ this.va("COURSE"); this.ref = now; } else this.va("ELIMINATION"); }
    else if(p === "COURSE"){ this.stop(now); this.va("ELIMINATION"); }
    else if(p === "ELIMINATION") this.apresElim();
    else if(p === "GAGE") this.finManche();
    else if(p === "TRANSITION") this.annonce(this.i + 1);
    else if(p === "FINALE" && !this.m.jouee) this.va("GAGE"); }
  suivant(now){ if(this.attente){ this.attente = false; return this.change(); }   // 1er geste : la musique d'accueil part, rien ne saute
    if(this.termine) return false; this.geste(now); this.avance(now); return this.change(); }
  retour(now){ const c = this.hist.pop(); if(!c) return false; const marche = c.marche; delete c.marche; Object.assign(this, c); if(marche) this.ref = now; return this.change(); }
  gage(n, now){ if(this.phase !== "GAGE" || !this.texteGage(n) || (this.retenu && this.m.choix === n)) return false; this.geste(now); this.m.choix = n; this.retenu = true; return this.change(); }
  /* 🎲 autre gage : proposé en 3e choix, il ne part qu'au toucher du bouton 3 */
  proposer(t, o, now){ if(this.phase !== "GAGE" || !propre(t)) return false; this.geste(now); this.m.has = propre(t); this.m.hasO = propre(o || t); if(this.m.choix === 3){ this.m.choix = 0; this.retenu = false; } return this.change(); }
  tirer(hasard){ const pris = new Set(); this.manches.forEach(m => m.g.concat(m.has).forEach(x => x && pris.add(cle(x))));
    const L = this.jeu.gages.filter(x => !pris.has(cle(x.t))), D = L.filter(x => x.def), C = D.length ? D : L; return C.length ? C[Math.floor((hasard || Math.random)() * C.length)] : null; }
  /* ✎ changer en direct un objet (q = "o") ou un gage ("g1", "g2") d'un mois pas encore joué. Objet changé en pleine course : le chrono repart de zéro */
  modifier(i, q, t, o, now){ const m = this.manches[i]; t = propre(t).slice(0, 200); o = propre(o || t).slice(0, 200); if(!m || m.jouee || i < this.i || !t || !/^(o|g1|g2)$/.test(q)) return false; const n = q === "g2" && m.g.length ? 1 : 0;
    if(t === (q === "o" ? m.objet : m.g[n])) return false; this.geste(now);
    if(q === "o"){ m.oo = o; m.objet = t; if(i === this.i && this.phase === "COURSE"){ this.ecoule = 0; this.ref = this.pause ? null : now; this.duree = this.jeu.duree; } } else { m.go[n] = o; m.g[n] = t; } return this.change(); }
  basculerPause(now){ this.pause = !this.pause; if(this.phase === "COURSE"){ if(this.pause) this.stop(now); else this.ref = now; } return this.change(); }
  plus(s, now){ if(this.phase !== "COURSE" || !this.jeu.minuteur) return false; this.geste(now); const reste = this.duree - this.temps(now); this.duree += s + (reste < 0 ? -reste : 0); return this.change(); }
  rejouer(now){ if(!["COURSE", "ELIMINATION"].includes(this.phase)) return false; this.geste(now); this.annonce(this.i); return this.change(); }
  prenom(t, now){ t = propre(t).slice(0, 40); if(this.phase === "FINALE") this.gagnant = t; else if(["ELIMINATION", "GAGE", "TRANSITION"].includes(this.phase)) this.m.perdant = t; else return false; this.complet(now); return this.change(); }
  /* photo prise pour un mois précis (k = 0 à 11, ou "g" : le gagnant). Elle peut arriver en retard, le jeu a déjà avancé : elle rejoint son mois,
     ne fait pas perdre un « Suivant » touché au même moment (ver inchangé), et un Retour ne l'efface pas */
  photoDe(id, k, now){ const g = k === "g"; if(!g && !this.manches[k]) return false; [this, ...this.hist].forEach(x => { if(g) x.photoG = id; else x.manches[k].photo = id; }); if(!g && k === this.i) this.complet(now) && this.change(); return true; }
  photo(id, now){ if(this.phase === "FINALE") this.photoG = id; else if(["ELIMINATION", "GAGE", "TRANSITION"].includes(this.phase)) this.m.photo = id; else return false; this.complet(now); return this.change(); }
  complet(now){ if(this.phase === "ELIMINATION" && this.m.perdant && this.m.photo){ this.geste(now); this.avance(now); return true; } return false; }   // prénom et photo saisis : on passe au gage tout seul
  libelle(){ const m = this.m; return { ACCUEIL: "Accueil et règle du jeu", ANNONCE: "Annonce : " + m.mois, COURSE: "Course : " + m.objet, ELIMINATION: "Qui est le dernier ?",
    GAGE: this.retenu ? "Gage " + (m.choix === 3 ? "🎲" : m.choix) + " en cours" : this.dernierGage ? "Dernier gage : le gagnant choisit" : "Le gage : à choisir", TRANSITION: "Récapitulatif", FINALE: this.termine ? "Fin du jeu" : "Le gagnant, avant le dernier gage" }[this.phase]; }
  prochain(now){ if(this.attente) return "Accueil et règle du jeu"; if(this.termine) return ""; const q = new Partie(this.jeu, Object.assign(this.cliche(), { hist: [] })); q.avance(now); return q.libelle(); }
  vue(now){ const J = this.jeu; return { ver: this.ver, phase: this.phase, retenu: this.retenu, i: this.i, n: this.manches.length, m: copie(this.m), toutes: copie(this.manches), attente: this.attente, pause: this.pause, gagnant: this.gagnant, photoG: this.photoG,
    chrono: { t: this.temps(now), marche: this.ref != null, duree: this.duree, minuteur: J.minuteur }, titre: J.titre, sous: J.sous, regle: J.regle, cadeau: J.cadeau, accent: J.accent, dore: J.dore,
    libelle: this.attente ? "Prêt à démarrer" : this.libelle(), prochain: this.prochain(now), retour: this.hist.length > 0, termine: this.termine, dernierGage: this.dernierGage }; }
}

/* 🎵 quelle musique à quelle étape. choix = morceaux déjà tirés (un Retour retrouve le même), joues = déjà passés ce soir.
   dispo(p) dit si un morceau peut être joué maintenant : sans Internet, une liste ne tire que dans ce qui est gardé. */
const SONS = [["intro", "Accueil et règle"], ["annonce", "Annonce du mois"], ["elimination", "Qui est le dernier ?"], ["gage", "Gages sans musique"], ["transition", "Récapitulatif"], ["bonne", "Bonne réponse"], ["mauvaise", "Mauvaise réponse"]];
class Orchestre {
  constructor(jeu, etat, dispo, hasard){ this.jeu = jeu; this.choix = (etat || {}).choix || {}; this.joues = new Set((etat || {}).joues || []); this.dispo = dispo || (() => true); this.hasard = hasard || Math.random; }
  sauver(){ return { choix: this.choix, joues: [...this.joues] }; }
  contexte(P){ const m = P.m, i = P.i; if(P.attente) return null;
    switch(P.phase){ case "ACCUEIL": return { k: "accueil", e: ["intro"] }; case "ANNONCE": return { k: i + ":annonce", e: ["annonce"] }; case "COURSE": return this.ctxCourse(P, i);
      case "ELIMINATION": return { k: i + ":elim", e: ["elimination"], net: true }; case "GAGE": return P.retenu ? this.ctxGage(P, m.choix) : { k: i + ":gage", e: ["gage"] };
      case "TRANSITION": return { k: i + ":trans", e: ["transition"] }; } return { k: "finale", e: ["finale"] }; }
  /* objet ou gage changé en direct : autre clé, donc sa propre musique (et un Retour retrouve celle d'avant) */
  ctxCourse(P, i){ const o = P.manches[i].oo, x = this.jeu.manches[i]; return { k: i + ":course" + (x && x.oo !== o ? ":" + cle(o) : ""), e: ["o|" + o, "course"] }; }
  ctxGage(P, n, i){ i = i == null ? P.i : i; const m = P.manches[i], x = this.jeu.manches[i], g = m.go[n - 1] || ""; return n === 3 ? { k: i + ":g3:" + cle(m.has), e: ["g|" + m.hasO, "gage"] } : { k: i + ":g" + n + (x && (x.go[n - 1] || "") !== g ? ":" + cle(g) : ""), e: ["g|" + g, "gage"] }; }
  /* ce qui est prévu, sans rien tirer au sort d'avance */
  prevue(c, i){ const x = this.choix[c.k]; if(x) return x; const L = this.candidats(c.e, i); return !L.length ? null : L.length === 1 || L[0].ordre != null ? L[0] : { titre: "🎲 au hasard parmi " + L.length }; }
  candidats(e, i){ const M = this.jeu.mus;
    for(const k of e){ const x = M[k]; if(!x) continue; let L;
      if(k === "course"){ L = (x.l || []).filter(y => y && y.p); if(L.length && x.mode === "unique") L = [L[0]]; else if(L.length && x.mode !== "aleatoire") L = L.slice(i % L.length).concat(L.slice(0, i % L.length)).map((y, r) => Object.assign({ ordre: r }, y)); }
      else L = x.p ? [x] : (x.l || []).filter(y => y && y.p);
      if(L.length) return L; } return []; }
  tirer(c, i){ if(!c) return null; if(this.choix[c.k]) return this.choix[c.k];
    const L = this.candidats(c.e, i), D = L.filter(x => this.dispo(x.p)); if(!D.length) return L[0] || null;   // rien de gardé : l'appelant le dira
    let x; if(D[0].ordre != null) x = D[0]; else { const N = D.filter(y => !this.joues.has(y.p)), C = N.length ? N : D; x = C[Math.floor(this.hasard() * C.length)]; }
    return this.choix[c.k] = { p: x.p, titre: x.titre || String(x.p).split("/").pop(), artiste: x.artiste || "", d: +x.d || 0 }; }
}
/* tous les morceaux à garder pour jouer sans Internet ; une liste de tags en garde 12, répartis dans la liste */
function morceaux(jeu){ const M = jeu.mus, V = new Map(), sans = [], K = new Set(SONS.map(s => s[0]).concat("finale", "course")); jeu.manches.forEach(m => { if(m.oo) K.add("o|" + m.oo); m.go.forEach(g => K.add("g|" + g)); });
  const nom = k => k === "finale" ? "Finale" : k === "course" ? "Course" : (SONS.find(s => s[0] === k) || [0, k.slice(2)])[1];
  K.forEach(k => { const x = M[k]; if(!x) return; let L = x.p ? [x] : (x.l || []);
    L.filter(y => y && !y.p).concat(!x.p && !x.l ? [x] : []).forEach(y => sans.push(nom(k) + " : " + (y.titre || "morceau") + (y.artiste ? " · " + y.artiste : "")));
    L = L.filter(y => y && y.p); if(k !== "course" && L.length > 12){ const pas = L.length / 12; L = Array.from({ length: 12 }, (_, i) => L[Math.floor(i * pas)]); } L.forEach(y => V.set(y.p, { p: y.p, titre: y.titre || y.p.split("/").pop(), quoi: nom(k) })); });
  const vides = SONS.filter(s => !["bonne", "mauvaise"].includes(s[0])).concat([["finale", "Finale"]]).filter(s => !M[s[0]]).map(s => s[1]);
  const objets = jeu.manches.filter(m => m.oo && !M["o|" + m.oo]).length; if(objets && !((M.course || {}).l || []).length) vides.push("Course (" + objets + " objet" + (objets > 1 ? "s" : "") + ")");
  return { l: [...V.values()], sans, vides }; }

const api = { MOIS, EMOJIS, SONS, propre, cle, personnaliser, jeuDepuis, Partie, Orchestre, morceaux };
if(typeof module !== "undefined" && module.exports) module.exports = api; else racine.J12 = api;
})(typeof self !== "undefined" ? self : this);
