/* ⭐ Urgences : chaque chose que le client peut remplir a un niveau de 0 à 3 étoiles.
   - Alexis règle les niveaux : réglage général (page « ⭐ Urgences » de Mes événements) et, si besoin, propre à un événement.
   - Le client voit en arrivant « ⚡ À faire en priorité » : ce qui n'est pas fini, du plus urgent au moins urgent ; un toucher l'y emmène.
   Données : j.urgG (général), j.urgE (cet événement) ; actions urgget / urgset (evt: true = cet événement). */
window.URG = (() => {
  let H = {};   /* outils de l'espace (index.html) : AVANT, secsVue, prog, QTYPE, ANS */
  const init = h => { H = h; };
  const DEFAUT = { "q:_devis": 3, coord: 3, "q:evt": 3, "q:lie": 3, "q:der": 2, "q:inv": 2, "q:cer": 2, musique: 2, anim: 2, "q:con": 1, "q:pho": 1, "q:mus": 1, "q:ani": 1, "q:opt": 1, pb: 1, livre: 1 };
  const ONGLETS = [{ id: "coord", ic: "📇", t: "Vos coordonnées" }, { id: "musique", ic: "🎵", t: "Musique (onglet)" }, { id: "deroule", ic: "🗓", t: "Votre déroulé (onglet)" }, { id: "anim", ic: "🎲", t: "Animations (onglet)" }, { id: "pb", ic: "📸", t: "Photobooth (onglet)" }, { id: "livre", ic: "🎙", t: "Livre d'or audio (onglet)" }];
  const defaut = id => DEFAUT[id] != null ? DEFAUT[id] : /^mo:/.test(id) ? 0 : 1;   /* moment du déroulé : 0 étoile tant qu'Alexis ne le note pas */
  const general = (g, id) => g && g[id] != null ? +g[id] : defaut(id);
  const niveau = (j, id) => (j.urgE || {})[id] != null ? +j.urgE[id] : general(j.urgG, id);
  /* 0 étoile ou rien à faire : 3 étoiles en transparence (toujours visibles) */
  const st = n => n > 0 ? `<span class="urg" title="Urgence ${n} / 3">${"★".repeat(n)}</span>` : `<span class="urg urgfait" title="Pas d'urgence">★★★</span>`;
  /* Alexis connecté (même en vue client) : 3 étoiles qu'il touche pour régler cet événement ; les éteintes restent visibles, en transparence */
  const edit = j => !!(j && (j.role === "admin" || j._orig || j._vueClient));   // Alexis, y compris en vue client
  /* « x:<id> » dans urgE : Alexis remet à faire une chose pourtant remplie (ex. 12 mois à valider avec le client) */
  const force = (j, id) => !!(j && (j.urgE || {})["x:" + id]);
  const ed = (id, n, f) => `<span class="urg urged" data-urgid="${id}"${f ? ' data-f="1"' : ""} title="Urgence ${n} / 3 : touchez pour changer (cet événement)">${[1, 2, 3].map(k => `<i data-k="${k}" class="${k <= n ? "on" : ""}">★</i>`).join("")}</span>`;
  const OK = '<span class="urgok" title="Rien à faire : c\'est complet">✓</span>';
  const fait = (j, id) => { try{ const x = items(j).find(y => y.id === id); return !!(x && x.fait); }catch(e){ return false; } };
  /* rien à faire : étoiles en transparence + ✓ vert à droite */
  const badge = (j, id) => { const n = niveau(j, id), f = fait(j, id);
    if(f) return edit(j) ? ed(id, 0, 1) + OK : st(0) + OK;   /* fait : étoiles transparentes + ✓ ; Alexis peut toucher pour le remettre à faire */   /* fait : plus d'urgence, pour tout le monde (étoiles transparentes + ✓) */
    if(edit(j)) return ed(id, n);
    return f ? st(0) + OK : st(n); };
  /* même présentation pour toute chose (ex. une animation « a:bin ») dont l'appelant sait si elle est réglée */
  /* un jeu a une seule note : celle de l'animation (« a:<jeu> »), reprise par son moment du déroulé */
  const JEU = { binomes: "bin", m12: "m12", defis: "defis", missions: "missions", portrait: "portrait", revel: "revel", cubes: "cubes", blind: "blind", karaoke: "kara", bingo: "bingo", enf: "enf" };
  const NOMJEU = { bin: "Jeu des binômes", m12: "Jeu des 12 mois", defis: "Défis photo", missions: "Missions photo", portrait: "Portrait-robot", revel: "Révélation photos", cubes: "Cube photo", blind: "Blind test", kara: "Karaoké", bingo: "Bingo Disco", enf: "Animations enfants" };
  const cleMoment = m => { const l = String(m.lien || ""); return JEU[l] ? "a:" + JEU[l] : /^s_/.test(l) ? "a:" + l.slice(2) : "mo:" + m.id; };
  const etoiles = (j, id, f) => { f = (f || niveau(j, id) === 0) && !force(j, id);   /* 0 étoile = Alexis juge que ce n'est pas gênant : ✓ */ return f ? (edit(j) ? ed(id, 0, 1) : st(0)) + OK : edit(j) ? ed(id, niveau(j, id)) : st(niveau(j, id)); };
  let CUR = null, tmrE = 0;   /* événement affiché + de quoi enregistrer : URG.bind(j, { call, G, pw, toast }) */
  const bind = (j, ctx) => { CUR = { j, ctx }; };
  document.addEventListener("click", e => { const i = e.target.closest(".urged:not(.urgpg) [data-k]"); if(!i || !CUR || !edit(CUR.j)) return;
    e.preventDefault(); e.stopPropagation();
    const sp0 = i.parentNode, j = CUR.j, c = CUR.ctx, id = sp0.dataset.urgid, k = +i.dataset.k, cur = sp0.querySelectorAll("i.on").length, n = cur === k ? k - 1 : k;   // toucher la dernière étoile allumée l'éteint (jusqu'à 0)
    j.urgE = Object.assign({}, j.urgE || {}, { [id]: n });
    if(n === 0) delete j.urgE["x:" + id]; else if(sp0.dataset.f) j.urgE["x:" + id] = 1;   /* chose remplie : des étoiles la remettent « à faire », 0 la rend au ✓ */
    if(j._orig) j._orig.urgE = j.urgE;
    document.querySelectorAll(`.urged[data-urgid="${id}"]`).forEach(sp => { sp.title = "Urgence " + n + " / 3 : touchez pour changer (cet événement)"; sp.querySelectorAll("i").forEach(x => x.classList.toggle("on", +x.dataset.k <= n));
      let ok = sp.nextElementSibling; if(!(ok && ok.classList.contains("urgok"))){ if(n > 0) return; sp.insertAdjacentHTML("afterend", OK); ok = sp.nextElementSibling; sp.dataset.f = "1"; }   /* 0 étoile : ✓ tout de suite */
      ok.style.display = n > 0 ? "none" : ""; });
    clearTimeout(tmrE); tmrE = setTimeout(() => c.call({ action: "urgset", album: c.G, pw: c.pw, evt: true, urg: j.urgE })
      .then(r => { if(!r.ok) throw new Error(r.error); c.toast("✓ Urgence enregistrée pour cet événement"); }).catch(err => c.toast("Non enregistré (" + err.message + ")")), 600); }, true);

  /* ce que le client a à remplir (vu comme le client le voit) */
  const items = j => {
    const f = j.fiche || {}, rep = j.rep || {}, TK = H.QTYPE(f.type), pre = H.AVANT.includes(j.statut || ""), L = [];
    const secs = H.secsVue(Object.assign({}, j, { role: "client" }), TK).map(sc => [sc, H.prog(sc, rep, TK)]).filter(x => x[1][1] > 0);
    if(pre){ const t = secs.reduce((a, x) => [a[0] + x[1][0], a[1] + x[1][1]], [0, 0]);
      L.push({ id: "q:_devis", ic: "📝", t: "Les questions pour votre devis", info: t[0] + " / " + t[1] + " réponses", fait: t[0] >= t[1], go: "q" }); }
    else secs.forEach(([sc, p]) => L.push({ id: "q:" + sc.id, ic: sc.ic, t: sc.t, info: p[0] + " / " + p[1] + " réponses", fait: p[0] >= p[1], go: "q", sec: sc.id }));
    const co = ["tel", "email"].filter(k => !String(f[k] || "").trim());
    L.push({ id: "coord", ic: "📇", t: "Vos coordonnées", info: co.length ? "manque : " + co.map(k => k === "tel" ? "téléphone" : "e-mail").join(", ") : "complètes", fait: !co.length, go: "coord" });
    if(!pre){
      if(OPTIONS.aMusique(j)){ const M = (j.jeux || {}).musique, n = M ? (M.moments || []).length : 0, k = M ? (M.moments || []).filter(m => (m.t || []).length).length : 0;
        L.push({ id: "musique", ic: "🎵", t: "Vos musiques", info: M ? k + " / " + n + " moments avec musique" : "pas encore commencé", fait: n > 0 && k * 2 >= n, go: "mopen" }); }
      { const MO = (((j.jeux || {}).musique || {}).moments) || [], LM = window.LIENS_MUS, k = MO.filter(m => LM && LM.cle(m, rep) != null).length;   /* déroulé : chaque moment a son heure */
        L.push({ id: "deroule", ic: "🗓", t: "Votre déroulé", info: MO.length ? k + " / " + MO.length + " moments avec une heure" : "pas encore commencé", fait: MO.length > 0 && k >= MO.length, go: "dropen" }); }
      /* chaque animation notée par Alexis (étoiles posées à la main) : sa propre ligne */
      if(OPTIONS.aAnimations(j)) Object.keys(NOMJEU).concat(Object.keys(window.SECRETS || {})).filter(g => !(j.masq || []).includes(g) && (g !== "cubes" || ((j.jeux || {}).choix || {}).cubes)).forEach(g => { const id = "a:" + g, v = (j.urgE || {})[id];
        if(!(v > 0 || force(j, id))) return; L.push({ id, ic: "🎲", t: NOMJEU[g] || (window.SECRETS[g] || {}).t || g, info: "animation à finaliser", fait: false, go: "jopen", g }); });
      ((((j.jeux || {}).musique || {}).moments) || []).forEach(m => { const id = cleMoment(m); if(!m.id || id.startsWith("a:") || !(niveau(j, id) > 0 || force(j, id))) return;   /* moment noté par Alexis */
        L.push({ id, ic: "🗓", t: m.l, info: (m.t || []).length ? "musique choisie" : "musique à choisir", fait: (m.t || []).length > 0, go: "dropen", mid: m.id }); });
      /* photos de groupe demandées : les groupes de la liste des invités doivent être faits (sinon on en oublie) */
      if(rep.photos === "Oui" && [].concat(rep.photos_quoi || []).some(x => String(x).startsWith("Photos de groupe")) && window.LIENS_MUS){ const G = LIENS_MUS.groupesPhoto(j);
        L.push({ id: "photogrp", ic: "📷", t: "Groupes pour les photos", info: G.length ? G.length + " groupes : " + G.map(g => g[0]).slice(0, 4).join(", ") + (G.length > 4 ? "…" : "") : "classez vos invités par groupe (famille, amis…)", fait: G.length > 0, go: "q", sec: "inv" }); }
      if(OPTIONS.aAnimations(j)){   /* fait = le client a dit oui ou non à chaque animation proposée (« à voir » ne compte pas) */
        const ch = (j.jeux || {}).choix || {}, jx = ["bin", "defis", "missions", "portrait", "m12"].concat(Object.keys(window.SECRETS || {})), rk = ["blind", "karaoke", "bingo"];
        const n = jx.length + rk.length, k = jx.filter(g => ch[g] === "oui" || ch[g] === "non").length + rk.filter(x => rep[x] === "Oui" || rep[x] === "Non").length;
        L.push({ id: "anim", ic: "🎲", t: "Vos animations", info: k + " / " + n + " animations répondues (oui ou non)", fait: k >= n, go: "jopen" }); }
      if(OPTIONS.aPhotobooth(j)){ const ok = (rep.pb_tpls || []).length > 0 || H.ANS(rep.pb_tpl), tx = H.ANS(rep.pb_texte);
        L.push({ id: "pb", ic: "📸", t: "Votre photobooth", info: ok && tx ? "modèle et texte choisis" : ok ? "manque : le texte" : "manque : le modèle", fait: ok && tx, go: "pbopen" }); }
      if(OPTIONS.aLivre(j) && rep.opt_livre !== "Non"){ const msg = H.ANS(rep.livre_texte) || j.ogm, lieu = H.ANS(rep.livre_lieu);   /* message : écrit ou enregistré */
        L.push({ id: "livre", ic: "🎙", t: "Votre livre d'or audio", info: msg && lieu ? "message d'accueil et emplacement prêts" : "manque : " + [msg ? "" : "le message d'accueil", lieu ? "" : "l'emplacement"].filter(Boolean).join(", "), fait: !!(msg && lieu), go: "lvopen" }); } }
    L.forEach((x, i) => { x.n = niveau(j, x.id); x.i = i; if(x.n === 0) x.fait = true; if(x.fait && force(j, x.id)) x.fait = false; });   /* 0 étoile = pas gênant : ✓ */
    return L;
  };

  /* carte « ⚡ À faire en priorité » en haut de l'espace */
  const carte = (j, admin) => {
    const A = items(j), T = A.filter(x => !x.fait).sort((a, b) => b.n - a.n || a.i - b.i), F = A.filter(x => x.fait);   /* à faire (du plus urgent au moins urgent), puis ce qui est fait (✓) */
    const regl = admin ? `<button class="btn sm priv-in" id="urgreg" style="margin-top:10px">⭐ Régler les urgences de ce client</button>` : "";
    if(!T.length && !admin) return "";   /* rien d'urgent : pas de carte pour le client */
    return `<div class="card" id="urgc"${T.length ? ' style="border-color:var(--acc)"' : ""}><h2 style="margin-bottom:2px">⚡ À faire en priorité</h2><small style="display:block;color:var(--soft);margin-bottom:4px">${!T.length ? (admin ? "Rien d'urgent pour ce client." : "✓ Tout est à jour. Merci !") : admin ? "Ce que le client voit en arrivant." : "Touchez une ligne pour y aller directement."}</small>
      ${T.map(x => `<a class="qsec" data-urg="${x.id}"><span class="ic">${x.ic}</span><div class="t">${E0(x.t)} ${x.fait ? (edit(j) ? ed(x.id, 0, 1) : st(0)) + OK : edit(j) ? ed(x.id, x.n) : st(x.n)}<small>${E0(x.info)}</small></div><span style="color:var(--soft)">›</span></a>`).join("")}${regl}</div>`;
  };
  const E0 = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  /* toucher une ligne : aller au bon endroit (go(x) fourni par l'espace) */
  const wire = (root, j, go) => root && root.addEventListener("click", e => { const a = e.target.closest("[data-urg]"); if(!a) return; const x = items(j).find(y => y.id === a.dataset.urg); if(x) go(x); });

  /* page de réglage : evt = null → réglage général ; sinon l'événement j */
  const reglage = async (E, j) => {
    const evt = !!j; let G = j ? (j.urgG || {}) : null, M = j ? Object.assign({}, j.urgE || {}) : null;
    if(!j){ E.app.innerHTML = '<p class="sub">Chargement…</p>'; try{ const r = await E.call({ action: "urgget", pw: E.pw }); if(!r.ok) throw new Error(r.error); G = r.urg || {}; } catch(err){ E.app.innerHTML = `<p class="sub">Impossible de charger (${E0(err.message)}).</p><button class="btn sm" id="urgb">← Retour</button>`; E.app.querySelector("#urgb").onclick = E.back; return; } M = Object.assign({}, G); }
    const L = H.QUEST.map(sc => ({ id: "q:" + sc.id, ic: sc.ic, t: "Questionnaire · " + sc.t, pour: sc.pour })).concat([{ id: "q:_devis", ic: "📝", t: "Questionnaire avant devis (page courte)" }], ONGLETS);
    const val = id => M[id] != null ? +M[id] : evt ? general(G, id) : defaut(id);
    let tmr = 0;
    const save = () => { if(j) j.urgE = Object.assign({}, M); clearTimeout(tmr); tmr = setTimeout(() => E.call(evt ? { action: "urgset", album: E.G, pw: E.pw, evt: true, urg: M } : { action: "urgset", pw: E.pw, urg: M })
      .then(r => { if(!r.ok) throw new Error(r.error); if(j) j.urgE = r.urg; E.toast("✓ Urgences enregistrées"); }).catch(err => E.toast("Non enregistré (" + err.message + ")")), 700); };
    /* même présentation que partout : étoiles dorées (éteintes en transparence) + ✓ vert quand c'est fait ; mise à jour sur place, sans déplacer les lignes */
    const FAIT = evt ? new Set(items(j).filter(x => x.fait).map(x => x.id)) : new Set();
    const row = x => { const n = val(x.id), perso = evt && M[x.id] != null;
      return `<div class="row" data-row="${x.id}" style="flex-wrap:nowrap;gap:8px;padding:9px 0;border-top:1px solid var(--line)"><span style="font-size:20px;width:28px;text-align:center">${x.ic}</span>
        <span style="flex:1;font-size:15px">${E0(x.t)}${evt ? `<small style="display:block;color:var(--soft)">${perso ? "propre à ce client (général : " + general(G, x.id) + ")" : "réglage général"}</small>` : ""}</span>
        <span style="white-space:nowrap"><span class="urg urged urgpg">${[1, 2, 3].map(k => `<i data-k="${k}" data-id="${x.id}" class="${k <= n ? "on" : ""}" aria-label="${k} étoile${k > 1 ? "s" : ""}">★</i>`).join("")}</span>${FAIT.has(x.id) ? OK : ""}</span>
        <span style="display:flex;flex-direction:column"><button class="jx-mu" data-up="${x.id}" aria-label="Monter"${n >= 3 ? ' disabled style="opacity:.3"' : ""}>▲</button><button class="jx-mu" data-dn="${x.id}" aria-label="Descendre"${n <= 0 ? ' disabled style="opacity:.3"' : ""}>▼</button></span>
        ${perso ? `<button class="jx-mu" data-raz="${x.id}" title="Revenir au réglage général">↺</button>` : ""}</div>`; };
    const redraw = id => { const el = E.app.querySelector(`[data-row="${id}"]`), x = L.find(y => y.id === id); if(el && x) el.outerHTML = row(x); };
    const draw = () => {
      const rows = L.slice().sort((a, b) => val(b.id) - val(a.id) || L.indexOf(a) - L.indexOf(b));   // trié à l'ouverture seulement
      E.app.innerHTML = `<button class="btn sm" id="urgb">← ${evt ? "Espace du client" : "Mes événements"}</button>
        <h1 style="margin-top:14px">⭐ Urgences${evt ? " de ce client" : ""}</h1>
        <p class="sub">${evt ? "Pour cet événement seulement. Sans réglage ici, c'est le réglage général qui compte." : "Réglage général, pour tous les événements (chaque espace peut avoir le sien)."} Touchez les étoiles, ou ▲ ▼ pour monter ou descendre. 3 étoiles transparentes : pas d'urgence. ✓ : déjà fait par le client.</p>
        <div class="card priv">${rows.map(row).join("")}</div>
        ${evt ? "" : '<p style="text-align:center"><button class="btn sm" id="urgdef">↺ Revenir aux niveaux proposés</button></p>'}`;
      E.app.querySelector("#urgb").onclick = () => { clearTimeout(tmr); if(tmr) save(); E.back(); };
      const df = E.app.querySelector("#urgdef"); if(df) df.onclick = () => { if(!confirm("Remettre tous les niveaux proposés au départ ?")) return; M = {}; save(); draw(); };
    };
    E.app.onclick = e => { const b = e.target.closest(".urgpg [data-k], button"); if(!b) return; const d = b.dataset;
      const set = (id, n) => { M[id] = Math.max(0, Math.min(3, n)); save(); redraw(id); };
      if(d.k){ e.stopPropagation(); set(d.id, val(d.id) === +d.k ? +d.k - 1 : +d.k); }   // toucher la dernière étoile allumée l'éteint
      else if(d.up) set(d.up, val(d.up) + 1);
      else if(d.dn) set(d.dn, val(d.dn) - 1);
      else if(d.raz){ delete M[d.raz]; save(); redraw(d.raz); } };
    draw(); scrollTo(0, 0);
  };
  return { cleMoment, init, bind, etoiles, force, items, carte, wire, badge, niveau, reglage };
})();
