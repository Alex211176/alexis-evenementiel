/* 📸 Photobooth, options en plus (chacune fermée par défaut, ouverte par Alexis événement par événement) :
   🎨 filtres couleur après la photo, 🔁 boomerang et 🎞 GIF (boucles animées), 🎁 tirage au sort.
   Réglage reçu avec guestcheck (champ plus) ; pour un essai sur un seul appareil : &plus=filtres,boucle dans l'adresse. */
window.PBPLUS = (() => {
  const $ = x => document.getElementById(x), attend = ms => new Promise(ok => setTimeout(ok, ms));
  const essai = (new URLSearchParams(location.search).get("plus") || "").split(",").filter(Boolean);
  let C = {};
  /* 📲 QR personnel et 📡 AirDrop : ouverts sauf réglage contraire. Photobooth verrouillé : AirDrop seulement si Alexis l'a permis (le menu de partage est une sortie pour les convives). */
  const qr = () => C.qr !== false, airdrop = verrou => verrou ? C.airdrop !== false && C.advr === true || essai.includes("advr") : C.airdrop !== false;
  const regle = c => { C = c && typeof c === "object" ? c : {}; }, ouvert = k => !!C[k] || (k !== "tirage" && essai.includes(k));

  const css = () => { if($("plcss")) return; document.head.insertAdjacentHTML("beforeend", `<style id="plcss">
    #pbm .plp{position:absolute;inset:0;z-index:3;background:#0d0e0e;display:flex;flex-direction:column;gap:12px;align-items:center;justify-content:center;box-sizing:border-box;padding:max(12px,env(safe-area-inset-top)) max(14px,env(safe-area-inset-right)) max(12px,env(safe-area-inset-bottom)) max(14px,env(safe-area-inset-left))}
    #pbm .pli{flex:1 1 0;min-width:0;min-height:0;width:100%;display:flex;align-items:center;justify-content:center} #pbm .pli canvas{max-width:100%;max-height:100%;object-fit:contain}
    #pbm .plf{display:flex;gap:8px;width:100%;overflow-x:auto;flex:none;padding:2px} #pbm .plf button{flex:none;width:84px;padding:0 0 6px;border:2px solid transparent;border-radius:12px;background:rgba(255,255,255,.1);color:#f1efea;font:400 14px/1.2 Jost,system-ui,sans-serif;cursor:pointer;overflow:hidden;display:flex;flex-direction:column;align-items:center}
    #pbm .plf canvas{display:block;width:100%;height:64px;object-fit:cover;border-radius:0;margin-bottom:6px} #pbm .plf [aria-pressed=true]{border-color:#e8c46a;background:rgba(232,196,106,.25)}
    #pbm .plb{display:flex;gap:10px;justify-content:center;flex:none} #pbm .ok{background:#fff;color:#111;font-weight:500}
    #pbm .plm{display:flex;flex-direction:column;gap:12px;width:min(100%,340px);text-align:center} #pbm .plm h2{font:500 26px/1.2 Jost,system-ui,sans-serif;margin:0 0 4px} #pbm .plm .b{min-height:60px;font-size:18px;border-radius:18px} #pbm .plm small{display:block;font-size:14px;opacity:.75}
    #pbm .plg{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);z-index:5;box-sizing:border-box;width:min(92%,420px);max-height:94%;overflow:auto;padding:20px;border-radius:22px;background:#e8c46a;color:#111;text-align:center;box-shadow:0 10px 50px rgba(0,0,0,.6)} #pbm .plg h2{font:500 26px/1.2 Jost,system-ui,sans-serif;margin:0} #pbm .plg p{margin:8px 0;font-size:18px} #pbm .plg b{display:block;font:500 44px/1.1 ui-monospace,Menlo,monospace;letter-spacing:.12em;margin:6px 0} #pbm .plg .b{background:#111;color:#fff;border-color:#111}
    @media (orientation:landscape){#pbm .plp{flex-direction:row} #pbm .pli{height:100%} #pbm .pld{width:300px;flex:none;max-height:100%;display:flex;flex-direction:column;gap:10px} #pbm .plf{display:grid;grid-template-columns:repeat(3,1fr);grid-auto-rows:max-content;overflow:auto;flex:0 1 auto;min-height:0} #pbm .plf button{width:auto}}
    @media (orientation:portrait){#pbm .pld{width:100%;flex:none;display:flex;flex-direction:column;gap:12px}}
    @media (orientation:landscape) and (max-height:430px){#pbm .plf canvas{height:44px;margin-bottom:3px} #pbm .plf button{font-size:12px;padding-bottom:3px} #pbm .plb .b{min-height:44px;padding:4px 16px} #pbm .plm{width:min(100%,560px);flex-flow:row wrap;justify-content:center;gap:8px} #pbm .plm h2{width:100%;font-size:20px;margin:0} #pbm .plm .b{flex:1 1 40%;min-height:52px;font-size:16px;padding:6px 10px} #pbm .plg{padding:12px} #pbm .plg h2{font-size:20px} #pbm .plg b{font-size:32px;margin:2px 0} #pbm .plg p{margin:4px 0;font-size:16px}}
  </style>`); };

  /* ---------- 🎨 filtres : matrice de couleur (3 × 4) calculée pixel par pixel ; ctx.filter n'existe pas dans tous les Safari ---------- */
  const L = [.2126, .7152, .0722];
  const sat = s => [0, 1, 2].map(i => [0, 1, 2].map(j => L[j] * (1 - s) + (i === j ? s : 0)).concat(0));
  const con = (m, c, l = 0) => m.map(r => [r[0] * c, r[1] * c, r[2] * c, r[3] * c + 128 * (1 - c) + l]);
  const teinte = (m, k, o = [0, 0, 0]) => m.map((r, i) => [r[0] * k[i], r[1] * k[i], r[2] * k[i], r[3] * k[i] + o[i]]);
  const FILTRES = [["", "Original", null], ["nb", "Noir et blanc", con(sat(0), 1.08)], ["glam", "N&B glamour", con(sat(0), 1.35, 16)], ["sepia", "Sépia", teinte(con(sat(0), .95), [1.1, .95, .74], [10, 4, 0])],
    ["retro", "Années 70", teinte(con(sat(.8), .86), [1.08, .98, .84], [20, 8, 14])], ["soleil", "Soleil", teinte(con(sat(1.12), 1.03), [1.08, 1.01, .86])], ["glace", "Glacé", teinte(con(sat(.85), 1.06), [.93, 1.01, 1.12])], ["pop", "Pop", con(sat(1.5), 1.12)], ["doux", "Doux", con(sat(.9), .85, 16)]];
  const larg = x => x.naturalWidth || x.videoWidth || x.width, haut = x => x.naturalHeight || x.videoHeight || x.height;
  /* 📦 cube virtuel : la version détourée suit la photo */
  function filtre(src, id, W){ const c = filtre0(src, id, W); if(src._cv && c !== src){ c._cv = filtre0(src._cv, id, W); c._cvm = src._cvm; } return c; }
  function filtre0(src, id, W){
    const m = (FILTRES.find(f => f[0] === id) || [])[2], k = W ? Math.min(1, W / larg(src)) : 1; if(!m && !W) return src;
    const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(larg(src) * k)); c.height = Math.max(1, Math.round(haut(src) * k)); const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(src, 0, 0, c.width, c.height); if(!m) return c;
    const im = g.getImageData(0, 0, c.width, c.height), d = im.data, [[a, b, e, o], [a1, b1, e1, o1], [a2, b2, e2, o2]] = m;
    for(let i = 0; i < d.length; i += 4){ const r = d[i], v = d[i + 1], u = d[i + 2]; d[i] = a * r + b * v + e * u + o; d[i + 1] = a1 * r + b1 * v + e1 * u + o1; d[i + 2] = a2 * r + b2 * v + e2 * u + o2; }   // tableau « clamped » : bornes 0-255 automatiques
    g.putImageData(im, 0, 0); return c; }
  const applique = (L, id) => id ? L.map(x => x && filtre(x, id)) : L;
  /* bouton « 🎨 Filtres » sur l'écran du résultat. o : { boite, imgs (sans filtre), id (filtre en cours), compose(imgs) → canvas, pause(), fini(id) }.
     La photo affichée avant l'ouverture reste celle qui partira si l'invité s'en va. */
  function bouton(o){ if(!ouvert("filtres") && !o.tous || !$("pbRe")) return; css(); const b = document.createElement("button"); b.type = "button"; b.className = "b"; b.id = "pbFl"; b.textContent = "🎨 Filtres"; $("pbRe").after(b); b.onclick = () => choisir(o); }
  function choisir(o){
    o.pause(); const p = document.createElement("div"); p.className = "plp"; p.id = "plP"; p.setAttribute("role", "dialog"); p.setAttribute("aria-label", "Choisir un filtre"); let id = o.id || "", tm = 0;
    p.innerHTML = `<div class="pli"></div><div class="pld"><div class="plf">${FILTRES.map(f => `<button type="button" data-f="${f[0]}" aria-pressed="false">${f[1]}</button>`).join("")}</div><div class="plb"><button type="button" class="b" data-x>Annuler</button><button type="button" class="b ok" data-ok>✓ Garder</button></div></div>`;
    o.boite.appendChild(p); const petites = o.imgs.map(x => filtre(x, "", 900)), mini = filtre(o.imgs[0], "", 170);
    const fin = x => { clearTimeout(tm); if(!p.isConnected) return; p.remove(); o.fini(x); }, veille = () => { clearTimeout(tm); tm = setTimeout(() => fin(o.id || ""), 45000); };   // parti sans choisir : la photo telle qu'elle était
    const montre = () => { const c = o.compose(applique(petites, id)); p.querySelector(".pli").replaceChildren(c); p.querySelectorAll("[data-f]").forEach(b => b.setAttribute("aria-pressed", b.dataset.f === id)); };
    p.querySelectorAll("[data-f]").forEach(b => { b.prepend(filtre(mini, b.dataset.f, 170)); b.onclick = () => { id = b.dataset.f; veille(); montre(); }; });
    p.querySelector("[data-x]").onclick = () => fin(o.id || ""); p.querySelector("[data-ok]").onclick = () => fin(id); veille(); montre(); }

  /* ---------- 🔁 boomerang et 🎞 GIF : une boucle de quelques secondes, dans le cadre, enregistrée en vidéo (mp4 sur iPhone) ----------
     Comme les vidéos du photobooth : elle reste sur l'appareil et ne part dans l'album que si l'invité touche 📤. */
  const possible = () => ouvert("boucle") && !!window.MediaRecorder && !!HTMLCanvasElement.prototype.captureStream;
  let menuOuvert = null; const oublie = () => { if(menuOuvert) menuOuvert(); };
  function menu(filmer, boucle){
    css(); oublie(); const p = document.createElement("div"); p.className = "plp"; p.id = "plM"; p.setAttribute("role", "dialog"); p.setAttribute("aria-label", "Filmer");
    p.innerHTML = `<div class="plm"><h2>Que voulez-vous filmer ?</h2><button type="button" class="b" data-m="boom">🔁 Boomerang<small>Un geste, en avant puis en arrière</small></button><button type="button" class="b" data-m="gif">🎞 GIF<small>4 poses qui s'animent</small></button><button type="button" class="b" data-m="video">🎥 Vidéo<small>1 minute au plus, avec le son</small></button><button type="button" class="b" data-m="">Annuler</button></div>`;
    $("pbm").appendChild(p); const tm = setTimeout(() => fin(), 30000), fin = () => { clearTimeout(tm); p.remove(); if(menuOuvert === fin) menuOuvert = null; }; menuOuvert = fin;
    p.onclick = e => { const b = e.target.closest("[data-m]"); if(!b) return; const m = b.dataset.m; fin(); if(m === "video") filmer(); else if(m) boucle(m); }; }
  /* o : { mode, vid, t, fond, parti(), dit(texte), chiffre(texte), flash() } → { blob, u, le } ; null si l'invité est parti ; erreur si l'appareil ne sait pas faire */
  async function boucle(o){
    const { vid, t, fond } = o, W0 = larg(fond), H0 = haut(fond), k = Math.min(1, 1080 / Math.max(W0, H0)), pair = x => Math.max(2, Math.round(x / 2) * 2), W = pair(W0 * k), H = pair(H0 * k), boom = o.mode === "boom";
    const saisir = () => { const q = Math.min(1, 960 / Math.max(vid.videoWidth, vid.videoHeight)), c = document.createElement("canvas"); c.width = Math.round(vid.videoWidth * q); c.height = Math.round(vid.videoHeight * q); c.getContext("2d").drawImage(vid, 0, 0, c.width, c.height); return c; };
    const compte = async s => { for(; s; s--){ o.chiffre(s); await attend(900); if(o.parti()) return false; } o.chiffre(""); return !document.hidden; };
    const P = [];
    if(boom){ o.dit("🔁 Préparez un geste…"); if(!await compte(3)) return null; o.dit("🔁 Bougez !"); for(let i = 0; i < 20; i++){ P.push(saisir()); await attend(60); if(o.parti()) return null; } }
    else for(let i = 0; i < 4; i++){ o.dit("🎞 Pose " + (i + 1) + " sur 4"); if(!await compte(i ? 2 : 3)) return null; P.push(saisir()); o.flash(); await attend(300); if(o.parti()) return null; }
    const S = boom ? P.concat(P.slice(1, -1).reverse()) : P, pas = boom ? 50 : 380, duree = Math.max(1, Math.round(6000 / (S.length * pas))) * S.length * pas;   // environ 6 s, toujours un nombre entier de tours
    const c = document.createElement("canvas"); c.width = W; c.height = H; const g = c.getContext("2d"), dz = window.TPL && TPL.dessus ? TPL.dessus(t, fond) : null;
    const dessine = i => { g.drawImage(fond, 0, 0, W, H); t.slots.forEach((z, n) => { const s = S[(i + n * Math.ceil(S.length / t.slots.length)) % S.length], X = z[0] * W, Y = z[1] * H, l = z[2] * W, h = z[3] * H, e = Math.max(l / s.width, h / s.height), sw = l / e, sh = h / e; g.drawImage(s, (s.width - sw) / 2, (s.height - sh) / 2, sw, sh, X, Y, l, h); }); if(dz) g.drawImage(dz, 0, 0, W, H); };   // plusieurs cases : chacune décalée dans la boucle
    dessine(0); css(); const v = document.createElement("div"); v.className = "plp"; v.id = "plR"; v.innerHTML = `<div class="pli"></div><p role="status" style="margin:0;flex:none;font-size:18px">✨ Votre ${boom ? "boomerang" : "GIF"} se prépare…</p>`; v.firstChild.appendChild(c); $("pbm").appendChild(v);
    try{
      const flux = c.captureStream(30), type = ["video/mp4", "video/webm;codecs=vp9", "video/webm"].find(x => MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(x)) || "", r = new MediaRecorder(flux, Object.assign({ videoBitsPerSecond: 5e6 }, type ? { mimeType: type } : {})), M = [];
      r.ondataavailable = e => { if(e.data && e.data.size) M.push(e.data); }; const fini = new Promise((ok, ko) => { r.onstop = ok; r.onerror = e => ko(e.error || new Error("enregistrement")); });
      r.start(1000); const t0 = performance.now(); let parti = false;
      await new Promise(ok => { const tic = () => { const d = performance.now() - t0; if((parti = o.parti() || document.hidden) || d >= duree) return ok(); dessine(Math.floor(d / pas) % S.length); setTimeout(tic, 1000 / 30); }; tic(); });
      if(r.state !== "inactive") r.stop(); await Promise.race([fini, attend(4000)]); flux.getTracks().forEach(x => x.stop()); if(parti) return null;
      const blob = new Blob(M, { type: (r.mimeType || type || "video/mp4").split(";")[0] }); if(blob.size < 1000) throw new Error("vide");
      dessine(0); const m = document.createElement("canvas"), q = 260 / Math.max(W, H); m.width = Math.round(W * q); m.height = Math.round(H * q); m.getContext("2d").drawImage(c, 0, 0, m.width, m.height); return { blob, u: m.toDataURL("image/jpeg", .8), le: Date.now() };
    } finally { v.remove(); } }

  /* ---------- 🎁 tirage au sort : une photo du photobooth arrivée dans l'album = un ticket, tiré par le serveur (une seule fois par photo) ----------
     Une photo partie en retard (réseau coupé) ne donne pas de ticket : ses auteurs ne sont plus devant l'écran. */
  async function ticket(call, esc, id, le){
    if(!ouvert("tirage") || !id || Date.now() - le > 90000) return; let j; try{ j = await call({ action: "pbtir", id }); }catch(e){ return; }
    const o = $("pbm"); if(!j || !j.ok || !j.gagne || !o) return; css(); const a = $("plG"); if(a) a.remove(); const d = document.createElement("div"); d.className = "plg"; d.id = "plG"; d.setAttribute("role", "alertdialog"); d.setAttribute("aria-label", "Vous avez gagné");
    d.innerHTML = `<img src="https://lh3.googleusercontent.com/d/${encodeURIComponent(id)}=w400" alt="La photo gagnante" style="max-height:24vh;max-width:70%;border-radius:10px"><h2>🎁 Cette photo a gagné !</h2><p>${esc(j.lot)}</p><b>${esc(j.code)}</b><p>Prenez ce code en photo : il vous sera demandé pour retirer votre lot.</p><button type="button" class="b">C'est noté</button>`;
    d.querySelector("img").onerror = e => e.target.remove();
    o.appendChild(d); const tm = setTimeout(() => d.remove(), 40000); d.querySelector("button").onclick = () => { clearTimeout(tm); d.remove(); }; }

  return { css, regle, ouvert, qr, airdrop, applique, bouton, possible, menu, oublie, boucle, ticket, FILTRES };
})();
