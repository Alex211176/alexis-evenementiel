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
    let ep = null, g1 = null, g2 = null, nt = 0, tri = "", lus = 0, playing = -1, L = [];
    const ov = document.createElement("div"); ov.style.cssText = "position:fixed;inset:0;z-index:70;background:var(--bg);display:flex;flex-direction:column";
    ov.innerHTML = `<div style="padding:12px 16px 8px;border-bottom:1px solid var(--line);background:var(--card)">
        <div class="row" style="justify-content:space-between;flex-wrap:nowrap"><b style="font-weight:400;font-size:18px">🎧 ${E.esc(o.titre || "Discothèque d'Alexis")}</b><button class="btn sm" data-x="1">Fermer</button></div>
        <input id="dq" placeholder="Titre, artiste…" autocomplete="off" style="margin-top:8px">
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;padding:8px 0 2px"><select id="sep" style="min-height:40px"></select><select id="sg1" style="min-height:40px"></select><select id="snt" style="min-height:40px"></select><select id="sg2" style="min-height:40px" hidden></select></div>
        <div class="row" style="flex-wrap:nowrap;gap:6px;padding:4px 0 2px"><small style="color:var(--soft);flex:none">Trier :</small><select id="str" style="min-height:36px;flex:1"><option value="">Les mieux notés d'abord</option><option value="ti">Titre (A → Z)</option><option value="ar">Artiste (A → Z)</option><option value="an-">Année (récent → ancien)</option><option value="an">Année (ancien → récent)</option><option value="nt">Note (★★★★★ d'abord)</option><option value="du">Durée (courte → longue)</option><option value="du-">Durée (longue → courte)</option><option value="fi">Nom de fichier (A → Z)</option><option value="do">Dossier puis fichier</option></select></div>
        <div class="row" style="justify-content:space-between;flex-wrap:nowrap"><small id="dn" style="color:var(--soft)"></small><span class="row" style="gap:6px;flex-wrap:nowrap">${o.liste ? '<button class="btn sm" id="dliste" hidden title="Un morceau tiré au hasard dans cette sélection, sans doublon sur la soirée">🎲 Liste au hasard</button>' : ""}<button class="btn sm" id="dzb" hidden>🔎 Deezer</button><button class="btn sm" id="ytb" hidden>▶ YouTube</button><button class="btn sm" id="dz" hidden>Effacer</button></span></div></div>
      <div id="dr" style="flex:1;overflow:auto;padding:0 16px calc(20px + env(safe-area-inset-bottom))"></div>`;
    document.body.appendChild(ov); document.body.style.overflow = "hidden";
    const close = () => { au.pause(); ov.remove(); document.body.style.overflow = ""; };
    const q = ov.querySelector("#dq"), res = ov.querySelector("#dr"), sEp = ov.querySelector("#sep"), sG1 = ov.querySelector("#sg1"), sG2 = ov.querySelector("#sg2"), sNt = ov.querySelector("#snt"), sTr = ov.querySelector("#str");
    const okTexte = (x, ws) => !ws.length || ws.every(w => (B.n[x.k] || (B.n[x.k] = norm(x[2] + " " + x[3] + " " + x[1]))).includes(w));
    const etoiles = x => !x[5] ? 0 : Math.min(5, Math.round(x[5] / (x[5] > 5 ? 20 : 1)));
    const genres = x => (x[6] || []).filter(i => tagDec[i] == null && !cache(i));
    /* options d'une liste : comptées sur les morceaux qui passent tous les AUTRES filtres ; les choix à 0 disparaissent */
    const remplir = (sel, titre, val, compte, libelle) => { const C = [...compte.entries()].filter(([, n]) => n > 0).sort((a, b) => sel === sNt ? b[0] - a[0] : typeof a[0] === "number" && a[0] > 1000 ? a[0] - b[0] : String(libelle(a[0])).localeCompare(String(libelle(b[0])), "fr", { sensitivity: "base" }));   // époques dans l'ordre, genres de A à Z
      sel.innerHTML = `<option value="">${titre}</option>` + C.map(([k, n]) => `<option value="${k}"${String(k) === String(val) ? " selected" : ""}>${E.esc(libelle(k))} (${n})</option>`).join("");
      sel.style.borderColor = val != null ? "var(--acc)" : ""; };
    const cmp = (a, b) => String(a || "").localeCompare(String(b || ""), "fr", { sensitivity: "base", numeric: true });
    const titre = x => x[2] || x[1].replace(/\.[^.]+$/, "");
    const TRI = { ti: (a, b) => cmp(titre(a), titre(b)), ar: (a, b) => cmp(a[3], b[3]) || cmp(titre(a), titre(b)), an: (a, b) => (a[7] || 9999) - (b[7] || 9999), "an-": (a, b) => (b[7] || 0) - (a[7] || 0),
      nt: (a, b) => etoiles(b) - etoiles(a) || cmp(titre(a), titre(b)), du: (a, b) => a[4] - b[4], "du-": (a, b) => b[4] - a[4], fi: (a, b) => cmp(a[1], b[1]), do: (a, b) => cmp(B.dirs[a[0]], B.dirs[b[0]]) || cmp(a[1], b[1]) };
    const render = () => { const ws = norm(q.value) ? norm(q.value).split(" ") : [];
      const base = B.t.filter(x => okTexte(x, ws));
      const has = (x, g) => g == null || (x[6] || []).includes(g);
      const okEp = x => !ep || x.ep === ep, okNt = x => !nt || etoiles(x) >= nt;
      /* chaque liste est comptée avec tous les AUTRES filtres */
      const cEp = new Map(), cG1 = new Map(), cG2 = new Map(), cNt = new Map();
      base.forEach(x => { const G = genres(x), e = okEp(x), n = okNt(x), h1 = has(x, g1), h2 = has(x, g2);
        if(x.ep && n && h1 && h2) cEp.set(x.ep, (cEp.get(x.ep) || 0) + 1);
        if(e && n && h2) G.forEach(i => cG1.set(i, (cG1.get(i) || 0) + 1));
        if(g1 != null && e && n && h1) G.forEach(i => { if(i !== g1) cG2.set(i, (cG2.get(i) || 0) + 1); });
        if(e && h1 && h2) for(let k = 1; k <= etoiles(x); k++) cNt.set(k, (cNt.get(k) || 0) + 1); });
      remplir(sEp, "Époque : toutes", ep, cEp, d => "Années " + (d >= 2000 ? d : String(d).slice(2)));
      remplir(sG1, "Genre : tous", g1, cG1, i => B.tags[i]);
      sG2.hidden = g1 == null; if(g1 != null) remplir(sG2, "＋ 2e genre", g2, cG2, i => B.tags[i]);
      remplir(sNt, "Note : toutes", nt || null, cNt, k => "★".repeat(k) + (k < 5 ? " et +" : ""));
      L = base.filter(x => okEp(x) && okNt(x) && has(x, g1) && has(x, g2));
      const actif = ep || g1 != null || nt || ws.length;
      if(TRI[tri]) L.sort(TRI[tri]); else if(!actif) L = L.filter(x => etoiles(x) >= 4).concat(L.filter(x => etoiles(x) < 4));   // par défaut : les mieux notés d'abord
      sTr.style.borderColor = tri ? "var(--acc)" : "";
      lus = 0; res.innerHTML = ""; ov.querySelector("#dn").textContent = L.length + " morceau" + (L.length > 1 ? "x" : ""); ov.querySelector("#dz").hidden = !actif; plus();
      /* rien dans la discothèque pour cette recherche, sans autre filtre : on propose Deezer */
      ov.querySelector("#dzb").hidden = ov.querySelector("#ytb").hidden = !ws.length;
      const dl = ov.querySelector("#dliste"); if(dl){ dl.hidden = !(L.length > 1 && (g1 != null || ep || ws.length)); dl.textContent = "🎲 Liste au hasard (" + L.length + ")"; }   // Deezer et YouTube toujours au même endroit dès qu'on a tapé quelque chose   // autre version : Deezer toujours à portée dès qu'on a tapé quelque chose
      if(!L.length && ws.length && !ep && g1 == null && !nt) res.innerHTML = `<p class="sub" style="margin:16px 0 8px">Pas dans la discothèque : cherchez sur 🔎 Deezer ou ▶ YouTube (boutons ci-dessus).</p><div id="dzr" style="margin-top:10px"></div>`; };
    let DZ = [], YT = [];
    /* ▶ YouTube (clé YouTube d'Alexis) : le morceau choisi est un lien, à télécharger par Alexis */
    const ytCherche = async () => { const box = ov.querySelector("#dzr"); box.innerHTML = '<p class="sub">Recherche…</p>';
      try{ const r = await E.call({ action: "youtube", album: E.G, pw: E.pw, q: q.value.trim() }); if(!r.ok) throw new Error(r.error); YT = r.res || [];
        box.innerHTML = YT.length ? YT.map((x, k) => `<div style="border-top:1px solid var(--line);padding:8px 0"><div style="display:flex;gap:8px;align-items:center"><button class="jx-mu" data-ytp="${k}" style="flex:none">▶</button>
          ${x.img ? `<img src="${E.esc(x.img)}" alt="" loading="lazy" style="width:72px;aspect-ratio:16/9;object-fit:cover;border-radius:6px;flex:none">` : ""}<span style="flex:1">${E.esc(x.titre)}<small style="display:block;color:var(--soft);font-size:12px">YouTube · ${E.esc(x.chaine || "")} · à télécharger par Alexis</small></span>
          <button class="btn sm" data-ytk="${k}" style="flex:none">Choisir</button></div><div data-ytv="${k}"></div></div>`).join("") : '<p class="sub">Rien trouvé sur YouTube.</p>'; }
      catch(err){ box.innerHTML = `<p class="sub">Recherche YouTube impossible (${E.esc(err.message)}).</p>`; } };
    const dzCherche = async () => { const box = ov.querySelector("#dzr"); box.innerHTML = '<p class="sub">Recherche…</p>';
      try{ const r = await E.call({ action: "deezer", album: E.G, pw: E.pw, q: q.value.trim() }); if(!r.ok) throw new Error(r.error); DZ = r.res || [];
        box.innerHTML = DZ.length ? DZ.map((x, k) => `<div style="display:flex;gap:8px;align-items:center;border-top:1px solid var(--line);padding:8px 0"><button class="jx-mu" data-dzp="${k}" style="flex:none;width:40px;height:40px;font-size:15px">▶</button>
          <span style="flex:1">${E.esc(x.titre)}${x.artiste ? ` <span style="color:var(--soft)">· ${E.esc(x.artiste)}</span>` : ""}<small style="display:block;color:var(--soft);font-size:12px">Deezer · extrait 30 s${x.dur ? " · " + mm(x.dur) : ""}${o.deezerNote ? " · " + E.esc(o.deezerNote) : ""}</small></span>
          <button class="btn sm" data-dzk="${k}" style="flex:none">Choisir</button></div>`).join("") : '<p class="sub">Rien trouvé non plus sur Deezer.</p>'; }
      catch(err){ box.innerHTML = `<p class="sub">Recherche Deezer impossible (${E.esc(err.message)}).</p>`; } };
    const ligne = (x, k) => `<div style="display:flex;gap:8px;align-items:center;border-top:1px solid var(--line);padding:8px 0"><button class="jx-mu" data-pv="${k}" style="flex:none;width:40px;height:40px;font-size:15px">${playing === k ? "⏸" : "▶"}</button>
      <button data-pk="${k}" style="flex:1;text-align:left;font:inherit;background:none;border:0;color:var(--ink);cursor:pointer;padding:0">${E.esc(x[2] || x[1].replace(/\.[^.]+$/, ""))}${x[3] ? ` <span style="color:var(--soft)">· ${E.esc(x[3])}</span>` : ""}
        <small style="display:block;color:var(--soft);font-size:12px">${mm(x[4])}${x[7] ? " · " + x[7] : ""}${x[5] ? " · " + "★".repeat(etoiles(x)) : ""}${genres(x).length ? " · " + genres(x).slice(0, 3).map(i => E.esc(B.tags[i])).join(", ") : ""}</small></button>
      <button class="btn sm" data-pk="${k}" style="flex:none">Choisir</button></div>`;
    const plus = () => { const n = Math.min(L.length, lus + 80); res.insertAdjacentHTML("beforeend", L.slice(lus, n).map((x, i) => ligne(x, lus + i)).join("")); lus = n; };
    res.onscroll = () => { if(res.scrollTop + res.clientHeight > res.scrollHeight - 400 && lus < L.length) plus(); };
    let tq = 0; q.oninput = () => { clearTimeout(tq); tq = setTimeout(render, 200); };
    sEp.onchange = () => { ep = sEp.value ? +sEp.value : null; render(); };
    sG1.onchange = () => { g1 = sG1.value === "" ? null : +sG1.value; if(g1 == null) g2 = null; if(g2 === g1) g2 = null; render(); };
    sG2.onchange = () => { g2 = sG2.value === "" ? null : +sG2.value; render(); };
    sNt.onchange = () => { nt = +sNt.value || 0; render(); };
    sTr.onchange = () => { tri = sTr.value; render(); };
    const lien = async p => { if(LI[p]) return LI[p]; const r = await E.call({ action: "dbxlink", album: E.G, pw: E.pw, p }); if(!r.ok) throw new Error(r.error); return LI[p] = r.link; };
    ov.onclick = async e => {
      if(e.target.closest("[data-x]")) return close();
      if(e.target.id === "dz"){ ep = null; g1 = null; g2 = null; nt = 0; q.value = ""; return render(); }
      const pv = e.target.closest("[data-pv]"); if(pv){ const k = +pv.dataset.pv, x = L[k];
        if(playing === k){ au.pause(); playing = -1; pv.textContent = "▶"; return; }
        ov.querySelectorAll("[data-pv]").forEach(b => b.textContent = "▶"); playing = k; pv.textContent = "⏸";
        try{ au.src = await lien(B.dirs[x[0]] + "/" + x[1]); await au.play(); }catch(err){ playing = -1; pv.textContent = "▶"; E.toast(/play|interact|allowed/i.test(err.message) ? "Touchez encore ▶" : "Écoute impossible (" + err.message + ")"); } return; }
      if(e.target.id === "dliste"){   /* 🎲 la sélection devient une liste : tags (genres) + texte + époque ; un morceau au hasard à chaque fois */
        const G = [g1, g2].filter(x => x != null).map(i => B.tags[i]), lib = [G.join(" + "), ep ? "Années " + (ep >= 2000 ? ep : String(ep).slice(2)) : "", q.value.trim() ? "« " + q.value.trim() + " »" : "", nt ? nt + "★ et +" : ""].filter(Boolean).join(" · ");
        const l = L.slice(0, 40).map(x => ({ p: B.dirs[x[0]] + "/" + x[1], titre: titre(x), artiste: x[3] || "" }));
        close(); return o.onPick({ src: "liste", titre: "🎲 " + lib, artiste: L.length + " morceaux au hasard", liste: { genres: G, texte: q.value.trim(), annee_min: ep || null, annee_max: ep ? ep + 9 : null, note: nt || 0, n: L.length }, l }); }
      if(e.target.closest("[data-dzq]")) return dzCherche();
      if(e.target.id === "ytb" || e.target.closest("[data-ytq]")){ res.innerHTML = `<div class="row" style="justify-content:space-between;flex-wrap:nowrap;margin:12px 0 4px"><small style="color:var(--soft)">Sur YouTube : « ${E.esc(q.value.trim())} »</small><button class="btn sm" data-dzback="1">← Ma discothèque</button></div><div id="dzr"></div>`; res.scrollTop = 0; return ytCherche(); }
      const yp = e.target.closest("[data-ytp]"); if(yp){ au.pause(); const k = yp.dataset.ytp, v = ov.querySelector(`[data-ytv="${k}"]`), x = YT[+k];
        if(v.innerHTML){ v.innerHTML = ""; yp.textContent = "▶"; return; } ov.querySelectorAll("[data-ytv]").forEach(z => z.innerHTML = ""); ov.querySelectorAll("[data-ytp]").forEach(b => b.textContent = "▶"); yp.textContent = "■";
        v.innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(x.id)}?autoplay=1&playsinline=1" allow="autoplay; encrypted-media" allowfullscreen style="width:100%;aspect-ratio:16/9;border:0;border-radius:10px;margin-top:6px"></iframe>`; return; }
      const yk = e.target.closest("[data-ytk]"); if(yk){ const x = YT[+yk.dataset.ytk]; close(); return o.onPick({ src: "lien", yt: x.id, titre: x.titre, artiste: x.chaine || "", lien: "https://www.youtube.com/watch?v=" + x.id, d: 0 }); }
      if(e.target.id === "dzb"){ res.innerHTML = `<div class="row" style="justify-content:space-between;flex-wrap:nowrap;margin:12px 0 4px"><small style="color:var(--soft)">Sur Deezer : « ${E.esc(q.value.trim())} »</small><button class="btn sm" data-dzback="1">← Ma discothèque</button></div><div id="dzr"></div>`; res.scrollTop = 0; return dzCherche(); }
      if(e.target.closest("[data-dzback]")) return render();
      const dp = e.target.closest("[data-dzp]"); if(dp){ const x = DZ[+dp.dataset.dzp]; if(playing === "dz" + dp.dataset.dzp){ au.pause(); playing = -1; dp.textContent = "▶"; return; }
        ov.querySelectorAll("[data-dzp],[data-pv]").forEach(b => b.textContent = "▶"); playing = "dz" + dp.dataset.dzp; dp.textContent = "⏸";
        try{ const r = await E.call({ action: "deezer", album: E.G, pw: E.pw, id: x.id }); au.src = ((r.res || [])[0] || x).preview; await au.play(); }catch(err){ playing = -1; dp.textContent = "▶"; E.toast("Écoute impossible"); } return; }
      const dk = e.target.closest("[data-dzk]"); if(dk){ const x = DZ[+dk.dataset.dzk]; close(); return o.onPick({ src: "deezer", id: x.id, titre: x.titre, artiste: x.artiste || "", dur: x.dur || 0, d: 0 }); }
      const pk = e.target.closest("[data-pk]"); if(pk){ const x = L[+pk.dataset.pk]; close(); o.onPick({ src: "alexis", p: B.dirs[x[0]] + "/" + x[1], titre: x[2] || x[1].replace(/\.[^.]+$/, ""), artiste: x[3] || "", dur: x[4], d: 0 }); } };
    au.onended = () => { playing = -1; ov.querySelectorAll("[data-pv]").forEach(b => b.textContent = "▶"); };
    render(); setTimeout(() => q.focus(), 80);
  }
  return { open };
})();
