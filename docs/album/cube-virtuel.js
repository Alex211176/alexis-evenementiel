/* 📦 Cube virtuel : la personne, détourée, est installée dans une boîte dessinée (fonds faits avec espace/cube.js).
   Le fond se reconnaît à la fin de son nom : #cv + profondeur visible en pixels (3 chiffres hexadécimaux)
   + ombre intérieure (1, sur 15) + détourage (1 : oui, 0 : photo entière au fond de la boîte) + couleur du fond de la boîte (6).
   La case photo est le fond de la boîte ; autour, sur « profondeur » pixels, les parois ; en bas, le plancher : la vraie planche où l'on pose mains et bras.
     prepare(t, photo) : détourage (fond.js, sur l'appareil), noté sur la photo : _cv = personnes seules, _cvm = leurs mesures
     _dv (facultatif, cubes-devant.js) : { c, x, y, w, h } en parts de la photo, l'objet qui passait devant le vrai cube ; posé entier, par-dessus les boîtes voisines
     composer(t, img, photos) : montage ; une photo sans détourage est posée telle quelle dans la case
   Cadrage : centré sur les personnes ; même échelle d'une boîte à l'autre, à un tiers près (un groupe ne rend pas minuscules ceux qui sont seuls). */
window.CUBEV = (() => {
  const code = t => { const m = String((t && t.nom) || "").match(/#cv([0-9a-f]{3})([0-9a-f])([01])([0-9a-f]{6})$/i); return m && { d: parseInt(m[1], 16), o: parseInt(m[2], 16) / 15, det: m[3] === "1", c: "#" + m[4] }; };
  const larg = x => x.naturalWidth || x.width, haut = x => x.naturalHeight || x.height, cnv = (w, h) => Object.assign(document.createElement("canvas"), { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) });
  const module = () => import("/album/fond.js?v=7");
  /* mesures sur une petite copie, en parts de la photo : x0 x1 y0 (tête) ; av = contact le plus proche (mains, coudes) ; ar = bas du buste ; g d b : coupé par le bord gauche, droit, bas de la photo */
  function mesure(cv){
    const W = 200, H = Math.max(1, Math.round(W * cv.height / cv.width)), c = cnv(W, H), g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(cv, 0, 0, W, H); const d = g.getImageData(0, 0, W, H).data, on = (x, y) => d[(y * W + x) * 4 + 3] > 120;
    const X = [], Y = [], bas = [], buste = []; let n = 0; for(let x = 0; x < W; x++){ let k = 0, b = -1; for(let y = 0; y < H; y++) if(on(x, y)){ k++; b = y; Y[y] = (Y[y] || 0) + 1; } X[x] = k; n += k; if(k > 1) bas.push(b); let a = 0; while(a < H && !on(x, a)) a++; let z = a; while(z < H && on(x, z)) z++; if(z - a > H * .12) buste.push(z - 1); }   // buste : bas du premier plein de la colonne, au-dessus des avant-bras posés
    if(n < W * H * .01) return null; const p = (L, m) => { let a = 0, b = L.length - 1; while(a < b && !(L[a] >= m)) a++; while(b > a && !(L[b] >= m)) b--; return [a, b + 1]; }, [x0, x1] = p(X, 2), [y0] = p(Y, 2); bas.sort((a, b) => a - b); buste.sort((a, b) => a - b);
    const q = (t, L = bas) => (L[Math.min(L.length - 1, Math.floor(L.length * t))] + 1) / H, bord = (x) => { let k = 0; for(let y = 0; y < H; y++) if(on(x, y)) k++; return k > H * .04; }; let b = 0; for(let x = 0; x < W; x++) if(on(x, H - 2)) b++;
    return { x0: x0 / W, x1: x1 / W, y0: y0 / H, av: q(.97), ar: q(.4, buste.length ? buste : bas), g: bord(1), d: bord(W - 2), b: b > W * .06 }; }
  const note = (photo, cv) => { const m = cv && mesure(cv); if(m){ photo._cv = cv; photo._cvm = m; } return !!m; };
  const enCours = new WeakMap();
  const detoure = t => !!(code(t) || {}).det;
  const prepare = (t, photo, st) => { if(!detoure(t) || !photo) return Promise.resolve(false); if(photo._cv) return Promise.resolve(true);
    if(!enCours.has(photo)) enCours.set(photo, module().then(F => F.decoupe(photo, st)).then(cv => note(photo, cv)).catch(e => { console.warn("cube virtuel", e); enCours.delete(photo); return false; })); return enCours.get(photo); };
  const chauffe = t => { if(detoure(t)) module().then(F => F.pret()).catch(() => {}); };   // modèle téléchargé pendant que l'invité se place

  const p_ = a => a.p && a.p._dv;
  /* échelle et place de chaque personne, en pixels du montage */
  function placer(t, W, H, photos){
    const { d } = code(t), L = t.slots.map((z, k) => { const p = photos[k % photos.length], R = { x: z[0] * W, y: z[1] * H, w: z[2] * W, h: z[3] * H }; if(!p || !p._cv) return { p, R };
      const m = p._cvm, pw = larg(p._cv), ph = haut(p._cv), pose = !m.b, yb = pose ? m.ar : 1, l = (m.x1 - m.x0) * pw, h = (yb - m.y0) * ph;
      let s = Math.min((R.w + (m.g || m.d ? 0 : d * .8)) * .94 / l, R.h * .9 / h); if(pose && m.av > m.ar) s = Math.min(s, Math.max(s * .75, d * .68 / ((m.av - m.ar) * ph)));   // les mains restent sur la planche
      return { p, R, m, pw, ph, pose, s }; });
    const mini = Math.min(...L.filter(a => a.s).map(a => a.s * a.ph / a.R.h));
    L.forEach(a => { if(!a.s) return; const { R, m, pw, ph } = a; let s = a.s = Math.min(a.s, mini * 1.33 * R.h / ph);
      if(m.g && m.d) s = a.s = Math.max(s, R.w / pw);   // coupé des deux côtés : les coupes restent cachées derrière les parois
      a.x = R.x + R.w / 2 - (m.x0 + m.x1) / 2 * pw * s; if(m.g && !m.d) a.x = Math.min(a.x, R.x); if(m.d && !m.g) a.x = Math.max(a.x, R.x + R.w - pw * s);
      /* quelque chose est tendu hors du cube : le bord du vrai cube vient sur celui de la boîte, pour que l'objet sorte vraiment chez le voisin */
      const v = p_(a), b = v && (v.d != null ? [v.d, R.x + R.w + d * .9] : v.g != null ? [v.g, R.x - d * .9] : null); if(b) a.x += Math.max(-R.w * .3, Math.min(R.w * .3, b[1] - a.x - b[0] * pw * s));
      a.y = a.pose ? Math.min(R.y + R.h + 2 - m.ar * ph * s, R.y + R.h + d * .68 - m.av * ph * s) : R.y + R.h - ph * s; });
    return L; }
  /* ombre floue sans ctx.filter (absent de certains Safari) : la silhouette en tout petit, agrandie */
  function ombre(cv, w, h, flou){ const k = Math.min(1, 1 / Math.max(1, flou)), m = Math.ceil(flou * 2), c = cnv((w + m * 2) * k, (h + m * 2) * k), g = c.getContext("2d"); g.imageSmoothingQuality = "high"; const o = m * k;
    for(let i = -1; i < 2; i++) for(let j = -1; j < 2; j++){ g.globalAlpha = .2; g.drawImage(cv, o + i * .7, o + j * .7, w * k, h * k); } g.globalAlpha = 1; g.globalCompositeOperation = "source-in"; g.fillStyle = "#000"; g.fillRect(0, 0, c.width, c.height); return { c, m, w: w + m * 2, h: h + m * 2 }; }
  const eclaircit = (h, k) => "rgb(" + [1, 3, 5].map(i => { const v = parseInt(h.substr(i, 2), 16); return Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k)); }) + ")";
  function paroi(g, R, c){ const d = g.createRadialGradient(R.x + R.w / 2, R.y + R.h * .42, 0, R.x + R.w / 2, R.y + R.h * .42, Math.hypot(R.w, R.h) * .62); d.addColorStop(0, eclaircit(c, .45)); d.addColorStop(.6, c); d.addColorStop(1, eclaircit(c, -.22)); g.fillStyle = d; g.fillRect(R.x, R.y, R.w, R.h); }
  /* ombre de la boîte sur son fond, plus forte en haut, et trait de l'arête */
  function vignette(g, R, force, trait = true){
    const k = Math.min(1, 220 / Math.max(R.w, R.h)), w = Math.max(2, Math.round(R.w * k)), h = Math.max(2, Math.round(R.h * k)), c = cnv(w, h), q = c.getContext("2d"), im = q.createImageData(w, h), r = Math.min(w, h) * .13, f = v => Math.exp(-v / r), D = im.data;
    for(let y = 0; y < h; y++) for(let x = 0; x < w; x++) D[(y * w + x) * 4 + 3] = 255 * Math.min(.92, force * (f(y) + .6 * f(h - 1 - y) + .8 * f(x) + .8 * f(w - 1 - x)));
    q.putImageData(im, 0, 0); g.imageSmoothingQuality = "high"; g.drawImage(c, R.x, R.y, R.w, R.h); if(!trait) return; const l = Math.max(2, Math.min(R.w, R.h) * .006); g.strokeStyle = "rgba(0,0,0,.72)"; g.lineWidth = l; g.strokeRect(R.x + l / 2, R.y + l / 2, R.w - l, R.h - l); }
  /* deco(g, R) : autre fond derrière les personnes (image, décor), à la place de la couleur de la boîte */
  function composer(t, img, photos, deco){
    const W = larg(img), H = haut(img), c = cnv(W, H), g = c.getContext("2d"), { d, c: coul, o: force } = code(t), L = placer(t, W, H, photos), chemin = P => { g.beginPath(); P.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); g.clip(); };
    g.imageSmoothingQuality = "high"; g.drawImage(img, 0, 0, W, H);
    L.forEach(a => { const { R, p } = a; if(!p) return; g.save(); g.beginPath(); g.rect(R.x, R.y, R.w, R.h); g.clip();
      if(!a.s){ const pw = larg(p), ph = haut(p), s = Math.max(R.w / pw, R.h / ph); g.drawImage(p, R.x + (R.w - pw * s) / 2, R.y + (R.h - ph * s) / 2, pw * s, ph * s); g.restore(); return; }
      (deco || ((g, R) => paroi(g, R, coul)))(g, R); const o = a.o = ombre(p._cv, a.pw * a.s, a.ph * a.s, d * .22); g.globalAlpha = .28; g.drawImage(o.c, a.x - o.m + d * .22, a.y - o.m + d * .16, o.w, o.h); g.restore(); });
    L.forEach(a => { if(a.p) vignette(g, a.R, force); });
    L.forEach(a => { if(!a.s) return; const { R, m, p } = a, x1 = R.x + R.w, y1 = R.y + R.h, w = a.pw * a.s, h = a.ph * a.s;
      if(a.pose){ g.save(); chemin([[R.x, y1], [x1, y1], [x1 + d, y1 + d], [R.x - d, y1 + d]]); g.globalAlpha = .5; const q = ombre(p._cv, w, h, d * .07); g.drawImage(q.c, a.x - q.m + d * .02, a.y - q.m + d * .07, q.w, q.h); g.globalAlpha = .25; g.drawImage(a.o.c, a.x - a.o.m + d * .1, a.y - a.o.m + d * .14, a.o.w, a.o.h); g.restore(); }   // contact des mains, puis ombre plus large
      const gx = m.g ? 0 : d, dx = m.d ? 0 : d, by = a.pose ? d : 0; g.save(); chemin([[R.x - gx, R.y - d * .9], [x1 + dx, R.y - d * .9], [x1 + dx, y1 + by], [R.x - gx, y1 + by]]); g.drawImage(p._cv, a.x, a.y, w, h); g.restore(); });
    /* en dernier : ce que l'on tend hors de sa boîte passe devant les voisines, avec une ombre légère */
    c._dv = L.filter(a => a.s && a.p._dv).map(a => { const v = a.p._dv, w = a.pw * a.s, h = a.ph * a.s; return { c: v.c, x: a.x + v.x * w, y: a.y + v.y * h, w: v.w * w, h: v.h * h, R: [a.R.x - d, a.R.y - d, a.R.w + 2 * d, a.R.h + 2 * d] }; }); c._dv.forEach(v => devant(g, v));
    return c; }
  /* v : { c, x, y, w, h } en pixels ; R : sa propre boîte, où l'ombre ne se pose pas */
  function devant(g, v){ const f = Math.max(v.w, v.h) * .035, o = ombre(v.c, v.w, v.h, f), W = g.canvas.width, H = g.canvas.height; g.save(); if(v.R){ g.beginPath(); g.rect(0, 0, W, H); g.rect(...v.R); g.clip("evenodd"); } g.globalAlpha = .4; g.drawImage(o.c, v.x - o.m + f * .5, v.y - o.m + f * .9, o.w, o.h); g.restore(); g.imageSmoothingQuality = "high"; g.drawImage(v.c, v.x, v.y, v.w, v.h); }
  return { devant, code, detoure, paroi, vignette, est: t => !!code(t), prepare, chauffe, note, composer, mesure };
})();
