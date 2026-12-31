/* ⏰ Musique programmée d'un moment (Alexis seul) : le morceau part tout seul, calé pour qu'un instant précis tombe à l'heure du moment.
   m.pg = { on, r, s, avec } : r = instant du morceau (en secondes depuis le début du fichier) qui doit tomber à l'heure du moment ;
   s = instant du morceau où l'autre platine baisse (facultatif : son qui commence plus tard, ex. décompte muet ; vide = dès le départ) ;
   avec = "vdj" (VirtualDJ) ou "mac" (le Mac le joue lui-même). Le départ est calculé : heure du moment - (r - point de départ du morceau).
   C'est le programme du Mac qui lance (scripts/musique-programmee/musique.py) ; il relit ces réglages tout seul. */
window.PROGMUS = (() => {
  const JOUABLE = /\.(mp3|m4a|aac|wav|flac|ogg|mp4|mov)$/i;
  const morceau = m => (m.t || []).find(x => (x.src === "alexis" || x.src === "fichier") && JOUABLE.test(x.p || ""));
  const arr = s => Math.round(s * 10) / 10;
  const txt = s => { const d = Math.round(s * 10), e = Math.floor(d / 10); return Math.floor(e / 60) + ":" + String(e % 60).padStart(2, "0") + (d % 10 ? "," + d % 10 : ""); };
  /* « 1:23 », « 1:23,5 », « 83,5 » → secondes ; "" → null ; illisible → NaN */
  const lire = v => { v = String(v || "").trim(); if(!v) return null; const x = v.match(/^(?:(\d+)\s*[:'m]\s*)?(\d+(?:[.,]\d+)?)\s*s?$/); return x ? arr((+(x[1] || 0)) * 60 + parseFloat(x[2].replace(",", "."))) : NaN; };
  const horloge = s => { s = ((s % 86400) + 86400) % 86400; const d = Math.round(s * 10), e = Math.floor(d / 10), p = n => String(n).padStart(2, "0"); return p(Math.floor(e / 3600) % 24) + ":" + p(Math.floor(e / 60) % 60) + ":" + p(e % 60) + (d % 10 ? "," + d % 10 : ""); };
  const hm = n => { n = ((Math.floor(n) % 1440) + 1440) % 1440; return String(Math.floor(n / 60)).padStart(2, "0") + "h" + String(n % 60).padStart(2, "0"); };
  /* heure exacte du moment (jamais une heure « environ ») : celle du questionnaire s'il y est lié, sinon la sienne ; même règle dans musique.py */
  const heure = (m, R) => { const LM = window.LIENS_MUS, t = LM.T.find(x => x.id === m.lien); return LM.min(t ? (R || {})[t.h] : m.h); };
  /* état d'une programmation : { ok, msg } ; n = heure du moment en minutes depuis le début du jour J */
  const etat = (m, n) => { const x = morceau(m), p = m.pg || {}, d = x ? +x.d || 0 : 0;
    if(n == null) return { ok: false, msg: "Donne une heure à ce moment." };
    if(!x) return { ok: false, msg: (m.t || []).length ? "Ce morceau ne peut pas partir tout seul (Deezer, YouTube ou texte). Choisis-le dans ta discothèque ou joins le fichier." : "Ajoute le morceau : « ＋ Morceau », dans ta discothèque ou en joignant un fichier." };
    if(p.r == null) return { ok: false, msg: "Indique l'instant du morceau qui doit tomber à " + hm(n) + "." };
    if(p.r < d) return { ok: false, msg: "Cet instant est avant le point de départ du morceau (" + txt(d) + ")." };
    if(x.dur && p.r > x.dur) return { ok: false, msg: "Cet instant est après la fin du morceau (" + txt(x.dur) + ")." };
    if(p.s != null && (p.avec || "vdj") === "vdj"){ if(p.s < d || (x.dur && p.s > x.dur)) return { ok: false, msg: "L'instant où l'autre platine baisse est en dehors du morceau." }; }
    const bas = p.s != null && (p.avec || "vdj") === "vdj" ? " L'autre platine baisse à " + horloge(Math.floor(n) * 60 - (p.r - p.s)) + "." : "";
    return { ok: true, depart: Math.floor(n) * 60 - (p.r - d), msg: "✓ Départ à " + horloge(Math.floor(n) * 60 - (p.r - d)) + (d ? ", à " + txt(d) + " du morceau" : ", depuis le début") + ". À " + hm(n) + " pile : " + txt(p.r) + "." + bas }; };
  const css = () => { if(document.getElementById("pgcss")) return; const s = document.createElement("style"); s.id = "pgcss";
    s.textContent = `.pg{margin:12px 0 0;padding:12px}.pg .chip{min-height:40px}.pg input[data-pgr],.pg input[data-pgs]{width:110px;min-height:44px;font-size:18px;text-align:center}.pg .btn{min-height:42px}.pg .pgm{display:block;margin-top:10px;font-size:15px}.pg .pgm.non{color:var(--warn)}.pg .pgl{display:block;margin:12px 0 6px;font-size:15px}.pg small{color:var(--soft);font-size:13px;display:block;margin-top:8px}`; document.head.appendChild(s); };
  const html = (E, m, key, n) => { css(); const p = m.pg || {}, x = morceau(m), s = etat(m, n);
    return `<div class="card priv pg" data-pg="${key}"><label class="chip${p.on ? " on" : ""}"><input type="checkbox" data-pgon${p.on ? " checked" : ""}>⏰ Lancer la musique automatiquement</label>
      ${!p.on ? "" : `${x ? `<span class="pgl">🎵 ${E.esc(x.titre)}${x.artiste ? " · " + E.esc(x.artiste) : ""}</span>
        <label class="pgl" for="pgr-${key}">Instant du morceau qui tombe à ${n == null ? "l'heure du moment" : hm(n) + " pile"}</label>
        <div class="row" style="gap:6px;flex-wrap:wrap"><input id="pgr-${key}" data-pgr inputmode="text" autocomplete="off" placeholder="1:23,5" value="${p.r == null ? "" : txt(p.r)}"><button class="btn sm" data-pgn="-0.1" aria-label="Un dixième de seconde plus tôt">−0,1</button><button class="btn sm" data-pgn="0.1" aria-label="Un dixième de seconde plus tard">＋0,1</button></div>
        <div class="row" style="gap:6px;flex-wrap:wrap;margin-top:8px"><button class="btn sm" data-pgp>▶ Écouter</button><button class="btn sm" data-pgi>📍 C'est ici</button></div>
        <div data-pgz${(p.avec || "vdj") === "vdj" ? "" : " hidden"}><label class="pgl" for="pgs-${key}">L'autre platine baisse à cet instant du morceau</label>
        <div class="row" style="gap:6px;flex-wrap:wrap"><input id="pgs-${key}" data-pgs inputmode="text" autocomplete="off" placeholder="départ" value="${p.s == null ? "" : txt(p.s)}"><button class="btn sm" data-pgj>📍 C'est ici</button></div><small>Vide : dès le départ. À remplir si le son commence plus tard.</small></div>
        <span class="pgl">Jouer avec</span><div class="chips">${[["vdj", "VirtualDJ"], ["mac", "Le Mac directement"]].map(([k, l]) => `<label class="chip${(p.avec || "vdj") === k ? " on" : ""}"><input type="radio" name="pga-${key}" data-pga value="${k}"${(p.avec || "vdj") === k ? " checked" : ""}>${l}</label>`).join("")}</div>` : ""}
        <span class="pgm${s.ok ? "" : " non"}" role="status">${E.esc(s.msg)}</span>
        <small>Le programme « Musique programmée » doit être ouvert sur le Mac.</small>`}</div>`; };
  /* o : { zone, moment(key), heure(m), save(m, texte), redessine(), jouer(x, key), audio() } */
  const brancher = (E, o) => { const de = e => { const z = e.target.closest("[data-pg]"); if(!z) return null; const key = z.dataset.pg, m = o.moment(key); return m ? { z, key, m, p: m.pg = m.pg || {} } : null; };
    const maj = c => { const s = etat(c.m, o.heure(c.m)), t = c.z.querySelector(".pgm"); if(t){ t.textContent = s.msg; t.classList.toggle("non", !s.ok); } };
    const poser = (c, r, champ) => { if(r == null) delete c.p.r; else c.p.r = Math.max(0, arr(r)); if(champ){ const i = c.z.querySelector("[data-pgr]"); i.value = r == null ? "" : txt(c.p.r); } o.save(c.m, "repère " + (r == null ? "vidé" : txt(c.p.r))); maj(c); };
    const poserS = (c, v) => { if(v == null) delete c.p.s; else c.p.s = Math.max(0, arr(v)); c.z.querySelector("[data-pgs]").value = v == null ? "" : txt(c.p.s); o.save(c.m, "autre platine baissée " + (v == null ? "dès le départ" : "à " + txt(c.p.s))); maj(c); };
    return {
      change: e => { const t = e.target; if(!t.closest || !t.closest("[data-pg]")) return false; const c = de(e); if(!c) return true;
        if(t.dataset.pgon != null){ if(t.checked) c.p.on = true; else delete c.p.on; c.p.avec = c.p.avec || "vdj"; o.save(c.m, t.checked ? "lancement automatique" : "lancement automatique coupé"); o.redessine(); }
        else if(t.dataset.pga != null){ c.p.avec = t.value; c.z.querySelector("[data-pgz]").hidden = t.value !== "vdj"; c.z.querySelectorAll("[data-pga]").forEach(i => i.closest(".chip").classList.toggle("on", i.checked)); o.save(c.m, "joué avec " + (t.value === "mac" ? "le Mac" : "VirtualDJ")); maj(c); }
        else if(t.dataset.pgs != null){ const v = lire(t.value); if(Number.isNaN(v)){ E.toast("Format attendu : 4:09 ou 4:09,5"); t.value = c.p.s == null ? "" : txt(c.p.s); } else poserS(c, v); }
        else if(t.dataset.pgr != null){ const r = lire(t.value); if(Number.isNaN(r)){ E.toast("Format attendu : 1:23 ou 1:23,5"); t.value = c.p.r == null ? "" : txt(c.p.r); } else poser(c, r, true); }
        return true; },
      click: e => { if(!e.target.closest("[data-pg]")) return false; const b = e.target.closest("button"); if(!b) return true; const c = de(e); if(!c) return true;
        if(b.dataset.pgn) poser(c, (c.p.r || 0) + +b.dataset.pgn, true);
        else if(b.dataset.pgp != null){ const x = morceau(c.m); o.jouer(Object.assign({}, x, { d: c.p.r == null ? +x.d || 0 : Math.max(0, c.p.r - 5) }), c.key); }
        else if(b.dataset.pgi != null){ const a = o.audio(c.key); if(a == null) E.toast("Touche d'abord ▶ Écouter, puis 📍 au bon instant"); else { poser(c, a, true); E.toast("📍 " + txt(c.p.r)); } }
        else if(b.dataset.pgj != null){ const a = o.audio(c.key); if(a == null) E.toast("Touche d'abord ▶ Écouter, puis 📍 au bon instant"); else { poserS(c, a); E.toast("📍 " + txt(c.p.s)); } }
        return true; } }; };
  return { html, brancher, etat, heure, morceau, lire, txt, horloge };
})();
