/* ✨ Photobooth IA côté invités. Visible seulement si Alexis l'a activée pour l'événement (window.IA, reçu de guestcheck ; le serveur revérifie à chaque image).
   Après une photo : « ✨ Avec l'IA » → un thème → l'image transformée prend la place de la photo dans le cadre, puis suit le chemin habituel (album, écran, impression).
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
    #pbm .iab{display:flex;justify-content:center;gap:12px;flex-wrap:wrap}
    #pbm .iaw{flex:1;min-height:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;text-align:center} #pbm .iaw img{max-width:80%;max-height:55vh;border-radius:10px} #pbm .iaw p{margin:0;font-size:20px}
  </style>`); };
  /* la partie de la prise visible dans la case du cadre, en 1280 px au plus */
  function recadre(s, L, H){
    const w = s.naturalWidth || s.videoWidth || s.width, h = s.naturalHeight || s.videoHeight || s.height, r = L / H, sw = Math.min(w, h * r), sh = sw / r, k = Math.min(1, 1280 / Math.max(sw, sh));
    const c = document.createElement("canvas"); c.width = Math.round(sw * k); c.height = Math.round(sh * k); c.getContext("2d").drawImage(s, (w - sw) / 2, (h - sh) / 2, sw, sh, 0, 0, c.width, c.height);
    return { url: c.toDataURL("image/jpeg", .9), ratio: RATIOS.reduce((a, b) => Math.abs(Math.log(val(b) / r)) < Math.abs(Math.log(val(a) / r)) ? b : a) };
  }
  const possible = () => !!(window.IA && IA.themes && IA.themes.length);
  /* o : { boite, slots, shots, fond (image du cadre), call, esc, fini(images), normal(), veille(secondes, fn) } */
  function ouvrir(o){
    css(); const as = document.getElementById("pbA"); if(as) as.remove(); const { boite: B, esc } = o, W = o.fond.naturalWidth || o.fond.width, H = o.fond.naturalHeight || o.fond.height, V = window.PBIAVIG || {}, picks = {};
    const ph = o.shots.map((s, k) => { const z = o.slots[Math.min(k, o.slots.length - 1)]; return recadre(s, z[2] * W, z[3] * H); }); let vivant = 0;
    const normal = () => { vivant++; o.normal(); };
    function choix(){
      const moi = ++vivant, I = window.IA; if(!possible()) return normal();
      B.innerHTML = `<div class="ia"><h2>✨ Choisissez un thème</h2><p class="cs">Réservé aux adultes : 18 ans et plus sur la photo. Elle est envoyée à Google pour être transformée.</p>
        ${Object.keys(I.opts || {}).length ? `<div class="iao">${Object.entries(I.opts).map(([k, x]) => `<label>${esc(x.nom)}<select data-k="${esc(k)}"><option value="">Celui du thème</option>${x.l.map(p => `<option value="${esc(p.id)}"${picks[k] === p.id ? " selected" : ""}>${esc((p.emoji ? p.emoji + " " : "") + p.name)}</option>`).join("")}</select></label>`).join("")}</div>` : ""}
        <div class="iag">${I.themes.map(t => `<button type="button" data-t="${esc(t.id)}">${V[t.id] ? `<img src="/ia/vignettes/${esc(V[t.id])}.jpg" alt="">` : ""}<span>${esc(t.name)}</span></button>`).join("")}</div>
        <div class="iab"><button type="button" class="b" id="iaN">📸 Garder la photo normale</button></div></div>`;
      const v = () => o.veille(60, () => { if(moi === vivant) normal(); }); v();
      const R = B.firstElementChild; R.addEventListener("pointerdown", v); R.querySelector(".iag").addEventListener("scroll", v);
      R.onchange = e => { if(e.target.dataset.k){ picks[e.target.dataset.k] = e.target.value; v(); } };
      R.onclick = e => { const t = e.target.closest("[data-t]"); if(t) faire(I.themes.find(x => x.id === t.dataset.t), []); else if(e.target.closest("#iaN")) normal(); };
    }
    /* faites : images déjà obtenues (cadre à plusieurs photos), on ne repaie que celles qui manquent */
    async function faire(t, faites){
      const moi = ++vivant, t0 = Date.now(); o.veille(0);
      B.innerHTML = `<div class="ia"><div class="iaw" role="status"><img src="${ph[0].url}" alt=""><p>✨ ${esc(t.name)}<br><span id="iaS"></span></p></div><div class="iab"><button type="button" class="b" id="iaN">📸 Garder la photo normale</button></div></div>`;
      B.querySelector("#iaN").onclick = normal;
      const tic = () => { const s = B.querySelector("#iaS"); if(moi !== vivant || !s) return clearInterval(iv); const n = Math.round((Date.now() - t0) / 1000); s.textContent = n < 40 ? "Transformation… " + n + " s" : "Encore un petit instant… " + n + " s"; }, iv = setInterval(tic, 500); tic();
      const p = Object.fromEntries(Object.entries(picks).filter(x => x[1])), err = [];
      await Promise.all(ph.map(async (x, k) => { if(faites[k]) return;
        try{ const r = await Promise.race([o.call({ action: "iapb", theme: t.id, picks: p, mime: "image/jpeg", data: x.url.split(",")[1], ratio: x.ratio }), new Promise((_, ko) => setTimeout(() => ko(new Error("lent")), 100000))]);
          if(!r.ok){ err.push(r.genre || "autre"); return; }
          const im = new Image(); im.src = "data:" + r.mime + ";base64," + r.data; await im.decode(); faites[k] = im; }catch(e){ err.push("reseau"); } }));
      clearInterval(iv); if(moi !== vivant || !B.querySelector("#iaS")) return;   // l'invité est déjà ailleurs
      if(!err.length){ vivant++; return o.fini(faites); }
      const ferme = err.includes("off") || err.includes("max"); if(ferme) window.IA = null;
      B.innerHTML = `<div class="ia"><div class="iaw" role="alert"><img src="${ph[0].url}" alt=""><p>${ferme ? "L'IA n'est plus disponible pour le moment." : err.includes("contenu") ? "L'IA n'a pas voulu de cette photo avec ce thème." : err.includes("reseau") ? "L'IA n'a pas répondu. Le réseau est peut-être trop faible." : "L'IA n'a pas réussi cette fois."}</p></div>
        <div class="iab">${ferme ? "" : `<button type="button" class="b" id="iaR">↻ Réessayer</button><button type="button" class="b" id="iaT">✨ Autre thème</button>`}<button type="button" class="b" id="iaN">📸 Garder la photo normale</button></div></div>`;
      B.querySelector("#iaN").onclick = normal; if(!ferme){ B.querySelector("#iaR").onclick = () => faire(t, faites); B.querySelector("#iaT").onclick = choix; }
      o.veille(ferme ? 6 : 30, () => { if(moi === vivant) normal(); });
    }
    choix();
  }
  return { possible, ouvrir };
})();
