/* ✨ Générer un fond photobooth depuis un modèle LumaBooth (Alexis seulement) : l'ancien texte est effacé, celui de l'événement
   est écrit à la place, la case photo devient verte → même fond qu'un import à la main (action tplput).
   Tous les modèles 4×6 à 1 photo ont la même géométrie : case photo, puis deux lignes de texte (dans un médaillon rond en portrait,
   sur un bandeau en paysage). Les mesures ci-dessous sont en pixels du modèle (1200×1800 ou 1800×1200). */
window.GENTPL = (() => {
  const CDN = "https://lumasoft-op.b-cdn.net/booth_apps/assets/overlays";
  const FORMATS = {
    "4x6-portrait-1photo": { l: "Portrait", W: 1200, H: 1800, slot: [120, 116, 958, 958], rond: { x: 600, y: 1375, r: 345 },
      zones: [[320, 1315, 560, 135], [350, 1452, 500, 85]], temoin: [[430, 1230, 340, 80], [430, 1550, 340, 40]],
      lignes: [{ y: 1382, max: 480, px: 92 }, { y: 1493, max: 400, px: 42 }], flou: [600, 1432, 290, 135] },
    "4x6-landscape-1photo": { l: "Paysage", W: 1800, H: 1200, slot: [233, 95, 1330, 860],
      zones: [[640, 1018, 520, 94], [640, 1112, 520, 56]], temoin: [[660, 1002, 480, 14], [660, 1172, 480, 22]],
      lignes: [{ y: 1068, max: 560, px: 82 }, { y: 1140, max: 500, px: 34 }], flou: [900, 1090, 300, 85] } };
  const POLICES = { chic: { l: "Élégante", f: "Playfair Display", w: 600 }, manus: { l: "Manuscrite", f: "Great Vibes", w: 400, k: 1.3 }, moderne: { l: "Moderne", f: "Montserrat", w: 600, k: .85 },
    retro: { l: "Rétro", f: "Lobster", w: 400, k: 1.05 }, ludique: { l: "Ludique", f: "Fredoka", w: 600 } };
  const POLICE2 = "Montserrat";
  const possible = code => !code || !!FORMATS[code];   // sans code : le thème entier, les deux formats sont proposés

  const lireImage = async url => { const im = new Image(); im.crossOrigin = "anonymous"; im.src = url; await im.decode(); return im; };
  const polices = () => { if(!document.getElementById("gtpol")) document.head.appendChild(Object.assign(document.createElement("link"), { id: "gtpol", rel: "stylesheet",
      href: "https://fonts.googleapis.com/css2?family=Fredoka:wght@600&family=Great+Vibes&family=Lobster&family=Montserrat:wght@500;600&family=Playfair+Display:wght@600&display=swap" })); };

  /* ---- effacer l'ancien texte ---- */
  const ecart = (d, i, r, g, b) => Math.abs(d[i] - r) + Math.abs(d[i + 1] - g) + Math.abs(d[i + 2] - b);
  /* moyenne locale (fenêtre carrée de rayon R) */
  function moyenne(d, W, H, R){ const S = new Float64Array((W + 1) * (H + 1) * 3), out = new Float32Array(W * H * 3);
    for(let y = 0; y < H; y++) for(let x = 0; x < W; x++) for(let c = 0; c < 3; c++){ const k = ((y + 1) * (W + 1) + x + 1) * 3 + c; S[k] = d[(y * W + x) * 4 + c] + S[k - 3] + S[k - (W + 1) * 3] - S[k - (W + 1) * 3 - 3]; }
    for(let y = 0; y < H; y++) for(let x = 0; x < W; x++){ const a = Math.max(0, x - R), b = Math.min(W, x + R + 1), e = Math.max(0, y - R), f = Math.min(H, y + R + 1), n = (b - a) * (f - e);
      for(let c = 0; c < 3; c++) out[(y * W + x) * 3 + c] = (S[(f * (W + 1) + b) * 3 + c] - S[(e * (W + 1) + b) * 3 + c] - S[(f * (W + 1) + a) * 3 + c] + S[(e * (W + 1) + a) * 3 + c]) / n; }
    return out; }
  /* couleur du texte : la plus présente dans la zone parmi ce qui tranche sur son entourage, et absente du décor voisin */
  function couleurTexte(g, z, temoins){
    const [X, Y, W, H] = z, d = g.getImageData(X, Y, W, H).data, m = moyenne(d, W, H, 28), n = new Float32Array(4096), cle = (a, i) => (a[i] >> 4) << 8 | (a[i + 1] >> 4) << 4 | a[i + 2] >> 4;
    for(let i = 0; i < W * H; i++) if(ecart(d, i * 4, m[i * 3], m[i * 3 + 1], m[i * 3 + 2]) > 90) n[cle(d, i * 4)]++;
    let aire = 0; const t = new Float32Array(4096); temoins.forEach(([x, y, w, h]) => { const e = g.getImageData(x, y, w, h).data; aire += w * h; for(let i = 0; i < e.length; i += 4) t[cle(e, i)]++; });
    let best = 0, bv = -1; for(let i = 0; i < 4096; i++){ const v = n[i] - t[i] * W * H / aire; if(v > bv){ bv = v; best = i; } }
    const c = [(best >> 8) * 16 + 8, (best >> 4 & 15) * 16 + 8, (best & 15) * 16 + 8], s = [0, 0, 0]; let k = 0;
    for(let i = 0; i < d.length; i += 4) if(ecart(d, i, ...c) < 36){ s[0] += d[i]; s[1] += d[i + 1]; s[2] += d[i + 2]; k++; }
    return { c: k ? s.map(v => Math.round(v / k)) : c, sur: bv / (W * H) }; }
  /* remplit les pixels marqués à partir de leurs voisins (du plus grossier au plus fin) */
  function combler(d, W, H, M){
    const niv = [{ W, H, c: new Float32Array(W * H * 3), p: new Float32Array(W * H) }];
    for(let i = 0; i < W * H; i++) if(!M[i]){ niv[0].p[i] = 1; for(let c = 0; c < 3; c++) niv[0].c[i * 3 + c] = d[i * 4 + c]; }
    while(niv[niv.length - 1].W > 2 && niv[niv.length - 1].H > 2){ const a = niv[niv.length - 1], w = Math.ceil(a.W / 2), h = Math.ceil(a.H / 2), b = { W: w, H: h, c: new Float32Array(w * h * 3), p: new Float32Array(w * h) };
      for(let y = 0; y < a.H; y++) for(let x = 0; x < a.W; x++){ const i = y * a.W + x, j = (y >> 1) * w + (x >> 1); if(!a.p[i]) continue; b.p[j]++; for(let c = 0; c < 3; c++) b.c[j * 3 + c] += a.c[i * 3 + c]; }
      for(let j = 0; j < w * h; j++) if(b.p[j]){ for(let c = 0; c < 3; c++) b.c[j * 3 + c] /= b.p[j]; b.p[j] = 1; }
      niv.push(b); }
    for(let k = niv.length - 2; k >= 0; k--){ const a = niv[k], b = niv[k + 1];
      for(let y = 0; y < a.H; y++) for(let x = 0; x < a.W; x++){ const i = y * a.W + x; if(a.p[i]) continue;
        const fx = Math.max(0, Math.min(b.W - 1, (x - .5) / 2)), fy = Math.max(0, Math.min(b.H - 1, (y - .5) / 2)), x0 = fx | 0, y0 = fy | 0, x1 = Math.min(b.W - 1, x0 + 1), y1 = Math.min(b.H - 1, y0 + 1), u = fx - x0, v = fy - y0;
        for(let c = 0; c < 3; c++) a.c[i * 3 + c] = (b.c[(y0 * b.W + x0) * 3 + c] * (1 - u) + b.c[(y0 * b.W + x1) * 3 + c] * u) * (1 - v) + (b.c[(y1 * b.W + x0) * 3 + c] * (1 - u) + b.c[(y1 * b.W + x1) * 3 + c] * u) * v; } 
      a.p.fill(1); }
    for(let i = 0; i < W * H; i++) if(M[i]) for(let c = 0; c < 3; c++) d[i * 4 + c] = niv[0].c[i * 3 + c]; }
  function effacer(g, z, c){
    const B = 40, X = z[0] - B, Y = z[1] - B, W = z[2] + 2 * B, H = Math.min(z[3] + 2 * B, g.canvas.height - Y), im = g.getImageData(X, Y, W, H), d = im.data, m = moyenne(d, W, H, 28), M0 = new Uint8Array(W * H), M = new Uint8Array(W * H);
    for(let y = B; y < B + z[3] && y < H; y++) for(let x = B; x < B + z[2]; x++){ const i = y * W + x, e = ecart(d, i * 4, ...c); if(e < 110 && e < ecart(d, i * 4, m[i * 3], m[i * 3 + 1], m[i * 3 + 2]) + 40) M0[i] = 1; }
    const R = 5; for(let y = 0; y < H; y++) for(let x = 0; x < W; x++) if(M0[y * W + x]) for(let j = -R; j <= R; j++) for(let k = -R; k <= R; k++) if(j * j + k * k <= R * R + 2){ const a = y + j, b = x + k; if(a >= 0 && b >= 0 && a < H && b < W) M[a * W + b] = 1; }
    combler(d, W, H, M); g.putImageData(im, X, Y); }

  /* bord exact du médaillon (portrait) : le cercle où l'image change le plus, mesuré sous la case photo */
  function medaillon(g, F){
    const { x, y, r } = F.rond, X = 200, Y = 1130, W = 800, H = 640, d = g.getImageData(X, Y, W, H).data, L = (a, b) => { const i = ((Math.round(b) - Y) * W + Math.round(a) - X) * 4; return d[i] + d[i + 1] + d[i + 2]; };
    let best = { x, y, r }, bv = 0;
    for(let cy = y - 10; cy <= y + 10; cy += 2) for(let rr = r - 18; rr <= r + 14; rr++){ let s = 0; for(let a = -35; a <= 215; a += 5){ const u = Math.cos(a * Math.PI / 180), v = Math.sin(a * Math.PI / 180); s += Math.min(150, Math.abs(L(x + (rr + 3) * u, cy + (rr + 3) * v) - L(x + (rr - 3) * u, cy + (rr - 3) * v))); }
      if(s > bv){ bv = s; best = { x, y: cy, r: rr }; } }
    return best; }

  /* prépare un modèle : image d'origine, version sans texte, couleurs du texte, médaillon */
  async function preparer(slug, code){
    const F = FORMATS[code], im = await lireImage(CDN + "/" + encodeURIComponent(slug) + "/photo-layout-" + code + "_preview.jpg");
    const c = document.createElement("canvas"); c.width = F.W; c.height = F.H; const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(im, 0, 0, F.W, F.H);
    const T = F.zones.map(z => couleurTexte(g, z, F.temoin)), rond = F.rond ? medaillon(g, F) : null;
    if(T[1].sur < .008) T[1] = T[0];
    F.zones.forEach((z, i) => effacer(g, z, T[i].c));
    return { F, code, slug, net: c, coul: T.map(t => t.c), rond }; }

  /* dessine le fond. o = { l1, l2, police, coul (facultatif), fort, vert } ; vert : case photo prête pour l'import, sinon la photo d'exemple reste (aperçu) */
  function dessiner(P, o){
    const { F } = P, c = document.createElement("canvas"); c.width = F.W; c.height = F.H; const g = c.getContext("2d"); g.drawImage(P.net, 0, 0);
    if(o.fort){   /* voile doux de la couleur du fond, pour les décors chargés */
      const [x, y, rx, ry] = F.flou, d = P.net.getContext("2d").getImageData(x - rx * .7, y - ry * .7, rx * 1.4, ry * 1.4).data, s = [0, 0, 0]; let n = 0; for(let i = 0; i < d.length; i += 16){ s[0] += d[i]; s[1] += d[i + 1]; s[2] += d[i + 2]; n++; }
      const k = s.map(v => Math.round(v / n)).join(","); g.save(); g.translate(x, y); g.scale(1, ry / rx); const gr = g.createRadialGradient(0, 0, 0, 0, 0, rx); gr.addColorStop(0, `rgba(${k},.97)`); gr.addColorStop(.75, `rgba(${k},.94)`); gr.addColorStop(1, `rgba(${k},0)`); g.fillStyle = gr; g.fillRect(-rx, -rx, 2 * rx, 2 * rx); g.restore(); }
    const pol = POLICES[o.police] || POLICES.chic; g.textAlign = "center"; g.textBaseline = "alphabetic";
    [o.l1, o.l2].forEach((t, i) => { t = String(t || "").trim(); if(!t) return; const L = F.lignes[o.l1 && o.l2 ? i : 0], p = i ? { f: POLICE2, w: 500 } : pol; let px = (i && o.l1 ? F.lignes[1].px : F.lignes[0].px) * (p.k || 1);
      const pose = () => { g.font = p.w + " " + px + "px '" + p.f + "'"; return g.measureText(t); }; let m = pose(); if(m.width > L.max){ px *= L.max / m.width; m = pose(); }
      g.fillStyle = o.coul || `rgb(${P.coul[i].join(",")})`; g.fillText(t, F.W / 2, L.y + px * .34); });
    if(o.vert){ const [x, y, w, h] = F.slot; g.save(); g.beginPath(); g.rect(x, y, w, h); if(P.rond){ g.clip(); g.beginPath(); g.rect(0, 0, F.W, F.H); g.arc(P.rond.x, P.rond.y, P.rond.r, 0, 7, true); } g.fillStyle = "#00ff00"; g.fill("evenodd"); g.restore(); }
    return c; }

  /* texte de départ : celui du client (coupé en deux lignes), sinon le titre et la date de la fiche */
  function texteDepart(j){
    const f = j.fiche || {}, dt = String(f.date || "").slice(0, 10).split("-"), date = dt.length === 3 ? dt.reverse().join(".") : "", t = String((j.rep || {}).pb_texte || "").trim();
    const L = t.split(/\s*(?:\n|·|\||•| [-–—] )\s*/).filter(Boolean); if(L.length > 1) return [L[0], L.slice(1).join(" · ")];
    const m = (L[0] || "").match(/^(.*?)[\s,]+((?:le\s+)?\d{1,2}[./ ]\S+[./ ]\d{2,4})$/i); if(m) return [m[1], m[2]];
    return [L[0] || f.titre || f.prenoms || "", date]; }
  const policeDepart = j => { const f = j.fiche || {}, t = (f.type || "") + " " + (f.titre || ""), a = window.OPTIONS ? OPTIONS.ages(j) : []; return /mariage/i.test(t) ? "manus" : /bapt/i.test(t) || a.length && Math.min(...a) < 13 ? "ludique" : /entreprise/i.test(t) ? "moderne" : /comit|sbk|salsa/i.test(t) ? "retro" : "chic"; };

  /* écran plein : aperçu, texte, police, couleur, puis « Enregistrer » → fini(tpl) reçoit la liste des fonds à jour */
  function ouvrir(E, j, t, fini){
    polices(); const [d1, d2] = texteDepart(j), o = { l1: d1, l2: d2, police: policeDepart(j), coul: "", fort: false }; let code = FORMATS[t.f] ? t.f : "4x6-portrait-1photo", P = null, tour = 0;
    const ov = document.createElement("div"); ov.style.cssText = "position:fixed;inset:0;z-index:80;background:var(--bg);overflow:auto"; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-label", "Générer le fond");
    const chips = (n, L, v) => `<div class="chips">${L.map(([k, l]) => `<label class="chip${k === v ? " on" : ""}"><input type="radio" name="${n}" value="${k}"${k === v ? " checked" : ""}> ${l}</label>`).join("")}</div>`;
    ov.innerHTML = `<div class="row" style="position:sticky;top:0;z-index:2;justify-content:space-between;flex-wrap:nowrap;padding:8px 14px;border-bottom:1px solid var(--line);background:var(--card)"><small>✨ ${E.esc(t.name)}</small><button class="btn sm" data-x="1">Fermer</button></div>
      <div style="max-width:620px;margin:0 auto;padding:14px"><div class="card priv"><div data-ap="1" style="min-height:160px;text-align:center"></div>
        <div style="margin-top:12px">${chips("gtf", Object.entries(FORMATS).map(([k, F]) => [k, F.l]), code)}</div>
        <label class="f" for="gt1">Ligne 1</label><input id="gt1" maxlength="60" value="${E.esc(o.l1)}"><label class="f" for="gt2">Ligne 2</label><input id="gt2" maxlength="60" value="${E.esc(o.l2)}">
        <label class="f">Écriture</label>${chips("gtp", Object.entries(POLICES).map(([k, p]) => [k, `<span style="font-family:'${p.f}';font-size:17px">${p.l}</span>`]), o.police)}
        <label class="f" for="gtc">Couleur du texte</label><div class="row"><input type="color" id="gtc" style="width:64px;height:44px;padding:4px"><button class="btn sm" data-co="1">Couleur du modèle</button></div>
        <label class="chip" style="margin-top:12px"><input type="checkbox" id="gtv"> Fond uni derrière le texte (si l'ancien se voit encore)</label>
        <button class="btn pri" data-ok="1" style="width:100%;margin-top:14px" disabled>✓ Enregistrer dans les fonds de la soirée</button><small data-st="1" style="display:block;margin-top:8px;color:var(--soft)" aria-live="polite"></small></div></div>`;
    const q = s => ov.querySelector(s), ok = q("[data-ok]"), st = q("[data-st]"), ap = q("[data-ap]"), hex = c => "#" + c.map(v => v.toString(16).padStart(2, "0")).join("");
    const prete = () => Promise.all([document.fonts.load(POLICES[o.police].w + " 40px '" + POLICES[o.police].f + "'", o.l1 || "A"), document.fonts.load("500 40px '" + POLICE2 + "'", o.l2 || "A")]).catch(() => {});
    const montrer = async () => { const n = ++tour; await prete(); if(n !== tour || !P) return; const c = dessiner(P, o); c.style.cssText = "max-width:100%;max-height:62vh;border-radius:8px"; ap.replaceChildren(c); if(!o.coul) q("#gtc").value = hex(P.coul[0]); };
    const charger = async () => { const voulu = code; P = null; ok.disabled = true; st.textContent = ""; ap.innerHTML = "<p class='sub'>⏳ Préparation du modèle…</p>";
      try{ const p = await preparer(t.slug, voulu); if(voulu !== code) return; P = p; ok.disabled = false; montrer(); }catch(err){ if(voulu === code) ap.innerHTML = "<p class='sub'>Ce modèle n'existe pas dans ce format, ou n'a pas pu être chargé.</p>"; } };
    const fermer = () => { ov.remove(); document.body.style.overflow = ""; };
    ov.oninput = e => { const x = e.target; if(x.id === "gt1") o.l1 = x.value; else if(x.id === "gt2") o.l2 = x.value; else if(x.id === "gtc") o.coul = x.value; else if(x.id === "gtv") o.fort = x.checked; else if(x.name === "gtp") o.police = x.value; else if(x.name === "gtf"){ code = x.value; charger(); } 
      if(x.type === "radio") ov.querySelectorAll(`[name="${x.name}"]`).forEach(r => r.closest(".chip").classList.toggle("on", r.checked)); if(x.id === "gtv") x.closest(".chip").classList.toggle("on", x.checked); st.textContent = ""; montrer(); };
    ov.onclick = async e => { if(e.target.closest("[data-x]")) return fermer(); if(e.target.closest("[data-co]")){ o.coul = ""; return montrer(); }
      if(!e.target.closest("[data-ok]") || !P) return; ok.disabled = true; st.textContent = "⏳ Enregistrement…"; const Q = P;
      try{ await prete(); const F = Q.F, c = dessiner(Q, { ...o, vert: true }), data = c.toDataURL("image/jpeg", .94).split(",")[1], slot = [F.slot[0] / F.W, F.slot[1] / F.H, F.slot[2] / F.W, F.slot[3] / F.H].map(v => +v.toFixed(4));
        const x = await E.call(Object.assign({ action: "tplput", album: E.G, pw: E.pw, nom: (t.name + " - " + F.l).slice(0, 60), mime: "image/jpeg", w: F.W, h: F.H, slots: [slot], data }, Q.rond ? { pp: 1 } : {}));
        if(!x.ok) throw new Error(x.error); fini(x.tpl || []); st.textContent = "✓ Fond " + F.l.toLowerCase() + " ajouté. Tu peux faire l'autre format, ou fermer."; E.toast("✓ Fond ajouté"); }
      catch(err){ st.textContent = "Non enregistré (" + (err.message || err) + "). Réessaie."; } if(P) ok.disabled = false; };
    document.body.appendChild(ov); document.body.style.overflow = "hidden"; charger(); }
  return { ouvrir, possible, preparer, dessiner, polices, texteDepart, FORMATS, POLICES };
})();
