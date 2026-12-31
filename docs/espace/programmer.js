/* ⏰ Musique programmée d'un moment (Alexis seul) : le morceau part tout seul, calé pour qu'un instant précis tombe à l'heure du moment.
   m.pg = { on, r, s, avec } : r = instant du morceau (en secondes depuis le début du fichier) qui doit tomber à l'heure du moment ;
   s = instant du morceau où l'autre platine baisse (facultatif : son qui commence plus tard, ex. décompte muet ; vide = dès le départ) ;
   fin = point de sortie (facultatif) : à cet instant du morceau, le titre suivant s'enchaîne ; vide = jusqu'au bout ;
   avec = "vdj" (VirtualDJ) ou "mac" (le Mac le joue lui-même) ;
   rv = true : suit la révélation photos en direct (décalée, en pause ou lancée au bouton) ;
   mode = "pile" (instant r calé sur l'heure) ou "auto" (l'Automix enchaîne le morceau à cette heure, depuis son point de départ : ni r, ni s) ; absent = "pile" si heure fixe ou r réglé, sinon "auto" ;
   ia = { apres, max4 } : AutoMix IA au départ du morceau. apres = "vdj" (bascule sur VirtualDJ) ou "integre" (le lecteur intégré s'arrête puis reprend), absent = on n'y touche pas ; max4 = pas de 5★ avant. Le départ est calculé : heure du moment - (r - point de départ du morceau).
   C'est le programme du Mac qui lance (scripts/musique-programmee/musique.py) ; il relit ces réglages tout seul. */
window.PROGMUS = (() => {
  const JOUABLE = /\.(mp3|m4a|aac|wav|flac|ogg|mp4|mov)$/i;
  const morceaux = m => (m.t || []).filter(x => (x.src === "alexis" || x.src === "fichier") && JOUABLE.test(x.p || "")), morceau = m => morceaux(m)[0];   // le 2e s'enchaîne après le 1er (même règle dans musique.py)
  const arr = s => Math.round(s * 10) / 10;
  const txt = s => { const d = Math.round(s * 10), e = Math.floor(d / 10); return Math.floor(e / 60) + ":" + String(e % 60).padStart(2, "0") + (d % 10 ? "," + d % 10 : ""); };
  /* « 1:23 », « 1:23,5 », « 83,5 » → secondes ; "" → null ; illisible → NaN */
  const lire = v => { v = String(v || "").trim(); if(!v) return null; const x = v.match(/^(?:(\d+)\s*[:'m]\s*)?(\d+(?:[.,]\d+)?)\s*s?$/); return x ? arr((+(x[1] || 0)) * 60 + parseFloat(x[2].replace(",", "."))) : NaN; };
  const horloge = s => { s = ((s % 86400) + 86400) % 86400; const d = Math.round(s * 10), e = Math.floor(d / 10), p = n => String(n).padStart(2, "0"); return p(Math.floor(e / 3600) % 24) + ":" + p(Math.floor(e / 60) % 60) + ":" + p(e % 60) + (d % 10 ? "," + d % 10 : ""); };
  const hm = n => { n = ((Math.floor(n) % 1440) + 1440) % 1440; return String(Math.floor(n / 60)).padStart(2, "0") + "h" + String(n % 60).padStart(2, "0"); };
  /* heure exacte du moment (jamais une heure « environ ») : celle du questionnaire s'il y est lié, sinon la sienne ; même règle dans musique.py */
  const heure = (m, R) => { const LM = window.LIENS_MUS, t = LM.T.find(x => x.id === m.lien); return LM.min(t ? (R || {})[t.h] : m.h); };
  const auto = m => { const p = m.pg || {}; return p.mode ? p.mode === "auto" : !(window.PHASES && PHASES.fixe(m)) && p.r == null; };   // même règle dans musique.py
  /* état d'une programmation : { ok, msg } ; n = heure du moment en minutes depuis le début du jour J */
  const etat = (m, n) => { const x = morceau(m), p = m.pg || {}, d = x ? +x.d || 0 : 0;
    if(n == null) return { ok: false, msg: p.rv ? "Règle l'heure de la révélation photos. Au bouton, le morceau partira avec elle." : "Donne une heure à ce moment." };
    if(!x) return { ok: false, msg: (m.t || []).length ? "Ce morceau ne peut pas partir tout seul (Deezer, YouTube ou texte). Choisis-le dans ta discothèque ou joins le fichier." : "Ajoute le morceau : « ＋ Morceau », dans ta discothèque ou en joignant un fichier." };
    const f = p.fin, hors = f != null && (f <= (auto(m) || p.r == null ? d : p.r) + 1 || (x.dur && f >= x.dur)), so = f != null ? " Sortie à " + txt(f) + "." : "";
    if(auto(m) && hors) return { ok: false, msg: "Le point de sortie doit être après le départ et avant la fin du morceau." };
    if(auto(m)) return { ok: true, depart: Math.floor(n) * 60, msg: "✓ Vers " + hm(n) + ", l'Automix enchaîne ce morceau" + (d ? " à partir de " + txt(d) : " depuis le début") + ", puis continue." + so };
    if(p.r == null) return { ok: false, msg: "Indique l'instant du morceau qui doit tomber à " + hm(n) + "." };
    if(p.r < d) return { ok: false, msg: "Cet instant est avant le point de départ du morceau (" + txt(d) + ")." };
    if(x.dur && p.r > x.dur) return { ok: false, msg: "Cet instant est après la fin du morceau (" + txt(x.dur) + ")." };
    if(p.s != null && (p.avec || "vdj") === "vdj"){ if(p.s < d || (x.dur && p.s > x.dur)) return { ok: false, msg: "L'instant où l'autre platine baisse est en dehors du morceau." }; }
    if(hors) return { ok: false, msg: "Le point de sortie doit être après " + txt(p.r) + " et avant la fin du morceau." };
    const bas = p.s != null && (p.avec || "vdj") === "vdj" ? " L'autre platine baisse à " + horloge(Math.floor(n) * 60 - (p.r - p.s)) + "." : "";
    return { ok: true, depart: Math.floor(n) * 60 - (p.r - d), msg: "✓ Départ à " + horloge(Math.floor(n) * 60 - (p.r - d)) + (d ? ", à " + txt(d) + " du morceau" : ", depuis le début") + ". À " + hm(n) + " pile : " + txt(p.r) + "." + bas + (f != null ? " Sortie à " + horloge(Math.floor(n) * 60 + f - p.r) + " (" + txt(f) + ")." : "") }; };
  const css = () => { if(document.getElementById("pgcss")) return; const s = document.createElement("style"); s.id = "pgcss";
    s.textContent = `.pg{margin:12px 0 0;padding:12px}.pg .chip{min-height:40px}.pg input[data-pgr],.pg input[data-pgs],.pg input[data-pgf]{width:110px;min-height:44px;font-size:18px;text-align:center}.pg .btn{min-height:42px}.pg .pgm{display:block;margin-top:10px;font-size:15px}.pg .pgm.non{color:var(--warn)}.pg .pgl{display:block;margin:12px 0 6px;font-size:15px}.pg small{color:var(--soft);font-size:13px;display:block;margin-top:8px}`; document.head.appendChild(s); };
  const IA = [["", "Ne rien changer"], ["integre", "S'arrête, puis reprend"], ["vdj", "Continue dans VirtualDJ"]], apres = (p, m) => { const a = (p.ia || {}).apres || (m && window.PHASES && PHASES.fixe(m) ? "integre" : ""); return a === "vdj" && (p.avec || "vdj") !== "vdj" ? "" : a; };
  const poseIa = (p, k, v) => { p.ia = Object.assign({}, p.ia); if(v) p.ia[k] = v; else delete p.ia[k]; if(!Object.keys(p.ia).length) delete p.ia; };
  const html = (E, m, key, n) => { css(); const p = m.pg || {}, x = morceau(m), s = etat(m, n);
    return `<div class="card priv pg" data-pg="${key}"><label class="chip${p.on ? " on" : ""}"><input type="checkbox" data-pgon${p.on ? " checked" : ""}>⏰ Lancer la musique automatiquement</label>
      ${!p.on ? "" : `${x ? `<span class="pgl">🎵 ${E.esc(x.titre)}${x.artiste ? " · " + E.esc(x.artiste) : ""}</span>
        <span class="pgl">Départ du morceau</span><div class="chips">${[["pile", "Pile à l'heure"], ["auto", "Enchaîné par l'Automix"]].map(([k, l]) => `<label class="chip${(auto(m) ? "auto" : "pile") === k ? " on" : ""}"><input type="radio" name="pgm-${key}" data-pgmo value="${k}"${(auto(m) ? "auto" : "pile") === k ? " checked" : ""}>${l}</label>`).join("")}</div>
        ${auto(m) ? `<small>Pour commencer plus loin dans le morceau, touche ⏱ à côté de son titre. Bingo Disco choisi dans la régie : il baisse, puis reprend après.</small>` : `<label class="pgl" for="pgr-${key}">Instant du morceau qui tombe à ${n == null ? "l'heure du moment" : hm(n) + " pile"}</label>
        <div class="row" style="gap:6px;flex-wrap:wrap"><input id="pgr-${key}" data-pgr inputmode="text" autocomplete="off" placeholder="1:23,5" value="${p.r == null ? "" : txt(p.r)}"><button class="btn sm" data-pgn="-0.1" aria-label="Un dixième de seconde plus tôt">−0,1</button><button class="btn sm" data-pgn="0.1" aria-label="Un dixième de seconde plus tard">＋0,1</button></div>
        <div class="row" style="gap:6px;flex-wrap:wrap;margin-top:8px"><button class="btn sm" data-pgp>▶ Écouter</button><button class="btn sm" data-pgi>📍 C'est ici</button></div>
        <div data-pgz${(p.avec || "vdj") === "vdj" ? "" : " hidden"}><label class="pgl" for="pgs-${key}">L'autre platine baisse à cet instant du morceau</label>
        <div class="row" style="gap:6px;flex-wrap:wrap"><input id="pgs-${key}" data-pgs inputmode="text" autocomplete="off" placeholder="départ" value="${p.s == null ? "" : txt(p.s)}"><button class="btn sm" data-pgj>📍 C'est ici</button></div><small>Vide : dès le départ. À remplir si le son commence plus tard.</small></div>
        <span class="pgl">Jouer avec</span><div class="chips">${[["vdj", "VirtualDJ"], ["mac", "Le Mac directement"]].map(([k, l]) => `<label class="chip${(p.avec || "vdj") === k ? " on" : ""}"><input type="radio" name="pga-${key}" data-pga value="${k}"${(p.avec || "vdj") === k ? " checked" : ""}>${l}</label>`).join("")}</div>
        <span class="pgl">AutoMix IA après le départ</span><div class="chips">${IA.filter(([k]) => k || !(window.PHASES && PHASES.fixe(m))).map(([k, l]) => `<label class="chip${apres(p, m) === k ? " on" : ""}"${k === "vdj" && (p.avec || "vdj") !== "vdj" ? " hidden" : ""}><input type="radio" name="pgx-${key}" data-pgx value="${k}"${apres(p, m) === k ? " checked" : ""}>${l}</label>`).join("")}</div>`}
        <label class="pgl" for="pgf-${key}">Point de sortie : le titre suivant s'enchaîne ici</label>
        <div class="row" style="gap:6px;flex-wrap:wrap"><input id="pgf-${key}" data-pgf inputmode="text" autocomplete="off" placeholder="la fin" value="${p.fin == null ? "" : txt(p.fin)}"><button class="btn sm" data-pge>▶ Écouter</button><button class="btn sm" data-pgk>📍 C'est ici</button></div><small>Vide : le morceau va jusqu'au bout.</small>
        <span class="pgl">Ensuite : ${morceaux(m)[1] ? "🎵 " + E.esc(morceaux(m)[1].titre) + (morceaux(m)[1].artiste ? " · " + E.esc(morceaux(m)[1].artiste) : "") : "AutoMix IA choisit"}</span><small>${morceaux(m)[1] ? "Puis AutoMix IA reprend." : "Pour choisir toi-même, ajoute un deuxième morceau à ce moment."}</small>
        <div class="chips" style="margin-top:8px"><label class="chip${(p.ia || {}).max4 ? " on" : ""}"><input type="checkbox" data-pg4${(p.ia || {}).max4 ? " checked" : ""}>Garder les 5★ pour après</label></div>
        ${m.lien === "revel" ? `<div class="chips" style="margin-top:8px"><label class="chip${p.rv ? " on" : ""}"><input type="checkbox" data-pgv${p.rv ? " checked" : ""}>Suivre la révélation photos</label></div><small>Même si tu la décales ou la lances au bouton.</small>` : ""}` : ""}
        <span class="pgm${s.ok ? "" : " non"}" role="status">${E.esc(s.msg)}</span>
        <small>Le programme « Musique programmée » doit être ouvert sur le Mac.</small>`}</div>`; };
  /* 📺 décompte sur l'écran en direct pour ce moment, avec ou sans musique, sans révélation photos : m.dc = { on, min, msg } ; lu par album/diaporama.html */
  const ecran = (E, m, key, n) => { const d = m.dc || {}, v = d.min || 5; return `<div class="card priv pg" data-pg="${key}"><label class="chip${d.on ? " on" : ""}"><input type="checkbox" data-dcon${d.on ? " checked" : ""}>📺 Décompte sur l'écran</label>
      ${!d.on ? "" : m.lien === "revel" ? `<small style="font-size:15px">La révélation photos a déjà son propre compte à rebours : règle sa durée dans Animations › ✨ Révélation photos.</small>` : `<span class="pgl">Il commence combien de temps avant ?</span><div class="chips">${[1, 2, 3, 5, 10, 15].map(x => `<label class="chip${x === v ? " on" : ""}"><input type="radio" name="dcn-${key}" data-dcn value="${x}"${x === v ? " checked" : ""}>${x} min</label>`).join("")}</div>
        <label class="pgl" for="dct-${key}">Message à l'heure pile</label><input id="dct-${key}" data-dct maxlength="80" value="${E.esc(d.msg || "")}" placeholder="${m.lien === "nouvelan" ? "Bonne année !" : E.esc(m.l)}" style="width:100%;box-sizing:border-box;font-size:16px;min-height:44px">
        <span class="pgm${n == null ? " non" : ""}">${n == null ? "Donne une heure à ce moment." : "✓ En transparence sur les photos, de " + hm(Math.floor(n) - v) + " à " + hm(n) + "."}</span>
        <small>L'écran doit être ouvert sur l'ordinateur où tu es connecté à ton espace.</small>`}</div>`; };
  /* 🎛 réglages d'AutoMix IA appelés à l'heure du moment, avec ou sans musique : m.ia = { on, evt (nom enregistré dans AutoMix IA), raz } ; fait par musique.py */
  const iaTxt = (a, n) => { const L = [a.evt && "rappeler « " + a.evt + " »", a.raz && "reproposer les titres déjà joués"].filter(Boolean); return n == null ? [false, "Donne une heure à ce moment."] : !L.length ? [false, "Choisis au moins une action."] : [true, "✓ À " + hm(n) + " : " + L.join(", ") + "."]; };
  const regie = (E, m, key, n) => { const a = m.ia || {}, s = iaTxt(a, n); return `<div class="card priv pg" data-pg="${key}"><label class="chip${a.on ? " on" : ""}"><input type="checkbox" data-iaon${a.on ? " checked" : ""}>🎛 Changer AutoMix IA à cette heure</label>
      ${!a.on ? "" : `<label class="pgl" for="iae-${key}">Réglages enregistrés à rappeler</label><input id="iae-${key}" data-iae maxlength="80" autocomplete="off" value="${E.esc(a.evt || "")}" placeholder="Nom donné dans AutoMix IA" style="width:100%;box-sizing:border-box;font-size:16px;min-height:44px">
        <div class="chips" style="margin-top:8px"><label class="chip${a.raz ? " on" : ""}"><input type="checkbox" data-iar${a.raz ? " checked" : ""}>Reproposer les titres déjà joués</label></div>
        <span class="pgm iam${s[0] ? "" : " non"}">${E.esc(s[1])}</span><small>Le programme « Musique programmée » doit être ouvert sur le Mac.</small>`}</div>`; };
  /* o : { zone, moment(key), heure(m), save(m, texte), redessine(), jouer(x, key), audio() } */
  const brancher = (E, o) => { const de = e => { const z = e.target.closest("[data-pg]"); if(!z) return null; const key = z.dataset.pg, m = o.moment(key); return m ? { z, key, m, get p(){ return m.pg = m.pg || {}; } } : null; };
    const maj = c => { const s = etat(c.m, o.heure(c.m)), t = c.z.querySelector(".pgm"); if(t){ t.textContent = s.msg; t.classList.toggle("non", !s.ok); } };
    const poser = (c, r, champ) => { if(r == null) delete c.p.r; else c.p.r = Math.max(0, arr(r)); if(champ){ const i = c.z.querySelector("[data-pgr]"); i.value = r == null ? "" : txt(c.p.r); } o.save(c.m, "repère " + (r == null ? "vidé" : txt(c.p.r))); maj(c); };
    const poserS = (c, v) => { if(v == null) delete c.p.s; else c.p.s = Math.max(0, arr(v)); c.z.querySelector("[data-pgs]").value = v == null ? "" : txt(c.p.s); o.save(c.m, "autre platine baissée " + (v == null ? "dès le départ" : "à " + txt(c.p.s))); maj(c); };
    const poserF = (c, v) => { if(v == null) delete c.p.fin; else c.p.fin = Math.max(0, arr(v)); c.z.querySelector("[data-pgf]").value = v == null ? "" : txt(c.p.fin); o.save(c.m, "point de sortie " + (v == null ? "vidé" : txt(c.p.fin))); maj(c); };
    return {
      change: e => { const t = e.target; if(!t.closest || !t.closest("[data-pg]")) return false; const c = de(e); if(!c) return true;
        if(t.dataset.iaon != null){ c.m.ia = Object.assign({}, c.m.ia); if(t.checked) c.m.ia.on = true; else delete c.m.ia.on; o.save(c.m, t.checked ? "AutoMix IA changé à cette heure" : "AutoMix IA inchangé"); o.redessine(); }
        else if(t.dataset.iae != null || t.dataset.iar != null){ const k = t.dataset.iae != null ? "evt" : "raz", v = k === "raz" ? t.checked : t.value.trim(); if(v) c.m.ia[k] = v; else delete c.m.ia[k]; o.save(c.m, "AutoMix IA : " + (iaTxt(c.m.ia, 0)[0] ? iaTxt(c.m.ia, 0)[1].replace(/^.*? : /, "") : "rien")); if(k === "evt"){ const s = iaTxt(c.m.ia, o.heure(c.m)), z = c.z.querySelector(".iam"); z.textContent = s[1]; z.classList.toggle("non", !s[0]); } else o.redessine(); }
        else if(t.dataset.dcon != null){ c.m.dc = Object.assign({ min: 5 }, c.m.dc); if(t.checked) c.m.dc.on = true; else delete c.m.dc.on; o.save(c.m, t.checked ? "décompte sur l'écran" : "décompte coupé"); o.redessine(); }
        else if(t.dataset.dcn != null){ c.m.dc.min = +t.value; o.save(c.m, "décompte " + t.value + " min avant"); o.redessine(); }
        else if(t.dataset.dct != null){ c.m.dc.msg = t.value.trim(); if(!c.m.dc.msg) delete c.m.dc.msg; o.save(c.m, "message du décompte"); }
        else if(t.dataset.pgon != null){ if(t.checked) c.p.on = true; else delete c.p.on; c.p.avec = c.p.avec || "vdj"; o.save(c.m, t.checked ? "lancement automatique" : "lancement automatique coupé"); o.redessine(); }
        else if(t.dataset.pgmo != null){ c.p.mode = t.value; o.save(c.m, t.value === "auto" ? "enchaîné par l'Automix" : "pile à l'heure"); o.redessine(); }
        else if(t.dataset.pga != null){ c.p.avec = t.value; if(t.value !== "vdj" && (c.p.ia || {}).apres === "vdj") poseIa(c.p, "apres", "integre"); c.z.querySelector("[data-pgz]").hidden = t.value !== "vdj"; c.z.querySelectorAll("[data-pga]").forEach(i => i.closest(".chip").classList.toggle("on", i.checked)); o.save(c.m, "joué avec " + (t.value === "mac" ? "le Mac" : "VirtualDJ")); o.redessine(); }
        else if(t.dataset.pgx != null){ poseIa(c.p, "apres", t.value); o.save(c.m, "AutoMix IA : " + IA.find(x => x[0] === t.value)[1].toLowerCase()); o.redessine(); }
        else if(t.dataset.pg4 != null){ poseIa(c.p, "max4", t.checked); o.save(c.m, t.checked ? "5★ gardés pour après" : "5★ permis avant"); o.redessine(); }
        else if(t.dataset.pgv != null){ if(t.checked) c.p.rv = true; else delete c.p.rv; o.save(c.m, t.checked ? "suit la révélation" : "à l'heure du moment"); o.redessine(); }
        else if(t.dataset.pgs != null){ const v = lire(t.value); if(Number.isNaN(v)){ E.toast("Format attendu : 4:09 ou 4:09,5"); t.value = c.p.s == null ? "" : txt(c.p.s); } else poserS(c, v); }
        else if(t.dataset.pgf != null){ const v = lire(t.value); if(Number.isNaN(v)){ E.toast("Format attendu : 3:20 ou 3:20,5"); t.value = c.p.fin == null ? "" : txt(c.p.fin); } else poserF(c, v); }
        else if(t.dataset.pgr != null){ const r = lire(t.value); if(Number.isNaN(r)){ E.toast("Format attendu : 1:23 ou 1:23,5"); t.value = c.p.r == null ? "" : txt(c.p.r); } else poser(c, r, true); }
        return true; },
      click: e => { if(!e.target.closest("[data-pg]")) return false; const b = e.target.closest("button"); if(!b) return true; const c = de(e); if(!c) return true;
        if(b.dataset.pgn) poser(c, (c.p.r || 0) + +b.dataset.pgn, true);
        else if(b.dataset.pgp != null){ const x = morceau(c.m); o.jouer(Object.assign({}, x, { d: c.p.r == null ? +x.d || 0 : Math.max(0, c.p.r - 5) }), c.key); }
        else if(b.dataset.pgi != null){ const a = o.audio(c.key); if(a == null) E.toast("Touche d'abord ▶ Écouter, puis 📍 au bon instant"); else { poser(c, a, true); E.toast("📍 " + txt(c.p.r)); } }
        else if(b.dataset.pge != null){ const x = morceau(c.m); o.jouer(Object.assign({}, x, { d: c.p.fin != null ? Math.max(0, c.p.fin - 5) : c.p.r != null && !auto(c.m) ? c.p.r : +x.d || 0 }), c.key); }
        else if(b.dataset.pgk != null){ const a = o.audio(c.key); if(a == null) E.toast("Touche d'abord ▶ Écouter, puis 📍 au bon instant"); else { poserF(c, a); E.toast("📍 " + txt(c.p.fin)); } }
        else if(b.dataset.pgj != null){ const a = o.audio(c.key); if(a == null) E.toast("Touche d'abord ▶ Écouter, puis 📍 au bon instant"); else { poserS(c, a); E.toast("📍 " + txt(c.p.s)); } }
        return true; } }; };
  return { html: (E, m, key, n) => html(E, m, key, n) + ecran(E, m, key, n) + regie(E, m, key, n), brancher, etat, heure, morceau, lire, txt, horloge };
})();
