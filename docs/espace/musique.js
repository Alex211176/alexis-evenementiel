/* 🎵 Musique de l'espace client : un morceau (ou plusieurs) par moment clé, styles aimés, à éviter, playlist collaborative.
   Trois façons de choisir un morceau : la discothèque d'Alexis (écoute complète), Deezer (extrait de 30 s), ou l'écrire.
   Tout s'enregistre en tâche de fond (action espjeu, g = "musique"). */
window.MUSIQUE = (() => {
  const MOMENTS = {
    mariage: ["Entrée des mariés dans la salle", "Ouverture de bal (première danse)", "Repas - Dessert", "Dernière chanson de la soirée"],
    bapteme: ["Église : entrée", "Église : sortie", "Cérémonie : entrée", "Cérémonie : sortie"],
    autre: ["Cérémonie : entrée", "Cérémonie : sortie"],
    anniv: ["Entrée de la personne fêtée", "Repas - Dessert", "Ouverture de la soirée dansante", "Dernière chanson de la soirée"],
    autre: ["Ouverture de la soirée dansante", "Repas - Dessert", "Dernière chanson de la soirée"] };
  /* classiques qu'on oublie souvent : proposés en un toucher (selon le type de fête) */
  const IDEES = {
    tous: ["Arrivée des invités / apéritif", "Ouverture du buffet", "Repas - Passage à table", "Repas - Entrée", "Repas - Plat", "Repas - Fromage", "Repas - Dessert", "Dessert : coupe du gâteau", "Dessert : ouverture de la bouteille",
      "Discours", "Vidéo ou diaporama surprise", "Lancer du saucisson", "Course à la bouteille de vin", "Jeu des binômes", "Jeu des 12 mois", "Chanson pour les enfants", "Le slow de la soirée", "Chanson de groupe (danse en ligne)"],
    mariage: ["Mairie : entrée", "Mairie : sortie", "Église : entrée", "Église : sortie", "Cérémonie laïque : entrée", "Cérémonie laïque : sortie", "Entrée des mariés dans la salle", "Ouverture de bal (première danse)", "Danse avec les parents", "Lancer du bouquet", "Lancer de la jarretière"],
    bapteme: ["Église : entrée", "Église : sortie", "Cérémonie : entrée", "Cérémonie : sortie"],
    autre: ["Cérémonie : entrée", "Cérémonie : sortie"],
    anniv: ["Entrée de la personne fêtée", "Dessert : souffler les bougies", "Ouverture des cadeaux"] };
  const TYPES_I = [["mariage", "Mariage"], ["bapteme", "Baptême"], ["anniv", "Anniversaire"], ["autre", "Autres fêtes"], ["tous", "Toutes les fêtes"]];
  /* 🎧 grandes parties de la fête (pour les playlists) : selon le type d'événement, + celles créées par le client ou Alexis (J.partiesPlus).
     Clé = étape du déroulé (cer, apero, repas, soiree, fin) quand elle existe, sinon « x:<nom> » ; « tout » = toute la fête. */
  const PARTIES = { mariage: [["cer", "⛪ Cérémonie"], ["apero", "🥂 Vin d'honneur"], ["repas", "🍽 Repas"], ["soiree", "💃 Soirée dansante"], ["fin", "🌙 Fin de soirée"]],
    bapteme: [["cer", "⛪ Cérémonie"], ["apero", "🥂 Apéritif"], ["repas", "🍽 Repas"], ["x:🎈 Après-midi", "🎈 Après-midi"]],
    anniv: [["apero", "🥂 Apéritif"], ["repas", "🍽 Repas"], ["soiree", "💃 Soirée dansante"], ["fin", "🌙 Fin de soirée"]],
    autre: [["apero", "🥂 Apéritif"], ["repas", "🍽 Repas"], ["soiree", "💃 Soirée dansante"], ["fin", "🌙 Fin de soirée"]] };
  const parties = j => { const M = (j.jeux || {}).musique || {}, B = PARTIES[QTYPE((j.fiche || {}).type)] || PARTIES.autre;
    return B.concat((M.partiesPlus || []).map(n => ["x:" + n, n]).filter(([k]) => !B.some(b => b[0] === k))).concat([["tout", "🎶 Toute la fête"]]); };
  const partieNom = (j, k) => (parties(j).find(x => x[0] === k) || [, String(k || "").replace(/^x:/, "")])[1];
  /* playlists rangées par partie : [{ u, k, nom }] (sans les liens vides) */
  const playlistsDe = j => { const M = (j.jeux || {}).musique || {}, U = Array.isArray(M.playlists) ? M.playlists : M.playlist ? [M.playlist] : [], K = M.plp || [];
    return U.map((u, i) => ({ u: String(u || "").trim(), k: K[i] || "tout" })).filter(x => /^https?:/.test(x.u)).map(x => Object.assign(x, { nom: partieNom(j, x.k) })); };
  let IDE = null, IDE_LU = false;   // la liste d'Alexis (serveur), sinon celle ci-dessus
  const norm = t => String(t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
  let BASE = null;
  const base = async E => { if(BASE) return BASE; const r = await E.call({ action: "musiques", album: E.G, pw: E.pw }); if(!r.ok) throw new Error(r.error);
    const B = JSON.parse(r.base); B.t.forEach((t, k) => t.k = k); B.n = {}; B.dbx = !!r.dbx; return BASE = B; };

  const neuf = j => ({ moments: (MOMENTS[QTYPE((j.fiche || {}).type)] || MOMENTS.autre).map(l => ({ l, t: [] })), styles: [], eviter: "", playlist: "", coeur: [], notes: "" });
  /* mode "deroule" : la chronologie (moments datés, musiques, notes 🔒) ; sinon l'onglet Musique (styles, coups de cœur, playlists…) */
  function view(E, j, mode, focus){   /* focus : id du moment à ouvrir directement (lien « À faire en priorité ») */
    JEUX.css(); const app = E.app, f = j.fiche || {}, admin = j.role === "admin", lock = !admin && j.verrou, dis = lock ? " disabled" : "";
    j.jeux = j.jeux || {};
    const typ = QTYPE(f.type);
    const J = j.jeux.musique = j.jeux.musique || neuf(j);
    const R = j.rep = j.rep || {}, LM = window.LIENS_MUS, lie0 = LM.lier(j);   /* 🔗 moments liés au questionnaire : heures, traditions, jeux */
    if(!J.styles.length) J.styles = OPTIONS.styles(j).slice();   // déjà cochés avant devis, sinon proposés selon l'âge fêté
    let last = JSON.stringify(J), tmr = 0;
    /* 🔒 notes secrètes d'Alexis datées = moments masqués au client (enregistrées à part, jamais envoyées au client) */
    const SX = admin ? (j.secret = j.secret || []) : []; let tsx = 0;
    const saveSx = () => { clearTimeout(tsx); tsx = setTimeout(() => E.call({ action: "espsecret", album: E.G, pw: E.pw, secret: SX }).then(r => { if(!r.ok) throw new Error(r.error); }).catch(err => E.toast("Note non enregistrée (" + err.message + ")")), 500); };
    const persist = (key, resume) => key && key[0] === "s" ? saveSx() : save(resume);
    const save = (resume) => { clearTimeout(tmr); tmr = setTimeout(() => { const cur = JSON.stringify(J); if(cur === last) return; const sv = document.getElementById("musv"); sv && (sv.textContent = "enregistrement…");
      E.call({ action: "espjeu", album: E.G, pw: E.pw, g: "musique", data: J, resume: resume || "musique", who: f.prenoms || "" }).then(r => { if(!r.ok) throw new Error(r.error === "verrou" ? "fiche close" : r.error); last = cur; window.DEROULE && DEROULE.maj(E, j); const e = document.getElementById("musv"); if(e){ e.textContent = "✓ enregistré"; setTimeout(() => e.textContent = "", 1800); } })
        .catch(err => E.toast("Non enregistré (" + err.message + ")")); }, 800); };
    const mmss = s => Math.floor(s / 60) + ":" + String(Math.round(s % 60)).padStart(2, "0");
    let enCours = null;   // morceau en écoute (pour « départ ici »)
    /* plusieurs playlists partagées (J.playlists) ; J.playlist garde la première, pour la compatibilité */
    const PL = () => { if(!Array.isArray(J.playlists)) J.playlists = J.playlist ? [J.playlist] : [""]; if(!J.playlists.length) J.playlists = [""]; return J.playlists; };
    const plSync = () => { J.playlist = J.playlists.find(u => u.trim()) || ""; };
    const trk = (x, where) => `<div class="row" style="padding:6px 0;border-top:1px solid var(--line);flex-wrap:nowrap;gap:6px"><span style="flex:1;font-size:15px">${E.esc(x.titre)}${x.artiste ? ` <span style="color:var(--soft)">· ${E.esc(x.artiste)}</span>` : ""}<small style="display:block;color:var(--soft);font-size:12px">${x.src === "alexis" ? "🎧 Discothèque d'Alexis" : x.src === "deezer" ? "Deezer" : x.src === "fichier" ? "📎 Fichier joint" : x.src === "lien" ? "🔗 " + E.esc(String(x.lien || "").replace(/^https?:\/\/(www\.)?/, "").slice(0, 40)) : "✎ écrit à la main"}${x.d ? " · ⏱ départ à " + mmss(x.d) : ""}</small></span>${x.src !== "libre" ? `${!lock && where[0] === "m" && (J.moments[+where.slice(1).split(".")[0]] || { t: [] }).t.length > 1 ? `<button class="jx-mu" data-tmv="${where}" data-d="-1" aria-label="Monter">↑</button>` : ""}<button class="jx-mu" data-play="${where}" title="Écouter">▶</button>` : ""}${!lock && x.src === "alexis" ? `<button class="jx-mu" data-dep="${where}" title="Point de départ (facultatif)"${x.d ? ' style="border-color:var(--acc)"' : ""}>⏱</button>` : ""}${lock ? "" : `<button class="jx-mu" data-del="${where}" aria-label="Retirer">✕</button>`}</div>`;
    /* ---- un moment = libellé + date-heure + musiques (+ étoiles) : même ligne partout ---- */
    const ordre = () => { let prev = -1e9; const rows = J.moments.map((m, i) => { const c = LM.cle(m, R), k = c != null ? c : prev + 0.001; prev = k; return { key: "m" + i, m, k }; });
      SX.forEach((x, i) => { const n = LM.min(x.h); if(n != null && !x.fait) rows.push({ key: "s" + i, k: n, m: { l: x.t, t: x.mus || [], h: x.h }, sec: 1 }); });
      return rows.sort((a, b) => a.k - b.k || (a.sec || 0) - (b.sec || 0)); };
    /* ligne compacte : heure · nom · étoiles (+ 🎵 💬) ; toucher la déplie pour l'heure, les musiques et le commentaire */
    let ouv = focus || null;   /* moment déplié : son id (ou « s<n> » pour une note 🔒) */
    const okey = r => r.sec ? r.key : r.m.id;
    const rowM = r => { const m = r.m, key = r.key, i = +key.slice(1), lien = !r.sec && LM.T.find(x => x.id === m.lien), daté = r.sec || LM.cle(m, R) != null, open = ouv != null && ouv === okey(r);
      const hv = lien ? R[lien.h] || "" : m.h || "", ht = LM.dtTxt(hv);
      const dt = lien ? LM.dtHtml(`data-mh="${lien.h}" title="Date et heure (les mêmes que dans le questionnaire)"`, R[lien.h] || "", dis) : LM.dtHtml(`data-mk="${key}" title="Date et heure (facultatives)"`, m.h || "", dis);
      const st = !r.sec && window.URG && m.id ? (k => URG.etoiles(j, k, k.startsWith("a:") ? !((j.urgE || {})[k] > 0) : m.t.length > 0))(URG.cleMoment(m)) : "";   /* notation du moment (comme partout) */
      const ic = (admin && !r.sec && PHASES.fixe(m) ? '<span title="Heure fixe">📌</span>' : "") + (m.t.length ? `<span title="${m.t.length} musique(s)">🎵${m.t.length > 1 ? m.t.length : ""}</span>` : "") + (admin && m.pg && m.pg.on ? '<span title="Musique lancée automatiquement">⏰</span>' : "") + (admin && m.dc && m.dc.on ? '<span title="Décompte sur l\'écran">📺</span>' : "") + (admin && m.ia && m.ia.on ? '<span title="Change AutoMix IA à cette heure">🎛</span>' : "") + (m.c ? '<span title="Commentaire">💬</span>' : "") + (m.ninv ? '<span title="Caché aux invités">🙈</span>' : "");
      return `<div class="mo-l${open ? " on" : ""}" id="mo-${E.esc(okey(r) || key)}" style="border-top:1px solid var(--line)${r.sec ? ";background:rgba(160,82,45,.07);border-radius:8px;padding-left:6px;padding-right:6px" : ""}">
        <div class="row" data-open="${E.esc(okey(r) || "")}" style="flex-wrap:nowrap;gap:8px;padding:11px 0;cursor:pointer"><span style="flex:none;width:68px;color:var(--soft);font-size:14px">${ht || "—"}</span><span style="flex:1">${r.sec ? "🔒 " : ""}${E.esc(m.l)} <small style="color:var(--soft)">${ic}</small></span>${st}<span style="color:var(--soft);flex:none">${open ? "▾" : "›"}</span></div>
        ${open ? `<div style="padding:0 0 12px">
        <div class="row" style="gap:6px;flex-wrap:wrap">${dt}${lock ? "" : `${!r.sec && !daté && J.moments.length > 1 ? `<button class="jx-mu" data-mv="${i}" data-d="-1" aria-label="Monter"${i ? "" : " disabled style=\"opacity:.3\""}>↑</button><button class="jx-mu" data-mv="${i}" data-d="1" aria-label="Descendre"${i < J.moments.length - 1 ? "" : " disabled style=\"opacity:.3\""}>↓</button>` : ""}<button class="btn sm" data-add="${key}">＋ Morceau</button><button class="btn sm" data-ren="${key}">✎ Renommer</button>${r.sec ? "" : `<button class="btn sm${m.ninv ? " on" : ""}" data-ninv="${key}" title="Surprise : n'apparaît pas dans la version pour les invités">${m.ninv ? "🙈 Caché aux invités ✓" : "🙈 Cacher aux invités"}</button>`}${admin ? (r.sec ? `<button class="btn sm" data-show="${key}">👁 Rendre visible</button>` : `<button class="btn sm" data-hide="${key}">🔒 Masquer au client</button>`) : ""}<button class="jx-mu" data-delm="${key}" aria-label="Retirer ce moment">✕</button>`}</div>
        ${r.sec ? '<small style="color:#a0522d;display:block;margin-top:4px">Masqué au client</small>' : ""}
        ${m.lien === "groupe" ? (G => G.length ? `<div style="margin-top:8px"><small style="color:var(--soft)">📋 Groupes à photographier (liste des invités) :</small><div class="chips">${G.map(([g, n]) => `<span class="chip">${E.esc(g)} · ${n}</span>`).join("")}</div></div>` : '<small style="color:var(--soft);display:block;margin-top:6px">📋 Les groupes de la liste des invités s\'afficheront ici.</small>')(LM.groupesPhoto(j)) : m.lien === "prepa" && R.prep_hl ? `<small style="color:var(--soft);display:block;margin-top:6px">📍 ${E.esc(R.prep_hl)}</small>` : ""}
        ${m.t.map((x, k) => trk(x, `${key}.${k}`)).join("") || '<small style="color:var(--soft);display:block;margin-top:6px">Sans musique pour l\'instant.</small>'}
        ${admin && !r.sec && LM.cle(m, R) != null ? `<label class="chip${PHASES.fixe(m) ? " on" : ""}" style="margin-top:10px;min-height:42px"><input type="checkbox" data-mfx="${key}"${PHASES.fixe(m) ? " checked" : ""}>📌 Heure fixe, ne se décale pas</label>` : ""}
        ${admin && !r.sec && window.PROGMUS ? PROGMUS.html(E, m, key, PROGMUS.heure(m, R)) : ""}
        ${r.sec ? "" : `<textarea data-mc="${key}" rows="2" placeholder="Commentaire (facultatif) : qui, comment, une précision…" style="width:100%;margin-top:8px"${dis}>${E.esc(m.c || "")}</textarea>`}</div>` : ""}</div>`; };
    const ajoutHTML = () => lock ? "" : (() => { const S = IDE || IDEES, deja = new Set(J.moments.map(m => norm(m.l))), I = (S[typ] || []).concat(S.tous || []).filter(x => !deja.has(norm(x)));
      return `<p class="jx-ph" style="margin-top:14px">🔎 Chercher ou ajouter un moment</p><div class="jx-add" style="flex-wrap:wrap;gap:6px;margin-top:6px"><input id="mumom" placeholder="Tapez un nom (ex. : cadeaux)" autocomplete="off" style="flex:1;min-width:170px">${LM.dtHtml('id="mumh"', "", "")}${admin ? '<label class="chip" style="font-size:13px"><input type="checkbox" id="musec"> 🔒 Masqué au client</label>' : ""}<button class="btn sm" id="mumadd">Ajouter</button></div><div id="mumatch"></div>`
        + (I.length ? `<p class="jx-ph" style="margin-top:14px">💡 Moments souvent oubliés : touchez pour ajouter</p><div class="chips">${I.map(x => `<button type="button" class="chip" data-idee="${E.esc(x)}">＋ ${E.esc(x)}</button>`).join("")}</div>` : ""); })();
    const suggestionsHTML = () => `<div class="card priv"><b style="font-weight:400">💡 Mes suggestions de moments</b><small style="display:block;color:var(--soft);margin:4px 0 8px">Proposées à tous tes clients selon le type de fête. Touche un nom pour le renommer, ✕ pour le retirer, et ajoute les tiens.</small>
          ${TYPES_I.map(([k, l]) => `<p class="jx-ph">${l}</p><div class="chips">${((IDE || IDEES)[k] || []).map((x, i) => `<span class="chip on" style="gap:6px"><span data-iren="${k}|${i}" style="cursor:pointer" title="Toucher pour renommer">${E.esc(x)}</span><button type="button" data-idel="${k}|${i}" aria-label="Retirer" style="border:0;background:none;color:var(--soft);font-size:16px;cursor:pointer;padding:0 0 0 4px">✕</button></span>`).join("")}</div>
          <div class="jx-add"><input id="miad_${k}" placeholder="Ajouter (${l.toLowerCase()})"><button class="btn sm" data-iadd="${k}">Ajouter</button></div>`).join("")}
          <p style="margin:12px 0 0"><button class="btn sm" id="mireset">↺ Revenir à la liste d'origine</button></p></div>`;
    const PH = PHASES.creer(E, { j, J, R, admin, lock, save: x => save(x), redessine: haut => { const y = scrollY; draw(); scrollTo(0, haut ? 0 : y); }, jouer: x => jouer(x, "ph"), picker: w => picker(w), base: () => base(E),
      rep: c => { Object.assign(R, c); E.call({ action: "esprep", album: E.G, pw: E.pw, rep: c, who: f.prenoms || "" }).catch(() => {}); },
      moment: id => { fermer(); view(Object.assign({}, E, { back: () => { app.onchange = app.onclick = app.oninput = null; view(E, j, "", "soiree"); } }), j, "deroule", id); } });
    const fermer = () => { PH.fin(); if(tmr){ clearTimeout(tmr); if(JSON.stringify(J) !== last) E.call({ action: "espjeu", album: E.G, pw: E.pw, g: "musique", data: J, resume: "musique", who: f.prenoms || "" }).catch(() => {}); } };
    const draw = () => {
      if(mode === "deroule"){ const O = ordre();
        app.innerHTML = `<button class="btn sm" id="muback">← Votre espace</button> <button class="btn sm" id="mudprint">👁 Récapitulatif / imprimer</button><h1 style="margin-top:14px">🗓 Déroulé</h1>
          <p class="sub">Tous les moments de la fête, rangés par heure. Touchez un moment pour régler son heure, ajouter des musiques ou un commentaire. <span class="saved" id="musv"></span></p>
          <div class="card">${O.map(rowM).join("") || '<p class="sub" style="margin:0">Aucun moment pour l\'instant.</p>'}${ajoutHTML()}</div>
          ${admin ? suggestionsHTML() : ""}
          <audio id="muau" controls preload="none" style="width:100%;display:none;position:sticky;bottom:8px"></audio>`;
        wire(); return; }
      if(PH.ouvert()){ app.innerHTML = PH.html(); wire(); return; }
      app.innerHTML = `<button class="btn sm" id="muback">← Votre espace</button><h1 style="margin-top:14px">🎵 Musique <span class="saved" id="musv"></span></h1>
        ${PH.html()}
        <details class="card"${J.eviter || J.notes || PL().some(u => u.trim()) || /^Oui/.test(R.choree || "") ? " open" : ""}><summary style="cursor:pointer;font-size:19px;min-height:44px;display:flex;align-items:center">Autres souhaits (facultatif)</summary>
        <div style="margin-top:12px"><h2>À éviter</h2><textarea id="muev" placeholder="Artistes, morceaux ou styles à ne pas passer"${dis}>${E.esc(J.eviter)}</textarea></div>
        <div style="margin-top:18px"><h2>Danse ou chorégraphie préparée ?</h2><div class="chips" id="mucho">${["Non", "Oui, musique prête", "Oui, besoin d'un montage audio"].map(o => `<label class="chip${(j.rep || {}).choree === o ? " on" : ""}"><input type="radio" name="mucho" value="${E.esc(o)}"${(j.rep || {}).choree === o ? " checked" : ""}${lock ? " disabled" : ""}> ${E.esc(o)}</label>`).join("")}</div>
          ${/^Oui/.test((j.rep || {}).choree || "") ? `<label class="f" for="muchl">Lien de la musique (ou le titre)</label><input id="muchl" value="${E.esc((j.rep || {}).choree_lien || "")}"${lock ? " disabled" : ""}>` : ""}</div>
        <div style="margin-top:18px"><h2>Playlists partagées</h2><p class="sub" style="margin:0 0 6px">Facultatif : les liens de vos playlists Deezer, Spotify ou YouTube (YouTube Music), une par partie de la fête si vous voulez (vin d'honneur, repas, soirée…). Elles apparaissent dans votre déroulé.</p>
          ${PL().map((u, i) => `<select data-plp="${i}"${dis} style="margin:${i ? "12px" : "4px"} 0 4px;width:auto;max-width:100%">${parties(j).map(([k, n]) => `<option value="${E.esc(k)}"${(J.plp || [])[i] === k || (!(J.plp || [])[i] && k === "tout") ? " selected" : ""}>${E.esc(n)}</option>`).join("")}<option value="+">＋ Autre partie…</option></select><div class="row" style="flex-wrap:nowrap;margin-bottom:6px"><input data-pl="${i}" placeholder="https://…" value="${E.esc(u)}"${dis} style="flex:1">${lock || PL().length < 2 ? "" : `<button class="jx-mu" data-pldel="${i}" aria-label="Retirer">✕</button>`}${u && /^https?:/.test(u) ? `<a class="btn sm" href="${E.esc(u)}" target="_blank" rel="noopener">Ouvrir</a>` : ""}</div>`).join("")}
          ${lock ? "" : '<button class="btn sm" data-pladd="1">＋ Ajouter une playlist</button>'}
          <label class="f" for="muno">Un mot pour Alexis</label><textarea id="muno" placeholder="Ambiance souhaitée, moments à éviter, dédicaces…"${dis}>${E.esc(J.notes)}</textarea></div></details>
        <div class="card"><div class="row" style="justify-content:space-between;flex-wrap:nowrap;gap:8px"><div><h2 style="margin:0">Les moments clés</h2><small style="color:var(--soft)">${J.moments.length} moment${J.moments.length > 1 ? "s" : ""} · ${J.moments.filter(m => m.t.length).length} avec musique</small></div><button class="btn sm" id="mudr">🗓 Ouvrir le déroulé</button></div></div>
        ${admin ? `<div class="card priv"><b style="font-weight:400">📋 Liste à préparer</b><small style="display:block;color:var(--soft);margin:4px 0 8px">Tous les morceaux choisis (moments et phases), à copier pour ton téléchargeur Deezer.</small><div class="row"><button class="btn sm" id="mucopy">Copier la liste</button><button class="btn sm" id="mumanq">🛒 Copier les manquants</button><button class="btn sm" id="mudz">⤓ Liens des manquants (Deezer, YouTube…)</button><button class="btn sm" id="mum3u">⤓ Playlist M3U dans Dropbox</button></div>
            <details style="margin-top:10px"><summary style="cursor:pointer;color:var(--soft);font-size:14px">🔑 Clé YouTube (recherche YouTube)</summary><small id="muytst" style="display:block;color:var(--soft);margin:6px 0">Collez votre clé « YouTube Data API v3 » (elle commence par AIza). Elle reste sur le serveur.</small>
              <div class="row" style="flex-wrap:nowrap"><input id="muytk" placeholder="AIza…" autocomplete="off" style="flex:1"><button class="btn sm" id="muytok">Enregistrer</button></div></details></div>` : ""}
        <audio id="muau" controls preload="none" style="width:100%;display:none;position:sticky;bottom:8px"></audio>`;
      wire(); };
    const get = w => { if(w[0] === "c") return [J.coeur, +w.split(".")[1]]; const [a, b] = w.slice(1).split("."); return [w[0] === "s" ? (SX[+a].mus = SX[+a].mus || []) : J.moments[+a].t, +b]; };
    const jouer = async (x, w) => { enCours = w || null; if(x.src === "lien"){ window.open(x.lien, "_blank", "noopener"); return; } const au = document.getElementById("muau"); try{
        let src = ""; if(x.src === "alexis" || x.src === "fichier"){ const r = await E.call({ action: "dbxlink", album: E.G, pw: E.pw, p: x.p }); if(!r.ok) throw new Error(r.error); src = r.link; }
        if(x.src === "deezer"){ const r = await E.call({ action: "deezer", album: E.G, pw: E.pw, id: x.id }); if(!r.ok) throw new Error(r.error); src = (r.res[0] || {}).preview; }   // les extraits Deezer expirent : lien frais à chaque écoute
        if(!src) throw new Error("pas d'extrait"); au.style.display = "block"; au.preload = "auto"; au.src = src; au.onloadedmetadata = () => { au.currentTime = x.d || 0; au.play().catch(() => {}); }; }
      catch(err){ E.toast("Écoute impossible (" + err.message + ")"); } };
    function wire(){
      { const bk = document.getElementById("muback"); bk && (bk.onclick = () => { fermer(); E.back(); }); }   // n'enregistre que s'il reste une modification
      const repSave = (k, v) => { (j.rep = j.rep || {})[k] = v; clearTimeout(repSave[k]); repSave[k] = setTimeout(() => E.call({ action: "esprep", album: E.G, pw: E.pw, rep: { [k]: v }, who: f.prenoms || "" }).catch(() => E.toast("Non enregistré, réessayez")), 600); };   // questions du questionnaire reprises ici
      /* iPhone : le sélecteur date-heure envoie des « change » pendant qu'on fait tourner les roues ; redessiner à ce moment-là
         détruisait le champ ouvert (heure perdue). On enregistre tout de suite, et on ne range la page qu'une fois le champ refermé. */
      let ranger = false, tRep = 0, repEnAttente = {};
      const rangerPlusTard = () => { ranger = true; if(!(document.activeElement && document.activeElement.classList.contains("dtg"))) rangerMaintenant(); };
      /* le tri (qui change l'ordre de J.moments, donc les numéros des champs à l'écran) n'a lieu qu'ici, champ refermé :
         sinon le champ encore ouvert écrivait dans le moment voisin */
      const rangerMaintenant = () => { if(!ranger) return; ranger = false; LM.lier(j); save("moments rangés par heure"); const y = scrollY; draw(); scrollTo(0, y); };
      app.onfocusout = e => { if(e.target.classList && e.target.classList.contains("dtg")) setTimeout(() => { if(!(document.activeElement && document.activeElement.classList.contains("dtg"))) rangerMaintenant(); }, 250); };
      const PG = admin && window.PROGMUS ? PROGMUS.brancher(E, { moment: k => J.moments[+k.slice(1)], heure: m => PROGMUS.heure(m, R), save: (m, x) => save("⏰ " + m.l + " : " + x), redessine: () => { const y = scrollY; draw(); scrollTo(0, y); },
        jouer: (x, k) => jouer(x, "pg" + k), audio: k => { const au = document.getElementById("muau"); return enCours === "pg" + k && au.src && au.readyState > 0 ? au.currentTime : null; } }) : null;
      app.onchange = e => { const t = e.target; if(PG && PG.change(e)) return; if(PH.change(e)) return;
        if(t.dataset.mfx){ const m = J.moments[+t.dataset.mfx.slice(1)]; m.fixe = t.checked; save((t.checked ? "📌 heure fixe : " : "heure mobile : ") + m.l); const y = scrollY; draw(); scrollTo(0, y); return; }
        const g = t.classList && t.classList.contains("dtg") ? t : null;
        if(g && g.dataset.mk){ const key = g.dataset.mk, v = LM.dtVal(g), m = key[0] === "s" ? SX[+key.slice(1)] : J.moments[+key.slice(1)];   /* heure propre (moment libre, jeu, note 🔒) */
          if(v) m.h = v; else delete m.h; if(key[0] === "s") saveSx(); else save("heure : " + m.l + " = " + (v || "—")); rangerPlusTard(); return; }
        if(g && g.dataset.mh){ const h = g.dataset.mh, v = LM.dtVal(g); if(v) R[h] = v; else delete R[h];   /* 🔗 même heure que dans le questionnaire */
          repEnAttente[h] = v; clearTimeout(tRep); tRep = setTimeout(() => { const rp = repEnAttente; repEnAttente = {};   /* une seule écriture, avec la valeur finale */
            E.call({ action: "esprep", album: E.G, pw: E.pw, rep: rp, who: f.prenoms || "" }).then(x => { if(!x.ok) throw new Error(x.error); }).catch(err => E.toast("Heure non enregistrée (" + err.message + ")")); }, 700);
          rangerPlusTard(); return; }
        if(t.dataset.plp != null){ const i = +t.dataset.plp; J.plp = J.plp || []; let v = t.value;
          if(v === "+"){ const n = (prompt("Nom de la partie (ex. : Brunch du lendemain, Cocktail, Après-midi enfants…)") || "").trim().slice(0, 40); if(!n){ const y = scrollY; draw(); scrollTo(0, y); return; }
            J.partiesPlus = (J.partiesPlus || []).filter(x => x !== n).concat(n); v = "x:" + n; }
          while(J.plp.length < PL().length) J.plp.push(""); J.plp[i] = v === "tout" ? "" : v; save("playlist " + (i + 1) + " : " + partieNom(j, v)); const y = scrollY; draw(); scrollTo(0, y); return; }
        if(t.name === "mucho"){ repSave("choree", t.value); const y = scrollY; draw(); scrollTo(0, y); return; } };
      app.oninput = e => {
        if(e.target.dataset.mc){ const m = J.moments[+e.target.dataset.mc.slice(1)]; if(m){ const v = e.target.value.slice(0, 1000); if(v.trim()) m.c = v; else delete m.c; save("commentaire : " + m.l); } return; }
        if(e.target.id === "mumom"){ const q = norm(e.target.value), z = document.getElementById("mumatch"); if(!z) return;
          const O = q.length < 2 ? [] : ordre().filter(x => norm(x.m.l).includes(q) || q.split(" ").every(w => norm(x.m.l).includes(w)));
          z.innerHTML = O.length ? `<small style="color:var(--soft);display:block;margin-top:6px">Existe déjà : touchez pour l'ouvrir</small><div class="chips">${O.map(x => `<button type="button" class="chip" data-goto="${E.esc(okey(x))}">${E.esc((LM.dtTxt(x.m.lien && LM.T.find(t => t.id === x.m.lien) ? R[LM.T.find(t => t.id === x.m.lien).h] : x.m.h) || "") + " ")}${x.sec ? "🔒 " : ""}${E.esc(x.m.l)}</button>`).join("")}</div>` : q.length >= 2 ? '<small style="color:var(--soft);display:block;margin-top:6px">Aucun moment de ce nom : « Ajouter » le crée.</small>' : "";
          document.querySelectorAll("[data-idee]").forEach(b => b.style.display = !q || norm(b.dataset.idee).includes(q) ? "" : "none"); return; }
        if(e.target.id === "muchl") return repSave("choree_lien", e.target.value); if(e.target.dataset.pl != null){ PL()[+e.target.dataset.pl] = e.target.value.trim(); plSync(); return save("playlists"); } const t = e.target, k = { muev: "eviter", muno: "notes" }[t.id]; if(k){ J[k] = t.value; save(k); } };
      app.onclick = e => { if(PG && PG.click(e)) return; if(mode !== "deroule" && PH.click(e)) return;
        if(e.target.closest("[data-pladd]")){ PL().push(""); const y = scrollY; draw(); scrollTo(0, y); const L = app.querySelectorAll("[data-pl]"); L[L.length - 1].focus(); return; }
        const pd = e.target.closest("[data-pldel]"); if(pd){ PL().splice(+pd.dataset.pldel, 1); if(J.plp) J.plp.splice(+pd.dataset.pldel, 1); plSync(); save("playlists"); const y = scrollY; draw(); scrollTo(0, y); return; }
        const a = e.target.closest("[data-add]"); if(a) return picker(a.dataset.add);
        const d = e.target.closest("[data-del]"); if(d){ const [L, k] = get(d.dataset.del); const x = L.splice(k, 1)[0]; persist(d.dataset.del, "− " + x.titre); const y = scrollY; draw(); scrollTo(0, y); return; }
        /* 🔒 masquer un moment = le ranger dans les notes secrètes (gardées à part, jamais envoyées au client) ; 👁 l'inverse */
        const ni = e.target.closest("[data-ninv]"); if(ni){ const mm = J.moments[+ni.dataset.ninv.slice(1)]; if(mm.ninv) delete mm.ninv; else mm.ninv = true; save((mm.ninv ? "caché aux invités : " : "visible des invités : ") + mm.l); const y = scrollY; draw(); scrollTo(0, y); return; }
        const hd = e.target.closest("[data-hide]"); if(hd){ const n = +hd.dataset.hide.slice(1), mm = J.moments[n], lk = LM.T.find(t => t.id === mm.lien);
          if(mm.pg && mm.pg.on && !confirm("Un moment masqué ne peut pas lancer sa musique tout seul : le lancement automatique sera perdu. Masquer quand même ?")) return;
          SX.push(Object.assign({ t: (mm.l + (mm.c ? " — " + mm.c : "")).slice(0, 1000), fait: false, mus: (mm.t || []).slice(0, 5) }, (lk ? R[lk.h] : mm.h) ? { h: lk ? R[lk.h] : mm.h } : {}));
          if(mm.lien){ J.sans = J.sans || []; if(!J.sans.includes(mm.lien)) J.sans.push(mm.lien); }
          J.moments.splice(n, 1); saveSx(); save("moment masqué : " + mm.l); ouv = "s" + (SX.length - 1); E.toast("🔒 « " + mm.l + " » est masqué au client"); const y = scrollY; draw(); scrollTo(0, y); return; }
        const sw = e.target.closest("[data-show]"); if(sw){ const n = +sw.dataset.show.slice(1), x = SX[n];
          const [l0, ...c0] = String(x.t).split(" — "), nm = Object.assign({ l: l0.slice(0, 80), t: x.mus || [], perso: true }, x.h ? { h: x.h } : {}, c0.length ? { c: c0.join(" — ") } : {}); J.moments.push(nm); SX.splice(n, 1); saveSx(); LM.lier(j); ouv = nm.id; save("moment rendu visible : " + nm.l);
          E.toast("👁 « " + nm.l + " » est visible du client"); const y = scrollY; draw(); scrollTo(0, y); return; }
        const op = e.target.closest("[data-open]"); if(op && !e.target.closest(".urged")){ ouv = ouv === op.dataset.open ? null : op.dataset.open; const y = scrollY; draw(); scrollTo(0, y); return; }
        const gt = e.target.closest("[data-goto]"); if(gt){ ouv = gt.dataset.goto; draw(); const el = document.getElementById("mo-" + ouv); el && el.scrollIntoView({ block: "center" }); return; }
        if(e.target.id === "mudr"){ view(Object.assign({}, E, { back: () => { app.onchange = app.onclick = app.oninput = null; view(E, j); } }), j, "deroule"); return; }
        if(e.target.id === "mudprint"){ DEROULE.view(Object.assign({}, E, { retour: "✎ Modifier", back: () => { app.onchange = app.onclick = app.oninput = null; view(E, j, "deroule"); } }), j); return; }
        const rn = e.target.closest("[data-ren]"); if(rn && !lock){ const key = rn.dataset.ren, sx = key[0] === "s", o = sx ? SX[+key.slice(1)] : J.moments[+key.slice(1)];
          const v = (prompt("Nom du moment :", sx ? o.t : o.l) || "").trim(); if(!v) return; if(sx){ o.t = v.slice(0, 1000); saveSx(); } else { o.l = v.slice(0, 80); save("moment renommé : " + v); } const y = scrollY; draw(); scrollTo(0, y); return; }
        const p = e.target.closest("[data-play]"); if(p){ const [L, k] = get(p.dataset.play); return jouer(L[k], p.dataset.play); }
        const dp = e.target.closest("[data-dep]"); if(dp){ const [L, k] = get(dp.dataset.dep), x = L[k], au = document.getElementById("muau");
          const ici = enCours === dp.dataset.dep && au.src && !isNaN(au.currentTime) ? Math.round(au.currentTime) : null;
          const v = prompt("Point de départ (facultatif), en minutes:secondes.\n" + (ici != null ? "Proposé : la position de l'écoute en cours.\n" : "Astuce : lancez ▶, puis touchez ⏱ au bon moment.\n") + "Vide = depuis le début.", ici != null ? mmss(ici) : x.d ? mmss(x.d) : "");
          if(v === null) return; const m = v.trim().match(/^(?:(\d+)[:'m ]\s*)?(\d+(?:[.,]\d+)?)\s*s?$/);
          if(v.trim() && !m) return E.toast("Format attendu : 1:25 (ou 85)");
          const d = v.trim() ? Math.round((+(m[1] || 0)) * 60 + parseFloat(m[2].replace(",", "."))) : 0;
          if(d) x.d = d; else delete x.d; persist(dp.dataset.dep, x.titre + (d ? " · départ " + mmss(d) : " · depuis le début")); const y = scrollY; draw(); scrollTo(0, y); return; }
        /* ordre de la soirée : ↑ ↓ sur les moments et sur les morceaux d'un moment (la playlist M3U suit cet ordre) */
        const mv = e.target.closest("[data-mv]"); if(mv){ const a = +mv.dataset.mv, b = a + +mv.dataset.d; if(b < 0 || b >= J.moments.length) return;
          [J.moments[a], J.moments[b]] = [J.moments[b], J.moments[a]]; LM.trier(J, R); save("ordre : " + J.moments.map(m => m.l).join(" › ")); const y = scrollY; draw(); scrollTo(0, y); return; }
        const tv = e.target.closest("[data-tmv]"); if(tv){ const [L, k] = get(tv.dataset.tmv), b = (k - 1 + L.length) % L.length;
          [L[k], L[b]] = [L[b], L[k]]; persist(tv.dataset.tmv, "ordre des morceaux"); const y = scrollY; draw(); scrollTo(0, y); return; }
        const dm = e.target.closest("[data-delm]"); if(dm){ const key = dm.dataset.delm, n = +key.slice(1);
          if(key[0] === "s"){ const x = SX[n]; if(!confirm("Retirer le moment 🔒 « " + x.t + " » du déroulé ? (la note secrète reste, sans heure ni musique)")) return; delete x.h; delete x.mus; saveSx(); const y = scrollY; draw(); scrollTo(0, y); return; }
          const mm = J.moments[n]; if(!confirm("Retirer « " + mm.l + " »" + (mm.t.length ? " et ses " + mm.t.length + " morceau(x)" : "") + " ?")) return;
          if(mm.lien){ J.sans = J.sans || []; if(!J.sans.includes(mm.lien)) J.sans.push(mm.lien); }   // ne revient pas tout seul
          J.moments.splice(n, 1); save("moment retiré : " + mm.l); const y = scrollY; draw(); scrollTo(0, y); return; }
        const ideSave = msg => { E.call({ action: "musidees", album: E.G, pw: E.pw, idees: IDE }).then(r => { if(!r.ok) throw new Error(r.error); E.toast(msg); }).catch(err => E.toast("Non enregistré (" + err.message + ")")); const y = scrollY; draw(); scrollTo(0, y); };
        const irn = e.target.closest("[data-iren]"); if(irn){ const [k, i] = irn.dataset.iren.split("|"); IDE = JSON.parse(JSON.stringify(IDE || IDEES)); const old = IDE[k][+i];
          const v = (prompt("Renommer la suggestion :", old) || "").trim(); if(!v || v === old) return; IDE[k][+i] = v;
          const m = J.moments.find(m => norm(m.l) === norm(old)); if(m){ m.l = v; save("moment renommé : " + old + " → " + v); }   // le moment déjà ajouté à cet événement suit le nouveau nom
          return ideSave("✓ « " + old + " » → « " + v + " »" + (m ? " (aussi dans ses moments clés)" : "")); }
        const idl = e.target.closest("[data-idel]"); if(idl){ const [k, i] = idl.dataset.idel.split("|"); IDE = JSON.parse(JSON.stringify(IDE || IDEES)); const x = IDE[k].splice(+i, 1)[0]; return ideSave("✓ « " + x + " » retiré des suggestions"); }
        const ida = e.target.closest("[data-iadd]"); if(ida){ const k = ida.dataset.iadd, v = document.getElementById("miad_" + k).value.trim(); if(!v) return; IDE = JSON.parse(JSON.stringify(IDE || IDEES)); (IDE[k] = IDE[k] || []).push(v.slice(0, 80)); return ideSave("✓ « " + v + " » ajouté aux suggestions"); }
        if(e.target.id === "mireset"){ if(!confirm("Revenir à la liste de suggestions d'origine ?")) return; IDE = JSON.parse(JSON.stringify(IDEES)); return ideSave("✓ Liste d'origine rétablie"); }
        const id = e.target.closest("[data-idee]"); if(id){ const y = scrollY; J.moments.push({ l: id.dataset.idee, t: [], perso: true }); LM.lier(j); save("moment : " + id.dataset.idee); draw(); scrollTo(0, y); return; }
        if(e.target.id === "mumadd"){ const v = document.getElementById("mumom").value.trim(), h = LM.dtVal(document.getElementById("mumh")), sec = (document.getElementById("musec") || {}).checked; if(!v) return E.toast("Donnez un nom au moment");
          if(sec){ SX.push(Object.assign({ t: v.slice(0, 1000), fait: false, mus: [] }, h ? { h } : {})); saveSx(); if(!h) E.toast("Moment 🔒 ajouté aux notes secrètes : donnez-lui une heure pour le voir ici"); }
          else { const nm = Object.assign({ l: v.slice(0, 80), t: [], perso: true }, h ? { h } : {}); J.moments.push(nm); LM.lier(j); ouv = nm.id; save("moment : " + v); }   /* le nouveau moment s'ouvre : musique, commentaire */
          const y = scrollY; draw(); scrollTo(0, y); return; }
        if(e.target.id === "muytok"){ const k = document.getElementById("muytk"); E.call({ action: "ytkey", album: E.G, pw: E.pw, key: k.value.trim() }).then(r => { if(!r.ok) throw new Error(r.error); k.value = ""; E.toast("✓ Clé YouTube enregistrée : la recherche YouTube est active"); }).catch(err => E.toast("Non enregistrée (" + err.message + ")")); return; }
        if(e.target.id === "mum3u"){ const b = e.target; b.disabled = true; b.textContent = "Création…";
          const go = () => E.call({ action: "m3u", album: E.G, pw: E.pw }).then(r => { if(!r.ok) throw new Error(r.error); E.toast("✓ " + r.chemin.split("/").pop() + " : " + r.morceaux + " morceau" + (r.morceaux > 1 ? "x" : "") + (r.aTrouver ? " · " + r.aTrouver + " à trouver" : "")); })
            .catch(err => E.toast("M3U impossible (" + err.message + ")")).finally(() => { b.disabled = false; b.textContent = "⤓ Playlist M3U dans Dropbox"; });
          if(JSON.stringify(J) !== last){ clearTimeout(tmr); last = JSON.stringify(J); E.call({ action: "espjeu", album: E.G, pw: E.pw, g: "musique", data: J, resume: "musique", who: f.prenoms || "" }).then(go); } else go(); return; }
        /* morceaux qui ne sont pas dans la discothèque : moments, coups de cœur et musiques du jeu des 12 mois (🛒) */
        const manquants = () => { const L = J.moments.flatMap(m => m.t).concat(J.coeur).filter(x => x.src !== "alexis");
          Object.values(((j.jeux || {}).m12 || {}).mus || {}).forEach(m => { if(m && !m.p && m.dz) L.push({ src: "deezer", id: m.dz, titre: m.titre, artiste: m.artiste }); if(m && m.l) m.l.forEach(x => { if(x && !x.p && x.dz) L.push({ src: "deezer", id: x.dz, titre: x.titre, artiste: x.artiste }); }); });
          const vus = new Set(); return L.filter(x => { const k = x.id || x.lien || (x.artiste + "|" + x.titre).toLowerCase(); if(vus.has(k)) return false; vus.add(k); return true; }); };
        if(e.target.id === "mumanq"){ const L = manquants(); if(!L.length) return E.toast("Rien ne manque : tout est dans ta discothèque");
          return navigator.clipboard.writeText(L.map(x => (x.artiste ? x.artiste + " - " : "") + x.titre).join("\n")).then(() => E.toast("✓ " + L.length + " morceau(x) à trouver copiés (Artiste - Titre, prêt pour TuneMyMusic)")); }
        if(e.target.id === "mudz"){ const L = manquants(); if(!L.length) return E.toast("Rien ne manque : tout est dans ta discothèque");
          const dz = L.filter(x => x.src === "deezer" && x.id), li = L.filter(x => x.lien && /^https?:/.test(x.lien)), txt = L.filter(x => !(x.src === "deezer" && x.id) && !(x.lien && /^https?:/.test(x.lien)));
          const nom = x => (x.artiste ? x.artiste + " - " : "") + x.titre;
          const out = [(f.date || "") + " " + (f.titre || "Événement") + " : morceaux à trouver", ""]
            .concat(dz.length ? ["# Deezer (" + dz.length + ")"].concat(dz.map(x => "https://www.deezer.com/track/" + x.id)).concat([""]) : [])
            .concat(li.length ? ["# YouTube et autres liens (" + li.length + ")"].concat(li.map(x => x.lien)).concat([""]) : [])
            .concat(txt.length ? ["# À chercher (sans lien)"].concat(txt.map(nom)).concat([""]) : [])
            .concat(["# Liste Artiste - Titre (TuneMyMusic)"]).concat(L.map(nom));
          const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([out.join("\n") + "\n"], { type: "text/plain;charset=utf-8" }));
          a.download = ((f.date || "") + " " + (f.titre || "evenement")).trim().replace(/[\/\\:*?"<>|]/g, " ") + " - liens a telecharger.txt"; document.body.appendChild(a); a.click(); a.remove();
          return E.toast("⤓ " + L.length + " morceau(x) : " + dz.length + " Deezer, " + li.length + " lien(s)"); }
        if(e.target.id === "mucopy"){ const L = J.moments.flatMap(m => m.t.map(x => [m.l, x])).concat(J.coeur.map(x => ["Coup de cœur", x]));
          navigator.clipboard.writeText(L.map(([m, x]) => `${x.artiste ? x.artiste + " - " : ""}${x.titre}   (${m}${x.d ? ", départ " + mmss(x.d) : ""}${x.src === "alexis" ? ", déjà dans ta discothèque" : ""})`).join("\n")).then(() => E.toast("✓ " + L.length + " morceaux copiés")); } };
    }
    /* choix d'un morceau : discothèque d'Alexis, Deezer, ou écrit à la main */
    function picker(where){
      const ov = document.createElement("div"); ov.className = "jx-pk"; document.body.appendChild(ov); document.body.style.overflow = "hidden";
      let onglet = "alexis"; const au = new Audio();
      const close = () => { au.pause(); ov.remove(); document.body.style.overflow = ""; };
      const ph = where.startsWith("p:") ? PH.cible(where.slice(2)) : null, sx = where[0] === "s", o = where === "c" || ph ? null : sx ? SX[+where.slice(1)] : J.moments[+where.slice(1)];
      const cible = ph ? ph : where === "c" ? J.coeur : sx ? (o.mus = o.mus || []) : o.t, titre = ph ? ph.titre : where === "c" ? "Coup de cœur" : sx ? "🔒 " + o.t : o.l;
      const add = x => { cible.push(x); if(!ph) persist(where, "＋ " + x.titre + " (" + titre + ")"); close(); const y = scrollY; draw(); scrollTo(0, y); };
      ov.innerHTML = `<div class="jx-pc"><div class="row" style="justify-content:space-between;flex-wrap:nowrap"><b style="font-weight:400">🎵 ${E.esc(titre)}</b><button class="btn sm" data-x="1">Fermer</button></div>
        <div class="chips" style="margin-top:8px" id="muong">${[["alexis", "🎧 Discothèque d'Alexis"], ["deezer", "🔎 Deezer"], ["youtube", "▶ YouTube"], ["fichier", "📎 Mon fichier (mp3, mp4…)"], ["libre", "✎ Autre (texte ou lien)"]].map(([k, l]) => `<label class="chip${k === onglet ? " on" : ""}"><input type="radio" name="muo" value="${k}"${k === onglet ? " checked" : ""}>${l}</label>`).join("")}</div>
        <input class="jx-ps" placeholder="Titre, artiste…" autocomplete="off"><div class="jx-pr"></div></div>`;
      ov.querySelector(".jx-pc").style.cssText += ";position:fixed;inset:0;max-height:none;height:100%;border-radius:0;overflow:auto;padding-top:calc(14px + env(safe-area-inset-top));padding-bottom:calc(20px + env(safe-area-inset-bottom))";   // plein écran : plus confortable pour chercher et écouter
      const inp = ov.querySelector(".jx-ps"), res = ov.querySelector(".jx-pr"), mm = s => Math.floor(s / 60) + ":" + String(Math.round(s % 60)).padStart(2, "0");
      let D = [], tq = 0;
      const render = async () => { const q = inp.value.trim(), nq = norm(q);
        inp.style.display = onglet === "alexis" || onglet === "fichier" ? "none" : "";   // la case de saisie revient en quittant l'onglet discothèque
        /* 📎 fichier joint : envoyé dans le Dropbox d'Alexis (dossier de l'événement), joué ici et repris tel quel dans la playlist M3U */
        if(onglet === "fichier"){ res.innerHTML = `<label class="btn pri" style="margin-top:12px;display:inline-block">📎 Choisir un fichier audio ou vidéo<input type="file" id="mufile" accept="audio/*,video/*,.mp3,.mp4,.m4a,.wav,.aac,.flac,.ogg,.mov" style="display:none"></label>
          <p class="sub" style="margin-top:8px">Une musique à vous (montage, chorégraphie, version spéciale…), 300 Mo au plus. Elle est rangée avec votre événement chez Alexis.</p><div id="mufp"></div>`;
          res.querySelector("#mufile").onchange = async ev => { const fi = ev.target.files[0]; if(!fi) return; const pr = res.querySelector("#mufp");
            if(!/\.(mp3|mp4|m4a|wav|aac|flac|ogg|mov)$/i.test(fi.name)) return pr.innerHTML = '<p class="sub">Format non pris en charge (mp3, mp4, m4a, wav, aac, flac, ogg, mov).</p>';
            if(fi.size > 300 * 1048576) return pr.innerHTML = '<p class="sub">Fichier trop lourd (300 Mo au plus).</p>';
            const CH = 6 * 1048576, b64 = async b => { const u = new Uint8Array(await b.arrayBuffer()); let t = ""; for(let i = 0; i < u.length; i += 32768) t += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(t); };
            try{ let sid = "", off = 0, p = "";
              for(let o = 0; o < fi.size || o === 0; o += CH){ const fin = o + CH >= fi.size, etape = o === 0 ? (fin ? "un" : "start") : fin ? "finish" : "append";
                pr.innerHTML = `<p class="sub">Envoi… ${Math.min(100, Math.round(100 * (o + CH) / fi.size))} %</p>`;
                const x = await E.call({ action: "musup", album: E.G, pw: E.pw, etape, sid, off, nom: fi.name, data: await b64(fi.slice(o, o + CH)) }); if(!x.ok) throw new Error(x.error);
                sid = x.sid || sid; off = o + Math.min(CH, fi.size - o); p = x.p || p; if(fin) break; }
              return add({ src: "fichier", titre: fi.name.replace(/\.[^.]+$/, "").slice(0, 120), artiste: "", p, nomf: fi.name.slice(0, 160) });
            }catch(err){ pr.innerHTML = `<p class="sub">Envoi impossible (${E.esc(err.message)}).</p>`; } };
          return; }
        if(onglet === "libre") inp.placeholder = "Titre - Artiste, ou un lien (Spotify, SoundCloud…)"; else inp.placeholder = "Titre, artiste…";
        if(onglet === "libre"){ res.innerHTML = q ? `<button class="btn pri" data-libre="1" style="margin-top:10px">＋ Ajouter « ${E.esc(q)} »</button><small style="display:block;color:var(--soft);margin-top:6px">${/^https?:\/\//i.test(q) ? "Le lien sera ouvert depuis la liste (▶)." : "Écrivez « Titre - Artiste », Alexis le trouvera."}</small>` : '<p class="sub" style="margin-top:10px">Écrivez « Titre - Artiste », ou collez le lien d\'une vidéo YouTube (ou autre).</p>'; return; }
        if(onglet === "alexis"){ inp.style.display = "none"; res.innerHTML = '<button class="btn pri" data-disco="1" style="margin-top:12px">🎧 Ouvrir la discothèque d\'Alexis</button><p class="sub" style="margin-top:8px">Recherche, styles, décennies, écoute en entier.</p>'; return; }
        inp.style.display = "";
        if(nq.length < 2){ res.innerHTML = '<p class="sub" style="margin-top:10px">Tapez au moins 2 lettres.</p>'; return; }
        if(onglet === "alexis"){ let B; try{ res.innerHTML = BASE ? "" : '<p class="sub" style="margin-top:10px">Chargement de la discothèque…</p>'; B = await base(E); }catch(err){ res.innerHTML = `<p class="sub">Discothèque indisponible (${E.esc(err.message)}).</p>`; return; }
          const ws = nq.split(" "), out = []; for(const t of B.t){ const h = B.n[t.k] || (B.n[t.k] = norm(t[2] + " " + t[3] + " " + t[1])); if(ws.every(w => h.includes(w))){ out.push(t); if(out.length >= 50) break; } }
          D = out.map(t => ({ src: "alexis", p: B.dirs[t[0]] + "/" + t[1], titre: t[2] || t[1].replace(/\.[^.]+$/, ""), artiste: t[3] || "", dur: t[4] }));
        } else { clearTimeout(tq); await new Promise(r => tq = setTimeout(r, 350)); if(inp.value.trim() !== q) return;
          try{ if(onglet === "youtube"){ const r = await E.call({ action: "youtube", album: E.G, pw: E.pw, q }); if(!r.ok) throw new Error(r.error);
              D = r.res.map(x => ({ src: "lien", yt: x.id, titre: x.titre, artiste: x.chaine, img: x.img, lien: "https://www.youtube.com/watch?v=" + x.id })); }   // morceau YouTube = un lien (▶ l'ouvre), à trouver pour Alexis
            else { const r = await E.call({ action: "deezer", album: E.G, pw: E.pw, q }); if(!r.ok) throw new Error(r.error); D = r.res.map(x => Object.assign({ src: "deezer" }, x)); } }catch(err){ res.innerHTML = `<p class="sub">Recherche impossible (${E.esc(err.message)}).</p>`; return; } }
        res.innerHTML = D.length ? D.map((x, k) => `<div style="display:flex;gap:4px;align-items:stretch"><button class="jx-mu" data-pv="${k}" style="flex:none" title="Écouter">▶</button><button class="jx-pi" data-pick="${k}" style="flex:1">${x.img ? `<img src="${E.esc(x.img)}" alt="" loading="lazy" style="float:left;width:72px;aspect-ratio:16/9;object-fit:cover;border-radius:6px;margin:0 8px 0 0">` : ""}${E.esc(x.titre)}${x.artiste ? ` <span style="color:var(--soft)">· ${E.esc(x.artiste)}</span>` : ""}<small style="display:block;color:var(--soft);font-size:12px">${x.dur ? mm(x.dur) : ""}${x.album ? " · " + E.esc(x.album) : ""}${x.src === "deezer" ? " · extrait 30 s" : ""}${x.yt ? "YouTube · ▶ pour regarder" : ""}</small></button></div>`).join("") : '<p class="sub" style="margin-top:10px">Aucun morceau trouvé.</p>'; };
      inp.oninput = render; render(); setTimeout(() => inp.focus(), 50);
      ov.onchange = e => { if(e.target.name === "muo"){ onglet = e.target.value; ov.querySelectorAll("#muong .chip").forEach(c => c.classList.toggle("on", c.querySelector("input").checked)); render(); } };
      ov.onclick = async e => { if(e.target === ov || e.target.closest("[data-x]")) return close();
        if(e.target.closest("[data-disco]")){ let B; try{ B = await base(E); }catch(err){ return E.toast("Discothèque indisponible (" + err.message + ")"); } au.pause(); ov.style.display = "none";
          DISCO.open(E, { titre: titre, base: B, admin, onPick: x => add(x.src === "deezer" ? { src: "deezer", titre: x.titre, artiste: x.artiste, id: x.id } : x.src === "lien" ? { src: "lien", titre: x.titre, artiste: x.artiste, yt: x.yt, lien: x.lien } : { src: "alexis", titre: x.titre, artiste: x.artiste, p: x.p }) }); setTimeout(() => { if(!document.body.contains(ov)) return; const watch = setInterval(() => { if(document.body.style.overflow === ""){ clearInterval(watch); if(document.body.contains(ov)){ ov.style.display = ""; document.body.style.overflow = "hidden"; } } }, 300); }, 500); return; }
        const pv = e.target.closest("[data-pv]"); if(pv && D[+pv.dataset.pv].yt){ const x = D[+pv.dataset.pv]; au.pause(); let pl = ov.querySelector("#muyt");
          if(!pl){ pl = document.createElement("div"); pl.id = "muyt"; pl.style.cssText = "position:sticky;top:0;z-index:2;background:var(--bg);padding:6px 0"; res.before(pl); }
          pl.innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(x.yt)}?autoplay=1&playsinline=1" allow="autoplay; encrypted-media" allowfullscreen style="width:100%;aspect-ratio:16/9;border:0;border-radius:10px"></iframe>`; return; }
        if(pv){ const x = D[+pv.dataset.pv]; try{ let src = x.preview; if(x.src === "alexis"){ const r = await E.call({ action: "dbxlink", album: E.G, pw: E.pw, p: x.p }); if(!r.ok) throw new Error(r.error); src = r.link; } au.src = src; au.play(); E.toast("▶ " + x.titre); }catch(err){ E.toast("Écoute impossible (" + err.message + ")"); } return; }
        const pk = e.target.closest("[data-pick]"); if(pk){ const x = D[+pk.dataset.pick]; return add({ src: x.src, titre: x.titre, artiste: x.artiste, p: x.p, id: x.id, lien: x.lien }); }
        if(e.target.closest("[data-libre]")){ const v = inp.value.trim();
          if(/^https?:\/\//i.test(v)){ const yt = /youtu\.?be/i.test(v); return add({ src: "lien", titre: yt ? "Vidéo YouTube" : "Lien", artiste: "", lien: v.slice(0, 400) }); }
          const [ti, ar] = v.split(/\s+-\s+/); return add({ src: "libre", titre: (ti || "").trim().slice(0, 120), artiste: (ar || "").trim().slice(0, 120) }); } };
    }
    if(focus === "soiree"){ ouv = null; if(admin) PH.va("", "soiree"); } draw(); scrollTo(0, 0); if(focus){ const el = document.getElementById("mo-" + focus); el && setTimeout(() => el.scrollIntoView({ block: "center" }), 50); } if(lie0){ last = ""; save("moments rangés selon le questionnaire"); }
    if(!IDE_LU) E.call({ action: "musidees", album: E.G, pw: E.pw }).then(r => { IDE_LU = true; if(r.ok && r.idees){ IDE = r.idees; const y = scrollY; draw(); scrollTo(0, y); } }).catch(() => {});
  }
  /* choisir un morceau dans la discothèque d'Alexis (ex. moment secret des notes) */
  const choisir = async (E, titre, onPick) => { let B; try{ B = await base(E); }catch(err){ return E.toast("Discothèque indisponible (" + err.message + ")"); }
    DISCO.open(E, { titre, base: B, admin: true, onPick: x => onPick(x.src === "deezer" ? { src: "deezer", titre: x.titre, artiste: x.artiste, id: x.id } : x.src === "lien" ? { src: "lien", titre: x.titre, artiste: x.artiste, yt: x.yt, lien: x.lien } : { src: "alexis", titre: x.titre, artiste: x.artiste, p: x.p }) }); };
  return { neuf, view, neuf, choisir, parties, playlistsDe };
})();
