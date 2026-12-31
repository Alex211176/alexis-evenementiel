/* 🔗 Liens questionnaire ↔ moments musicaux (onglet Musique)
   - Moments « horaires » : leur heure est celle d'une question du questionnaire (une seule valeur, dans j.rep) ;
     modifier l'heure d'un côté la change de l'autre, et les moments sont rangés par heure (récap + playlist M3U).
   - Moments « présence » : traditions et jeux, ajoutés quand le client répond Oui, placés près du moment choisi.
   Un moment lié porte m.lien = id ; les autres moments gardent la place donnée avec ↑ ↓. */
window.LIENS_MUS = (() => {
  const T = [   // id, question horaire, ordre à heure égale, reconnaissance du nom, nom proposé (selon le type de fête)
    { id: "mairie_e", h: "mairie_h", o: 0, re: /^mairie.*entr/i, l: () => "Mairie : entrée" },
    { id: "mairie_s", h: "mairie_h", o: 20, re: /^mairie.*sorti/i, l: () => "Mairie : sortie" },
    { id: "eglise_e", h: "eglise_h", o: 0, re: /^[ée]glise.*entr/i, l: () => "Église : entrée" },
    { id: "eglise_s", h: "eglise_h", o: 45, re: /^[ée]glise.*sorti/i, l: () => "Église : sortie" },
    { id: "laique_e", h: "laique_h", o: 0, re: /^c[ée]r[ée]monie( la[ïi]que)?\s*:?\s*entr/i, l: () => "Cérémonie laïque : entrée" },
    { id: "laique_s", h: "laique_h", o: 40, re: /^c[ée]r[ée]monie( la[ïi]que)?\s*:?\s*sorti/i, l: () => "Cérémonie laïque : sortie" },
    { id: "install", h: "install_h", o: 0, re: /^installation/i, l: () => "Installation du matériel" },
    /* photos cochées dans le questionnaire : le moment existe même sans heure (pour ne pas l'oublier) */
    { id: "couple", h: "couple_h", o: 0, re: /^photos de vous/i, l: () => "Photos de vous", si: r => photoQ(r, "Photos de vous") },
    { id: "groupe", h: "groupe_h", o: 0, re: /^photos de groupe/i, l: () => "Photos de groupe", si: r => photoQ(r, "Photos de groupe") },
    { id: "apero", h: "vh_deb", o: 0, re: /arriv[ée]e des invit|ap[ée]ritif|vin d.honneur/i, l: () => "Arrivée des invités / apéritif" },
    { id: "entree", h: "entree_h", o: 0, re: /entr[ée]e (des mari[ée]s|de la personne|dans la salle)/i, l: t => t === "mariage" ? "Entrée des mariés dans la salle" : t === "anniv" ? "Entrée de la personne fêtée" : "Entrée dans la salle" },
    { id: "table", h: "table_h", o: 5, re: /entr[ée]e des plats|ouverture du buffet|passage [àa] table|d[ée]but du repas/i, l: () => "Repas - Passage à table" },
    { id: "discours", h: "discours_h", o: 0, re: /discours/i, l: () => "Discours" },
    /* seule l'arrivée du dessert suit l'heure du questionnaire ; bougies, coupe, bouteille… sont des moments libres (heure propre) */
    { id: "gateau", h: "gateau_h", o: 0, re: /arriv[ée]e du (dessert|g[âa]teau)|pi[èe]ce mont[ée]e|^repas - dessert/i, l: () => "Repas - Dessert" },
    { id: "bal", h: "bal_h", o: 0, re: /ouverture de (bal|la soir)|premi[èe]re danse/i, l: t => t === "mariage" ? "Ouverture de bal (première danse)" : "Ouverture de la soirée dansante" },
    { id: "fin", h: "fin", o: 0, re: /derni[èe]re chanson/i, l: () => "Dernière chanson de la soirée" } ];
  const ch = j => ((j.jeux || {}).choix || {});
  const photoQ = (r, o) => r.photos === "Oui" && [].concat(r.photos_quoi || []).some(x => String(x).startsWith(o));
  const P = [   // id, réponse qui l'ajoute, nom, reconnaissance, question « à quel moment » éventuelle
    { id: "bouquet", si: (r) => r.trad_bouquet === "Oui", l: "Lancer du bouquet", re: /bouquet/i, ap: "bal", d: 40 },
    { id: "jarretiere", si: (r) => r.trad_jarretiere === "Oui", l: "Lancer de la jarretière", re: /jarreti/i, ap: "bal", d: 45 },
    { id: "saucisson", si: (r) => r.trad_saucisson === "Oui", l: "Lancer du saucisson", re: /saucisson/i, ap: "table", d: 50 },
    { id: "bouteille", si: (r) => r.trad_bouteille === "Oui", l: "Course à la bouteille de vin", re: /course.*bouteille/i, ap: "table", d: 70 },
    { id: "ruban", si: (r) => r.trad_ruban === "Oui", l: "Jeu du ruban", re: /ruban/i, ap: "gateau", d: 10 },
    { id: "chaussure", si: (r) => r.trad_chaussure === "Oui", l: "Jeu de la chaussure", re: /chaussure/i, ap: "gateau", d: 15 },
    { id: "binomes", si: (r, j) => r.binomes === "Oui" || ch(j).bin === "oui", l: "Jeu des binômes", re: /bin[ôo]mes/i, m: "bin_moment" },
    { id: "m12", si: (r, j) => r.m12 === "Oui" || ch(j).m12 === "oui", l: "Jeu des 12 mois", re: /12 mois/i },
    { id: "blind", si: (r) => r.blind === "Oui", l: "Blind test", re: /blind/i },
    { id: "bingo", si: (r) => r.bingo === "Oui", l: "Bingo Disco", re: /bingo/i, m: "bingo_moment" },
    { id: "karaoke", si: (r) => r.karaoke === "Oui", l: "Karaoké", re: /karaok/i, m: "kara_moment" },
    { id: "prepa", si: r => photoQ(r, "Préparatifs"), l: "Photos des préparatifs", re: /pr[ée]paratifs/i },
    { id: "defis", si: (r, j) => ch(j).defis === "oui", l: "Défis photo", re: /d[ée]fis? photo/i },
    { id: "missions", si: (r, j) => ch(j).missions === "oui" && !(j.masq || []).includes("missions"), l: "Missions photo", re: /missions? photo/i },
    { id: "portrait", si: (r, j) => ch(j).portrait === "oui" && !(j.masq || []).includes("portrait"), l: "Portrait-robot (révélation)", re: /portrait/i },
    { id: "revel", si: (r, j) => ch(j).revel === "oui", l: "Révélation photos", re: /r[ée]v[ée]lation (des )?photos?/i },
    /* 🎆 soirée du 31 décembre : minuit est toujours là, musique à lancer toute seule (réglages : programmer.js) */
    { id: "nouvelan", si: (r, j) => /-12-31$/.test((j.fiche || {}).date || ""), l: "Nouvelle année", re: /nouvel(le)? an(n[ée]e)?\b|jour de l.an/i, hd: "J+1 00:00", pg: { on: true, avec: "vdj" } },
    { id: "enf", si: (r) => r.enfants === "Oui", l: "Animations enfants", re: /animations? enfants/i, m: "enf_moment" } ]
    /* jeux secrets (jeu des différences…) : un moment dès que le client dit oui */
    .concat(Object.keys(window.SECRETS || {}).map(g => ({ id: "s_" + g, si: (r, j) => ch(j)[g] === "oui", l: window.SECRETS[g].t, re: new RegExp(window.SECRETS[g].t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i") })));
  /* « à quel moment » → près de quel moment horaire */
  const QUAND = [[/vin d.honneur|ap[ée]ritif/i, "apero", 30], [/d[ée]but du repas/i, "table", 10], [/entre les plats/i, "table", 60], [/dessert/i, "gateau", -5], [/apr[èe]s le repas|d[ée]but de soir|en soir[ée]e/i, "bal", 45], [/fin de soir/i, "fin", -30]];
  /* heure avec jour : « 21:00 » (jour J ; avant 8 h = la nuit suivante), « J-1 21:00 » (veille), « J+1 01:30 » (lendemain), « J+0 06:00 » (matin du jour J) */
  const DJ = v => { const m = String(v || "").match(/^(?:J([+-]\d)\s+)?(\d{1,2})[:h](\d{2})/); return m ? { j: m[1] != null ? +m[1] : null, h: m[2].padStart(2, "0") + ":" + m[3] } : { j: null, h: "" }; };
  const min = v => { const d = DJ(v); if(!d.h) return null; let n = +d.h.slice(0, 2) * 60 + +d.h.slice(3); if(d.j != null) return n + d.j * 1440; if(n < 8 * 60) n += 24 * 60; return n; };
  /* un seul champ date + heure (datetime-local), stocké relativement au jour J : « 21:00 », « J-1 21:00 », « J+1 01:30 » */
  let BASE = "";   /* date de l'événement (AAAA-MM-JJ) ; LIENS_MUS.jour(date) */
  const jour = d => { BASE = /^\d{4}-\d\d-\d\d$/.test(d || "") ? d : ""; };
  const base0 = () => BASE || new Date().toISOString().slice(0, 10);
  const ajoutJ = (d, k) => { const x = new Date(d + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() + k); return x.toISOString().slice(0, 10); };
  const versLocal = v => { const d = DJ(v), n = min(v); if(n == null) return ""; const j = d.j != null ? d.j : n >= 1440 ? 1 : 0; return ajoutJ(base0(), j) + "T" + d.h; };
  /* ancienne saisie en deux champs (date + heure) : réunies pour l'affichage */
  const avecDate = (v, d) => { const x = DJ(v); if(!x.h || x.j != null || !/^\d{4}-\d\d-\d\d$/.test(d || "")) return v; const k = Math.round((new Date(d + "T12:00:00Z") - new Date(base0() + "T12:00:00Z")) / 864e5); return k === 0 ? v : "J" + (k < 0 ? "" : "+") + k + " " + x.h; };
  const dtHtml = (attrs, v, dis) => `<input type="datetime-local" class="dtg" ${attrs || ""} value="${versLocal(v)}"${dis || ""} aria-label="Date et heure">`;
  const dtVal = el => { const v = el.value; if(!v) return ""; const [d, h] = v.split("T"), hh = h.slice(0, 5); let j = Math.round((new Date(d + "T12:00:00Z") - new Date(base0() + "T12:00:00Z")) / 864e5);
    if(Math.abs(j) > 2) return +hh.slice(0, 2) >= 8 ? hh : "J+1 " + hh;   /* l'iPhone propose la date du jour : une date loin de la fête = une heure du jour J */
    return j === 0 && +hh.slice(0, 2) >= 8 ? hh : "J" + (j < 0 ? "" : "+") + j + " " + hh; };
  const dtTxt = v => { const d = DJ(v), n = min(v); if(n == null) return ""; const j = d.j != null ? d.j : n >= 1440 ? 1 : 0; return (j < 0 ? "veille " : j > 0 ? "lendemain " : "") + d.h.replace(":", "h"); };
  /* « AAAA-MM-JJTHH:MM » (révélation photos) → minutes depuis minuit du jour J, et l'inverse en heure de moment */
  const duJour = (v, date) => { const m = String(v || "").match(/^(\d{4}-\d\d-\d\d)T(\d\d):(\d\d)/); return m && /^\d{4}-\d\d-\d\d$/.test(date || "") ? Math.round((new Date(m[1] + "T12:00:00Z") - new Date(date + "T12:00:00Z")) / 864e5) * 1440 + +m[2] * 60 + +m[3] : null; };
  const lien = id => T.find(x => x.id === id) || P.find(x => x.id === id);
  const parH = h => T.filter(x => x.h === h);
  const heureDe = (rep, id) => { const t = T.find(x => x.id === id); return t ? min(rep[t.h]) : null; };
  const cle = (m, rep) => { if((!m.lien || P.some(p => p.id === m.lien)) && m.h){ const n = min(m.h); if(n != null) return n; }   /* moment libre avec sa propre heure */
    const t = T.find(x => x.id === m.lien); if(t){ const n = min(rep[t.h]); return n == null ? null : n + t.o / 100; }
    const p = P.find(x => x.id === m.lien); if(!p) return null;
    const q = p.m ? [].concat(rep[p.m] || [])[0] : "", w = q && QUAND.find(([re]) => re.test(q)), ap = w ? w[1] : p.ap, d = w ? w[2] : p.d;
    if(!ap) return null; const n = heureDe(rep, ap); return n == null ? null : n + (d || 0); };
  /* rangement : les moments qui ont une heure par heure ; les autres restent juste après le moment qui les précède */
  const trier = (J, rep) => { let prev = -1; const K = J.moments.map((m, i) => { const c = cle(m, rep); if(c != null){ prev = c; return [c, 0, i]; } return [prev, 1, i]; });
    const avant = J.moments.map(m => m.l).join("|"); J.moments = K.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]).map(k => J.moments[k[2]]);
    return avant !== J.moments.map(m => m.l).join("|"); };
  /* rattache les moments existants, ajoute / retire les traditions et jeux selon les réponses, puis range */
  const lier = j => { const J = (j.jeux || {}).musique; if(!J || !Array.isArray(J.moments)) return false; const rep = j.rep || {}; let ch = false;
    J.moments.forEach(m => { if(m.libre) return; if(m.lien && !T.some(t => t.id === m.lien) && !P.some(p => p.id === m.lien)){ delete m.lien; ch = true; }   /* lien retiré (ex. bougies) : le moment devient libre */ if(m.lien && T.some(t => t.id === m.lien)){ const y = T.find(t => t.re.test(m.l)); if(y && y.id !== m.lien){ m.lien = y.id; ch = true; } return; } if(m.lien) return; const x = T.find(t => t.re.test(m.l)) || P.find(p => p.re.test(m.l)); if(x){ m.lien = x.id; ch = true; } });
    /* toute heure remplie dans le questionnaire = un moment du déroulé (sauf s'il a été retiré : J.sans) */
    const sans = J.sans = J.sans || [], typ = typeof QTYPE === "function" ? QTYPE((j.fiche || {}).type) : "";
    T.forEach(t => { const v = rep[t.h]; if((min(v) == null && !(t.si && t.si(rep))) || J.moments.some(m => m.lien === t.id) || sans.includes(t.id)) return;
      if(t.id.endsWith("_s") && !J.moments.some(m => m.lien === t.id.replace(/_s$/, "_e"))) return;   // la sortie de cérémonie suit son entrée
      J.moments.push({ l: t.l(typ), t: [], lien: t.id, auto: true }); ch = true; });
    P.forEach(p => { const has = J.moments.find(m => m.lien === p.id), oui = p.si(rep, j);
      if(oui && !has && !sans.includes(p.id)){ J.moments.push(Object.assign({ l: p.l, t: [], lien: p.id, auto: true }, p.hd ? { h: p.hd } : {}, p.pg ? { pg: Object.assign({}, p.pg) } : {})); ch = true; }
      if(p.id === "revel" && oui){ const m = J.moments.find(x => x.lien === "revel"), v = String(((j.jeux || {}).revel || {}).heure || ""), n = duJour(v, (j.fiche || {}).date), k = n == null ? 0 : Math.floor(n / 1440), h = n == null || Math.abs(k) > 2 ? "" : "J" + (k < 0 ? "" : "+") + k + " " + v.slice(11, 16); if(m && h && min(m.h) !== n){ m.h = h; ch = true; } }   /* ✨ le moment suit l'heure de la révélation */
      if(!oui && has && has.auto && !has.t.length && [rep["trad_" + p.id], rep[p.id]].includes("Non")){ J.moments.splice(J.moments.indexOf(has), 1); ch = true; } });
    J.moments.forEach(m => { if(m.h != null && T.some(t => t.id === m.lien)){ delete m.h; ch = true; } });
    /* repas en moments « Repas - Passage à table / Entrée / Plat / Fromage / Dessert » (une fois ; l'ancien « déroulé du repas » devient le commentaire du passage à table) */
    if(!J.repasV1){ J.repasV1 = true; ch = true; const n = s => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      J.moments.forEach(m => { if(m.lien === "gateau" && /^dessert : arriv/i.test(n(m.l))) m.l = "Repas - Dessert";
        if(m.lien === "table" && /^(entree des plats|debut du repas|passage a table)$/.test(n(m.l))) m.l = "Repas - Passage à table";
        if(!m.lien && /^(plat|plat principal)$/.test(n(m.l))) m.l = "Repas - Plat"; });
      const tb = J.moments.findIndex(m => m.lien === "table"), der = String(rep.repas_der || "").trim();
      if(tb >= 0){ if(der && !J.moments[tb].c) J.moments[tb].c = der;
        const voulus = ["Repas - Entrée", "Repas - Plat"].concat(/fromage/i.test(der) ? ["Repas - Fromage"] : []);
        let at = tb + 1; voulus.forEach(l => { if(J.moments.some(m => n(m.l) === n(l))){ at = J.moments.findIndex(m => n(m.l) === n(l)) + 1; return; } J.moments.splice(at++, 0, { l, t: [], perso: true }); }); } }   /* chaque plat juste après le précédent */
    { const d = J.moments.find(m => m.lien === "discours"), t = String(rep.discours || "").trim(); if(d && t && !d.c && !J.discoursRepris){ d.c = t; J.discoursRepris = true; ch = true; } }   /* « Qui prend la parole ? » devient le commentaire du moment Discours */   /* moment lié au questionnaire : son heure est celle du questionnaire, jamais une copie */
    J.moments.forEach(m => { if(!m.id){ m.id = Math.random().toString(36).slice(2, 10); ch = true; } });   /* identifiant stable (étoiles) */
    return trier(J, rep) || ch; };
  /* depuis le questionnaire : « 🎵 Musique associée » crée le ou les moments de cette heure */
  const present = (j, h) => { const J = (j.jeux || {}).musique; return !!J && parH(h).every(t => J.moments.some(m => m.lien === t.id)); };
  const ajoute = (j, h, typ) => { j.jeux = j.jeux || {}; const J = j.jeux.musique = j.jeux.musique || window.MUSIQUE.neuf(j);
    parH(h).forEach(t => { if(!J.moments.some(m => m.lien === t.id)){ const m = J.moments.find(x => !x.lien && t.re.test(x.l)); if(m) m.lien = t.id; else J.moments.push({ l: t.l(typ), t: [], lien: t.id }); } });
    lier(j); return J; };
  /* enregistre la musique (même format que l'onglet Musique) */
  const enreg = (E, j, resume) => E.call({ action: "espjeu", album: E.G, pw: E.pw, g: "musique", data: j.jeux.musique, resume: resume || "musique : ordre selon les horaires", who: (j.fiche || {}).prenoms || "" });
  const horaires = T.map(t => t.h).filter((h, i, a) => a.indexOf(h) === i);
  const reponses = P.flatMap(p => [p.m, "trad_" + p.id, p.id]).concat(["binomes", "m12", "blind", "bingo", "karaoke"]).filter(Boolean);
  /* groupes de la liste d'invités (pour les photos de groupe) : [[groupe, nombre], …] */
  const groupesPhoto = j => { const L = (((j.jeux || {}).inv || {}).liste) || [], n = {}; L.forEach(x => [x.g].concat(x.gx || []).filter(Boolean).forEach(g => n[g] = (n[g] || 0) + 1)); return Object.entries(n).sort((a, b) => b[1] - a[1]); };
  return { duJour, groupesPhoto, T, P, min, DJ, jour, avecDate, dtHtml, dtVal, dtTxt, lien, parH, cle, trier, lier, present, ajoute, enreg, horaires, reponses };
})();
