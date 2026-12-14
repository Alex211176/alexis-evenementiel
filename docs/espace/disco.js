/* 🎧 Discothèque d'Alexis en plein écran : recherche, filtres par styles (tags de sa base) et par décennie, écoute, choix.
   DISCO.open(E, { titre, base: B (base musicale chargée), onPick: x => … }) ; x = { p, titre, artiste, dur, d: 0 } */
window.DISCO = (() => {
  const CACHES = ["bingodisco", "table", "extended"];   // tags de travail d'Alexis, pas montrés aux clients
  const norm = t => String(t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
  /* familles de styles (listes déroulantes, combinables) ; les styles qui n'entrent dans aucune restent en bulles */
  const FAM = [
    ["Époque", /^ann[ee]es|^annees|^(19|20)\d0/],
    ["Ambiance & thèmes", /disney|film|enfant|slow|mariage|anniv|noel|halloween|extended|table|bingodisco|entree|ouverture|cocktail|lounge|calme|chill|comedie musicale|danses en ligne|air guitar|introduction|finaux|jingle|ambiance|instrument|violon|carnaval|clips/],
    ["Langue", /francais|internation|anglais|espagnol|portugais|italien|arabe|rai\b|kabyle|creole|allemand/],
    ["Latino & monde", /salsa|bachata|kizomba|merengue|reggaeton|zouk|kompa|afro|africa|cumbia|tango|rumba|samba|feria|latin|reggae|dancehall|bossa|chachacha|cha cha|semba|kuduro|timba|mambo|flamenco|sevillan|bresil|portugal|bretagne|asiatique|world/],
    ["Rock & rétro", /rock|billy|lindy|twist|swing|musette|jive|boogie|ye ye|country|blues|jazz|punk|alternative|folk/],
    ["Dance & club", /danc|house|electro|techno|disco|funk|club|trance|edm|groove|remix/],
    ["Pop & variété", /pop|variet|diva|band|hit|chanson|tube|karaok|femme/],
    ["Rap & RnB", /rap|hip hop|\br b\b|rnb|soul|urban|trap|drill/]];
  const famDe = t => { const n = norm(t); const f = FAM.find(([, rx]) => rx.test(n)); return f ? f[0] : ""; };
  const mm = s => Math.floor(s / 60) + ":" + String(Math.round(s % 60)).padStart(2, "0");
  function open(E, o){
    const B = o.base, admin = o.admin, au = new Audio(), LI = {};
    const tagsVus = (B.tags || []).map((t, i) => ({ t, i, n: 0 })); B.t.forEach(x => (x[6] || []).forEach(i => tagsVus[i] && tagsVus[i].n++));
    const T = tagsVus.filter(x => x.n >= 3 && (admin || !CACHES.some(c => norm(x.t).includes(c)))).sort((a, b) => b.n - a.n);
    const FAMS = FAM.map(([f]) => [f, T.filter(x => famDe(x.t) === f).sort((a, b) => a.t.localeCompare(b.t, "fr"))]).filter(([, L]) => L.length);
    const RESTE = T.filter(x => !famDe(x.t));
    const choixFam = {};   // famille -> index de tag choisi (combinés : tous les choix doivent correspondre)
    const DEC = [1960, 1970, 1980, 1990, 2000, 2010, 2020].filter(d => B.t.some(x => x[7] >= d && x[7] < d + 10));
    let tags = new Set(), dec = null, lus = 0, playing = -1;
    const ov = document.createElement("div"); ov.style.cssText = "position:fixed;inset:0;z-index:70;background:var(--bg);display:flex;flex-direction:column";
    ov.innerHTML = `<div style="padding:12px 16px calc(8px);border-bottom:1px solid var(--line);background:var(--card)">
        <div class="row" style="justify-content:space-between;flex-wrap:nowrap"><b style="font-weight:400;font-size:18px">🎧 ${E.esc(o.titre || "Discothèque d'Alexis")}</b><button class="btn sm" data-x="1">Fermer</button></div>
        <input id="dq" placeholder="Titre, artiste…" autocomplete="off" style="margin-top:8px">
        <div id="df" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:6px;padding:8px 0 2px">
          <select data-dec style="min-height:38px"><option value="">Décennie : toutes</option>${DEC.map(d => `<option value="${d}">Années ${String(d).slice(2)}</option>`).join("")}</select>
          ${FAMS.map(([f, L]) => `<select data-fam="${E.esc(f)}" style="min-height:38px"><option value="">${E.esc(f)} : tous</option>${L.map(x => `<option value="${x.i}">${E.esc(x.t)} (${x.n})</option>`).join("")}</select>`).join("")}</div>
        ${RESTE.length ? `<div id="dt" style="display:flex;gap:6px;overflow-x:auto;padding:6px 0 2px;-webkit-overflow-scrolling:touch">${RESTE.map(x => `<button class="chip" data-tag="${x.i}" style="flex:none">${E.esc(x.t)}</button>`).join("")}</div>` : ""}
        <div class="row" style="justify-content:space-between;flex-wrap:nowrap"><small id="dn" style="color:var(--soft)"></small><button class="btn sm" id="dz" hidden>Effacer les filtres</button></div>
</div>
      <div id="dr" style="flex:1;overflow:auto;padding:0 16px calc(20px + env(safe-area-inset-bottom))"></div>`;
    document.body.appendChild(ov); document.body.style.overflow = "hidden";
    const close = () => { au.pause(); ov.remove(); document.body.style.overflow = ""; };
    const q = ov.querySelector("#dq"), res = ov.querySelector("#dr");
    let L = [];
    const render = () => { const nq = norm(q.value), ws = nq ? nq.split(" ") : [];
      const F = Object.values(choixFam);
      L = B.t.filter(x => (!dec || (x[7] >= dec && x[7] < dec + 10)) && (!tags.size || (x[6] || []).some(i => tags.has(i))) && F.every(i => (x[6] || []).includes(i))
        && (!ws.length || ws.every(w => (B.n[x.k] || (B.n[x.k] = norm(x[2] + " " + x[3] + " " + x[1]))).includes(w))));
      if(!ws.length && !tags.size && !dec && !F.length) L = L.filter(x => x[5] >= 4).concat(L.filter(x => !(x[5] >= 4)));   // sans filtre : les mieux notés d'abord
      lus = 0; res.innerHTML = ""; const actif = tags.size || dec || F.length; ov.querySelector("#dn").textContent = L.length + " morceau" + (L.length > 1 ? "x" : "") + (actif ? " · filtres combinés" : ""); ov.querySelector("#dz").hidden = !actif; plus(); };
    const ligne = (x, k) => `<div style="display:flex;gap:8px;align-items:center;border-top:1px solid var(--line);padding:8px 0"><button class="jx-mu" data-pv="${k}" style="flex:none;width:40px;height:40px;font-size:15px">${playing === k ? "⏸" : "▶"}</button>
      <button data-pk="${k}" style="flex:1;text-align:left;font:inherit;background:none;border:0;color:var(--ink);cursor:pointer;padding:0">${E.esc(x[2] || x[1].replace(/\.[^.]+$/, ""))}${x[3] ? ` <span style="color:var(--soft)">· ${E.esc(x[3])}</span>` : ""}
        <small style="display:block;color:var(--soft);font-size:12px">${mm(x[4])}${x[7] ? " · " + x[7] : ""}${x[5] ? " · " + "★".repeat(Math.min(5, Math.round(x[5] / (x[5] > 5 ? 20 : 1)))) : ""}${(x[6] || []).length ? " · " + (x[6] || []).map(i => B.tags[i]).filter(t => admin || !CACHES.some(c => norm(t).includes(c))).slice(0, 3).map(E.esc).join(", ") : ""}</small></button>
      <button class="btn sm" data-pk="${k}" style="flex:none">Choisir</button></div>`;
    const plus = () => { const n = Math.min(L.length, lus + 80); res.insertAdjacentHTML("beforeend", L.slice(lus, n).map((x, i) => ligne(x, lus + i)).join("")); lus = n; };
    res.onscroll = () => { if(res.scrollTop + res.clientHeight > res.scrollHeight - 400 && lus < L.length) plus(); };
    let tq = 0; q.oninput = () => { clearTimeout(tq); tq = setTimeout(render, 200); };
    const lien = async p => { if(LI[p]) return LI[p]; const r = await E.call({ action: "dbxlink", album: E.G, pw: E.pw, p }); if(!r.ok) throw new Error(r.error); return LI[p] = r.link; };
    ov.onchange = e => { const t = e.target;
      if(t.dataset.dec != null){ dec = t.value ? +t.value : null; return render(); }
      if(t.dataset.fam != null){ if(t.value === "") delete choixFam[t.dataset.fam]; else choixFam[t.dataset.fam] = +t.value; t.style.borderColor = t.value ? "var(--acc)" : ""; return render(); } };
    ov.onclick = async e => {
      if(e.target.closest("[data-x]")) return close();
      if(e.target.id === "dz"){ dec = null; tags.clear(); Object.keys(choixFam).forEach(k => delete choixFam[k]); ov.querySelectorAll("#df select").forEach(x => { x.value = ""; x.style.borderColor = ""; }); ov.querySelectorAll("[data-tag]").forEach(b => b.classList.remove("on")); q.value = ""; return render(); }
      const t = e.target.closest("[data-tag]"); if(t){ const i = +t.dataset.tag; tags.has(i) ? tags.delete(i) : tags.add(i); t.classList.toggle("on", tags.has(i)); return render(); }
      const pv = e.target.closest("[data-pv]"); if(pv){ const k = +pv.dataset.pv, x = L[k];
        if(playing === k){ au.pause(); playing = -1; pv.textContent = "▶"; return; }
        ov.querySelectorAll("[data-pv]").forEach(b => b.textContent = "▶"); playing = k; pv.textContent = "⏸";
        try{ au.src = await lien(B.dirs[x[0]] + "/" + x[1]); await au.play(); }catch(err){ playing = -1; pv.textContent = "▶"; E.toast(/play|interact|allowed/i.test(err.message) ? "Touchez encore ▶" : "Écoute impossible (" + err.message + ")"); } return; }
      const pk = e.target.closest("[data-pk]"); if(pk){ const x = L[+pk.dataset.pk]; close(); o.onPick({ src: "alexis", p: B.dirs[x[0]] + "/" + x[1], titre: x[2] || x[1].replace(/\.[^.]+$/, ""), artiste: x[3] || "", dur: x[4], d: 0 }); } };
    au.onended = () => { playing = -1; ov.querySelectorAll("[data-pv]").forEach(b => b.textContent = "▶"); };
    render(); setTimeout(() => q.focus(), 80);
  }
  return { open };
})();
