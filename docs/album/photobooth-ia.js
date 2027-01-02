/* ✨ Photobooth IA côté invités. Visible seulement si Alexis l'a activée pour l'événement (window.IA, reçu de guestcheck ; le serveur revérifie à chaque image).
   Après la photo : « ✨ Avec l'IA » → un thème (et les poses à transformer) → l'image transformée prend la place de la photo dans le cadre, puis suit le chemin habituel (album, écran, impression).
   Cadre à plusieurs poses : écran de montage, où l'invité met dans chaque case la photo d'origine ou une version IA, dans l'ordre qu'il veut, avec autant de thèmes qu'il veut.
   La prise d'origine rejoint toujours l'onglet des originaux. Abandon, erreur ou « Quitter » : c'est la photo normale qui part, rien n'est perdu. Réservé aux adultes (décision d'Alexis). */
window.PBIAI = (() => {
  const RATIOS = ["1:1", "2:3", "3:2", "3:4", "4:3", "4:5", "5:4", "9:16", "16:9"], val = x => { const [a, b] = x.split(":"); return a / b; };
  const css = () => { if(document.getElementById("pbiacss")) return; document.head.insertAdjacentHTML("beforeend", `<style id="pbiacss">
    #pbm .ia{width:100%;max-width:1000px;height:100%;display:flex;flex-direction:column;gap:10px}
    #pbm .ia h2{font:500 22px/1.2 Jost,system-ui,sans-serif;margin:4px 0 0;text-align:center} #pbm .ia .cs{margin:0;text-align:center;font-size:14px;color:#bdb9b0}
    #pbm .iag{flex:1;min-height:0;overflow:auto;display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px;align-content:start;padding:2px}
    #pbm .iag button{padding:0;border:1px solid rgba(255,255,255,.25);border-radius:14px;overflow:hidden;background:rgba(255,255,255,.08);color:inherit;font:inherit;font-size:16px;cursor:pointer;min-height:56px;text-align:center}
    #pbm .iag img{display:block;width:100%;aspect-ratio:8/5;object-fit:cover} #pbm .iag span{display:block;padding:9px 8px}
    #pbm .iao{display:flex;flex-wrap:wrap;gap:8px;justify-content:center} #pbm .iao label{font-size:14px;color:#bdb9b0;display:flex;flex-direction:column;gap:3px}
    #pbm .iao select{font:inherit;font-size:16px;min-height:44px;color:#f1efea;background:#262827;border:1px solid rgba(255,255,255,.25);border-radius:10px;padding:6px 10px;max-width:44vw}
    #pbm .iap.cu{flex-wrap:nowrap;justify-content:flex-start;overflow-x:auto;flex:none;padding:2px} #pbm .iap.cu button{flex:none} #pbm .iap.cu button:first-of-type{margin-left:auto} #pbm .iap.cu button:last-of-type{margin-right:auto} #pbm .ia .iaa{display:flex;flex:none;width:fit-content;max-width:100%;box-sizing:border-box;color:#f1efea;border:0;align-items:center;justify-content:center;gap:10px;font-size:16px;line-height:1.25;min-height:44px;margin:0 auto;padding:6px 16px;border-radius:14px;background:rgba(232,196,106,.18);cursor:pointer} #pbm .iaa input{width:24px;height:24px;margin:0;flex:none;accent-color:#e8c46a} #pbm .iag button:disabled{opacity:.4;cursor:default}
    #pbm .iag.un{grid-template-columns:minmax(0,440px);justify-content:center;align-content:center} #pbm .iag.un img{max-height:38dvh} #pbm .iag.un span{font-size:20px;font-weight:500;padding:14px 10px;background:#e8c46a;color:#111} @media (orientation:landscape) and (max-height:430px){#pbm .iag.un button{display:flex;align-items:stretch} #pbm .iag.un img{width:42%;max-height:none;min-height:0;height:96px;aspect-ratio:auto} #pbm .iag.un span{flex:1;display:flex;align-items:center;justify-content:center}}
    #pbm .iab{display:flex;justify-content:center;gap:12px;flex-wrap:wrap}
    #pbm .iaw{flex:1;min-height:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;text-align:center} #pbm .iaw p{margin:0;font-size:20px;flex:none}
    #pbm .iap{display:flex;align-items:center;justify-content:center;gap:10px;flex-wrap:wrap} #pbm .iap>span{font-size:15px;color:#bdb9b0}
    #pbm .iap button,#pbm .iav button{position:relative;padding:0;background:none;border:3px solid transparent;border-radius:12px;color:inherit;font:inherit;cursor:pointer;overflow:hidden}
    #pbm .iap img{display:block;height:58px;width:auto;border-radius:8px;opacity:.4} #pbm .iap [aria-pressed=true]{border-color:#e8c46a} #pbm .iap [aria-pressed=true] img{opacity:1}
    #pbm .iap button::after{content:"";position:absolute;right:4px;bottom:4px;width:20px;height:20px;border-radius:50%;border:2px solid #fff;background:rgba(0,0,0,.5);font:500 13px/16px Jost,system-ui;color:#111;text-align:center;box-sizing:border-box} #pbm .iap [aria-pressed=true]::after{content:"✓";background:#e8c46a}
    /* pendant la transformation : les photos aussi grandes que l'écran le permet (disposition calculée par grand) */
    #pbm .iaq{flex:1;min-height:0;width:100%;display:grid;gap:8px} #pbm .iaq img{min-width:0;min-height:0;width:100%;height:100%;object-fit:contain}
    @media (orientation:landscape){#pbm .iaw p br{display:none}} @media (orientation:landscape) and (max-height:430px){#pbm .iaw{gap:4px} #pbm .iaw p{font-size:16px} #pbm .ia .iab .b{min-height:38px;padding:4px 16px}}
    #pbm .ia.large{max-width:none} #pbm .iat{max-width:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none} #pbm .iac{flex:1;min-height:0;min-width:0;display:flex;align-items:center;justify-content:center} #pbm .iaf{position:relative;flex:none} #pbm .iaf canvas{width:100%;height:100%;max-width:none;max-height:none}
    #pbm .iaf button{position:absolute;padding:0;border:0;background:none;cursor:pointer;touch-action:none;border-radius:4px;box-shadow:inset 0 0 0 2px rgba(255,255,255,.55)} #pbm .iaf [aria-pressed=true]{box-shadow:inset 0 0 0 5px #e8c46a} #pbm .iaf .ici{background:rgba(232,196,106,.45)}
    #pbm .iad{flex:none;display:flex;flex-direction:column;gap:10px;min-width:0} #pbm .iav{display:flex;gap:8px;overflow-x:auto;padding:2px;touch-action:pan-x} #pbm .iav button:first-child{margin-left:auto} #pbm .iav button:last-child{margin-right:auto}
    #pbm .iav button{flex:none;width:104px;background:rgba(255,255,255,.08)} #pbm .iav img{display:block;width:100%;height:74px;object-fit:cover;pointer-events:none} #pbm .iav span{display:block;font-size:13px;line-height:1.2;padding:5px 4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis} #pbm .iav .pose{background:rgba(232,196,106,.28)} #pbm .iav [aria-pressed=true]{border-color:#e8c46a}
    #pbm .iat .iab{gap:8px} #pbm .iat .b{padding:8px 14px} #pbm .b.ok{background:#fff;color:#111;font-weight:500} #pbm .ia [hidden]{display:none}
    #pbm .iafl{position:fixed;z-index:5;width:110px;transform:translate(-50%,-60%) rotate(-3deg);border-radius:8px;box-shadow:0 8px 30px rgba(0,0,0,.6);pointer-events:none;opacity:.92}
    @media (orientation:landscape){#pbm .iat{flex-direction:row;gap:14px} #pbm .iat .iad{width:min(36vw,360px);justify-content:center} #pbm .iav{flex-wrap:wrap;overflow:hidden auto;touch-action:pan-y;justify-content:center;min-height:0} #pbm .iav button:first-child,#pbm .iav button:last-child{margin:0}}
  </style>`); };
  /* la partie de la prise visible dans la case du cadre, en 1280 px au plus */
  function recadre(s, L, H){
    const w = s.naturalWidth || s.videoWidth || s.width, h = s.naturalHeight || s.videoHeight || s.height, r = L / H, sw = Math.min(w, h * r), sh = sw / r, k = Math.min(1, 1280 / Math.max(sw, sh));
    const c = document.createElement("canvas"); c.width = Math.round(sw * k); c.height = Math.round(sh * k); c.getContext("2d").drawImage(s, (w - sw) / 2, (h - sh) / 2, sw, sh, 0, 0, c.width, c.height);
    return { url: c.toDataURL("image/jpeg", .9), ratio: RATIOS.reduce((a, b) => Math.abs(Math.log(val(b) / r)) < Math.abs(Math.log(val(a) / r)) ? b : a) };
  }
  const copie = c => { const x = document.createElement("canvas"); x.width = c.width; x.height = c.height; x.getContext("2d").drawImage(c, 0, 0); return x; };
  /* deux interrupteurs dans la fiche : photobooth (pb) et mode cube (cube) */
  const possible = cube => !!(window.IA && IA.themes && IA.themes.length && (cube ? IA.cube : IA.pb !== false));
  /* o : { boite, slots, shots, fond (image du cadre), etat (retour sur un montage déjà fait), call, esc, montage(images) → canvas, maj(canvas, versions IA), fini(images, etat), normal(), veille(secondes, fn) }
     o.cube (mode cube, voir cube-ia.js) : chaque case garde sa photo, on n'y choisit que sa version ; rien n'est coché d'avance et il faut confirmer que ce sont des adultes, car des enfants posent souvent dans le cube ;
       o.pose(k) → { url, ratio } : l'image à transformer ; o.montage peut rendre une promesse
     etat : { V: toutes les images disponibles (prises d'origine puis versions IA), cases: l'image posée dans chaque case, sel: la case choisie } */
  function ouvrir(o){
    css(); const as = document.getElementById("pbA"); if(as) as.remove();
    const { boite: B, esc } = o, W = o.fond.naturalWidth || o.fond.width, H = o.fond.naturalHeight || o.fond.height, VIG = window.PBIAVIG || {}, picks = {}, N = o.slots.length; let vivant = 0;
    const E = o.etat || { V: o.shots.map((img, k) => ({ id: "o" + k, src: k, img, nom: N > 1 ? "Photo " + (k + 1) : "Ma photo" })), cases: o.slots.map((z, k) => "o" + Math.min(k, o.shots.length - 1)), sel: 0 };
    const vue = id => E.V.find(v => v.id === id), images = () => E.cases.map(c => vue(c).img), aIA = () => E.V.some(v => v.ia), $ = x => B.querySelector(x);
    const vig = v => { if(!v.u){ const w = v.img.naturalWidth || v.img.width, h = v.img.naturalHeight || v.img.height, k = 220 / Math.max(w, h), c = document.createElement("canvas"); c.width = Math.round(w * k); c.height = Math.round(h * k); c.getContext("2d").drawImage(v.img, 0, 0, c.width, c.height); v.u = c.toDataURL("image/jpeg", .8); } return v.u; };
    /* la pose k telle qu'elle est envoyée à l'IA : cadrée comme dans sa case */
    const pose = k => { if(o.pose) return o.pose(k); const c = E.cases.findIndex(id => vue(id).src === k), z = o.slots[c < 0 ? Math.min(k, N - 1) : c], v = vue("o" + k), cle = z[2] + "/" + z[3]; if(!v.g || v.g.cle !== cle) v.g = Object.assign(recadre(v.img, z[2] * W, z[3] * H), { cle }); return v.g; };
    const grand = poses => { const q = $(".iaq"), n = poses.length, x = o.slots[0], r = x[2] * W / (x[3] * H); const f = () => { if(!q.isConnected) return ro.disconnect(); let m = 0, col = 1;
        for(let c = 1; c <= n; c++){ const l = Math.min((q.clientWidth - 8 * (c - 1)) / c, (q.clientHeight - 8 * (Math.ceil(n / c) - 1)) / Math.ceil(n / c) * r); if(l > m){ m = l; col = c; } }
        q.style.gridTemplate = `repeat(${Math.ceil(n / col)}, minmax(0, 1fr)) / repeat(${col}, minmax(0, 1fr))`; }, ro = new ResizeObserver(f); f(); ro.observe(q); };
    const quitte = () => { vivant++; o.normal(); }, fini = () => { vivant++; o.fini(images(), E); };
    const retour = () => aIA() ? atelier() : quitte(), mot = () => aIA() ? "‹ Retour" : N > 1 ? "📸 Garder les photos normales" : "📸 Garder la photo normale";

    /* 1. le thème, et les poses à transformer (toutes au départ ; depuis le montage : celle de la case choisie) */
    function choix(poses){
      const moi = ++vivant, I = window.IA; if(!possible(o.cube)) return retour(); const P = new Set(poses), un = I.themes.length === 1;   // un seul thème : Alexis l'impose, il n'y a rien à choisir
      B.innerHTML = `<div class="ia"><h2>${un ? "✨ Thème « " + esc(I.themes[0].name) + " »" : "✨ Choisissez un thème"}</h2><p class="cs">${o.cube && N > 1 ? "Touchez les photos à transformer : seulement celles où il n'y a que des adultes. Elles sont envoyées à Google." : "Réservé aux adultes : 18 ans et plus sur la photo. Elle est envoyée à Google pour être transformée."}</p>
        ${N > 1 ? `<div class="iap${o.cube ? " cu" : ""}" role="group" aria-label="Photos à transformer">${o.cube ? "" : "<span>Photos à transformer</span>"}${E.V.filter(v => !v.ia).map(v => `<button type="button" data-p="${v.src}" aria-label="${esc(v.nom)}"><img src="${vig(v)}" alt=""></button>`).join("")}</div>` : ""}
        ${o.cube ? `<label class="iaa"><input type="checkbox" id="iaAd">Que des adultes (18 ans et plus) sur ${N > 1 ? "les photos choisies" : "la photo"}</label>` : ""}
        ${Object.keys(I.opts || {}).length ? `<div class="iao">${Object.entries(I.opts).map(([k, x]) => `<label>${esc(x.nom)}<select data-k="${esc(k)}"><option value="">Celui du thème</option>${x.l.map(p => `<option value="${esc(p.id)}"${picks[k] === p.id ? " selected" : ""}>${esc((p.emoji ? p.emoji + " " : "") + p.name)}</option>`).join("")}</select></label>`).join("")}</div>` : ""}
        <div class="iag${un ? " un" : ""}">${I.themes.map(t => `<button type="button" data-t="${esc(t.id)}">${VIG[t.id] ? `<img src="/ia/vignettes/${esc(VIG[t.id])}.jpg" alt="">` : ""}<span>${un ? "✨ Transformer " + (N > 1 ? "les photos" : "ma photo") : esc(t.name)}</span></button>`).join("")}</div>
        <div class="iab"><button type="button" class="b" id="iaN">${mot()}</button></div></div>`;
      const v = () => o.veille(60, () => { if(moi === vivant) aIA() ? fini() : quitte(); }), marque = () => B.querySelectorAll("[data-p]").forEach(b => b.setAttribute("aria-pressed", P.has(+b.dataset.p))), pret = () => { if(o.cube) B.querySelectorAll("[data-t]").forEach(b => b.disabled = !P.size || !$("#iaAd").checked); }; v(); marque(); pret();
      const R = B.firstElementChild; R.addEventListener("pointerdown", v); $(".iag").addEventListener("scroll", v);
      R.onchange = e => { pret(); if(e.target.dataset.k){ picks[e.target.dataset.k] = e.target.value; v(); } };
      R.onclick = e => { const p = e.target.closest("[data-p]"), t = e.target.closest("[data-t]");
        if(p){ const k = +p.dataset.p; if(!P.has(k)) P.add(k); else if(P.size > 1 || o.cube) P.delete(k); if(o.cube) $("#iaAd").checked = false; marque(); pret(); }   // au moins une ; cube : autre choix de photos, on reconfirme
        else if(t) faire(I.themes.find(x => x.id === t.dataset.t), [...P].sort()); else if(e.target.closest("#iaN")) retour(); };
    }

    /* 2. l'attente. Les images obtenues sont gardées même si une autre échoue : on ne repaie que ce qui manque */
    async function faire(t, poses){
      const moi = ++vivant, t0 = Date.now(), n = poses.length; o.veille(0); let faites = 0;
      B.innerHTML = `<div class="ia large"><div class="iaw" role="status"><div class="iaq">${poses.map(k => `<img src="${pose(k).url}" alt="">`).join("")}</div><p>✨ ${esc(t.name)}<br> <span id="iaS"></span></p></div><div class="iab"><button type="button" class="b" id="iaN">${mot()}</button></div></div>`;
      $("#iaN").onclick = retour; grand(poses);
      const tic = () => { const s = $("#iaS"); if(moi !== vivant || !s) return clearInterval(iv); const d = Math.round((Date.now() - t0) / 1000); s.textContent = (d < 40 ? "Transformation… " : "Encore un petit instant… ") + (n > 1 ? faites + " sur " + n + " · " : "") + d + " s"; }, iv = setInterval(tic, 500); tic();
      const p = Object.fromEntries(Object.entries(picks).filter(x => x[1])), err = [], rate = [], neuves = [];
      const file = poses.slice(), une = async k => {
        try{ const x = pose(k);
          const r = await Promise.race([o.call({ action: "iapb", ...(o.cube ? { cube: 1 } : {}), theme: t.id, picks: p, mime: "image/jpeg", data: x.url.split(",")[1], ratio: x.ratio }), new Promise((_, ko) => setTimeout(() => ko(new Error("lent")), 100000))]);
          if(!r.ok){ err.push(r.genre || "autre"); rate.push(k); return; }
          const im = new Image(); im.src = "data:" + r.mime + ";base64," + r.data; await im.decode(); neuves.push({ id: "a" + E.V.length + "_" + k + "_" + Date.now(), src: k, img: im, nom: t.name, ia: 1 }); faites++; }catch(e){ err.push("reseau"); rate.push(k); } };
      await Promise.all(Array.from({ length: Math.min(4, n) }, async () => { while(file.length && moi === vivant) await une(file.shift()); }));   // quatre à la fois ; abandon : les suivantes ne sont pas demandées, donc pas payées
      clearInterval(iv); if(!B.isConnected) return;
      /* les nouvelles versions prennent la place de leur photo ; l'originale reste à portée de doigt */
      neuves.sort((a, b) => a.src - b.src).forEach(v => { E.V.push(v); if(moi === vivant) E.cases = E.cases.map(id => vue(id).src === v.src ? v.id : id); });
      if(moi !== vivant){ if(neuves.length && $(".iat")) atelier(); return; }   // revenu au montage pendant l'attente : la version arrive dans la bande, sans rien déplacer ; parti ailleurs : rien
      if(err.includes("max")) window.IA = null; else if(err.includes("off") && window.IA) window.IA = { ...IA, [o.cube ? "cube" : "pb"]: false };
      if(neuves.length) return N > 1 || rate.length ? atelier(rate.length ? (rate.length > 1 ? rate.length + " photos n'ont pas pu être transformées." : "Une photo n'a pas pu être transformée.") : "") : fini();
      const ferme = !possible(o.cube), seul = !ferme && window.IA.themes.length === 1, autre = !seul || Object.keys(window.IA.opts || {}).length;
      B.innerHTML = `<div class="ia large"><div class="iaw" role="alert"><div class="iaq">${poses.map(k => `<img src="${pose(k).url}" alt="">`).join("")}</div><p>${ferme ? "L'IA n'est plus disponible pour le moment." : err.includes("contenu") ? "L'IA n'a pas voulu de cette photo avec ce thème." : err.includes("reseau") ? "L'IA n'a pas répondu. Le réseau est peut-être trop faible." : "L'IA n'a pas réussi cette fois."}</p></div>
        <div class="iab">${ferme ? "" : `<button type="button" class="b" id="iaR">↻ Réessayer</button>${autre ? `<button type="button" class="b" id="iaT">${seul ? "✨ Autres options" : "✨ Autre thème"}</button>` : ""}`}<button type="button" class="b" id="iaN">${mot()}</button></div></div>`;
      $("#iaN").onclick = retour; grand(poses); if(!ferme){ $("#iaR").onclick = () => faire(t, poses); if(autre) $("#iaT").onclick = () => choix(poses); }
      o.veille(ferme ? 6 : 30, () => { if(moi === vivant) aIA() ? fini() : quitte(); });
    }

    /* 3. le montage : le cadre en grand, toutes les images dessous. Toucher une case puis une image, ou glisser l'image dans la case ; glisser une case sur une autre les échange */
    function atelier(note){
      const moi = ++vivant; E.sel = Math.min(E.sel || 0, N - 1);
      B.innerHTML = `<div class="ia iat"><div class="iac"><div class="iaf"></div></div><div class="iad"><p class="cs" id="iaH" role="status"></p><div class="iav" role="group" aria-label="Vos images"></div>
        <div class="iab">${N > 1 ? `<button type="button" class="b" id="iaO">📸 Tout d'origine</button><button type="button" class="b" id="iaA">✨ Tout en IA</button>` : ""}<button type="button" class="b" id="iaT">＋ Version IA</button><button type="button" class="b ok" id="iaK">✓ C'est bon</button></div></div></div>`;
      const F = $(".iaf"), Z = $(".iac"), S = $(".iav"); let cv = null, sup = 0;
      const v = () => o.veille(90, () => { if(moi === vivant) fini(); });
      const taille = () => { const k = Math.min(Z.clientWidth / W, Z.clientHeight / H); F.style.width = Math.floor(W * k) + "px"; F.style.height = Math.floor(H * k) + "px"; };
      let demande = 0; const pose_ = c => { const x = c.parentNode ? copie(c) : c; if(cv) cv.replaceWith(x); else F.prepend(x); cv = x; };
      const dessine = () => { const r = o.montage(images(), E); F.querySelectorAll("button").forEach(b => b.remove());
        if(r.then){ const d = ++demande; if(!cv) pose_(copie(o.fond)); cv.style.opacity = .55; r.then(c => { if(d === demande && c && F.isConnected) pose_(copie(c)); }); } else { o.maj(r, E.V.filter(x => x.ia)); pose_(r); }
        o.slots.forEach((z, k) => { const b = document.createElement("button"), x = vue(E.cases[k]); b.type = "button"; b.dataset.z = k; b.style.cssText = `left:${z[0] * 100}%;top:${z[1] * 100}%;width:${z[2] * 100}%;height:${z[3] * 100}%`;
          b.setAttribute("aria-pressed", E.sel === k); b.setAttribute("aria-label", `Case ${k + 1} : ${x.ia ? "Photo " + (x.src + 1) + ", " : ""}${x.nom}`); F.appendChild(b); });
        S.innerHTML = E.V.filter(x => !o.cube || x.src === vue(E.cases[E.sel]).src).sort((a, b) => a.src - b.src).map(x => `<button type="button" data-v="${x.id}" aria-pressed="${E.cases[E.sel] === x.id}" class="${E.cases.includes(x.id) ? "pose" : ""}"><img src="${vig(x)}" alt="" draggable="false"><span>${x.ia ? "✨ " : "📸 "}${esc(x.nom)}</span></button>`).join("");
        const a = $("#iaT"); a.hidden = !possible(o.cube); };
      const montre = () => { const b = S.querySelector('[aria-pressed="true"]'); if(b) b.scrollIntoView({ block: "nearest", inline: "nearest" }); };
      const dire = t => { $("#iaH").textContent = t || (N > 1 ? o.cube ? "Touchez une photo du montage, puis la version à garder." : "Touchez une case, puis l'image à y mettre." : "Touchez l'image que vous préférez."); };
      const poser = (id, k) => { E.cases[k] = id; E.sel = k; dessine(); dire(); };
      dessine(); taille(); montre(); dire(note); v(); if(window.ResizeObserver){ const ro = new ResizeObserver(() => { if(!Z.isConnected) return ro.disconnect(); taille(); }); ro.observe(Z); }
      const R = B.firstElementChild; S.addEventListener("scroll", v, true);
      R.onclick = e => { if(sup && Date.now() - sup < 400) return; const z = e.target.closest("[data-z]"), x = e.target.closest("[data-v]"), id = (e.target.closest(".iab button") || {}).id;
        if(z){ E.sel = +z.dataset.z; dessine(); montre(); dire(); }
        else if(x) poser(x.dataset.v, E.sel);
        else if(id === "iaK") fini();
        else if(id === "iaT") choix([vue(E.cases[E.sel]).src]);
        else if(id === "iaO"){ E.cases = E.cases.map(c => "o" + vue(c).src); dessine(); dire(); }
        else if(id === "iaA"){ const sans = []; E.cases = E.cases.map(c => { const y = vue(c); if(y.ia) return c; const l = E.V.filter(q => q.ia && q.src === y.src).pop(); if(!l) sans.push(y.src); return l ? l.id : c; }); dessine(); dire();
          if(sans.length && possible(o.cube)) choix(o.cube && N > 1 ? [] : [...new Set(sans)]); } };   // il en manque : on propose de les faire
      /* glisser : une image vers une case, ou une case vers une autre */
      let g = null; const case_ = e => { const el = document.elementsFromPoint(e.clientX, e.clientY).find(x => x.dataset && x.dataset.z); return el ? +el.dataset.z : -1; };
      const finG = () => { if(g && g.f) g.f.remove(); g = null; B.querySelectorAll(".ici").forEach(x => x.classList.remove("ici")); };
      R.addEventListener("pointerdown", e => { v(); if(e.button) return; const b = e.target.closest("[data-v],[data-z]"); finG(); if(b && !o.cube) g = { id: b.dataset.v || E.cases[+b.dataset.z], de: b.dataset.z ? +b.dataset.z : -1, x: e.clientX, y: e.clientY, p: e.pointerId, f: null }; });
      R.addEventListener("pointermove", e => { if(!g || e.pointerId !== g.p) return; if(!g.f){ if(Math.hypot(e.clientX - g.x, e.clientY - g.y) < 14) return; g.f = document.createElement("img"); g.f.src = vig(vue(g.id)); g.f.className = "iafl"; g.f.alt = ""; R.appendChild(g.f); try{ R.setPointerCapture(g.p); }catch(x){} }
        g.f.style.left = e.clientX + "px"; g.f.style.top = e.clientY + "px"; const k = case_(e); B.querySelectorAll("[data-z]").forEach(x => x.classList.toggle("ici", +x.dataset.z === k)); });
      R.addEventListener("pointerup", e => { if(!g) return; const h = g, k = h.f ? case_(e) : -1; finG(); if(!h.f) return; sup = Date.now(); if(k < 0) return; if(h.de >= 0 && h.de !== k) E.cases[h.de] = E.cases[k]; poser(h.id, k); });
      R.addEventListener("pointercancel", finG);
    }
    aIA() ? atelier() : choix(o.cube && N > 1 ? [] : o.shots.map((x, k) => k));
  }
  return { possible, ouvrir };
})();
