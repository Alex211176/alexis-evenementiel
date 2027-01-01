/* 🖼 Templates photobooth (fonds LumaBooth) — partagé entre « Gérer l'album » et la page invités.
   - zones(img) : repère les cases photo d'un fond (aplats de couleur unie, ex. vert / bleu / jaune avec silhouette et numéro)
   - composer(tpl, img, photos) : place les photos (cadrage « remplir ») dans les cases → canvas */
(function(){
  function zones(img){
    const W = 360, H = Math.max(1, Math.round(img.naturalHeight * W / img.naturalWidth)), c = document.createElement("canvas"); c.width = W; c.height = H;
    const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(img, 0, 0, W, H); const d = g.getImageData(0, 0, W, H).data, N = W * H;
    const px = i => [d[i * 4], d[i * 4 + 1], d[i * 4 + 2]];
    const dist = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);
    const sombre = i => Math.max(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]) < 80;
    /* aplat = pixel presque identique à ses voisins droite et bas */
    const flat = new Uint8Array(N);
    for(let y = 0; y < H - 1; y++) for(let x = 0; x < W - 1; x++){ const i = y * W + x; if(dist(px(i), px(i + 1)) < 14 && dist(px(i), px(i + W)) < 14 && !sombre(i)) flat[i] = 1; }
    const vu = new Uint8Array(N), out = [];
    for(let s = 0; s < N; s++){ if(!flat[s] || vu[s]) continue;
      const ref = px(s), pile = [s]; vu[s] = 1; let n = 0, x0 = W, y0 = H, x1 = 0, y1 = 0;
      while(pile.length){ const i = pile.pop(), x = i % W, y = (i / W) | 0; n++; if(x < x0) x0 = x; if(x > x1) x1 = x; if(y < y0) y0 = y; if(y > y1) y1 = y;
        for(const j of [i - 1, i + 1, i - W, i + W]){ if(j < 0 || j >= N || vu[j] || !flat[j]) continue; if(Math.abs((j % W) - x) > 1) continue; if(dist(px(j), ref) > 36) continue; vu[j] = 1; pile.push(j); } }
      const bw = x1 - x0 + 1, bh = y1 - y0 + 1; if(n < N * .015 || bw * bh < N * .03) continue;
      let plein = 0; for(let y = y0; y <= y1; y++) for(let x = x0; x <= x1; x++){ const i = y * W + x; if(sombre(i) || dist(px(i), ref) <= 36) plein++; }
      if(plein / (bw * bh) < .93 || n / (bw * bh) < .6) continue;   // une vraie case : rectangle presque entièrement de la couleur (+ silhouette / numéro sombres)
      out.push([x0 / W, y0 / H, bw / W, bh / H, ref]); }
    /* doublons qui se chevauchent : on garde la plus grande ; ordre de lecture (haut → bas, gauche → droite) */
    const inter = (a, b) => Math.max(0, Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1]));
    out.sort((a, b) => b[2] * b[3] - a[2] * a[3]); const z = []; out.forEach(a => { if(!z.some(b => inter(a, b) > .3 * a[2] * a[3])) z.push(a); });
    z.sort((a, b) => Math.abs(a[1] - b[1]) > .08 ? a[1] - b[1] : a[0] - b[0]);
    /* bords précis : on affine chaque côté sur l'image en pleine taille (la case doit être entièrement couverte, sans liseré de couleur) */
    const FW = img.naturalWidth, FH = img.naturalHeight, f = document.createElement("canvas"); f.width = FW; f.height = FH; const fg = f.getContext("2d", { willReadFrequently: true }); fg.drawImage(img, 0, 0);
    /* on n'avance un bord que sur la couleur de la case elle-même (≥ 2 points sur 5 : une silhouette sombre qui touche le bord ne bloque pas),
       jamais sur du noir seul : sinon la case « déborde » sur un cadre ou un passe-partout noir autour d'elle */
    const D = fg.getImageData(0, 0, FW, FH).data, colle = (x, y, ref) => { if(x < 0 || y < 0 || x >= FW || y >= FH) return false; const i = (y * FW + x) * 4; return dist([D[i], D[i + 1], D[i + 2]], ref) < 70; };
    return z.map(a => { const ref = a[4]; let X0 = Math.round(a[0] * FW), Y0 = Math.round(a[1] * FH), X1 = Math.round((a[0] + a[2]) * FW), Y1 = Math.round((a[1] + a[3]) * FH);
      const maj = (pts) => pts.filter(([x, y]) => colle(x, y, ref)).length >= pts.length * .4, S = k => [.2, .35, .5, .65, .8].map(t => k(t));
      while(maj(S(t => [X0 - 1, Math.round(Y0 + (Y1 - Y0) * t)]))) X0--; while(maj(S(t => [X1 + 1, Math.round(Y0 + (Y1 - Y0) * t)]))) X1++;
      while(maj(S(t => [Math.round(X0 + (X1 - X0) * t), Y0 - 1]))) Y0--; while(maj(S(t => [Math.round(X0 + (X1 - X0) * t), Y1 + 1]))) Y1++;
      X0 -= 2; Y0 -= 2; X1 += 3; Y1 += 3;   // 2-3 px de marge : l'anticrénelage du bord ne laisse pas de liseré
      return [X0 / FW, Y0 / FH, (X1 - X0) / FW, (Y1 - Y0) / FH].map(v => +v.toFixed(4)); });
  }
  /* « premier plan » (fonds marqués pp) : dans chaque case, ce qui n'est pas vert (ex. le haut d'un cercle qui mord sur la photo) repasse par-dessus la photo.
     Incrustation douce sur le vert pur ; calculée une fois par image. */
  const DESSUS = new WeakMap();
  function dessus(tpl, img){
    if(!tpl || !tpl.pp) return null; if(DESSUS.has(img)) return DESSUS.get(img);
    const W = img.naturalWidth || img.width, H = img.naturalHeight || img.height, c = document.createElement("canvas"); c.width = W; c.height = H; const g = c.getContext("2d", { willReadFrequently: true });
    tpl.slots.forEach(z => { const X = Math.max(0, Math.floor(z[0] * W)), Y = Math.max(0, Math.floor(z[1] * H)), L = Math.min(W - X, Math.ceil(z[2] * W)), Hh = Math.min(H - Y, Math.ceil(z[3] * H)); if(L < 1 || Hh < 1) return;
      g.drawImage(img, X, Y, L, Hh, X, Y, L, Hh); const im = g.getImageData(X, Y, L, Hh), d = im.data;
      for(let i = 0; i < d.length; i += 4){ const v = d[i + 1] - Math.max(d[i], d[i + 2]);   // « verdeur »
        const a = v >= 110 ? 0 : v <= 50 ? 255 : Math.round((110 - v) / 60 * 255); d[i + 3] = a; if(a && a < 255) d[i + 1] = Math.max(d[i], d[i + 2]); }   // bord : on retire le reflet vert
      g.putImageData(im, X, Y); });
    DESSUS.set(img, c); return c;
  }
  function composer(tpl, img, photos){
    if(window.CUBEV && CUBEV.est(tpl)) return CUBEV.composer(tpl, img, photos);   // 📦 cube virtuel : photo ou personnes détourées dans la boîte
    const c = document.createElement("canvas"); c.width = img.naturalWidth; c.height = img.naturalHeight; const g = c.getContext("2d");
    g.drawImage(img, 0, 0);
    tpl.slots.forEach((z, k) => { const p = photos[k % photos.length]; if(!p) return;
      const X = z[0] * c.width, Y = z[1] * c.height, L = z[2] * c.width, Hh = z[3] * c.height, pw = p.naturalWidth || p.width, ph = p.naturalHeight || p.height;
      const s = Math.max(L / pw, Hh / ph), sw = L / s, sh = Hh / s;   // remplir la case, centré
      g.drawImage(p, (pw - sw) / 2, (ph - sh) / 2, sw, sh, X, Y, L, Hh); });
    const dz = dessus(tpl, img); if(dz) g.drawImage(dz, 0, 0);
    return c;
  }
  /* choix des fonds pour un lot de photos : les fonds à plusieurs cases quand il reste assez de photos, sinon un fond à 1 case */
  function repartir(tpls, n){
    const L = (tpls || []).filter(t => t.slots && t.slots.length), res = []; if(!L.length) return res; let i = 0, tour = 0;
    while(i < n){ const reste = n - i, ok = L.filter(t => t.slots.length <= reste); const pool = ok.length ? ok : [L.reduce((a, b) => a.slots.length <= b.slots.length ? a : b)];
      const t = pool[(tour++) % pool.length], k = Math.min(t.slots.length, reste); res.push({ t, de: i, nb: k }); i += k; }
    return res;
  }
  window.TPL = { zones, composer, repartir, dessus };
})();
