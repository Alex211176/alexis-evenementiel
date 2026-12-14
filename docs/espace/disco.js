/* 🎧 Discothèque d'Alexis en plein écran : recherche, filtres par styles (tags de sa base) et par décennie, écoute, choix.
   DISCO.open(E, { titre, base: B (base musicale chargée), onPick: x => … }) ; x = { p, titre, artiste, dur, d: 0 } */
window.DISCO = (() => {
  const CACHES = ["bingodisco", "table", "extended"];   // tags de travail d'Alexis, pas montrés aux clients
  const norm = t => String(t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
  const mm = s => Math.floor(s / 60) + ":" + String(Math.round(s % 60)).padStart(2, "0");
  function open(E, o){
    const B = o.base, admin = o.admin, au = new Audio(), LI = {};
    const tagsVus = (B.tags || []).map((t, i) => ({ t, i, n: 0 })); B.t.forEach(x => (x[6] || []).forEach(i => tagsVus[i] && tagsVus[i].n++));
    const T = tagsVus.filter(x => x.n >= 3 && (admin || !CACHES.some(c => norm(x.t).includes(c)))).sort((a, b) => b.n - a.n).slice(0, 40);
    const DEC = [1960, 1970, 1980, 1990, 2000, 2010, 2020].filter(d => B.t.some(x => x[7] >= d && x[7] < d + 10));
    let tags = new Set(), dec = null, lus = 0, playing = -1;
    const ov = document.createElement("div"); ov.style.cssText = "position:fixed;inset:0;z-index:70;background:var(--bg);display:flex;flex-direction:column";
    ov.innerHTML = `<div style="padding:12px 16px calc(8px);border-bottom:1px solid var(--line);background:var(--card)">
        <div class="row" style="justify-content:space-between;flex-wrap:nowrap"><b style="font-weight:400;font-size:18px">🎧 ${E.esc(o.titre || "Discothèque d'Alexis")}</b><button class="btn sm" data-x="1">Fermer</button></div>
        <input id="dq" placeholder="Titre, artiste…" autocomplete="off" style="margin-top:8px">
        <div id="dt" style="display:flex;gap:6px;overflow-x:auto;padding:8px 0 2px;-webkit-overflow-scrolling:touch">${DEC.map(d => `<button class="chip" data-dec="${d}" style="flex:none">${String(d).slice(2)}'s</button>`).join("")}<span style="flex:none;width:1px;background:var(--line);margin:0 2px"></span>${T.map(x => `<button class="chip" data-tag="${x.i}" style="flex:none">${E.esc(x.t)}</button>`).join("")}</div>
        <small id="dn" style="color:var(--soft)"></small></div>
      <div id="dr" style="flex:1;overflow:auto;padding:0 16px calc(20px + env(safe-area-inset-bottom))"></div>`;
    document.body.appendChild(ov); document.body.style.overflow = "hidden";
    const close = () => { au.pause(); ov.remove(); document.body.style.overflow = ""; };
    const q = ov.querySelector("#dq"), res = ov.querySelector("#dr");
    let L = [];
    const render = () => { const nq = norm(q.value), ws = nq ? nq.split(" ") : [];
      L = B.t.filter(x => (!dec || (x[7] >= dec && x[7] < dec + 10)) && (!tags.size || (x[6] || []).some(i => tags.has(i)))
        && (!ws.length || ws.every(w => (B.n[x.k] || (B.n[x.k] = norm(x[2] + " " + x[3] + " " + x[1]))).includes(w))));
      if(!ws.length && !tags.size && !dec) L = L.filter(x => x[5] >= 4).concat(L.filter(x => !(x[5] >= 4)));   // sans filtre : les mieux notés d'abord
      lus = 0; res.innerHTML = ""; ov.querySelector("#dn").textContent = L.length + " morceau" + (L.length > 1 ? "x" : "") + (tags.size || dec ? " · filtres actifs" : ""); plus(); };
    const ligne = (x, k) => `<div style="display:flex;gap:8px;align-items:center;border-top:1px solid var(--line);padding:8px 0"><button class="jx-mu" data-pv="${k}" style="flex:none;width:40px;height:40px;font-size:15px">${playing === k ? "⏸" : "▶"}</button>
      <button data-pk="${k}" style="flex:1;text-align:left;font:inherit;background:none;border:0;color:var(--ink);cursor:pointer;padding:0">${E.esc(x[2] || x[1].replace(/\.[^.]+$/, ""))}${x[3] ? ` <span style="color:var(--soft)">· ${E.esc(x[3])}</span>` : ""}
        <small style="display:block;color:var(--soft);font-size:12px">${mm(x[4])}${x[7] ? " · " + x[7] : ""}${x[5] ? " · " + "★".repeat(Math.min(5, Math.round(x[5] / (x[5] > 5 ? 20 : 1)))) : ""}${(x[6] || []).length ? " · " + (x[6] || []).map(i => B.tags[i]).filter(t => admin || !CACHES.some(c => norm(t).includes(c))).slice(0, 3).map(E.esc).join(", ") : ""}</small></button>
      <button class="btn sm" data-pk="${k}" style="flex:none">Choisir</button></div>`;
    const plus = () => { const n = Math.min(L.length, lus + 80); res.insertAdjacentHTML("beforeend", L.slice(lus, n).map((x, i) => ligne(x, lus + i)).join("")); lus = n; };
    res.onscroll = () => { if(res.scrollTop + res.clientHeight > res.scrollHeight - 400 && lus < L.length) plus(); };
    let tq = 0; q.oninput = () => { clearTimeout(tq); tq = setTimeout(render, 200); };
    const lien = async p => { if(LI[p]) return LI[p]; const r = await E.call({ action: "dbxlink", album: E.G, pw: E.pw, p }); if(!r.ok) throw new Error(r.error); return LI[p] = r.link; };
    ov.onclick = async e => {
      if(e.target.closest("[data-x]")) return close();
      const d = e.target.closest("[data-dec]"); if(d){ const v = +d.dataset.dec; dec = dec === v ? null : v; ov.querySelectorAll("[data-dec]").forEach(b => b.classList.toggle("on", +b.dataset.dec === dec)); return render(); }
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
