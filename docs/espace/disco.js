/* 🎧 Discothèque d'Alexis en plein écran : recherche, époque (année du morceau ou tag « Années… »), 1 ou 2 genres combinés,
   compteurs qui suivent les filtres (un choix à 0 n'est pas proposé), écoute, choix.
   DISCO.open(E, { titre, base: B (base musicale chargée), admin, onPick: x => … }) ; x = { src, p, titre, artiste, dur, d } */
window.DISCO = (() => {
  const CACHES = ["bingodisco", "table", "extended"];   // tags de travail d'Alexis, pas montrés aux clients
  const norm = t => String(t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
  const mm = s => Math.floor(s / 60) + ":" + String(Math.round(s % 60)).padStart(2, "0");
  /* « Années 1980 », « Années 80 », « 80's »… → 1980 */
  const decTag = t => { const m = norm(t).match(/(?:^|\s)(?:annees\s*)?(19|20)?(\d)0\s*s?$/); if(!m || !/annee|s$|^(19|20)\d0$/.test(norm(t))) return null; const d = +m[2]; return m[1] ? +(m[1] + m[2] + "0") : (d >= 5 ? 1900 + d * 10 : 2000 + d * 10); };
  function open(E, o){
    const B = o.base, admin = o.admin, au = new Audio(), LI = {};
    const tagDec = (B.tags || []).map(decTag);
    const cache = i => !admin && CACHES.some(c => norm(B.tags[i]).includes(c));
    const epoque = x => { if(x[7] >= 1950) return Math.floor(x[7] / 10) * 10; const d = (x[6] || []).map(i => tagDec[i]).find(Boolean); return d || null; };
    B.t.forEach(x => { if(x.ep === undefined) x.ep = epoque(x); });
    let ep = null, g1 = null, g2 = null, lus = 0, playing = -1, L = [];
    const ov = document.createElement("div"); ov.style.cssText = "position:fixed;inset:0;z-index:70;background:var(--bg);display:flex;flex-direction:column";
    ov.innerHTML = `<div style="padding:12px 16px 8px;border-bottom:1px solid var(--line);background:var(--card)">
        <div class="row" style="justify-content:space-between;flex-wrap:nowrap"><b style="font-weight:400;font-size:18px">🎧 ${E.esc(o.titre || "Discothèque d'Alexis")}</b><button class="btn sm" data-x="1">Fermer</button></div>
        <input id="dq" placeholder="Titre, artiste…" autocomplete="off" style="margin-top:8px">
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;padding:8px 0 2px"><select id="sep" style="min-height:40px"></select><select id="sg1" style="min-height:40px"></select><select id="sg2" style="min-height:40px;grid-column:2" hidden></select></div>
        <div class="row" style="justify-content:space-between;flex-wrap:nowrap"><small id="dn" style="color:var(--soft)"></small><button class="btn sm" id="dz" hidden>Effacer</button></div></div>
      <div id="dr" style="flex:1;overflow:auto;padding:0 16px calc(20px + env(safe-area-inset-bottom))"></div>`;
    document.body.appendChild(ov); document.body.style.overflow = "hidden";
    const close = () => { au.pause(); ov.remove(); document.body.style.overflow = ""; };
    const q = ov.querySelector("#dq"), res = ov.querySelector("#dr"), sEp = ov.querySelector("#sep"), sG1 = ov.querySelector("#sg1"), sG2 = ov.querySelector("#sg2");
    const okTexte = (x, ws) => !ws.length || ws.every(w => (B.n[x.k] || (B.n[x.k] = norm(x[2] + " " + x[3] + " " + x[1]))).includes(w));
    const genres = x => (x[6] || []).filter(i => tagDec[i] == null && !cache(i));
    /* options d'une liste : comptées sur les morceaux qui passent tous les AUTRES filtres ; les choix à 0 disparaissent */
    const remplir = (sel, titre, val, compte, libelle) => { const C = [...compte.entries()].filter(([, n]) => n > 0).sort((a, b) => typeof a[0] === "number" && a[0] > 1000 ? a[0] - b[0] : String(libelle(a[0])).localeCompare(String(libelle(b[0])), "fr", { sensitivity: "base" }));   // époques dans l'ordre, genres de A à Z
      sel.innerHTML = `<option value="">${titre}</option>` + C.map(([k, n]) => `<option value="${k}"${String(k) === String(val) ? " selected" : ""}>${E.esc(libelle(k))} (${n})</option>`).join("");
      sel.style.borderColor = val != null ? "var(--acc)" : ""; };
    const render = () => { const ws = norm(q.value) ? norm(q.value).split(" ") : [];
      const base = B.t.filter(x => okTexte(x, ws));
      const has = (x, g) => g == null || (x[6] || []).includes(g);
      // époque : comptée avec les genres choisis
      const cEp = new Map(); base.forEach(x => { if(x.ep && has(x, g1) && has(x, g2)) cEp.set(x.ep, (cEp.get(x.ep) || 0) + 1); });
      const cG1 = new Map(), cG2 = new Map();
      base.forEach(x => { if(ep && x.ep !== ep) return; const G = genres(x);
        if(has(x, g2)) G.forEach(i => cG1.set(i, (cG1.get(i) || 0) + 1));
        if(g1 != null && has(x, g1)) G.forEach(i => { if(i !== g1) cG2.set(i, (cG2.get(i) || 0) + 1); }); });
      if(ep && !cEp.get(ep)) cEp.set(ep, 0);
      remplir(sEp, "Époque : toutes", ep, new Map([...cEp].sort((a, b) => a[0] - b[0])), d => "Années " + (d >= 2000 ? d : String(d).slice(2)));
      remplir(sG1, "Genre : tous", g1, cG1, i => B.tags[i]);
      sG2.hidden = g1 == null; if(g1 != null) remplir(sG2, "＋ 2e genre", g2, cG2, i => B.tags[i]);
      L = base.filter(x => (!ep || x.ep === ep) && has(x, g1) && has(x, g2));
      const actif = ep || g1 != null || ws.length;
      if(!actif) L = L.filter(x => x[5] >= 4).concat(L.filter(x => !(x[5] >= 4)));   // sans filtre : les mieux notés d'abord
      lus = 0; res.innerHTML = ""; ov.querySelector("#dn").textContent = L.length + " morceau" + (L.length > 1 ? "x" : ""); ov.querySelector("#dz").hidden = !actif; plus(); };
    const ligne = (x, k) => `<div style="display:flex;gap:8px;align-items:center;border-top:1px solid var(--line);padding:8px 0"><button class="jx-mu" data-pv="${k}" style="flex:none;width:40px;height:40px;font-size:15px">${playing === k ? "⏸" : "▶"}</button>
      <button data-pk="${k}" style="flex:1;text-align:left;font:inherit;background:none;border:0;color:var(--ink);cursor:pointer;padding:0">${E.esc(x[2] || x[1].replace(/\.[^.]+$/, ""))}${x[3] ? ` <span style="color:var(--soft)">· ${E.esc(x[3])}</span>` : ""}
        <small style="display:block;color:var(--soft);font-size:12px">${mm(x[4])}${x[7] ? " · " + x[7] : ""}${x[5] ? " · " + "★".repeat(Math.min(5, Math.round(x[5] / (x[5] > 5 ? 20 : 1)))) : ""}${genres(x).length ? " · " + genres(x).slice(0, 3).map(i => E.esc(B.tags[i])).join(", ") : ""}</small></button>
      <button class="btn sm" data-pk="${k}" style="flex:none">Choisir</button></div>`;
    const plus = () => { const n = Math.min(L.length, lus + 80); res.insertAdjacentHTML("beforeend", L.slice(lus, n).map((x, i) => ligne(x, lus + i)).join("")); lus = n; };
    res.onscroll = () => { if(res.scrollTop + res.clientHeight > res.scrollHeight - 400 && lus < L.length) plus(); };
    let tq = 0; q.oninput = () => { clearTimeout(tq); tq = setTimeout(render, 200); };
    sEp.onchange = () => { ep = sEp.value ? +sEp.value : null; render(); };
    sG1.onchange = () => { g1 = sG1.value === "" ? null : +sG1.value; if(g1 == null) g2 = null; if(g2 === g1) g2 = null; render(); };
    sG2.onchange = () => { g2 = sG2.value === "" ? null : +sG2.value; render(); };
    const lien = async p => { if(LI[p]) return LI[p]; const r = await E.call({ action: "dbxlink", album: E.G, pw: E.pw, p }); if(!r.ok) throw new Error(r.error); return LI[p] = r.link; };
    ov.onclick = async e => {
      if(e.target.closest("[data-x]")) return close();
      if(e.target.id === "dz"){ ep = null; g1 = null; g2 = null; q.value = ""; return render(); }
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
