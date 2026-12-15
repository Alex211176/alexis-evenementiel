/* 🗓 Déroulé : récapitulatif lisible de la fête — heures, points clés, musiques, couleurs par étape.
   Construit à partir du questionnaire (j.rep) et des moments musicaux rangés (j.jeux.musique, voir liens.js). Imprimable (PDF). */
window.DEROULE = (() => {
  const PH = {   // étape : nom, couleur
    prep: ["Installation", "#7a7f87"], cer: ["Cérémonie", "#7b5ea7"], apero: ["Apéritif", "#3f8f5f"], repas: ["Repas", "#c7792b"],
    anim: ["Animations", "#c2477a"], soiree: ["Soirée dansante", "#3b6fb6"], fin: ["Fin", "#4a4f57"], secret: ["Surprise (privé)", "#a0522d"], mus: ["Moment musical", "#b8902f"] };
  const PHASE = { mairie_e: "cer", mairie_s: "cer", eglise_e: "cer", eglise_s: "cer", laique_e: "cer", laique_s: "cer", install: "prep", prepa: "apero", couple: "apero", groupe: "apero", apero: "apero", entree: "repas", table: "repas", discours: "repas",
    gateau: "repas", bougies: "repas", coupe: "repas", dbouteille: "repas", saucisson: "repas", bouteille: "repas", ruban: "repas", chaussure: "repas", binomes: "anim", m12: "anim", blind: "anim", bingo: "anim", karaoke: "anim",
    bal: "soiree", bouquet: "soiree", jarretiere: "soiree", fin: "fin" };
  const hm = n => { n = ((Math.round(n) % 1440) + 1440) % 1440; return String(Math.floor(n / 60)).padStart(2, "0") + "h" + String(n % 60).padStart(2, "0"); };
  const ok = v => v != null && String(v).trim() !== "" && v !== "À définir ensemble";

  /* étiquette devinée d'après le nom du moment */
  const PHN = [[/install|montage|balance/i, "prep"], [/c[ée]r[ée]monie|mairie|[ée]glise|la[iï]que/i, "cer"], [/ap[ée]ritif|vin d.honneur|arriv[ée]e des invit|cocktail|photos/i, "apero"],
    [/^repas|plat|entr[ée]e|fromage|dessert|g[âa]teau|bougies|pi[èe]ce mont|buffet|discours|toast|bouteille|saucisson|ruban|chaussure/i, "repas"],
    [/jeu|blind|karaok|bingo|d[ée]fis|animation|quiz|surprise|diaporama|vid[ée]o/i, "anim"], [/dans|bal\b|rueda|slow|soir[ée]e|bouquet|jarreti/i, "soiree"], [/derni[èe]re|fin de|cl[ôo]ture/i, "fin"]];
  const phaseDe = l => { const x = PHN.find(([re]) => re.test(String(l || ""))); return x ? x[1] : ""; };
  /* lignes du déroulé, dans l'ordre */
  const lignes = j => {
    const R = j.rep || {}, LM = window.LIENS_MUS, J = (j.jeux || {}).musique || { moments: [] }, L = [];
    /* un moment existe déjà (ou a été retiré exprès) : pas de ligne d'info en double */
    const a = id => J.moments.some(m => m.lien === id) || (J.sans || []).includes(id);
    const info = (k, ph, t, det, hk) => { const n = LM.min(R[hk || k]); if(n == null && !det) return; L.push({ n, ph, t, det: det || "", mus: [] }); };
    if(!a("install") && (ok(R.install_h) || ok(R.install_j))){ const v = LM.avecDate(R.install_h || "", R.install_j);
      L.push({ n: LM.min(v), ph: "prep", t: "Installation du matériel", det: [LM.dtTxt(v) ? "prévue " + LM.dtTxt(v) : "", ok(R.gerant) ? "contact salle : " + R.gerant : ""].filter(Boolean).join(" · "), mus: [] }); }
    [["mairie", "Mairie"], ["eglise", "Église"], ["laique", "Cérémonie laïque"]].forEach(([k, l]) => { if(R[k] === "Oui" && !J.moments.some(m => m.lien === k + "_e")) info(k, "cer", l, [R[k + "_l"], R[k + "_off"] ? "officiant : " + R[k + "_off"] : ""].filter(ok).join(" · "), k + "_h"); });
    if(!a("couple") && ok(R.couple_h)) info("couple_h", "apero", "Photos de vous", R.prep_hl && ok(R.prep_hl) ? "préparatifs : " + R.prep_hl : "");
    if(!a("groupe") && ok(R.groupe_h)) info("groupe_h", "apero", "Photos de groupe");
    if(!a("apero") && ok(R.vh_deb)) info("vh_deb", "apero", "Vin d'honneur / apéritif", [ok(R.vh_lieu) ? R.vh_lieu : "", ok(R.vh_fin) ? "jusqu'à " + hm(LM.min(R.vh_fin)) : ""].filter(Boolean).join(" · "));
    if(!a("table") && ok(R.table_h)) info("table_h", "repas", "Passage à table", [ok(R.repas) ? R.repas : "", ok(R.traiteur) ? "traiteur : " + R.traiteur : ""].filter(Boolean).join(" · "));
    if(!a("discours") && (ok(R.discours_h) || ok(R.discours))) info("discours_h", "repas", "Discours", ok(R.discours) ? R.discours : "");
    [["entree", "entree_h", "repas", "Entrée dans la salle"], ["gateau", "gateau_h", "repas", "Dessert"], ["bal", "bal_h", "soiree", "Ouverture de la soirée dansante"]].forEach(([id, h, ph, t]) => {
      if(ok(R[h]) && !a(id) && !J.moments.some(m => LM.T.some(x => x.id === m.lien && x.h === h))) info(h, ph, t); });
    if(!a("fin") && ok(R.fin)) info("fin", "fin", "Fin de la soirée", ok(R.limiteur) && R.limiteur !== "Non" ? "limiteur / contraintes : " + R.limiteur : "");
    /* moments musicaux (déjà rangés) : ceux sans heure gardent leur place, juste après le moment qui les précède */
    let prev = null;
    J.moments.forEach(m => { const c = LM.cle(m, R), p = PHASE[m.lien] || phaseDe(m.l) || (m.t || []).length && "mus" || (L.length ? L[L.length - 1].ph : "mus");   /* étiquette : lien, sinon le nom, sinon « moment musical » s'il y a de la musique, sinon celle du moment d'avant */
      const det0 = m.lien === "discours" && !m.c && ok(R.discours) ? R.discours : m.lien === "prepa" && ok(R.prep_hl) ? R.prep_hl : m.lien === "groupe" && LM.groupesPhoto(j).length ? "📋 groupes : " + LM.groupesPhoto(j).map(([g, n]) => g + " (" + n + ")").join(" · ") : m.lien === "install" && ok(R.gerant) ? "contact salle : " + R.gerant : m.lien === "table" ? [ok(R.repas) ? R.repas : "", ok(R.traiteur) ? "traiteur : " + R.traiteur : ""].filter(Boolean).join(" · ")
        : m.lien === "apero" && ok(R.vh_lieu) ? R.vh_lieu : /_e$/.test(m.lien || "") && ok(R[m.lien.slice(0, -2) + "_l"]) ? R[m.lien.slice(0, -2) + "_l"] : "", det = [det0, m.c || ""].filter(Boolean).join(" · ");   /* + commentaire du moment */
      L.push({ n: c, apres: c == null ? prev : null, ph: p, t: m.l, det, mus: m.t || [], estime: c != null && !!m.lien && !(LM.T.find(x => x.id === m.lien)) }); if(c != null) prev = c; });
    /* 🔒 notes secrètes d'Alexis qui ont une heure (jamais envoyées au client) */
    if(j.role === "admin" && !j._orig) (j.secret || []).filter(x => x.h && !x.fait).forEach(x => L.push({ n: LM.min(x.h), ph: "secret", sec: 1, t: "🔒 " + x.t, det: "Masqué au client", mus: x.mus || [] }));
    /* tri : par heure ; une ligne sans heure suit le moment qui la précédait */
    let k = -1e9; L.forEach((x, i) => { x.i = i; x.k = x.ph === "prep" ? -1e8 : x.n != null ? x.n : x.apres != null ? x.apres + 0.5 : (i ? k + 0.001 : -1e9); k = x.k; });
    return L.sort((a, b) => a.k - b.k || a.i - b.i);
  };

  function view(E, j){
    window.LIENS_MUS.jour((j.fiche || {}).date);
    const LM = window.LIENS_MUS, app = E.app, f = j.fiche || {}, R = j.rep || {}, L = lignes(j), phs = [...new Set(L.map(x => x.ph))];
    const date = f.date ? new Date(f.date + "T12:00").toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" }) : "";
    const lieu = [R.salle, R.salle_adr].filter(ok).join(" · ");
    app.innerHTML = `<style>
      .dr-l{display:flex;gap:12px;padding:10px 0;border-top:1px solid var(--line);break-inside:avoid}.dr-h{width:58px;flex:none;font-size:19px;font-weight:600;text-align:right;padding-top:1px}
      .dr-h small{display:block;font-size:11px;font-weight:400;color:var(--soft)}.dr-b{width:5px;flex:none;border-radius:3px}.dr-t{flex:1;min-width:0}.dr-t b{font-weight:500;font-size:17px}
      .dr-t .ph{font-size:11px;letter-spacing:.08em;text-transform:uppercase;margin-left:6px}.dr-t .det{display:block;color:var(--soft);font-size:14px;margin-top:2px}
      .dr-m{display:block;font-size:14px;margin-top:3px}.dr-leg{display:flex;flex-wrap:wrap;gap:6px 12px;font-size:13px;margin:6px 0 0}.dr-leg i{display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:5px;vertical-align:-1px}
      .dr-sec{background:rgba(160,82,45,.07);border-radius:8px;padding-left:6px;padding-right:6px}.dr-sec .det{color:#a0522d!important}
      body.imp-client .dr-sec,body.imp-client .dr-leg .lg-secret{display:none!important}
      @media print{header,.bar,#drback,#drprint,#drprintc,#dradd,.toast{display:none!important}body{background:#fff}.card{box-shadow:none;border:0}.dr-l{padding:6px 0}}
    </style>
    <button class="btn sm" id="drback">${E.retour || "← Votre espace"}</button> ${L.some(x => x.sec) ? '<button class="btn sm" id="drprint">🖨 Version complète (avec 🔒)</button> <button class="btn sm" id="drprintc">🖨 Version client (sans les surprises)</button>' : '<button class="btn sm" id="drprint">🖨 Imprimer / PDF</button>'}
    <h1 style="margin-top:14px">🗓 Déroulé${f.titre ? " · " + E.esc(f.titre) : ""}</h1>
    <p class="sub" style="margin-bottom:4px">${E.esc([date, lieu].filter(Boolean).join(" · "))}</p>
    <div class="dr-leg">${phs.map(p => `<span class="lg-${p}"><i style="background:${PH[p][1]}"></i>${PH[p][0]}</span>`).join("")}</div>
    <div class="card" style="margin-top:12px">${L.length ? L.map(x => `<div class="dr-l${x.sec ? " dr-sec" : ""}"><div class="dr-h">${x.n != null ? hm(x.n) : "·"}${x.n != null && x.n < 0 ? "<small>la veille</small>" : x.n != null && x.n >= 2880 ? "<small>J+2</small>" : ""}${x.estime ? "<small>environ</small>" : ""}</div><div class="dr-b" style="background:${PH[x.ph][1]}"></div>
      <div class="dr-t"><b>${E.esc(x.t)}</b><span class="ph" style="color:${PH[x.ph][1]}">${PH[x.ph][0]}</span>${x.det ? `<span class="det">${E.esc(x.det)}</span>` : ""}
      ${x.mus.map(t => `<span class="dr-m">🎵 ${E.esc(t.titre || "")}${t.artiste ? ` <span style="color:var(--soft)">· ${E.esc(t.artiste)}</span>` : ""}${t.d ? ` <small style="color:var(--soft)">(départ ${Math.floor(t.d / 60)}:${String(Math.round(t.d % 60)).padStart(2, "0")})</small>` : ""}</span>`).join("")}</div></div>`).join("")
      : '<p class="sub" style="margin:0">Le déroulé se remplit avec les heures du questionnaire et les moments de la musique.</p>'}</div>
    ${[["Contact de la salle", R.gerant], ["Traiteur", R.traiteur], ["Autres prestataires", R.presta], ["Surprises prévues", R.surprises]].filter(([, v]) => ok(v)).length ? `<div class="card"><h2 style="font-size:21px">À savoir</h2>${[["Contact de la salle", R.gerant], ["Traiteur", R.traiteur], ["Autres prestataires", R.presta], ["Surprises prévues", R.surprises]].filter(([, v]) => ok(v)).map(([l, v]) => `<p style="margin:6px 0;font-size:15px"><span style="color:var(--soft)">${l} :</span> ${E.esc(v)}</p>`).join("")}</div>` : ""}`;
    document.getElementById("drback").onclick = E.back; document.getElementById("drprint").onclick = () => print();
    const pc = document.getElementById("drprintc"); if(pc) pc.onclick = () => { document.body.classList.add("imp-client"); const fin = () => { document.body.classList.remove("imp-client"); removeEventListener("afterprint", fin); }; addEventListener("afterprint", fin); print(); setTimeout(fin, 60000); };
    /* ＋ Ajouter un moment : nom + heure, musique facultative (elle se choisit ensuite dans l'onglet Musique) */
    const bAdd = document.getElementById("draddok"); if(bAdd) bAdd.onclick = () => { const n = document.getElementById("draddn").value.trim(), h = window.LIENS_MUS.dtVal(document.getElementById("draddh")); if(!n) return E.toast("Donnez un nom au moment");
      j.jeux = j.jeux || {}; const J = j.jeux.musique = j.jeux.musique || window.MUSIQUE.neuf(j); J.moments.push(Object.assign({ l: n.slice(0, 80), t: [], perso: true }, h ? { h } : {}));
      window.LIENS_MUS.lier(j); window.LIENS_MUS.trier(J, j.rep || {});
      window.LIENS_MUS.enreg(E, j, "moment ajouté depuis le déroulé : " + n).then(x => { if(!x.ok) throw new Error(x.error); E.toast("✓ Moment ajouté"); }).catch(err => E.toast("Non enregistré (" + err.message + ")"));
      const y = scrollY; view(E, j); scrollTo(0, y); };
    scrollTo(0, 0);
  }
  return { view, lignes };
})();
