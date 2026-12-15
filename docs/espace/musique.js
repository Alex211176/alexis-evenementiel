/* 🎵 Musique de l'espace client : un morceau (ou plusieurs) par moment clé, styles aimés, à éviter, playlist collaborative.
   Trois façons de choisir un morceau : la discothèque d'Alexis (écoute complète), Deezer (extrait de 30 s), ou l'écrire.
   Tout s'enregistre en tâche de fond (action espjeu, g = "musique"). */
window.MUSIQUE = (() => {
  const STYLES = window.STYLES_MUS;   // liste partagée avec la page avant devis (questions.js)
  const MOMENTS = {
    mariage: ["Entrée des mariés dans la salle", "Ouverture de bal (première danse)", "Dessert : arrivée du dessert", "Dernière chanson de la soirée"],
    bapteme: ["Église : entrée", "Église : sortie", "Cérémonie : entrée", "Cérémonie : sortie"],
    autre: ["Cérémonie : entrée", "Cérémonie : sortie"],
    anniv: ["Entrée de la personne fêtée", "Dessert : arrivée du dessert", "Ouverture de la soirée dansante", "Dernière chanson de la soirée"],
    autre: ["Ouverture de la soirée dansante", "Dessert : arrivée du dessert", "Dernière chanson de la soirée"] };
  /* classiques qu'on oublie souvent : proposés en un toucher (selon le type de fête) */
  const IDEES = {
    tous: ["Arrivée des invités / apéritif", "Ouverture du buffet", "Entrée des plats", "Dessert : arrivée du dessert", "Dessert : coupe du gâteau", "Dessert : ouverture de la bouteille",
      "Discours", "Vidéo ou diaporama surprise", "Lancer du saucisson", "Course à la bouteille de vin", "Jeu des binômes", "Jeu des 12 mois", "Chanson pour les enfants", "Le slow de la soirée", "Chanson de groupe (danse en ligne)"],
    mariage: ["Mairie : entrée", "Mairie : sortie", "Église : entrée", "Église : sortie", "Cérémonie laïque : entrée", "Cérémonie laïque : sortie", "Entrée des mariés dans la salle", "Ouverture de bal (première danse)", "Danse avec les parents", "Lancer du bouquet", "Lancer de la jarretière"],
    bapteme: ["Église : entrée", "Église : sortie", "Cérémonie : entrée", "Cérémonie : sortie"],
    autre: ["Cérémonie : entrée", "Cérémonie : sortie"],
    anniv: ["Entrée de la personne fêtée", "Dessert : souffler les bougies", "Ouverture des cadeaux"] };
  const TYPES_I = [["mariage", "Mariage"], ["bapteme", "Baptême"], ["anniv", "Anniversaire"], ["autre", "Autres fêtes"], ["tous", "Toutes les fêtes"]];
  let IDE = null, IDE_LU = false;   // la liste d'Alexis (serveur), sinon celle ci-dessus
  const norm = t => String(t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
  let BASE = null;
  const base = async E => { if(BASE) return BASE; const r = await E.call({ action: "musiques", album: E.G, pw: E.pw }); if(!r.ok) throw new Error(r.error);
    const B = JSON.parse(r.base); B.t.forEach((t, k) => t.k = k); B.n = {}; B.dbx = !!r.dbx; return BASE = B; };

  const neuf = j => ({ moments: (MOMENTS[QTYPE((j.fiche || {}).type)] || MOMENTS.autre).map(l => ({ l, t: [] })), styles: [], eviter: "", playlist: "", coeur: [], notes: "" });
  function view(E, j){
    JEUX.css(); const app = E.app, f = j.fiche || {}, admin = j.role === "admin", lock = !admin && j.verrou, dis = lock ? " disabled" : "";
    j.jeux = j.jeux || {};
    const typ = QTYPE(f.type);
    const J = j.jeux.musique = j.jeux.musique || neuf(j);
    const R = j.rep = j.rep || {}, LM = window.LIENS_MUS, lie0 = LM.lier(j);   /* 🔗 moments liés au questionnaire : heures, traditions, jeux */
    if(!J.styles.length) J.styles = OPTIONS.styles(j).slice();   // déjà cochés avant devis, sinon proposés selon l'âge fêté
    let last = JSON.stringify(J), tmr = 0;
    const save = (resume) => { clearTimeout(tmr); tmr = setTimeout(() => { const cur = JSON.stringify(J); if(cur === last) return; const sv = document.getElementById("musv"); sv && (sv.textContent = "enregistrement…");
      E.call({ action: "espjeu", album: E.G, pw: E.pw, g: "musique", data: J, resume: resume || "musique", who: f.prenoms || "" }).then(r => { if(!r.ok) throw new Error(r.error === "verrou" ? "fiche close" : r.error); last = cur; const e = document.getElementById("musv"); if(e){ e.textContent = "✓ enregistré"; setTimeout(() => e.textContent = "", 1800); } })
        .catch(err => E.toast("Non enregistré (" + err.message + ")")); }, 800); };
    const mmss = s => Math.floor(s / 60) + ":" + String(Math.round(s % 60)).padStart(2, "0");
    let enCours = null;   // morceau en écoute (pour « départ ici »)
    /* plusieurs playlists partagées (J.playlists) ; J.playlist garde la première, pour la compatibilité */
    const PL = () => { if(!Array.isArray(J.playlists)) J.playlists = J.playlist ? [J.playlist] : [""]; if(!J.playlists.length) J.playlists = [""]; return J.playlists; };
    const plSync = () => { J.playlist = J.playlists.find(u => u.trim()) || ""; };
    const trk = (x, where) => `<div class="row" style="padding:6px 0;border-top:1px solid var(--line);flex-wrap:nowrap;gap:6px"><span style="flex:1;font-size:15px">${E.esc(x.titre)}${x.artiste ? ` <span style="color:var(--soft)">· ${E.esc(x.artiste)}</span>` : ""}<small style="display:block;color:var(--soft);font-size:12px">${x.src === "alexis" ? "🎧 Discothèque d'Alexis" : x.src === "deezer" ? "Deezer" : x.src === "lien" ? "🔗 " + E.esc(String(x.lien || "").replace(/^https?:\/\/(www\.)?/, "").slice(0, 40)) : "✎ écrit à la main"}${x.d ? " · ⏱ départ à " + mmss(x.d) : ""}</small></span>${x.src !== "libre" ? `${!lock && where[0] === "m" && (J.moments[+where.slice(1).split(".")[0]] || { t: [] }).t.length > 1 ? `<button class="jx-mu" data-tmv="${where}" data-d="-1" aria-label="Monter">↑</button>` : ""}<button class="jx-mu" data-play="${where}" title="Écouter">▶</button>` : ""}${!lock && x.src === "alexis" ? `<button class="jx-mu" data-dep="${where}" title="Point de départ (facultatif)"${x.d ? ' style="border-color:var(--acc)"' : ""}>⏱</button>` : ""}${lock ? "" : `<button class="jx-mu" data-del="${where}" aria-label="Retirer">✕</button>`}</div>`;
    const draw = () => {
      app.innerHTML = `<button class="btn sm" id="muback">← Votre espace</button><h1 style="margin-top:14px">🎵 Musique</h1>
        <p class="sub">Choisissez les morceaux des moments importants, et dites-moi ce que vous aimez (ou pas). Je compose le reste de la soirée à partir de là. <span class="saved" id="musv"></span></p>
        <div class="card"><h2>Vos styles préférés</h2><div class="chips">${STYLES.map(s => `<label class="chip${J.styles.includes(s) ? " on" : ""}"><input type="checkbox" data-sty value="${E.esc(s)}"${J.styles.includes(s) ? " checked" : ""}${dis}>${E.esc(s)}</label>`).join("")}</div></div>
        <div class="card"><div class="row" style="justify-content:space-between;flex-wrap:nowrap"><h2 style="margin:0">Vos coups de cœur</h2>${lock ? "" : '<button class="btn sm" data-add="c">＋ Morceau</button>'}</div><p class="sub" style="margin:4px 0 6px">Les morceaux qui vous ressemblent, à passer pendant la soirée.</p>${J.coeur.map((x, k) => trk(x, `c.${k}`)).join("")}</div>
        <div class="card"><h2>À éviter</h2><textarea id="muev" placeholder="Artistes, morceaux ou styles à ne pas passer"${dis}>${E.esc(J.eviter)}</textarea></div>
        <div class="card"><h2>Danse ou chorégraphie préparée ?</h2><div class="chips" id="mucho">${["Non", "Oui, musique prête", "Oui, besoin d'un montage audio"].map(o => `<label class="chip${(j.rep || {}).choree === o ? " on" : ""}"><input type="radio" name="mucho" value="${E.esc(o)}"${(j.rep || {}).choree === o ? " checked" : ""}${lock ? " disabled" : ""}> ${E.esc(o)}</label>`).join("")}</div>
          ${/^Oui/.test((j.rep || {}).choree || "") ? `<label class="f" for="muchl">Lien de la musique (ou le titre)</label><input id="muchl" value="${E.esc((j.rep || {}).choree_lien || "")}"${lock ? " disabled" : ""}>` : ""}</div>
        <div class="card"><h2>Playlists partagées</h2><p class="sub" style="margin:0 0 6px">Facultatif : les liens de vos playlists collaboratives Deezer, Spotify ou YouTube (YouTube Music), où vos invités peuvent ajouter leurs envies. Une par plateforme si vous voulez.</p>
          ${PL().map((u, i) => `<div class="row" style="flex-wrap:nowrap;margin-bottom:6px"><input data-pl="${i}" placeholder="https://…" value="${E.esc(u)}"${dis} style="flex:1">${lock || PL().length < 2 ? "" : `<button class="jx-mu" data-pldel="${i}" aria-label="Retirer">✕</button>`}${u && /^https?:/.test(u) ? `<a class="btn sm" href="${E.esc(u)}" target="_blank" rel="noopener">Ouvrir</a>` : ""}</div>`).join("")}
          ${lock ? "" : '<button class="btn sm" data-pladd="1">＋ Ajouter une playlist</button>'}
          <label class="f" for="muno">Un mot pour Alexis</label><textarea id="muno" placeholder="Ambiance souhaitée, moments à éviter, dédicaces…"${dis}>${E.esc(J.notes)}</textarea></div>
        <div class="card"><h2>Les moments clés</h2><p class="sub" style="margin:0 0 6px">Un ou plusieurs morceaux par moment, à écouter avant de choisir. Ceux qui ont une heure se rangent tout seuls (la même heure que dans le questionnaire) ; placez les autres avec ↑ ↓.</p>
          ${J.moments.map((m, i) => `<div style="padding:10px 0;border-top:1px solid var(--line)"><div class="row" style="justify-content:space-between;flex-wrap:nowrap"><b style="font-weight:400">${E.esc(m.l)}${(() => { const t = LM.T.find(x => x.id === m.lien); if(!m.lien) return ` <input type="time" data-mhm="${i}" value="${E.esc(/^\d\d:\d\d$/.test(m.h || "") ? m.h : "")}"${dis} title="Heure de ce moment (facultative)" style="width:auto;min-width:92px;min-height:30px;display:inline-block;padding:2px 6px;font-size:14px;margin-left:4px;vertical-align:middle">`;
          return t ? ` <input type="time" data-mh="${t.h}" value="${E.esc(/^\d\d:\d\d$/.test(R[t.h] || "") ? R[t.h] : "")}"${dis} title="Heure (la même que dans le questionnaire)" style="width:auto;min-width:92px;min-height:30px;display:inline-block;padding:2px 6px;font-size:14px;margin-left:4px;vertical-align:middle">` : LM.cle(m, R) != null ? ' <small style="color:var(--soft)">🔗 placé selon le questionnaire</small>' : ""; })()}</b>${lock ? "" : `<span class="row" style="gap:4px;flex-wrap:nowrap">${J.moments.length > 1 && LM.cle(m, R) == null ? `<button class="jx-mu" data-mv="${i}" data-d="-1" aria-label="Monter ce moment"${i ? "" : " disabled style=\"opacity:.3\""}>↑</button><button class="jx-mu" data-mv="${i}" data-d="1" aria-label="Descendre ce moment"${i < J.moments.length - 1 ? "" : " disabled style=\"opacity:.3\""}>↓</button>` : ""}<button class="btn sm" data-add="m${i}">＋ Morceau</button>${true ? `<button class="jx-mu" data-delm="${i}" aria-label="Retirer ce moment">✕</button>` : ""}</span>`}</div>
            ${m.t.map((x, k) => trk(x, `m${i}.${k}`)).join("") || '<small style="color:var(--soft)">Pas encore choisi : Alexis peut vous proposer.</small>'}</div>`).join("")}
          ${lock ? "" : (() => { const S = IDE || IDEES, deja = new Set(J.moments.map(m => norm(m.l))), I = (S[typ] || []).concat(S.tous || []).filter(x => !deja.has(norm(x)));
            return (I.length ? `<p class="jx-ph" style="margin-top:14px">💡 Moments souvent oubliés : touchez pour ajouter</p><div class="chips">${I.map(x => `<button type="button" class="chip" data-idee="${E.esc(x)}">＋ ${E.esc(x)}</button>`).join("")}</div>` : "")
              + `<div class="jx-add"><input id="mumom" placeholder="Autre moment, à votre façon"><button class="btn sm" id="mumadd">Ajouter</button></div>`; })()}</div>
        ${admin ? `<div class="card priv"><b style="font-weight:400">💡 Mes suggestions de moments</b><small style="display:block;color:var(--soft);margin:4px 0 8px">Proposées à tous tes clients selon le type de fête. Touche un nom pour le renommer, ✕ pour le retirer, et ajoute les tiens.</small>
          ${TYPES_I.map(([k, l]) => `<p class="jx-ph">${l}</p><div class="chips">${((IDE || IDEES)[k] || []).map((x, i) => `<span class="chip on" style="gap:6px"><span data-iren="${k}|${i}" style="cursor:pointer" title="Toucher pour renommer">${E.esc(x)}</span><button type="button" data-idel="${k}|${i}" aria-label="Retirer" style="border:0;background:none;color:var(--soft);font-size:16px;cursor:pointer;padding:0 0 0 4px">✕</button></span>`).join("")}</div>
          <div class="jx-add"><input id="miad_${k}" placeholder="Ajouter (${l.toLowerCase()})"><button class="btn sm" data-iadd="${k}">Ajouter</button></div>`).join("")}
          <p style="margin:12px 0 0"><button class="btn sm" id="mireset">↺ Revenir à la liste d'origine</button></p></div>` : ""}
        ${admin ? `<div class="card priv"><b style="font-weight:400">📋 Liste à préparer</b><small style="display:block;color:var(--soft);margin:4px 0 8px">Tous les morceaux choisis (moments et coups de cœur), à copier pour ton téléchargeur Deezer.</small><div class="row"><button class="btn sm" id="mucopy">Copier la liste</button><button class="btn sm" id="mumanq">🛒 Copier les manquants</button><button class="btn sm" id="mudz">⤓ Liens des manquants (Deezer, YouTube…)</button><button class="btn sm" id="mum3u">⤓ Playlist M3U dans Dropbox</button></div>
            <details style="margin-top:10px"><summary style="cursor:pointer;color:var(--soft);font-size:14px">🔑 Clé YouTube (recherche YouTube)</summary><small id="muytst" style="display:block;color:var(--soft);margin:6px 0">Collez votre clé « YouTube Data API v3 » (elle commence par AIza). Elle reste sur le serveur.</small>
              <div class="row" style="flex-wrap:nowrap"><input id="muytk" placeholder="AIza…" autocomplete="off" style="flex:1"><button class="btn sm" id="muytok">Enregistrer</button></div></details></div>` : ""}
        <audio id="muau" controls preload="none" style="width:100%;display:none;position:sticky;bottom:8px"></audio>`;
      wire(); };
    const get = w => { if(w[0] === "c") return [J.coeur, +w.split(".")[1]]; const [a, b] = w.slice(1).split("."); return [J.moments[+a].t, +b]; };
    const jouer = async (x, w) => { enCours = w || null; if(x.src === "lien"){ window.open(x.lien, "_blank", "noopener"); return; } const au = document.getElementById("muau"); try{
        let src = ""; if(x.src === "alexis"){ const r = await E.call({ action: "dbxlink", album: E.G, pw: E.pw, p: x.p }); if(!r.ok) throw new Error(r.error); src = r.link; }
        if(x.src === "deezer"){ const r = await E.call({ action: "deezer", album: E.G, pw: E.pw, id: x.id }); if(!r.ok) throw new Error(r.error); src = (r.res[0] || {}).preview; }   // les extraits Deezer expirent : lien frais à chaque écoute
        if(!src) throw new Error("pas d'extrait"); au.style.display = "block"; au.src = src; au.onloadedmetadata = () => { au.currentTime = x.d || 0; au.play().catch(() => {}); }; }
      catch(err){ E.toast("Écoute impossible (" + err.message + ")"); } };
    function wire(){
      document.getElementById("muback").onclick = () => { if(tmr){ clearTimeout(tmr); if(JSON.stringify(J) !== last) E.call({ action: "espjeu", album: E.G, pw: E.pw, g: "musique", data: J, resume: "musique", who: f.prenoms || "" }).catch(() => {}); } E.back(); };   // n'enregistre que s'il reste une modification
      const repSave = (k, v) => { (j.rep = j.rep || {})[k] = v; clearTimeout(repSave[k]); repSave[k] = setTimeout(() => E.call({ action: "esprep", album: E.G, pw: E.pw, rep: { [k]: v }, who: f.prenoms || "" }).catch(() => E.toast("Non enregistré, réessayez")), 600); };   // questions du questionnaire reprises ici
      app.onchange = e => { const t = e.target;
        if(t.dataset.mhm != null){ const m = J.moments[+t.dataset.mhm]; if(t.value) m.h = t.value; else delete m.h;   /* heure propre à un moment libre */
          LM.trier(J, R); save("heure : " + m.l + " = " + (t.value || "—")); const y = scrollY; draw(); scrollTo(0, y); return; }
        if(t.dataset.mh){ const h = t.dataset.mh, v = t.value; if(v) R[h] = v; else delete R[h];   /* 🔗 même heure que dans le questionnaire */
          E.call({ action: "esprep", album: E.G, pw: E.pw, rep: { [h]: v }, who: f.prenoms || "" }).then(x => { if(!x.ok) throw new Error(x.error); }).catch(err => E.toast("Heure non enregistrée (" + err.message + ")"));
          LM.lier(j); save("heure : " + h + " = " + (v || "—")); const y = scrollY; draw(); scrollTo(0, y); return; }
        if(t.name === "mucho"){ repSave("choree", t.value); const y = scrollY; draw(); scrollTo(0, y); return; }
        if(t.dataset.sty != null){ J.styles = [...app.querySelectorAll("[data-sty]:checked")].map(x => x.value); t.closest(".chip").classList.toggle("on", t.checked); save("styles : " + J.styles.join(", ")); (j.rep = j.rep || {}).mstyles = J.styles.slice(); E.call({ action: "esprep", album: E.G, pw: E.pw, rep: { mstyles: J.styles }, who: f.prenoms || "" }).catch(() => {}); } };
      app.oninput = e => { if(e.target.id === "muchl") return repSave("choree_lien", e.target.value); if(e.target.dataset.pl != null){ PL()[+e.target.dataset.pl] = e.target.value.trim(); plSync(); return save("playlists"); } const t = e.target, k = { muev: "eviter", muno: "notes" }[t.id]; if(k){ J[k] = t.value; save(k); } };
      app.onclick = e => {
        if(e.target.closest("[data-pladd]")){ PL().push(""); const y = scrollY; draw(); scrollTo(0, y); const L = app.querySelectorAll("[data-pl]"); L[L.length - 1].focus(); return; }
        const pd = e.target.closest("[data-pldel]"); if(pd){ PL().splice(+pd.dataset.pldel, 1); plSync(); save("playlists"); const y = scrollY; draw(); scrollTo(0, y); return; }
        const a = e.target.closest("[data-add]"); if(a) return picker(a.dataset.add);
        const d = e.target.closest("[data-del]"); if(d){ const [L, k] = get(d.dataset.del); const x = L.splice(k, 1)[0]; save("− " + x.titre); return draw(); }
        const p = e.target.closest("[data-play]"); if(p){ const [L, k] = get(p.dataset.play); return jouer(L[k], p.dataset.play); }
        const dp = e.target.closest("[data-dep]"); if(dp){ const [L, k] = get(dp.dataset.dep), x = L[k], au = document.getElementById("muau");
          const ici = enCours === dp.dataset.dep && au.src && !isNaN(au.currentTime) ? Math.round(au.currentTime) : null;
          const v = prompt("Point de départ (facultatif), en minutes:secondes.\n" + (ici != null ? "Proposé : la position de l'écoute en cours.\n" : "Astuce : lancez ▶, puis touchez ⏱ au bon moment.\n") + "Vide = depuis le début.", ici != null ? mmss(ici) : x.d ? mmss(x.d) : "");
          if(v === null) return; const m = v.trim().match(/^(?:(\d+)[:'m ]\s*)?(\d+(?:[.,]\d+)?)\s*s?$/);
          if(v.trim() && !m) return E.toast("Format attendu : 1:25 (ou 85)");
          const d = v.trim() ? Math.round((+(m[1] || 0)) * 60 + parseFloat(m[2].replace(",", "."))) : 0;
          if(d) x.d = d; else delete x.d; save(x.titre + (d ? " · départ " + mmss(d) : " · depuis le début")); const y = scrollY; draw(); scrollTo(0, y); return; }
        /* ordre de la soirée : ↑ ↓ sur les moments et sur les morceaux d'un moment (la playlist M3U suit cet ordre) */
        const mv = e.target.closest("[data-mv]"); if(mv){ const a = +mv.dataset.mv, b = a + +mv.dataset.d; if(b < 0 || b >= J.moments.length) return;
          [J.moments[a], J.moments[b]] = [J.moments[b], J.moments[a]]; LM.trier(J, R); save("ordre : " + J.moments.map(m => m.l).join(" › ")); const y = scrollY; draw(); scrollTo(0, y); return; }
        const tv = e.target.closest("[data-tmv]"); if(tv){ const [L, k] = get(tv.dataset.tmv), b = (k - 1 + L.length) % L.length;
          [L[k], L[b]] = [L[b], L[k]]; save("ordre des morceaux"); const y = scrollY; draw(); scrollTo(0, y); return; }
        const dm = e.target.closest("[data-delm]"); if(dm){ const mm = J.moments[+dm.dataset.delm]; if(mm.t.length && !confirm("Retirer « " + mm.l + " » et ses " + mm.t.length + " morceau(x) ?")) return; J.moments.splice(+dm.dataset.delm, 1); save("moment retiré"); return draw(); }
        const ideSave = msg => { E.call({ action: "musidees", album: E.G, pw: E.pw, idees: IDE }).then(r => { if(!r.ok) throw new Error(r.error); E.toast(msg); }).catch(err => E.toast("Non enregistré (" + err.message + ")")); const y = scrollY; draw(); scrollTo(0, y); };
        const irn = e.target.closest("[data-iren]"); if(irn){ const [k, i] = irn.dataset.iren.split("|"); IDE = JSON.parse(JSON.stringify(IDE || IDEES)); const old = IDE[k][+i];
          const v = (prompt("Renommer la suggestion :", old) || "").trim(); if(!v || v === old) return; IDE[k][+i] = v;
          const m = J.moments.find(m => norm(m.l) === norm(old)); if(m){ m.l = v; save("moment renommé : " + old + " → " + v); }   // le moment déjà ajouté à cet événement suit le nouveau nom
          return ideSave("✓ « " + old + " » → « " + v + " »" + (m ? " (aussi dans ses moments clés)" : "")); }
        const idl = e.target.closest("[data-idel]"); if(idl){ const [k, i] = idl.dataset.idel.split("|"); IDE = JSON.parse(JSON.stringify(IDE || IDEES)); const x = IDE[k].splice(+i, 1)[0]; return ideSave("✓ « " + x + " » retiré des suggestions"); }
        const ida = e.target.closest("[data-iadd]"); if(ida){ const k = ida.dataset.iadd, v = document.getElementById("miad_" + k).value.trim(); if(!v) return; IDE = JSON.parse(JSON.stringify(IDE || IDEES)); (IDE[k] = IDE[k] || []).push(v.slice(0, 80)); return ideSave("✓ « " + v + " » ajouté aux suggestions"); }
        if(e.target.id === "mireset"){ if(!confirm("Revenir à la liste de suggestions d'origine ?")) return; IDE = JSON.parse(JSON.stringify(IDEES)); return ideSave("✓ Liste d'origine rétablie"); }
        const id = e.target.closest("[data-idee]"); if(id){ const y = scrollY; J.moments.push({ l: id.dataset.idee, t: [], perso: true }); save("moment : " + id.dataset.idee); draw(); scrollTo(0, y); return; }
        if(e.target.id === "mumadd"){ const v = document.getElementById("mumom").value.trim(); if(!v) return; J.moments.push({ l: v.slice(0, 80), t: [], perso: true }); save("moment : " + v); return draw(); }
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
      const cible = where === "c" ? J.coeur : J.moments[+where.slice(1)].t, titre = where === "c" ? "Coup de cœur" : J.moments[+where.slice(1)].l;
      const add = x => { cible.push(x); save("＋ " + x.titre + " (" + titre + ")"); close(); draw(); };
      ov.innerHTML = `<div class="jx-pc"><div class="row" style="justify-content:space-between;flex-wrap:nowrap"><b style="font-weight:400">🎵 ${E.esc(titre)}</b><button class="btn sm" data-x="1">Fermer</button></div>
        <div class="chips" style="margin-top:8px" id="muong">${[["alexis", "🎧 Discothèque d'Alexis"], ["deezer", "🔎 Deezer"], ["youtube", "▶ YouTube"], ["libre", "✎ Autre (texte ou lien)"]].map(([k, l]) => `<label class="chip${k === onglet ? " on" : ""}"><input type="radio" name="muo" value="${k}"${k === onglet ? " checked" : ""}>${l}</label>`).join("")}</div>
        <input class="jx-ps" placeholder="Titre, artiste…" autocomplete="off"><div class="jx-pr"></div></div>`;
      ov.querySelector(".jx-pc").style.cssText += ";position:fixed;inset:0;max-height:none;height:100%;border-radius:0;overflow:auto;padding-top:calc(14px + env(safe-area-inset-top));padding-bottom:calc(20px + env(safe-area-inset-bottom))";   // plein écran : plus confortable pour chercher et écouter
      const inp = ov.querySelector(".jx-ps"), res = ov.querySelector(".jx-pr"), mm = s => Math.floor(s / 60) + ":" + String(Math.round(s % 60)).padStart(2, "0");
      let D = [], tq = 0;
      const render = async () => { const q = inp.value.trim(), nq = norm(q);
        inp.style.display = onglet === "alexis" ? "none" : "";   // la case de saisie revient en quittant l'onglet discothèque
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
          DISCO.open(E, { titre: titre, base: B, admin, onPick: x => add(x.src === "deezer" ? { src: "deezer", titre: x.titre, artiste: x.artiste, id: x.id } : { src: "alexis", titre: x.titre, artiste: x.artiste, p: x.p }) }); setTimeout(() => { if(!document.body.contains(ov)) return; const watch = setInterval(() => { if(document.body.style.overflow === ""){ clearInterval(watch); if(document.body.contains(ov)){ ov.style.display = ""; document.body.style.overflow = "hidden"; } } }, 300); }, 500); return; }
        const pv = e.target.closest("[data-pv]"); if(pv && D[+pv.dataset.pv].yt){ const x = D[+pv.dataset.pv]; au.pause(); let pl = ov.querySelector("#muyt");
          if(!pl){ pl = document.createElement("div"); pl.id = "muyt"; pl.style.cssText = "position:sticky;top:0;z-index:2;background:var(--bg);padding:6px 0"; res.before(pl); }
          pl.innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(x.yt)}?autoplay=1&playsinline=1" allow="autoplay; encrypted-media" allowfullscreen style="width:100%;aspect-ratio:16/9;border:0;border-radius:10px"></iframe>`; return; }
        if(pv){ const x = D[+pv.dataset.pv]; try{ let src = x.preview; if(x.src === "alexis"){ const r = await E.call({ action: "dbxlink", album: E.G, pw: E.pw, p: x.p }); if(!r.ok) throw new Error(r.error); src = r.link; } au.src = src; au.play(); E.toast("▶ " + x.titre); }catch(err){ E.toast("Écoute impossible (" + err.message + ")"); } return; }
        const pk = e.target.closest("[data-pick]"); if(pk){ const x = D[+pk.dataset.pick]; return add({ src: x.src, titre: x.titre, artiste: x.artiste, p: x.p, id: x.id, lien: x.lien }); }
        if(e.target.closest("[data-libre]")){ const v = inp.value.trim();
          if(/^https?:\/\//i.test(v)){ const yt = /youtu\.?be/i.test(v); return add({ src: "lien", titre: yt ? "Vidéo YouTube" : "Lien", artiste: "", lien: v.slice(0, 400) }); }
          const [ti, ar] = v.split(/\s+-\s+/); return add({ src: "libre", titre: (ti || "").trim().slice(0, 120), artiste: (ar || "").trim().slice(0, 120) }); } };
    }
    draw(); scrollTo(0, 0); if(lie0){ last = ""; save("moments rangés selon le questionnaire"); }
    if(!IDE_LU) E.call({ action: "musidees", album: E.G, pw: E.pw }).then(r => { IDE_LU = true; if(r.ok && r.idees){ IDE = r.idees; const y = scrollY; draw(); scrollTo(0, y); } }).catch(() => {});
  }
  /* choisir un morceau dans la discothèque d'Alexis (ex. moment secret des notes) */
  const choisir = async (E, titre, onPick) => { let B; try{ B = await base(E); }catch(err){ return E.toast("Discothèque indisponible (" + err.message + ")"); }
    DISCO.open(E, { titre, base: B, admin: true, onPick: x => onPick(x.src === "deezer" ? { src: "deezer", titre: x.titre, artiste: x.artiste, id: x.id } : { src: "alexis", titre: x.titre, artiste: x.artiste, p: x.p }) }); };
  return { view, neuf, choisir };
})();
