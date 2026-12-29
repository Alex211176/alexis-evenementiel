/* 🎭 Carte de binôme en plein écran sur le téléphone (page invités et télécommande).
   Même dessin que la carte papier (binEtiquette_ dans Code.gs, 432 × 288) : bandeau de couleur, « Tu es », personnage, œuvre, partenaires, titre de l'événement, numéro.
   Téléphone tenu droit : la carte est tournée d'un quart de tour pour remplir l'écran ; tourné : elle se redresse toute seule.
   Coin en haut à droite : le QR code de la carte (touché = en grand, avec son code). « Scanner » lit celui du binôme et valide la rencontre.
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
.cb .en{right:78px;top:16px;width:84px;height:34px;border-radius:8px;background:#fff;font-size:14px;font-weight:700}
.cb .qp{right:5px;top:4px;width:58px;height:58px;border-radius:8px;background:#fff;cursor:pointer;font:700 13px/1.1 Poppins,system-ui,sans-serif}.cb .qp svg{width:52px;height:52px;display:block}
.cb .plq{position:absolute;inset:0;z-index:4;overflow:auto;display:flex;flex-direction:column;align-items:center;justify-content:safe center;gap:14px;padding:calc(var(--cbt,0px) + 16px) 20px calc(var(--cbb,0px) + 16px);box-sizing:border-box;text-align:center;font:400 17px/1.4 Jost,system-ui,sans-serif;background:#fff;color:#1a1a1a}
.cb .plq.nuit{background:#111312;color:#fff}.cb .plq h3{margin:0;font:700 24px/1.2 Poppins,system-ui,sans-serif}.cb .plq p{margin:0;max-width:24em}
.cb .plq .qg{width:min(78vw,56vh,420px)}.cb .plq .qg svg{width:100%;height:auto;display:block}
.cb .plq .cd{font:700 30px/1 ui-monospace,Menlo,monospace;letter-spacing:.18em;padding-left:.18em}
.cb .plq button{min-height:50px;padding:10px 22px;border:1px solid currentColor;border-radius:99px;background:none;color:inherit;font:500 17px/1.2 Jost,system-ui,sans-serif;cursor:pointer}.cb .plq button.go{background:#ffd60a;border-color:#ffd60a;color:#1a1a1a;font-size:19px;min-height:58px;padding:12px 30px}
.cb .plq .vi{position:relative;width:min(84vw,46vh,420px);aspect-ratio:1;border-radius:22px;overflow:hidden;background:#000;flex:none}.cb .plq video{width:100%;height:100%;object-fit:cover;display:block}.cb .plq .vi::after{content:"";position:absolute;inset:12%;border:3px solid rgba(255,255,255,.85);border-radius:16px}
.cb .plq form{display:flex;gap:8px;justify-content:center;align-items:center}.cb .plq input{width:7.2em;height:50px;box-sizing:border-box;border:1px solid #888;border-radius:14px;background:#fff;color:#1a1a1a;font:700 22px/1 ui-monospace,Menlo,monospace;letter-spacing:.14em;text-align:center;text-transform:uppercase}
.cb .plq .av{min-height:2.8em;display:flex;align-items:center;justify-content:center;font-weight:500}.cb .plq .av.ko{color:#ffb4a8}.cb .plq .av.bon{color:#9be8a5}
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
  /* QR code de la carte : lien court en majuscules (petit QR, lisible aussi par l'appareil photo du téléphone) + code de la carte */
  const QR = {}; let qrLu = null;
  const qrJs = () => qrLu = qrLu || new Promise(ok => { if(window.qrcode) return ok(); const s = document.createElement("script"); s.src = "https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.min.js"; s.onload = ok; s.onerror = () => { qrLu = null; ok(); }; document.head.appendChild(s); });
  function svg(c){ const t = "HTTPS://ALEXISEVENEMENTIEL.FR/" + (O.lien && O.lien() ? "L/" + O.lien() + "/" : "B/") + c.c; if(QR[t]) return QR[t]; if(!window.qrcode) return "";
    const q = qrcode(0, "L"); q.addData(t, "Alphanumeric"); q.make(); const m = q.getModuleCount(); let d = ""; for(let y = 0; y < m; y++) for(let x = 0; x < m; x++) if(q.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`;
    return QR[t] = `<svg viewBox="0 0 ${m} ${m}" shape-rendering="crispEdges" aria-hidden="true"><path d="${d}"/></svg>`; }
  const html = (c, titre) => { const co = COUL[c.cat] || "#595959", li = c.a.join(" • ") || "—", l = li.length;
    return `<div class="ca"><div class="bd" style="background:${co}"></div><div class="ct"><span>${esc(String(c.cat || "").toUpperCase())}</span></div>${c.c ? `<div class="qp" data-k="q" role="button" tabindex="0" aria-label="Afficher mon QR code en grand">${svg(c) || esc(c.c)}</div>` : ""}${c.pub === "Enfant" ? `<div class="en" style="color:${co}">ENFANT</div>` : ""}
      <div class="tu">Tu es</div><div class="no" style="font-size:${taille(c.p, 54, 388, .62)}px"><span>${esc(c.p)}</span></div><div class="oe" style="color:${co};font-size:${taille(c.nom, 21, 388, .52)}px"><span>${esc(c.nom)}</span></div><div class="tr"></div>
      <div class="re">${c.na > 1 ? `Retrouve tes ${c.na} partenaires :` : "Retrouve ton binôme :"}</div><div class="pa" style="font-size:${l <= 32 ? 21 : l <= 48 ? 17 : l <= 75 ? 14 : 12}px">${esc(li)}</div>
      ${titre ? `<div class="pi">${esc(titre)}</div>` : ""}<div class="nu"># ${esc(c.id)}</div></div>`; };

  function dessine(){
    if(!box) return; const L = O.cartes(); if(!L.length) return ferme(); n = Math.min(n, L.length - 1); const c = L[n], co = COUL[c.cat] || "#595959";
    box.style.background = `color-mix(in srgb,${co} 82%,#000)`;
    const b = (k, i, t, cl) => `<button type="button" data-k="${k}"${cl ? ` class="${cl}"` : ""}><i aria-hidden="true">${i}</i>${t}</button>`;
    box.firstElementChild.innerHTML = `<div class="st"><div class="bt g"><div>${b("x", "✕", "Fermer")}</div><div>${L.length > 1 ? b("s", "🔁", `Carte ${n + 1}/${L.length}`) : ""}</div></div>${html(c, O.titre())}
      <div class="bt d"><div>${O.ajout && L.length < 6 ? b("a", "＋", "Un proche") : ""}</div><div>${c.f ? (O.photo ? b("p", "📸", "Photo", "go") : "") : c.mt && O.trouve ? b("t", "🎉", "Réunis !", "go") : O.scan ? b("c", "📷", "Scanner", "go") : ""}</div></div></div>`;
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
    for(const e of st.querySelectorAll(".no,.oe,.ct")){ const t = e.firstElementChild, max = e.classList.contains("ct") ? (ca.querySelector(".en") ? 244 : 336) : 404; let s = parseFloat(getComputedStyle(e).fontSize); while(t.offsetWidth > max && s > 11) e.style.fontSize = --s + "px"; }   // jamais plus large que la carte
  }
  function message(t, ms){ if(!box) return; box.querySelectorAll(".ms").forEach(e => e.remove()); const m = document.createElement("div"); m.className = "ms"; m.setAttribute("role", "status"); m.textContent = t; box.querySelector(".st").appendChild(m); setTimeout(() => m.remove(), ms || 6000); }

  /* --- par-dessus la carte, toujours droit quel que soit le sens du téléphone : QR en grand, scanner, « réunis » --- */
  let cam = null, scanT = 0, plq = null;
  function plaque(h, cl){ finPlaque(); plq = document.createElement("div"); plq.className = "plq" + (cl ? " " + cl : ""); plq.innerHTML = h; box.appendChild(plq); return plq; }
  function finPlaque(){ clearTimeout(scanT); if(cam){ cam.getTracks().forEach(t => t.stop()); cam = null; } if(plq){ plq.remove(); plq = null; } }
  const qrGrand = c => plaque(`<h3>${esc(c.p)}</h3><div class="qg">${svg(c)}</div><div class="cd">${esc(c.c)}</div><p>Votre binôme touche « Scanner » sur sa carte et vise ce QR code, ou tape ce code.</p><button type="button" data-k="f">Revenir à ma carte</button>`);
  function reunis(c){ if(!box) return; plaque(`<div style="font-size:64px;line-height:1">🎉</div><h3>Vous êtes réunis !</h3><p style="font-size:21px">${esc(c.lab || "")}</p>${O.photo ? `<p>Prenez-vous en photo tous ensemble, une carte bien visible : elle passera sur l'écran !</p><button type="button" class="go" data-k="p">📸 Prendre la photo</button>` : ""}<button type="button" data-k="f">Revenir à ma carte</button>`, "nuit"); try{ navigator.vibrate && navigator.vibrate([120, 80, 240]); }catch(e){} }
  /* lecteur de QR du téléphone s'il existe (Android), sinon jsqr.js (iPhone) */
  let jsq = null; const lecteur = async () => { try{ if(window.BarcodeDetector && (await BarcodeDetector.getSupportedFormats()).includes("qr_code")){ const d = new BarcodeDetector({ formats: ["qr_code"] }); return async v => { const r = await d.detect(v); return r[0] ? r[0].rawValue : ""; }; } }catch(e){}
    if(!window.jsQR) await (jsq = jsq || new Promise((ok, ko) => { const s = document.createElement("script"); s.src = "jsqr.js?v=1"; s.onload = ok; s.onerror = () => { jsq = null; ko(new Error("lecteur")); }; document.head.appendChild(s); }));
    const c = document.createElement("canvas"), x = c.getContext("2d", { willReadFrequently: true });
    return async v => { const w = v.videoWidth, h = v.videoHeight, s = Math.min(w, h); if(!s) return ""; c.width = c.height = Math.min(s, 560); x.drawImage(v, (w - s) / 2, (h - s) / 2, s, s, 0, 0, c.width, c.height); const r = window.jsQR(x.getImageData(0, 0, c.width, c.height).data, c.width, c.height, { inversionAttempts: "dontInvert" }); return r ? r.data : ""; }; };
  const codeDe = t => { const m = /^HTTPS:\/\/ALEXISEVENEMENTIEL\.FR\/(?:L\/[A-Z0-9]+|B)\/([A-Z0-9]{5})$/i.exec(String(t).trim()); return m ? m[1].toUpperCase() : ""; };
  async function scanner(c, code){   // code : déjà lu par l'appareil photo du téléphone
    const p = plaque(`<h3>Scannez votre binôme</h3><p>Votre binôme touche le QR code de sa carte pour l'agrandir, puis vous le visez.</p><div class="vi"><video playsinline muted autoplay></video></div><div class="av" role="status"></div>
      <form><input aria-label="Code de sa carte" placeholder="CODE" maxlength="7" autocomplete="off" autocapitalize="characters" spellcheck="false"><button>Valider</button></form><p style="font-size:15px;opacity:.8">Le scan ne marche pas ? Tapez le code affiché sous son QR code.</p><button type="button" data-k="f">Revenir à ma carte</button>`, "nuit");
    const av = p.querySelector(".av"), dit = (t, cl) => { av.textContent = t; av.className = "av" + (cl ? " " + cl : ""); };
    let occupe = false, der = "", derT = 0;
    const essai = async code => { if(occupe) return; occupe = true; dit("⏳ Vérification…"); let r; try{ r = await O.scan(c, code); }catch(e){ r = { s: "reseau" }; } occupe = false; if(p !== plq) return;
      const k = O.cartes().find(x => x.i === (r.i == null ? c.i : r.i)) || c;
      if(k.f){ dessine(); return reunis(k); }
      if(r.s === "ok" || r.s === "deja"){ c = k; const m = (k.mq || []).join(" et "); return dit((r.s === "ok" ? "✓ Trouvé ! " : "Déjà scanné. ") + (m ? "Il manque encore " + m + "." : "Attendez l'arrivée des autres."), "bon"); }
      dit(r.s === "moi" ? "C'est votre propre carte 😉 Scannez celle de votre binôme." : r.s === "autre" ? "Ce n'est pas votre binôme, continuez de chercher ! Si les personnages vont bien ensemble, attendez 30 secondes et réessayez." : r.s === "carte" ? "Votre carte n'est plus dans le jeu. Fermez-la et demandez-en une autre." : "Pas de réseau pour l'instant. Réessayez dans un moment.", "ko"); };
    p.querySelector("form").onsubmit = e => { e.preventDefault(); const v = p.querySelector("input").value.toUpperCase().replace(/[^A-Z0-9]/g, ""); if(v.length !== 5) return dit("Le code a 5 caractères.", "ko"); p.querySelector("input").blur(); essai(v); };
    if(code){ await essai(code); if(p !== plq) return; }
    try{
      const f = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false }); if(p !== plq){ f.getTracks().forEach(t => t.stop()); return; } cam = f;
      const v = p.querySelector("video"); v.srcObject = f; await v.play().catch(() => {}); const lis = await lecteur();
      const tour = async () => { if(p !== plq) return; let t = ""; try{ if(!occupe && !document.hidden) t = await lis(v); }catch(e){} if(p !== plq) return;
        if(t){ const k = codeDe(t); if(!k){ if(Date.now() - derT > 4000){ derT = Date.now(); dit("Ce QR code n'est pas celui d'une carte.", "ko"); } } else if(k !== der || Date.now() - derT > 6000){ der = k; await essai(k); derT = Date.now(); } }
        scanT = setTimeout(tour, 140); }; tour();
    }catch(e){ if(p !== plq) return; if(cam){ cam.getTracks().forEach(t => t.stop()); cam = null; } p.querySelector(".vi").remove(); p.querySelector("p").textContent = "L'appareil photo n'est pas disponible ici. Votre binôme touche le QR code de sa carte : tapez le code affiché dessous."; p.querySelectorAll("p")[1].remove(); }
  }

  /* l'écran ne se met pas en veille ; le téléphone reprend la main quand la page est cachée : on redemande au retour */
  async function allume(){
    if(!veille || lock || document.hidden) return;
    try{ const l = await navigator.wakeLock.request("screen"); if(!veille){ l.release(); return; } lock = l; pasDeVeille = false; l.addEventListener("release", () => { if(lock === l) lock = null; }); }
    catch(e){ if(!pasDeVeille && box){ pasDeVeille = true; message("Votre téléphone peut éteindre l'écran tout seul (batterie faible ou mode économie). Touchez l'écran pour le garder allumé.", 8000); } }
  }
  document.addEventListener("visibilitychange", allume);
  addEventListener("resize", place); addEventListener("orientationchange", () => setTimeout(place, 250));

  const vp = on => { const m = document.querySelector('meta[name="viewport"]'); if(!m) return; if(on){ if(m.dataset.cb == null) m.dataset.cb = m.content; if(!/viewport-fit/.test(m.content)) m.content += ",viewport-fit=cover"; } else if(m.dataset.cb != null){ m.content = m.dataset.cb; delete m.dataset.cb; } };
  /* o : { cartes(), titre(), lien() = code court de la page invités, scan(carte, code) → { s, i }, trouve(carte), photo(carte), ajout(), ferme(), touche() } ; geste = vrai si un doigt vient de toucher l'écran */
  function ouvre(o, geste, i){
    css(); O = o; n = i || 0; if(!O.cartes().length) return;
    if(!box){ box = document.createElement("div"); box.className = "cb"; box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true"); box.setAttribute("aria-label", "Ma carte"); box.innerHTML = "<div></div>"; document.body.appendChild(box); document.body.style.overflow = "hidden";
      const r = document.documentElement.style; for(const [k, v] of [["t", "top"], ["b", "bottom"], ["l", "left"], ["r", "right"]]) r.setProperty("--cb" + k, "0px");
      const s = document.createElement("div"); s.style.cssText = "position:fixed;visibility:hidden;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)"; box._sa = s; document.body.appendChild(s);
      const lit = () => { const c = getComputedStyle(s); r.setProperty("--cbt", c.paddingTop); r.setProperty("--cbb", c.paddingBottom); r.setProperty("--cbl", c.paddingLeft); r.setProperty("--cbr", c.paddingRight); place(); };
      box._lit = lit; addEventListener("resize", lit); setTimeout(lit, 60);
      box.onclick = e => { allume(); const b = e.target.closest("[data-k]"); if(!b){ if(!plq){ grand(); O.touche && O.touche(); } return; } const c = O.cartes()[n]; if(b.dataset.k === "f") return finPlaque(); if(!c) return;
        if(b.dataset.k === "q") return c.c && svg(c) ? (qrGrand(c), O.touche && O.touche()) : 0; if(b.dataset.k === "c") return scanner(c);
        if(b.dataset.k === "x") return ferme(); if(b.dataset.k === "s"){ n = (n + 1) % O.cartes().length; return dessine(); }
        if(b.dataset.k === "a") return O.ajout(); if(b.dataset.k === "t") return O.trouve(c); if(b.dataset.k === "p"){ const f = O.photo; ferme(); return f(c); } }; }
    vp(true); veille = true; allume(); dessine(); if(!window.qrcode) qrJs().then(() => box && window.qrcode && dessine());
    if(document.fonts && document.fonts.load) document.fonts.load("700 20px Poppins").then(place).catch(() => {});
    if(geste) grand();
  }
  const grand = () => { if(box && box.requestFullscreen && !document.fullscreenElement) box.requestFullscreen({ navigationUI: "hide" }).then(() => { plein = true; allume(); }).catch(() => {}); };   // Android ; l'iPhone garde ses barres
  function ferme(){
    if(!box) return; finPlaque(); veille = false; if(lock){ lock.release().catch(() => {}); lock = null; }
    if(plein && document.fullscreenElement) document.exitFullscreen().catch(() => {}); plein = false;
    removeEventListener("resize", box._lit); box._sa.remove(); box.remove(); box = null; document.body.style.overflow = ""; vp(false); const f = O.ferme; O = null; f && f();
  }
  return { ouvre, ferme, dessine, message, scanne: scanner, reunis, get plaque(){ return !!plq; }, finPlaque, montre: i => { n = i; dessine(); }, get ouverte(){ return !!box; } };
})();
