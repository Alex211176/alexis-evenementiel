/* 🎭 Carte de binôme en plein écran sur le téléphone (page invités et télécommande).
   Même dessin que la carte papier (binEtiquette_ dans Code.gs, 432 × 288) : bandeau de couleur, « Tu es », personnage, œuvre, partenaires, titre de l'événement, numéro.
   Téléphone tenu droit : la carte est tournée d'un quart de tour pour remplir l'écran ; tourné : elle se redresse toute seule.
   L'écran reste allumé tant que la carte est affichée (demande renouvelée à chaque retour sur la page). */
window.CARTE = (() => {
  const COUL = { "Bande dessinée": "#f28c1a", "Cinéma": "#cc2633", "Dessin animé": "#2699d9", "Histoire": "#735940", "Humoristes": "#edb30d", "Jeux vidéo": "#7333bf", "Littérature": "#338059", "Musique": "#e64d99", "Mythologie": "#4d4d99", "Politique": "#666666", "Série TV": "#1a738c" };
  const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const taille = (t, max, l, r) => Math.max(12, Math.min(max, Math.floor(l / (String(t).length * r))));   // comme binTaille_
  let O = null, box = null, n = 0, lock = null, veille = false, pasDeVeille = false, plein = false;

  function css(){
    if(document.getElementById("cbcss")) return;
    const l = document.createElement("link"); l.rel = "stylesheet"; l.href = "https://fonts.googleapis.com/css2?family=Poppins:ital,wght@0,400;0,700;1,700&display=swap"; document.head.appendChild(l);
    const s = document.createElement("style"); s.id = "cbcss"; s.textContent = `
.cb{position:fixed;inset:0;z-index:70;overflow:hidden;background:#333;touch-action:manipulation;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
.cb .st{position:absolute;left:0;top:0;transform-origin:0 0}
.cb .ca{position:absolute;width:432px;height:288px;transform-origin:0 0;background:#fff;color:#1a1a1a;border-radius:10px;overflow:hidden;font:400 14px/1.2 Poppins,system-ui,sans-serif;text-align:center}
.cb .ca>*{position:absolute;display:flex;align-items:center;justify-content:center;white-space:nowrap;margin:0}
.cb .bd{left:0;top:0;width:432px;height:66px}
.cb .ct{left:20px;top:12px;height:44px;justify-content:flex-start!important;font-size:22px;font-weight:700;color:#fff}
.cb .en{right:17px;top:15px;width:104px;height:36px;border-radius:8px;background:#fff;font-size:15px;font-weight:700}
.cb .tu{left:17px;width:398px;top:70px;height:24px;font-size:15px;color:#595959}
.cb .no{left:11px;width:410px;top:90px;height:62px;font-weight:700}
.cb .oe{left:11px;width:410px;top:150px;height:32px;font-weight:700;font-style:italic}
.cb .tr{left:37px;width:358px;top:188px;height:1px;background:#bfbfbf}
.cb .re{left:17px;width:398px;top:192px;height:24px;color:#595959}
.cb .pa{left:11px;width:410px;top:216px;height:44px;font-weight:700;white-space:normal!important;align-items:flex-start!important;line-height:1.15}
.cb .pi{left:17px;top:264px;height:16px;font-size:11px;color:#8c8c8c}
.cb .nu{right:17px;top:262px;height:20px;font-weight:700;color:#595959}
.cb .bt{position:absolute;display:flex;flex-direction:column;justify-content:space-between;align-items:center;width:52px}
.cb .bt>div{display:flex;flex-direction:column;gap:10px}
.cb .bt button{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;width:50px;min-height:50px;padding:3px 0;border:0;border-radius:14px;background:rgba(0,0,0,.32);color:#fff;font:500 10.5px/1.1 Jost,system-ui,sans-serif;cursor:pointer}
.cb .bt i{font-style:normal;font-size:21px;line-height:1.1}.cb .bt .go{background:#fff;color:#1a1a1a}
.cb button:focus-visible{outline:3px solid #fff;outline-offset:2px}
.cb .ms{position:absolute;left:50%;top:10px;transform:translateX(-50%);z-index:2;max-width:80%;padding:9px 16px;border-radius:99px;background:#111;color:#fff;font:500 15px/1.25 Jost,system-ui,sans-serif;text-align:center;box-shadow:0 3px 14px rgba(0,0,0,.35)}`;
    document.head.appendChild(s);
  }
  const html = (c, titre) => { const co = COUL[c.cat] || "#595959", li = c.a.join(" • ") || "—", l = li.length;
    return `<div class="ca"><div class="bd" style="background:${co}"></div><div class="ct"><span>${esc(String(c.cat || "").toUpperCase())}</span></div>${c.pub === "Enfant" ? `<div class="en" style="color:${co}">ENFANT</div>` : ""}
      <div class="tu">Tu es</div><div class="no" style="font-size:${taille(c.p, 54, 388, .62)}px"><span>${esc(c.p)}</span></div><div class="oe" style="color:${co};font-size:${taille(c.nom, 21, 388, .52)}px"><span>${esc(c.nom)}</span></div><div class="tr"></div>
      <div class="re">${c.na > 1 ? `Retrouve tes ${c.na} partenaires :` : "Retrouve ton binôme :"}</div><div class="pa" style="font-size:${l <= 32 ? 21 : l <= 48 ? 17 : l <= 75 ? 14 : 12}px">${esc(li)}</div>
      ${titre ? `<div class="pi">${esc(titre)}</div>` : ""}<div class="nu"># ${esc(c.id)}</div></div>`; };

  function dessine(){
    if(!box) return; const L = O.cartes(); if(!L.length) return ferme(); n = Math.min(n, L.length - 1); const c = L[n], co = COUL[c.cat] || "#595959";
    box.style.background = `color-mix(in srgb,${co} 82%,#000)`;
    const b = (k, i, t, cl) => `<button type="button" data-k="${k}"${cl ? ` class="${cl}"` : ""}><i aria-hidden="true">${i}</i>${t}</button>`;
    box.innerHTML = `<div class="st"><div class="bt g"><div>${b("x", "✕", "Fermer")}</div><div>${L.length > 1 ? b("s", "🔁", `Carte ${n + 1}/${L.length}`) : ""}</div></div>${html(c, O.titre())}
      <div class="bt d"><div>${O.ajout && L.length < 6 ? b("a", "＋", "Un proche") : ""}</div><div>${O.trouve ? (c.f ? (O.photo ? b("p", "📸", "Photo", "go") : "") : b("t", "🎉", "Trouvé !", "go")) : ""}</div></div></div>`;
    place();
  }
  function place(){
    if(!box) return; const W = box.clientWidth, H = box.clientHeight, droit = H > W, w = droit ? H : W, h = droit ? W : H, st = box.querySelector(".st"); if(!st) return;
    st.style.width = w + "px"; st.style.height = h + "px"; st.style.transform = droit ? `translate(${W}px,0) rotate(90deg)` : "none";
    /* encoche et barre du bas : de chaque côté de la carte quand le téléphone est tourné */
    const cs = getComputedStyle(document.documentElement), sa = k => parseFloat(cs.getPropertyValue("--cb" + k)) || 0, g = Math.max(4, droit ? sa("t") : sa("l")), d = Math.max(4, droit ? sa("b") : sa("r"));
    const k = Math.min((h - 14) / 288, (w - g - d - 116) / 432), ca = st.querySelector(".ca"), x = (w - 432 * k) / 2, xx = Math.max(g + 56, Math.min(w - d - 56 - 432 * k, x)), y = (h - 288 * k) / 2;
    ca.style.transform = `translate(${xx}px,${y}px) scale(${k})`;
    const pose = (e, l) => { e.style.left = l + "px"; e.style.top = Math.max(8, y) + "px"; e.style.height = Math.min(h - 16, 288 * k) + "px"; };
    pose(st.querySelector(".g"), Math.max(g, (xx - 52) / 2)); pose(st.querySelector(".d"), Math.min(w - d - 52, xx + 432 * k + (w - xx - 432 * k - 52) / 2));
    for(const e of st.querySelectorAll(".no,.oe,.ct")){ const t = e.firstElementChild, max = e.classList.contains("ct") ? (ca.querySelector(".en") ? 280 : 390) : 404; let s = parseFloat(getComputedStyle(e).fontSize); while(t.offsetWidth > max && s > 11) e.style.fontSize = --s + "px"; }   // jamais plus large que la carte
  }
  function message(t, ms){ if(!box) return; box.querySelectorAll(".ms").forEach(e => e.remove()); const m = document.createElement("div"); m.className = "ms"; m.setAttribute("role", "status"); m.textContent = t; box.querySelector(".st").appendChild(m); setTimeout(() => m.remove(), ms || 6000); }

  /* l'écran ne se met pas en veille ; le téléphone reprend la main quand la page est cachée : on redemande au retour */
  async function allume(){
    if(!veille || lock || document.hidden) return;
    try{ const l = await navigator.wakeLock.request("screen"); if(!veille){ l.release(); return; } lock = l; pasDeVeille = false; l.addEventListener("release", () => { if(lock === l) lock = null; }); }
    catch(e){ if(!pasDeVeille && box){ pasDeVeille = true; message("Votre téléphone peut éteindre l'écran tout seul (batterie faible ou mode économie). Touchez l'écran pour le garder allumé.", 8000); } }
  }
  document.addEventListener("visibilitychange", allume);
  addEventListener("resize", place); addEventListener("orientationchange", () => setTimeout(place, 250));

  const vp = on => { const m = document.querySelector('meta[name="viewport"]'); if(!m) return; if(on){ if(m.dataset.cb == null) m.dataset.cb = m.content; if(!/viewport-fit/.test(m.content)) m.content += ",viewport-fit=cover"; } else if(m.dataset.cb != null){ m.content = m.dataset.cb; delete m.dataset.cb; } };
  /* o : { cartes(), titre(), trouve(carte), photo(carte), ajout(), ferme() } ; geste = vrai si un doigt vient de toucher l'écran */
  function ouvre(o, geste, i){
    css(); O = o; n = i || 0; if(!O.cartes().length) return;
    if(!box){ box = document.createElement("div"); box.className = "cb"; box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true"); box.setAttribute("aria-label", "Ma carte"); document.body.appendChild(box); document.body.style.overflow = "hidden";
      const r = document.documentElement.style; for(const [k, v] of [["t", "top"], ["b", "bottom"], ["l", "left"], ["r", "right"]]) r.setProperty("--cb" + k, "0px");
      const s = document.createElement("div"); s.style.cssText = "position:fixed;visibility:hidden;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)"; box._sa = s; document.body.appendChild(s);
      const lit = () => { const c = getComputedStyle(s); r.setProperty("--cbt", c.paddingTop); r.setProperty("--cbb", c.paddingBottom); r.setProperty("--cbl", c.paddingLeft); r.setProperty("--cbr", c.paddingRight); place(); };
      box._lit = lit; addEventListener("resize", lit); setTimeout(lit, 60);
      box.onclick = e => { allume(); const b = e.target.closest("[data-k]"); if(!b) return grand(); const c = O.cartes()[n];
        if(b.dataset.k === "x") return ferme(); if(b.dataset.k === "s"){ n = (n + 1) % O.cartes().length; return dessine(); }
        if(b.dataset.k === "a") return O.ajout(); if(b.dataset.k === "t") return O.trouve(c); if(b.dataset.k === "p"){ const f = O.photo; ferme(); return f(c); } }; }
    vp(true); veille = true; allume(); dessine();
    if(document.fonts && document.fonts.load) document.fonts.load("700 20px Poppins").then(place).catch(() => {});
    if(geste) grand();
  }
  const grand = () => { if(box && box.requestFullscreen && !document.fullscreenElement) box.requestFullscreen({ navigationUI: "hide" }).then(() => { plein = true; allume(); }).catch(() => {}); };   // Android ; l'iPhone garde ses barres
  function ferme(){
    if(!box) return; veille = false; if(lock){ lock.release().catch(() => {}); lock = null; }
    if(plein && document.fullscreenElement) document.exitFullscreen().catch(() => {}); plein = false;
    removeEventListener("resize", box._lit); box._sa.remove(); box.remove(); box = null; document.body.style.overflow = ""; vp(false); const f = O.ferme; O = null; f && f();
  }
  return { ouvre, ferme, dessine, message, montre: i => { n = i; dessine(); }, get ouverte(){ return !!box; } };
})();
