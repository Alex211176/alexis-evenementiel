/* 🎯 Défis dans le photobooth.
   Avant la pose : « 🎯 Défi » compte les visages devant l'écran (3 images en une seconde) et propose un modèle faisable à ce nombre ; ＋ / − corrigent, 🎲 en tire un autre.
   Après une photo normale : le nombre de personnes vues dessus sert à proposer un défi, sans rien bloquer.
   Tout est calculé sur l'appareil (détecteur de visages seul : personne n'est reconnu, rien n'est envoyé ni gardé).
   Sans réseau ou détecteur absent : l'invité indique lui-même combien ils sont. */
window.PBDEFI = (() => {
  const $ = x => document.getElementById(x), MAXI = 12, attend = ms => new Promise(ok => setTimeout(ok, ms));
  let L = [], V = null, vus = [], fermer = null;
  const css = () => { if($("dfbcss")) return; document.head.insertAdjacentHTML("beforeend", `<style id="dfbcss">
    #pbm #pbDf{background:#e8c46a;border-color:#e8c46a;color:#111;font-weight:500;order:3}
    #pbm .dfp{position:absolute;inset:0;z-index:3;background:#0d0e0e;display:flex;gap:14px;align-items:center;justify-content:center;box-sizing:border-box;padding:max(12px,env(safe-area-inset-top)) max(16px,env(safe-area-inset-right)) max(12px,env(safe-area-inset-bottom)) max(16px,env(safe-area-inset-left))}
    #pbm .dfi{flex:1 1 0;min-width:0;min-height:0;display:flex;align-items:center;justify-content:center} #pbm .dfi img{max-width:100%;max-height:100%;border-radius:12px;object-fit:contain} #pbm .dfi[hidden]{display:none}
    #pbm .dft{flex:none;display:flex;flex-direction:column;gap:12px;align-items:center;text-align:center} #pbm .dft h2{font:500 26px/1.2 Jost,system-ui,sans-serif;margin:0} #pbm .dft p{margin:0;font-size:18px} #pbm .dft .il{color:#e8c46a}
    #pbm .dfn{display:flex;align-items:center;gap:10px;font-size:18px} #pbm .dfn b{font-size:30px;font-weight:500;min-width:1.4em} #pbm .dfn .b{width:48px;padding:0;font-size:24px;line-height:1}
    #pbm .dfb{display:flex;flex-wrap:wrap;gap:10px;justify-content:center} #pbm .dfb .ok{background:#fff;color:#111;font-weight:500;font-size:20px;min-height:56px;padding:8px 24px} #pbm .dfp [hidden]{display:none}
    #pbm .dfm{position:absolute;top:8px;right:8px;z-index:1;width:min(30%,170px);border:3px solid #e8c46a;border-radius:12px;overflow:hidden;background:#0d0e0e;line-height:0} #pbm .dfm img{width:100%;max-height:30vh;object-fit:contain}
    #pbm .dfm button{position:absolute;top:0;right:0;width:44px;height:44px;border:0;background:rgba(0,0,0,.6);color:#fff;font-size:18px;border-radius:0 0 0 12px;cursor:pointer}
    #pbm .dfs{position:absolute;left:50%;top:10px;transform:translateX(-50%);z-index:1;width:max-content;max-width:94%;box-sizing:border-box;display:flex;align-items:center;gap:12px;padding:6px 16px 6px 6px;border:0;border-radius:16px;background:#e8c46a;color:#111;font:400 17px/1.25 Jost,system-ui,sans-serif;text-align:left;cursor:pointer;box-shadow:0 6px 24px rgba(0,0,0,.45)} #pbm .dfs img{width:58px;height:58px;object-fit:cover;border-radius:12px;flex:none} #pbm .dfs b{font-weight:500}
    @media (orientation:portrait){#pbm .dfp{flex-direction:column} #pbm .dfi{width:100%}}
    @media (orientation:landscape){#pbm .dft{width:min(46%,430px)} #pbm #pbDf{order:-3}}
    @media (orientation:landscape) and (max-height:430px){#pbm .dft{gap:6px} #pbm .dft h2{font-size:20px} #pbm .dft p{font-size:15px} #pbm .dfn .b{min-height:40px;width:44px} #pbm .dfb .b{min-height:40px;padding:4px 14px;font-size:15px} #pbm .dfb .ok{min-height:44px;font-size:17px}
    }
  </style>`); };
  const img = (id, w) => `https://lh3.googleusercontent.com/d/${encodeURIComponent(id)}=w${w}`;
  /* les défis de l'événement que le photobooth peut proposer (nombre connu, faisables debout devant un écran) */
  const liste = D => { L = (D || []).map(d => { const x = window.DEFINB && DEFINB.de(d); return x && !x.non ? { id: d.id, t: DEFINB.titre(d), min: x.min, max: x.max } : null; }).filter(Boolean); };
  const possible = () => L.length > 0;
  async function module(){ if(!V) V = await import("/album/visages.js?v=6"); return V; }
  /* chargé pendant que les invités choisissent leur cadre : le premier comptage est alors immédiat */
  const prepare = () => { if(!possible()) return; css(); module().then(m => { const c = document.createElement("canvas"); c.width = c.height = 64; return m.reperer(c); }).catch(() => {}); };
  /* nombre de visages dans la partie visible de la case (z = case du cadre, W × H = cadre) ; les gens au fond, bien plus petits, ne comptent pas. null : impossible à dire */
  async function compter(s, z, W, H){
    const w = s.videoWidth || s.naturalWidth || s.width, h = s.videoHeight || s.naturalHeight || s.height, r = z[2] * W / (z[3] * H), sw = Math.min(w, h * r), sh = sw / r, k = Math.min(1, 960 / Math.max(sw, sh));
    const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(sw * k)); c.height = Math.max(1, Math.round(sh * k)); c.getContext("2d").drawImage(s, (w - sw) / 2, (h - sh) / 2, sw, sh, 0, 0, c.width, c.height);
    const F = (await (await module()).reperer(c)).map(f => f.b[3] - f.b[1]), g = Math.max(0, ...F); return F.filter(x => x > g * .5).length; }
  const limite = (p, ms) => Promise.race([p, attend(ms).then(() => null)]).catch(() => null);
  /* tirage : d'abord les défis faisables à n, pas encore vus ; à défaut, ceux qui demandent le moins de monde en plus */
  function tirer(n, exact){
    let C = L.filter(d => n >= d.min && n <= d.max);
    if(!C.length && !exact){ const sup = L.filter(d => d.min > n), m = Math.min(...sup.map(d => d.min)); C = sup.length ? sup.filter(d => d.min === m) : L.filter(d => d.max === Math.max(...L.map(x => x.max))); }
    if(!C.length) return null; const der = vus[vus.length - 1]; let N = C.filter(d => !vus.includes(d.id)); if(!N.length){ vus = vus.filter(i => !C.some(d => d.id === i)); N = C.length > 1 ? C.filter(d => d.id !== der) : C; }
    const d = N[Math.floor(Math.random() * N.length)]; vus.push(d.id); return d; }
  const oublie = () => { if(fermer) fermer(); };
  /* o : { image() → vidéo, z, W, H, n (déjà compté) , d (défi déjà proposé), esc, choisi(d) } */
  function ouvrir(o){
    css(); oublie(); const p = document.createElement("div"); p.className = "dfp"; p.id = "dfP"; p.setAttribute("role", "dialog"); p.setAttribute("aria-label", "Défi photo"); $("pbm").appendChild(p);
    let vivant = true, tm = 0, n = o.n || 0, d = o.d || null; const fin = () => { vivant = false; clearTimeout(tm); p.remove(); if(fermer === fin) fermer = null; }; fermer = fin;
    const veille = () => { clearTimeout(tm); tm = setTimeout(fin, 45000); }; veille();   // parti sans choisir : retour à la prise de photo
    p.innerHTML = `<div class="dfi" hidden><img alt="Le modèle à reproduire"></div><div class="dft"><h2 id="dfT">👀 Placez-vous tous devant l'écran…</h2><p class="il" id="dfI" role="status">Je compte les visages.</p>
      <div class="dfn" hidden><button type="button" class="b" data-a="moins" aria-label="Une personne de moins">−</button><span>Vous êtes <b id="dfN"></b></span><button type="button" class="b" data-a="plus" aria-label="Une personne de plus">＋</button></div>
      <div class="dfb"><button type="button" class="b ok" data-a="go" hidden>📸 On relève !</button><button type="button" class="b" data-a="autre" hidden>🎲 Un autre</button><button type="button" class="b" data-a="non">Sans défi</button></div></div>`;
    const q = x => p.querySelector(x), montre = () => { const manque = d.min - n, trop = n - d.max;
      q(".dfi").hidden = q(".dfn").hidden = false; p.querySelectorAll(".dfb [hidden]").forEach(b => b.hidden = false);
      const im = q("img"); if(im.dataset.id !== d.id){ im.dataset.id = d.id; im.src = img(d.id, 1000); } $("dfT").textContent = "🎯 " + d.t; $("dfN").textContent = n;
      $("dfI").textContent = manque > 0 ? `Il faut ${d.min} personnes : trouvez encore ${manque} complice${manque > 1 ? "s" : ""} !` : trop > 0 ? `Un défi à ${d.max} : ${trop} d'entre vous prend${trop > 1 ? "ront" : "ra"} la pose suivante.` : d.min === d.max ? `Un défi à ${d.min}, pile votre nombre !` : `Un défi de ${d.min} à ${d.max} personnes.`; };
    const change = () => { d = tirer(n); montre(); };
    p.onclick = e => { const a = (e.target.closest("[data-a]") || { dataset: {} }).dataset.a; if(!a) return; veille();
      if(a === "non") fin(); else if(a === "go"){ fin(); o.choisi(d); } else if(a === "autre") change(); else { const m = Math.max(1, Math.min(MAXI, n + (a === "plus" ? 1 : -1))); if(m !== n){ n = m; if(n < d.min || n > d.max) change(); else montre(); } } };
    if(n){ if(!d) d = tirer(n); montre(); return; }
    (async () => { let x = null; const t0 = Date.now();
      for(let i = 0; i < 3 && vivant && Date.now() - t0 < 6000; i++){ if(i) await attend(350); const s = o.image(); const k = s ? await limite(compter(s, o.z, o.W, o.H), Math.max(500, 6000 - (Date.now() - t0))) : null; if(k !== null) x = Math.max(x || 0, k); }
      if(!vivant) return; n = Math.min(MAXI, x || 2); d = tirer(n); montre(); if(!x) $("dfI").textContent = "Je n'ai pas pu compter : indiquez combien vous êtes avec − et ＋."; })(); }
  /* le modèle reste visible dans un coin jusqu'à la photo */
  function modele(S, d, retire){ const a = S.querySelector(".dfm"); if(a) a.remove(); if(!d) return; css(); const m = document.createElement("div"); m.className = "dfm"; m.innerHTML = `<img src="${img(d.id, 1000)}" alt="Le modèle à reproduire"><button type="button" aria-label="Abandonner le défi">✕</button>`; m.querySelector("button").onclick = () => { m.remove(); retire(); }; S.appendChild(m); }
  /* après une photo : « Vous étiez 4 : essayez… », 12 secondes, seulement s'il existe un défi à ce nombre exact */
  function suggere(S, n, esc, ouvre){ if(!n || S.querySelector(".dfs")) return; const d = tirer(n, true); if(!d) return; css(); const b = document.createElement("button"); b.type = "button"; b.className = "dfs"; b.dataset.i = d.id; b.dataset.t = d.t;
    b.innerHTML = `<img src="${img(d.id, 200)}" alt=""><span>${n > 1 ? "Vous êtes " + n + " ?" : "Un défi pour vous :"} Tentez<br><b>🎯 ${esc(d.t)}</b></span>`; b.onclick = () => { b.remove(); ouvre(n, d); }; S.appendChild(b); setTimeout(() => b.remove(), 12000); }
  /* 📱 le panneau ouvert (défi ou idée de pose), tel que le téléphone qui déclenche le montre en grand : image, textes et boutons à toucher */
  const petit = id => img(id, 600), dit = p => { const x = s => { const e = p.querySelector(s); return e && !e.hidden && !e.closest("[hidden]") ? e.textContent.trim() : ""; }, im = p.querySelector(".dfi:not([hidden]) img"); return { t: x("h2"), d: [...p.querySelectorAll(".dft>p")].map(e => e.textContent.trim()).join(" "), ...(x("#dfN") ? { n: x("#dfN") } : {}), ...(p.dataset.i ? { i: JSON.parse(p.dataset.i) } : im ? { c: petit(im.dataset.id) } : {}), b: [...p.querySelectorAll(".dfb [data-a]")].filter(e => !e.hidden).map(e => [e.dataset.a, e.textContent]) }; };
  return { petit, dit, style: css, liste, possible, prepare, compter, limite, ouvrir, oublie, modele, suggere };
})();
