/* ✨ Générer un fond photobooth depuis un modèle LumaBooth (Alexis seulement) : l'ancien texte est effacé, celui de l'événement
   est écrit à la place, la case photo devient verte → même fond qu'un import à la main (action tplput).
   Pour un format donné, tous les modèles ont la même géométrie (cases photo, place du texte : médaillon rond, bandeau ou cadre),
   mesurée sur la bibliothèque et notée ci-dessous en pixels du modèle.
     tourne : texte à la verticale dans le modèle ; tout se fait (et se note ici) sur l'image couchée d'un quart de tour, redressée à la fin
     slots : cases photo · rond : médaillon qui mord sur la photo · zones : ancien titre et ancienne 2e ligne · temoin : décor voisin sans texte
     a : angles où son bord se voit hors de la photo
     dedans : son intérieur, repeint s'il laisse voir la photo d'exemple [rayon, demi-largeur testée, puis où prendre la couleur : décalage et hauteur sous la photo, 1 si le bord droit de la photo passe aussi dessous]
     place : où écrire (centre, largeur, hauteur, taille maxi, R = rayon utile d'un médaillon, ligne = réticence à passer à la ligne) · flou : voile « fond uni »
     bords : message promotionnel, [position de son axe, taille des lettres] pour g(auche), d(roite), h(aut), b(as), quand il y a la place */
window.GENTPL = (() => {
  const CDN = "https://lumasoft-op.b-cdn.net/booth_apps/assets/overlays";
  const FORMATS = {
    "4x6-portrait-1photo": { l: "Portrait · 1 photo", W: 1200, H: 1800, slots: [[120, 115, 960, 960]], rond: { x: 600, y: 1375, r: 345, a: [-35, 215] },
      zones: [[320, 1315, 560, 135], [350, 1452, 500, 85]], temoin: [[430, 1230, 340, 80], [430, 1550, 340, 40]],
      place: { x: 600, y: 1420, w: 430, h: 300, px: 104, R: 222 }, flou: [600, 1425, 290, 150],
      bords: { g: [40, 26], d: [1160, 26], h: [38, 26], b: [1764, 26] } },
    "4x6-portrait-1photo-bottom": { l: "Portrait · 1 photo (bas)", W: 1200, H: 1800, slots: [[193, 183, 814, 1264]], rond: { x: 600, y: 1500, r: 270, a: [0, 180], dedans: [212, 120, 92, 70] },
      zones: [[370, 1445, 460, 105], [400, 1562, 400, 66]], temoin: [[480, 1375, 240, 65], [480, 1640, 240, 30]],
      place: { x: 600, y: 1532, w: 340, h: 240, px: 82, R: 176 }, flou: [600, 1530, 230, 120],
      bords: { g: [78, 32], d: [1122, 32], h: [74, 32] } },
    "4x6-landscape-1photo": { l: "Paysage · 1 photo", W: 1800, H: 1200, slots: [[231, 95, 1334, 860]],
      zones: [[640, 1018, 520, 94], [640, 1112, 520, 56]], temoin: [[660, 1002, 480, 14], [660, 1172, 480, 22]],
      place: { x: 900, y: 1092, w: 490, h: 118, px: 84, ligne: .25 }, flou: [900, 1090, 360, 92],
      bords: { g: [94, 34], d: [1706, 34], h: [29, 22], b: [1176, 20] } },
    "4x6-landscape-3photo": { l: "Paysage · 3 photos", W: 1800, H: 1200, slots: [[153, 98, 704, 454], [943, 98, 704, 454], [153, 648, 704, 454]],
      zones: [[1020, 755, 550, 125], [1040, 912, 510, 80]], temoin: [[1060, 728, 470, 26], [1060, 1000, 470, 24]],
      place: { x: 1295, y: 872, w: 455, h: 262, px: 100 }, flou: [1295, 872, 300, 160],
      bords: { g: [68, 32], d: [1734, 32], h: [40, 28], b: [1160, 28] } },
    "4x6-landscape-3photo-vertical": { l: "Paysage · 3 verticales", W: 1800, H: 1200, slots: [[85, 85, 490, 760], [655, 85, 490, 760], [1225, 85, 490, 760]],
      zones: [[370, 910, 1060, 150], [540, 1070, 720, 80]], temoin: [[450, 885, 900, 22], [450, 1155, 900, 30]],
      place: { x: 900, y: 1032, w: 1000, h: 240, px: 130 }, flou: [900, 1030, 620, 165],
      bords: { g: [36, 24], d: [1764, 24], h: [34, 24], b: [1165, 26] } },
    "2x6-strip-2photo-square": { l: "Bandeau · 2 photos", W: 600, H: 1800, slots: [[59, 95, 482, 481], [59, 660, 482, 481]],
      zones: [[60, 1400, 480, 120], [110, 1535, 380, 75]], temoin: [[200, 1325, 200, 60], [200, 1642, 200, 28]],
      place: { x: 300, y: 1495, w: 340, h: 240, px: 82, R: 166 }, flou: [300, 1500, 220, 125],
      bords: { g: [27, 20], d: [573, 20], b: [1757, 22] } },
    "2x6-strip-3photo": { l: "Bandeau · 3 photos", W: 600, H: 1800, slots: [[51, 51, 498, 322], [51, 439, 498, 322], [51, 827, 498, 322]],
      zones: [[60, 1400, 480, 120], [110, 1535, 380, 75]], temoin: [[200, 1325, 200, 60], [200, 1642, 200, 28]],
      place: { x: 300, y: 1495, w: 340, h: 240, px: 82, R: 166 }, flou: [300, 1500, 220, 125],
      bords: { g: [27, 20], d: [573, 20], b: [1757, 22] } },
    "2x6-strip-4photo": { l: "Bandeau · 4 photos", W: 600, H: 1800, slots: [[51, 43, 498, 322], [51, 423, 498, 322], [51, 803, 498, 322], [51, 1183, 498, 322]],
      zones: [[100, 1592, 400, 88], [130, 1682, 340, 46]], temoin: [[140, 1584, 320, 7], [140, 1730, 320, 8]],
      place: { x: 300, y: 1661, w: 320, h: 136, px: 62 }, flou: [300, 1661, 210, 85],
      bords: { g: [27, 20], d: [573, 20] } },
    "4x6-portrait-3photo": { l: "Portrait · 3 photos", tourne: 1, W: 1800, H: 1200, slots: [[1235, 257, 443, 686], [698, 257, 443, 686], [161, 257, 443, 686]],
      zones: [[620, 985, 610, 115], [740, 1105, 360, 75]], temoin: [[1240, 1000, 70, 150], [530, 1000, 70, 150]],
      place: { x: 922, y: 1083, w: 900, h: 190, px: 112 }, flou: [922, 1083, 480, 108],
      bords: { g: [118, 34], h: [1750, 30], b: [68, 32] } },
    "square-1photo": { l: "Carré · 1 photo", W: 1200, H: 1200, slots: [[88, 83, 1016, 1016]], rond: { x: 990, y: 988, r: 192, jeu: 9, a: [-50, 140], dedans: [146, 55, 8, 14, 1] },
      zones: [[825, 940, 330, 88], [870, 1058, 240, 48]], temoin: [[910, 900, 160, 38], [930, 1110, 120, 12]],
      place: { x: 990, y: 1008, w: 230, h: 168, px: 60, R: 118 }, flou: [990, 1010, 155, 90],
      bords: { g: [46, 24], d: [1154, 24], h: [42, 24] } } };
  const PROMO = "Offert par Alexis Événementiel - 06-18-85-58-92", BORDS = { g: "Gauche", d: "Droite", h: "Haut", b: "Bas" };
  const POLICES = { chic: { l: "Élégante", f: "Playfair Display", w: 600 }, manus: { l: "Manuscrite", f: "Great Vibes", w: 400, k: 1.25, bas: .3 }, moderne: { l: "Moderne", f: "Montserrat", w: 600, k: .85 },
    retro: { l: "Rétro", f: "Lobster", w: 400, k: 1.05 }, ludique: { l: "Ludique", f: "Fredoka", w: 600 }, danse: { l: "Dansante", f: "Dancing Script", w: 600, k: 1.15 } };
  const POLICE2 = "Montserrat";
  const possible = code => !code || !!FORMATS[code];   // sans code : le thème entier, tous les formats sont proposés

  const lireImage = async url => { const im = new Image(); im.crossOrigin = "anonymous"; im.src = url; await im.decode(); return im; };
  const polices = () => { if(!document.getElementById("gtpol")) document.head.appendChild(Object.assign(document.createElement("link"), { id: "gtpol", rel: "stylesheet",
      href: "https://fonts.googleapis.com/css2?family=Dancing+Script:wght@600&family=Fredoka:wght@600&family=Great+Vibes&family=Lobster&family=Montserrat:wght@500;600&family=Playfair+Display:wght@600&display=swap" })); };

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
    /* fond presque uni : sa couleur, à peine différente autour des lettres, ne doit pas être prise pour celle du texte */
    const ma = t.indexOf(Math.max(...t)), pres = i => t[ma] > aire * .25 && (Math.abs((i >> 8) - (ma >> 8)) + Math.abs((i >> 4 & 15) - (ma >> 4 & 15)) + Math.abs((i & 15) - (ma & 15))) * 16 < 70;
    let best = 0, bv = -1; for(let i = 0; i < 4096; i++){ if(pres(i)) continue; const v = n[i] - t[i] * W * H / aire; if(v > bv){ bv = v; best = i; } }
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
  /* décor de la même couleur que le texte (feux d'artifice, paillettes) : on repère les lettres, des taches d'un seul tenant faites surtout de la couleur
     exacte du texte, et on n'efface que dans leur cadre, élargi à l'identique des deux côtés puisque le texte est centré. Pas assez de lettres sûres : toute la zone. */
  function cadrer(d, W, H, M0, c, z, B){
    const vu = new Uint8Array(W * H), P = [], L = [], xm = B + z[2] / 2; let dx = 0, y0 = H, y1 = 0;
    for(let i = 0; i < W * H; i++) if(M0[i] && !vu[i]){ let k = 0, pur = 0, a = W, b = 0, e = H, f = 0; P.length = 0; P.push(i); vu[i] = 1;
      while(P.length){ const q = P.pop(), x = q % W, y = (q - x) / W; k++; if(ecart(d, q * 4, ...c) < 45) pur++; a = Math.min(a, x); b = Math.max(b, x); e = Math.min(e, y); f = Math.max(f, y);
        for(let v = -1; v <= 1; v++) for(let u = -1; u <= 1; u++){ const X = x + u, Y = y + v, j = Y * W + X; if(X >= 0 && Y >= 0 && X < W && Y < H && M0[j] && !vu[j]){ vu[j] = 1; P.push(j); } } }
      const bord = a <= B || b >= B + z[2] - 1 || e <= B || f >= B + z[3] - 1;
      if(k < 25 || f - e < 7 || pur < k * (bord ? .55 : .35)) continue;
      L.push([a, b, e, f]); }
    /* une lettre a des voisines sur la même ligne ; une étincelle isolée au-dessus ou au-dessous n'en est pas une */
    const N = L.filter(l => L.filter(o => o !== l && Math.min(o[3], l[3]) - Math.max(o[2], l[2]) > (l[3] - l[2]) / 2).length > 2);
    if(N.length < 4) return; N.forEach(([a, b, e, f]) => { dx = Math.max(dx, xm - a, b - xm); y0 = Math.min(y0, e); y1 = Math.max(y1, f); }); const m = 14; dx += m; y0 -= m; y1 += m;
    for(let y = 0; y < H; y++) for(let x = 0; x < W; x++) if(Math.abs(x - xm) > dx || y < y0 || y > y1) M0[y * W + x] = 0; }
  function effacer(g, z, c){
    const B = 40, X = z[0] - B, Y = z[1] - B, W = z[2] + 2 * B, H = Math.min(z[3] + 2 * B, g.canvas.height - Y), im = g.getImageData(X, Y, W, H), d = im.data, m = moyenne(d, W, H, 28), M0 = new Uint8Array(W * H), M = new Uint8Array(W * H);
    const dans = f => { for(let y = B; y < B + z[3] && y < H; y++) for(let x = B; x < B + z[2]; x++) f(y * W + x, x, y); };
    dans(i => { const e = ecart(d, i * 4, ...c); if(e < 110 && e < ecart(d, i * 4, m[i * 3], m[i * 3 + 1], m[i * 3 + 2]) + 40) M0[i] = 1; });
    cadrer(d, W, H, M0, c, z, B);
    /* traits fins adoucis (la couleur est un mélange fond + texte) : gardés seulement s'ils touchent presque le texte déjà repéré */
    const S = new Int32Array((W + 1) * (H + 1)); for(let y = 0; y < H; y++) for(let x = 0; x < W; x++) S[(y + 1) * (W + 1) + x + 1] = M0[y * W + x] + S[y * (W + 1) + x + 1] + S[(y + 1) * (W + 1) + x] - S[y * (W + 1) + x];
    const V = 22; dans((i, x, y) => { if(M0[i]) return; const a = Math.max(0, x - V), b = Math.min(W, x + V), e = Math.max(0, y - V), f = Math.min(H, y + V); if(S[f * (W + 1) + b] - S[e * (W + 1) + b] - S[f * (W + 1) + a] + S[e * (W + 1) + a] < 25) return;
      let pn = 0, nn = 0; for(let k = 0; k < 3; k++){ const u = c[k] - m[i * 3 + k]; pn += (d[i * 4 + k] - m[i * 3 + k]) * u; nn += u * u; } const t = nn ? pn / nn : 0; if(t < .28) return;
      let r = 0; for(let k = 0; k < 3; k++) r += Math.abs(d[i * 4 + k] - m[i * 3 + k] - t * (c[k] - m[i * 3 + k])); if(r < 60) M0[i] = 1; });
    const R = 5; for(let y = 0; y < H; y++) for(let x = 0; x < W; x++) if(M0[y * W + x]) for(let j = -R; j <= R; j++) for(let k = -R; k <= R; k++) if(j * j + k * k <= R * R + 2){ const a = y + j, b = x + k; if(a >= 0 && b >= 0 && a < H && b < W) M[a * W + b] = 1; }
    combler(d, W, H, M); g.putImageData(im, X, Y); }

  /* bord exact du médaillon (portrait) : le cercle où l'image change le plus, mesuré sous la case photo */
  function medaillon(g, F){
    const { x, y, r, a: A } = F.rond, d = g.getImageData(0, 0, F.W, F.H).data, L = (a, b) => { const i = (Math.min(F.H - 1, Math.round(b)) * F.W + Math.min(F.W - 1, Math.round(a))) * 4; return d[i] + d[i + 1] + d[i + 2]; };
    const N = []; let bv = 0;
    for(let cy = y - 10; cy <= y + 10; cy += 2) for(let rr = r - (F.rond.jeu || 18); rr <= r + (F.rond.jeu || 14); rr++){ let s = 0; for(let a = A[0]; a <= A[1]; a += 4){ const u = Math.cos(a * Math.PI / 180), v = Math.sin(a * Math.PI / 180); s += Math.min(150, Math.abs(L(x + (rr + 3) * u, cy + (rr + 3) * v) - L(x + (rr - 3) * u, cy + (rr - 3) * v))); }
      N.push({ s, x, y: cy, r: rr }); bv = Math.max(bv, s); }
    return N.filter(n => n.s >= bv * .75).sort((a, b) => b.r - a.r || b.s - a.s)[0]; }   // l'anneau a souvent plusieurs filets : on veut le bord extérieur

  const moy = (g, x, y, w, h) => { const d = g.getImageData(Math.round(x), Math.round(y), Math.round(w), Math.round(h)).data, s = [0, 0, 0]; for(let i = 0; i < d.length; i += 4) for(let k = 0; k < 3; k++) s[k] += d[i + k]; return s.map(v => v * 4 / d.length); };
  const lum = c => c.map(v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }).reduce((n, v, i) => n + v * [.2126, .7152, .0722][i], 0);
  /* ---- ❄️ « Nuit de Noël » : notre propre modèle, dessiné (album/nuit-noel.js), assorti au cube. Mêmes formats que les modèles de la bibliothèque.
     z : là où se voit le paysage [x, y, l, h], pour l'image redressée ; place, slots : à la place de ceux du format quand il n'y a pas de médaillon ---- */
  const NUIT = "ae-nuit-de-noel", NUITS = {
    "4x6-portrait-1photo": { z: [0, 1075, 1200, 725], place: { x: 600, y: 1290, w: 690, h: 300, px: 160 }, ruban: [300, 850, 1560, 24, 32], grand: 480 },
    "4x6-portrait-1photo-bottom": { z: [0, 1447, 1200, 353], place: { x: 600, y: 1572, w: 660, h: 190, px: 120 }, ruban: [330, 870, 1716, 12, 20], grand: 400 },
    "4x6-landscape-1photo": { z: [0, 955, 1800, 245], place: { x: 900, y: 1052, w: 800, h: 142, px: 100, ligne: .25 }, ruban: [520, 1280, 1157, 9, 15], grand: 470 },
    "4x6-landscape-3photo": { z: [870, 600, 930, 600], place: { x: 1295, y: 790, w: 620, h: 250, px: 130 }, ruban: [1120, 1470, 985, 14, 20] },
    "4x6-landscape-3photo-vertical": { z: [0, 845, 1800, 355], place: { x: 900, y: 985, w: 1000, h: 210, px: 140 }, ruban: [480, 1320, 1130, 14, 22], grand: 330 },
    "2x6-strip-2photo-square": { z: [0, 1141, 600, 659], place: { x: 300, y: 1330, w: 480, h: 260, px: 110 }, ruban: [170, 430, 1520, 12, 15] },
    "2x6-strip-3photo": { z: [0, 1149, 600, 651], place: { x: 300, y: 1330, w: 480, h: 260, px: 110 }, ruban: [170, 430, 1520, 12, 15] },
    "2x6-strip-4photo": { z: [0, 1505, 600, 295], place: { x: 300, y: 1600, w: 440, h: 130, px: 76 } },
    "4x6-portrait-3photo": { z: [0, 1560, 1200, 240] },
    "square-1photo": { z: [0, 1000, 1200, 200], slots: [[120, 46, 960, 960]], place: { x: 600, y: 1096, w: 640, h: 140, px: 96, ligne: .25 } } };
  function nuit(code){
    const F0 = FORMATS[code], X = NUITS[code], F = { ...F0, ...(X.slots ? { slots: X.slots } : {}), ...(X.place ? { place: X.place, flou: [X.place.x, X.place.y, X.place.w * .6, X.place.h * .6] } : {}) }, W = F.tourne ? F.H : F.W, H = F.tourne ? F.W : F.H, c = document.createElement("canvas"); delete F.rond; c.width = W; c.height = H;
    const g = c.getContext("2d"), N = NUITNOEL, r = (n => () => (n = (n * 16807) % 2147483647) / 2147483647)(5801), [zx, zy, zw, zh] = X.z, m = Math.min(W, H), cs = casesDe(F).map(([x, y, w, h]) => [x * W, y * H, w * W, h * H]), P = F.tourne ? null : F.place, txt = P ? [P.x - P.w / 2, P.y - P.h / 2, P.w, P.h] : [985, 400, 215, 960], sol = H - Math.min(zh * .17, 120);
    N.ciel(g, W, H, r, H); N.lueur(g, zx + zw / 2, sol, zw * .5, "#7fb4f5", .25);
    /* forêt au loin, puis neige ; les grands sapins restent de part et d'autre du texte */
    const loin = Math.min(zh * .3, 190), cote = P ? Math.max(70, P.x - P.w / 2 - zx) : zw * .4; for(let i = 0; i < 20; i++){ const x = zx + zw * (i + r() * .6) / 19.5, milieu = P && Math.abs(x - P.x) < P.w * .52; g.globalAlpha = .75; N.sapin(g, x, sol + zh * .04, loin * (milieu ? .4 : .8) * (.7 + r() * .5), r, { f: "#1b4680", s: "#123566", neige: .15 }); } g.globalAlpha = 1;
    N.neige(g, W, H, sol, r); const grand = X.grand || Math.min(zh * .8, cote * 2.5, m * .5), b = H - (H - sol) * .3; N.sapin(g, zx + grand * .2, b, grand, r); N.sapin(g, zx + grand * .5, b + (H - b) * .3, grand * .55, r); N.sapin(g, zx + zw - grand * .1, b - (H - sol) * .3, grand * .7, r); N.illumine(g, zx + zw - grand * .36, b, grand * .92, r);
    if(X.ruban){ const [x0, x1, y, a, e] = X.ruban, x = (x0 + x1) / 2; N.ruban(g, x0, x1, y, a, e); g.save(); g.translate(x, y); N.lueur(g, 0, 0, e * 3.4, "#0a2358", .9); N.flocon(g, e * 2.3, 0, "#f4f8fd"); g.restore(); }
    N.semis(g, W, H, 60, m * .012, m * .04, r, [...cs, txt, ...(X.ruban ? [[X.ruban[0], X.ruban[2] - X.ruban[4] * 3, X.ruban[1] - X.ruban[0], X.ruban[4] * 6]] : []), [zx + zw - grand * .8, sol - grand, grand * .8, grand + H]], sol - zh * .1); N.chute(g, 0, 0, W, H, 260, Math.max(W, H), r);
    /* filet d'argent autour des photos */
    const e = Math.max(4, m * .006); cs.forEach(([x, y, w, h]) => { g.save(); g.shadowColor = "rgba(0,0,20,.55)"; g.shadowBlur = e * 3; const d = g.createLinearGradient(x, y, x + w, y + h); ["#ffffff", "#9fb0c6", "#f2f6fb", "#8fa2bb", "#ffffff"].forEach((k, i) => d.addColorStop(i / 4, k)); g.fillStyle = d; g.fillRect(x - e, y - e, w + 2 * e, h + 2 * e); g.restore(); const q = g.createLinearGradient(0, y, 0, y + h); q.addColorStop(0, "#c9d6e6"); q.addColorStop(1, "#8ea3bf"); g.fillStyle = q; g.fillRect(x, y, w, h); });
    return { F, im: c }; }

  /* prépare un modèle : image d'origine, version sans texte, couleurs du texte, médaillon */
  async function preparer(slug, code){
    if(slug === NUIT && !window.NUITNOEL) await import("/album/nuit-noel.js?v=2"); const N = slug === NUIT && nuit(code), F = N ? N.F : FORMATS[code], im = N ? N.im : await lireImage(CDN + "/" + encodeURIComponent(slug) + "/photo-layout-" + code + "_preview.jpg");
    const c = document.createElement("canvas"); c.width = F.W; c.height = F.H; const g = c.getContext("2d", { willReadFrequently: true }); if(F.tourne){ g.translate(F.W, 0); g.rotate(Math.PI / 2); g.drawImage(im, 0, 0, F.H, F.W); g.setTransform(1, 0, 0, 1, 0, 0); } else g.drawImage(im, 0, 0, F.W, F.H);
    if(N) return { F, code, slug, net: c, coul: [[255, 255, 255], [226, 236, 248]], rond: null, vus: [] };
    const T = F.zones.map((z, i) => couleurTexte(g, i ? [Math.round(z[0] + z[2] * .2), z[1], Math.round(z[2] * .6), z[3]] : z, F.temoin)), rond = F.rond ? medaillon(g, F) : null;
    if(T[1].sur < .008) T[1] = T[0];
    F.zones.forEach((z, i) => effacer(g, z, T[i].c));
    /* médaillon transparent posé sur la photo : on verrait la photo d'exemple au travers → intérieur repeint de sa couleur */
    if(rond && F.rond.dedans){ const [R, l, dy, h, dr] = F.rond.dedans, b = F.slots[0][1] + F.slots[0][3] - 2, L = y => moy(g, rond.x - l, y, 2 * l, 3), ec = (u, v) => u.reduce((n, k, i) => n + Math.abs(k - v[i]), 0), e = F.slots[0][0] + F.slots[0][2] - 2, C = x => moy(g, x, rond.y - 75, 3, 40);
      if(ec(L(b - 9), L(b + 7)) > 60 || dr && ec(C(e - 9), C(e + 7)) > 36){ const f = moy(g, rond.x - l * .75, b + dy, l * 1.5, h).map(Math.round).join(","), gr = g.createRadialGradient(rond.x, rond.y, R * .9, rond.x, rond.y, R); gr.addColorStop(0, `rgb(${f})`); gr.addColorStop(1, `rgba(${f},0)`); g.fillStyle = gr; g.beginPath(); g.arc(rond.x, rond.y, R, 0, 7); g.fill(); } }
    /* texte trop pâle sur ce fond (certains modèles) : on prend la couleur la plus lisible */
    const A = F.place, fond = lum(moy(g, A.x - 150, A.y - A.h / 3, 300, A.h * .66)), lit = c => { const a = lum(c); return (Math.max(a, fond) + .05) / (Math.min(a, fond) + .05); };
    const coul = T.map(t => lit(t.c) >= 2.4 ? t.c : T.map(u => u.c).concat([[30, 26, 24], [255, 255, 255]]).find(u => lit(u) >= 4) || t.c);
    return { F, code, slug, net: c, coul, rond, vus: T }; }

  /* dessine le fond. o = { texte, police, coul (facultatif), fort, vert } ; vert : case photo prête pour l'import, sinon la photo d'exemple reste (aperçu) */
  function dessiner(P, o){
    const { F } = P, c = document.createElement("canvas"); c.width = F.W; c.height = F.H; const g = c.getContext("2d"); g.drawImage(P.net, 0, 0);
    if(o.fort){   /* voile doux de la couleur du fond, pour les décors chargés */
      const [x, y, rx, ry] = F.flou, k = moy(P.net.getContext("2d"), x - rx * .7, y - ry * .7, rx * 1.4, ry * 1.4).map(Math.round).join(","); g.save(); g.translate(x, y); g.scale(1, ry / rx); const gr = g.createRadialGradient(0, 0, 0, 0, 0, rx); gr.addColorStop(0, `rgba(${k},.97)`); gr.addColorStop(.75, `rgba(${k},.94)`); gr.addColorStop(1, `rgba(${k},0)`); g.fillStyle = gr; g.fillRect(-rx, -rx, 2 * rx, 2 * rx); g.restore(); }
    ecrire(g, P, o); if(o.promo) promo(g, P, o);
    if(!o.vert) F.slots.forEach(z => { g.save(); g.beginPath(); g.rect(...z); g.clip(); if(P.rond){ g.beginPath(); g.rect(0, 0, F.W, F.H); g.arc(P.rond.x, P.rond.y, P.rond.r, 0, 7); g.clip("evenodd"); } g.drawImage(P.net, 0, 0); g.restore(); });   // aperçu fidèle : la photo passe par-dessus un texte trop grand
    if(o.vert) F.slots.forEach(([x, y, w, h]) => { const im = g.getImageData(x, y, w, h), d = im.data, Q = P.rond;
      for(let b = 0; b < h; b++) for(let a = 0; a < w; a++){ const i = (b * w + a) * 4;
        if(Q && (x + a - Q.x) ** 2 + (y + b - Q.y) ** 2 < Q.r * Q.r) d[i + 1] = Math.min(d[i + 1], Math.max(d[i], d[i + 2]) + 45);   // médaillon : reste par-dessus la photo (ses verts ne doivent pas être pris pour la case)
        else { d[i] = d[i + 2] = 0; d[i + 1] = 255; } }
      g.putImageData(im, x, y); });
    if(!F.tourne) return c;
    const t = document.createElement("canvas"), k = t.getContext("2d"); t.width = F.H; t.height = F.W; k.translate(0, F.W); k.rotate(-Math.PI / 2); k.drawImage(c, 0, 0); return t; }
  /* cases photo du fond fini, en fractions de l'image redressée */
  const casesDe = F => F.slots.map(([x, y, w, h]) => (F.tourne ? [y / F.H, (F.W - x - w) / F.W, h / F.H, w / F.W] : [x / F.W, y / F.H, w / F.W, h / F.H]).map(v => +v.toFixed(4)));
  /* mise en ligne automatique : toutes les coupures possibles entre les mots (1 à 3 lignes) sont essayées, on garde celle qui permet
     les plus grandes lettres dans la place du format. Un retour à la ligne tapé à la main est respecté. */
  function coupures(t){ const L = t.split("\n").map(x => x.trim()).filter(Boolean); if(L.length > 1) return [L]; const m = (L[0] || "").replace(/\s+([!?:;»]+)/g, "\u00a0$1").replace(/«\s+/g, "«\u00a0").split(/[ \t]+/), out = [[m.join(" ")]];
    for(let a = 1; a < m.length; a++){ out.push([m.slice(0, a).join(" "), m.slice(a).join(" ")]); for(let b = a + 1; b < m.length; b++) out.push([m.slice(0, a).join(" "), m.slice(a, b).join(" "), m.slice(b).join(" ")]); }
    return out; }
  function miseEnLigne(g, F, t, s, pol, pol2){
    const A = F.place, IL = 1.12, k = pol.k || 1, larg = (x, p) => { g.font = p.w + " 100px '" + p.f + "'"; return g.measureText(x).width / 100; }, P2 = pol2 || { f: POLICE2, w: 500 }, k2 = P2.k || 1, l2 = s ? larg(s, P2) : 0; let best = null;
    coupures(t).forEach(L => { const w = L.map(x => larg(x, pol));
      for(let px = A.px; px >= 14; px -= 2){ const pt = px * k, ps = s ? Math.max(Math.min(px * .46, A.px * .42), Math.min(30, A.px * .4)) : 0, ht = px * IL * L.length, sup = s ? px * (pol.bas || 0) : 0, H = ht + sup + (s ? ps * 1.5 : 0); if(H > A.h) continue;
        const R = L.map((x, i) => ({ t: x, p: pol, px: pt, w: w[i] * pt, y: -H / 2 + px * IL * (i + .5) })); if(s) R.push({ t: s, p: P2, px: ps * k2, w: l2 * ps * k2, y: -H / 2 + ht + sup + ps * .95, s: 1 });
        const tient = r => { const max = A.R ? 2 * Math.sqrt(Math.max(0, A.R ** 2 - (Math.abs(r.y) + r.px * .3) ** 2)) : A.w; if(r.w <= max) return true; if(!r.s || max < 80) return false; r.px *= max / r.w; return r.px >= 18; };
        if(!R.every(tient)) continue; const note = px * (1 - (A.ligne || .07) * (L.length - 1) - .12 * L.slice(0, -1).filter(x => /(^|\s)(\d+|l[ea]s?|d[eu]s?|et|à|au|aux|en|un|une|&)$/i.test(x)).length);   // on évite de couper « 40 / ans » ou « de / Julie »
        if(!best || note > best.note) best = { note, R }; break; } });
    return best ? best.R : []; }
  function ecrire(g, P, o){
    const { F } = P, pol = o.pol || POLICES[o.police] || POLICES.chic, [t, s] = couper(o.texte); g.textAlign = "center"; g.textBaseline = "alphabetic"; if(!t) return;
    const A = F.place, zt = o.zt || 1, zs = o.zs || 1, R = miseEnLigne(g, F, t, s, pol, o.pol2); if(!R.length) return;
    /* tailles réglées à la main (zt : titre, zs : petite ligne) : les lignes s'écartent d'autant, autour du même centre */
    const T = R.filter(r => !r.s), S = R.find(r => r.s), il = (T[1] ? T[1].y - T[0].y : T[0].px / (pol.k || 1) * 1.12) * zt, ec = S ? (S.y - T[T.length - 1].y - S.px * .95 - il / zt / 2) * zt : 0, max = F.W * .94;
    R.forEach(r => { const z = r.s ? zs : zt, k = Math.min(1, max / (r.w * z)); r.px *= z * k; });
    const H = il * T.length + (S ? ec + S.px * 1.5 : 0); T.forEach((r, i) => r.y = -H / 2 + il * (i + .5)); if(S) S.y = -H / 2 + il * T.length + ec + S.px * .95;
    const bas = o.promo && !F.tourne && bordDe(F, o.bord) === "b" ? axePromo(F, "b", F.bords.b[1] * (o.zp || 1)) - F.bords.b[1] * (o.zp || 1) - 4 : F.H - 14, y0 = Math.min(A.y, bas - H / 2);   // ne déborde ni en bas, ni sur le message promotionnel
    R.forEach(r => { g.font = r.p.w + " " + r.px + "px '" + r.p.f + "'"; g.fillStyle = o.coul || `rgb(${P.coul[r.s ? 1 : 0].join(",")})`; const y = y0 + r.y + r.px * .34; if(o.peint) o.peint(g, r, A.x, y); else g.fillText(r.t, A.x, y); }); }   // peint : couleur et effets à soi (themes.js)
  /* message promotionnel le long d'un bord, sur une pastille claire ou sombre selon le décor : toujours lisible */
  const bordDe = (F, b) => F.bords[b] ? b : "g";
  /* axe de la pastille : ramené dans la partie qui sort sur le papier. La DNP rogne les bords : sur une bande 2x6, environ 43 px en haut et en bas
     (mesuré le 28/12 : message coupé en deux) et 12 px sur les côtés ; sur un 10x15, une vingtaine de px partout. Le carré sort entier. */
  function axePromo(F, b, px){ const cote = b === "g" || b === "d", D = cote !== !!F.tourne ? F.W : F.H, e = px * .85, m = F.W === F.H ? 6 : F.W === 600 ? (cote ? 14 : 58) : 36;
    return Math.max(e + m, Math.min(D - e - m, F.bords[b][0])); }
  function promo(g, P, o){
    const { F } = P, t = String(o.promo).trim(), b = bordDe(F, o.bord), vert = (b === "g" || b === "d") !== !!F.tourne, base = F.bords[b][1], L = vert ? F.H : F.W; if(!t) return;
    let px = base * (o.zp || 1); g.save(); g.font = "600 " + px + "px '" + POLICE2 + "'"; let w = g.measureText(t).width; const max = L - 90 - px; if(w > max){ px *= max / w; w = max; g.font = "600 " + px + "px '" + POLICE2 + "'"; }
    const c = axePromo(F, b, px), e = px * .85, clair = lum(vert ? moy(P.net.getContext("2d"), Math.max(0, c - 12), L / 2 - w / 2, 24, w) : moy(P.net.getContext("2d"), L / 2 - w / 2, Math.max(0, c - 12), w, 24)) > .35;
    g.translate(vert ? c : L / 2, vert ? L / 2 : c); if(vert) g.rotate(b === "g" && !F.tourne ? -Math.PI / 2 : Math.PI / 2);
    const l = w + px * 1.4; g.fillStyle = clair ? "rgba(255,255,255,.78)" : "rgba(0,0,0,.6)"; g.beginPath(); g.moveTo(-l / 2 + e, -e); g.arcTo(l / 2, -e, l / 2, e, e); g.arcTo(l / 2, e, -l / 2, e, e); g.arcTo(-l / 2, e, -l / 2, -e, e); g.arcTo(-l / 2, -e, l / 2, -e, e); g.closePath(); g.fill();
    g.fillStyle = clair ? "#1e1a18" : "#fff"; g.textAlign = "center"; g.textBaseline = "alphabetic"; g.fillText(t, 0, px * .35); g.restore(); }
  /* « titre · suite » → grand titre et petite ligne ; une date en fin de texte devient aussi la petite ligne */
  function couper(x){ x = String(x || "").trim(); const L = x.split(/[^\S\n]*(?:·|\||•)[^\S\n]*/).filter(y => y.trim()); if(L.length > 1) return [L[0], L.slice(1).join(" · ").replace(/\s+/g, " ")];
    const m = x.match(/^([\s\S]*?)[\s,–—-]+((?:le\s+)?\d{1,2}(?:[./]\d{1,2}[./]| \S+ )\d{2,4})$/i); return m && m[1].trim() ? [m[1].trim(), m[2]] : [x, ""]; }
  /* texte de départ : celui du client, tel quel ; sinon le titre et la date de la fiche */
  function texteDepart(j){ const f = j.fiche || {}, dt = String(f.date || "").slice(0, 10).split("-"), t = String((j.rep || {}).pb_texte || "").trim();
    return t || [f.titre || f.prenoms || "", dt.length === 3 ? dt.reverse().join(".") : ""].filter(Boolean).join(" · "); }
  const policeDepart = j => { const f = j.fiche || {}, t = (f.type || "") + " " + (f.titre || ""), a = window.OPTIONS ? OPTIONS.ages(j) : []; return /mariage/i.test(t) ? "manus" : /bapt/i.test(t) || a.length && Math.min(...a) < 13 ? "ludique" : /entreprise/i.test(t) ? "moderne" : /comit|sbk|salsa/i.test(t) ? "retro" : "chic"; };

  /* réglage du message promotionnel : gardé sur l'appareil, repris d'une soirée à l'autre */
  const promoLu = () => { try{ return JSON.parse(localStorage.getItem("gt_promo")) || {}; }catch(e){ return {}; } };
  const promoGarde = m => { try{ localStorage.setItem("gt_promo", JSON.stringify(m)); }catch(e){} };

  /* écran plein : aperçu, texte, police, couleur, puis « Enregistrer » → fini(tpl) reçoit la liste des fonds à jour.
     opt (reprise d'un autre événement) : regl = réglages de départ, rang = « 2 sur 3 », suite(réglages) appelé après l'enregistrement, suite(null) si on ferme */
  function ouvrir(E, j, t, fini, opt){
    opt = opt || {}; const G0 = opt.regl || {};
    polices(); const o = { texte: G0.texte || texteDepart(j), police: POLICES[G0.police] ? G0.police : t.slug === NUIT ? "danse" : policeDepart(j), coul: G0.coul || "", fort: !!G0.fort, zt: +G0.zt || 1, zs: +G0.zs || 1 }; let code = FORMATS[t.f] ? t.f : "4x6-portrait-1photo", P = null, tour = 0;
    const m = Object.assign({ on: false, t: PROMO, bord: "g", z: 1 }, promoLu(), G0.promo || {}), avecPromo = () => Object.assign({}, o, m.on ? { promo: m.t, bord: m.bord, zp: m.z } : {});
    const taille = (id, l, v) => `<div class="row" style="flex-wrap:nowrap;margin-top:8px"><label for="${id}" style="flex:0 0 104px;font-size:14px">${l}</label><input type="range" id="${id}" min="50" max="250" step="5" value="${v * 100}" style="flex:1;min-width:0;height:44px;padding:0"><output for="${id}" style="flex:0 0 52px;text-align:right;font-size:14px">${Math.round(v * 100)} %</output></div>`;
    const ov = document.createElement("div"); ov.style.cssText = "position:fixed;inset:0;z-index:80;background:var(--bg);overflow:auto"; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-label", "Générer le fond");
    const chips = (n, L, v) => `<div class="chips">${L.map(([k, l]) => `<label class="chip${k === v ? " on" : ""}"><input type="radio" name="${n}" value="${k}"${k === v ? " checked" : ""}> ${l}</label>`).join("")}</div>`;
    ov.innerHTML = `<div class="row" style="position:sticky;top:0;z-index:2;justify-content:space-between;flex-wrap:nowrap;padding:8px 14px;border-bottom:1px solid var(--line);background:var(--card)"><small>✨ ${opt.rang ? opt.rang + " · " : ""}${E.esc(t.name)}</small><button class="btn sm" data-x="1">Fermer</button></div>
      <div style="max-width:620px;margin:0 auto;padding:14px"><div class="card priv"><div data-ap="1" style="position:sticky;z-index:1;min-height:120px;text-align:center;background:var(--card);margin:0 -8px;padding:8px;border-radius:0 0 12px 12px"></div>
        <div style="margin-top:12px">${chips("gtf", Object.entries(FORMATS).map(([k, F]) => [k, F.l]), code)}</div>
        <label class="f" for="gt1">Le texte</label><textarea id="gt1" rows="2" maxlength="120">${E.esc(o.texte)}</textarea>
        <small style="display:block;color:var(--soft)">Réparti tout seul sur une ou plusieurs lignes selon la place. « · » met la suite en petit dessous ; un retour à la ligne force la coupure.</small>
        <label class="f">Taille</label>${taille("gtz", "Titre", o.zt)}${taille("gts", "Petite ligne", o.zs)}<button class="btn sm" data-ta="1" style="margin-top:6px">Tailles automatiques</button>
        <label class="f">Écriture</label>${chips("gtp", Object.entries(POLICES).map(([k, p]) => [k, `<span style="font-family:'${p.f}';font-size:17px">${p.l}</span>`]), o.police)}
        <label class="f" for="gtc">Couleur du texte</label><div class="row"><input type="color" id="gtc" style="width:64px;height:44px;padding:4px"><button class="btn sm" data-co="1">Couleur du modèle</button></div>
        <label class="chip${o.fort ? " on" : ""}" style="margin-top:12px"><input type="checkbox" id="gtv"${o.fort ? " checked" : ""}> Fond uni derrière le texte (si l'ancien se voit encore)</label>
        <div style="border-top:1px solid var(--line);margin-top:16px;padding-top:12px"><label class="chip${m.on ? " on" : ""}"><input type="checkbox" id="gtm"${m.on ? " checked" : ""}> 📣 Message promotionnel sur un bord</label>
          <div data-pr="1"${m.on ? "" : " hidden"}><label class="f" for="gtmt">Le message</label><input id="gtmt" maxlength="90" value="${E.esc(m.t)}"><label class="f">Emplacement</label>${chips("gtb", Object.entries(BORDS), m.bord)}${taille("gtmz", "Taille", m.z)}
            <small style="display:block;color:var(--soft)">Gardé pour les prochaines soirées, sur cet appareil.</small></div></div>
        <button class="btn pri" data-ok="1" style="width:100%;margin-top:14px" disabled>✓ Enregistrer dans les fonds de la soirée</button><small data-st="1" style="display:block;margin-top:8px;color:var(--soft)" aria-live="polite"></small></div></div>`;
    const q = s => ov.querySelector(s), ok = q("[data-ok]"), st = q("[data-st]"), ap = q("[data-ap]"), hex = c => "#" + c.map(v => v.toString(16).padStart(2, "0")).join("");
    /* la feuille des polices peut arriver après le premier aperçu : on attend (2,5 s au plus) que l'écriture soit vraiment là */
    const prete = async () => { const fin = Date.now() + 2500; for(;;){ const r = await ecritures(); if(!r || r.every(x => x.length) || Date.now() > fin) return; await new Promise(x => setTimeout(x, 120)); } }, ecritures = () => Promise.all([document.fonts.load(POLICES[o.police].w + " 40px '" + POLICES[o.police].f + "'", o.texte || "A"), document.fonts.load("500 40px '" + POLICE2 + "'", o.texte || "A"), document.fonts.load("600 40px '" + POLICE2 + "'", m.t || "A")]).catch(() => {});
    const montrer = async () => { const n = ++tour; await prete(); if(n !== tour || !P) return; const c = dessiner(P, avecPromo()); c.style.cssText = "max-width:100%;max-height:42vh;border-radius:8px;vertical-align:top"; ap.replaceChildren(c); q("#gtc").value = o.coul || hex(P.coul[0]); };
    /* bords sans place dans ce format : cachés ; si c'était le choix, le message passe à gauche */
    const bordsVus = () => ov.querySelectorAll('[name="gtb"]').forEach(r => { r.closest(".chip").style.display = P.F.bords[r.value] ? "" : "none"; r.checked = r.value === bordDe(P.F, m.bord); r.closest(".chip").classList.toggle("on", r.checked); });
    const charger = async () => { const voulu = code; P = null; ok.disabled = true; st.textContent = ""; ap.innerHTML = "<p class='sub'>⏳ Préparation du modèle…</p>";
      try{ const p = await preparer(t.slug, voulu); if(voulu !== code) return; P = p; ok.disabled = false; bordsVus(); montrer(); }catch(err){ if(voulu === code) ap.innerHTML = "<p class='sub'>Ce modèle n'existe pas dans ce format, ou n'a pas pu être chargé.</p>"; } };
    const regl = () => ({ ...o, promo: { on: m.on, t: m.t, bord: m.bord, z: m.z } });   // gardés avec le fond, pour le refaire à l'identique avec un autre texte
    const fermer = () => { ov.remove(); document.body.style.overflow = ""; };
    ov.oninput = e => { const x = e.target; if(x.id === "gt1") o.texte = x.value; else if(x.id === "gtc") o.coul = x.value; else if(x.id === "gtv") o.fort = x.checked; else if(x.id === "gtz") o.zt = x.value / 100; else if(x.id === "gts") o.zs = x.value / 100; else if(x.id === "gtm"){ m.on = x.checked; q("[data-pr]").hidden = !m.on; } else if(x.id === "gtmt") m.t = x.value; else if(x.id === "gtmz") m.z = x.value / 100; else if(x.name === "gtb") m.bord = x.value; else if(x.name === "gtp") o.police = x.value; else if(x.name === "gtf"){ code = x.value; charger(); } 
      if(x.type === "radio") ov.querySelectorAll(`[name="${x.name}"]`).forEach(r => r.closest(".chip").classList.toggle("on", r.checked)); if(x.type === "range") x.nextElementSibling.value = x.value + " %"; if(/^gt(m|mt|mz|b)$/.test(x.id || x.name)) promoGarde(m); if(x.type === "checkbox") x.closest(".chip").classList.toggle("on", x.checked); st.textContent = ""; montrer(); };
    ov.onclick = async e => { if(e.target.closest("[data-x]")){ fermer(); opt.suite && opt.suite(null); return; } if(e.target.closest("[data-co]")){ o.coul = ""; return montrer(); }
      if(e.target.closest("[data-ta]")){ o.zt = o.zs = 1; ["#gtz", "#gts"].forEach(k => { q(k).value = 100; q(k).nextElementSibling.value = "100 %"; }); return montrer(); }
      if(!e.target.closest("[data-ok]") || !P) return; ok.disabled = true; st.textContent = "⏳ Enregistrement…"; const Q = P;
      try{ await prete(); const F = Q.F, c = dessiner(Q, { ...avecPromo(), vert: true }), data = c.toDataURL("image/jpeg", .94).split(",")[1], slots = casesDe(F);
        const x = await E.call(Object.assign({ action: "tplput", album: E.G, pw: E.pw, nom: (t.name + " - " + F.l).slice(0, 60), mime: "image/jpeg", w: c.width, h: c.height, slots, data, gen: { slug: Q.slug, name: t.name, f: Q.code, ...regl() } }, Q.rond ? { pp: 1 } : {}));
        if(!x.ok) throw new Error(x.error); fini(x.tpl || []); if(opt.suite){ fermer(); opt.suite(regl()); return; } st.textContent = "✓ Fond « " + F.l + " » ajouté. Tu peux faire un autre format, ou fermer."; E.toast("✓ Fond ajouté"); }
      catch(err){ st.textContent = "Non enregistré (" + (err.message || err) + "). Réessaie."; } if(P) ok.disabled = false; };
    document.body.appendChild(ov); document.body.style.overflow = "hidden"; ap.style.top = ov.firstElementChild.offsetHeight + "px"; charger(); }
  const NUITNOEL_TPL = { slug: NUIT, name: "Nuit de Noël", f: "4x6-portrait-1photo" };   // notre modèle, à ouvrir avec ouvrir(E, j, NUITNOEL_TPL, fini)
  return { NUITNOEL_TPL, ouvrir, possible, preparer, dessiner, casesDe, polices, texteDepart, couper, ecrire, promo, PROMO, BORDS, promoLu, promoGarde, FORMATS, ZONES: NUITS, POLICES };
})();
