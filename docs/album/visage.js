/* Portrait — retouche légère des visages, calculée sur l'appareil. Aucune forme n'est modifiée : ni le visage, ni les yeux, ni la bouche.
   peau  : seules les irrégularités de taille moyenne (rougeurs, petites marques) sont atténuées ; les pores et le grain restent exactement ceux de la photo,
           les traits marqués (rides franches, grains de beauté, ombres du nez) aussi.
   yeux  : un peu de lumière, blanc de l'œil moins rouge.     dents : un peu moins jaunes.
   La correction est calculée sur un petit visage (toujours à la même échelle) puis ajoutée à la photo : l'aperçu et le fichier final se ressemblent. */
const OVALE = [10,338,297,332,284,251,389,356,454,323,361,288,397,365,379,378,400,377,152,148,176,149,150,136,172,58,132,93,234,127,162,21,54,103,67,109];
const OEILD = [33,7,163,144,145,153,154,155,133,173,157,158,159,160,161,246], OEILG = [263,249,390,373,374,380,381,382,362,398,384,385,386,387,388,466];
const SOURD = [70,63,105,66,107,55,65,52,53,46], SOURG = [300,293,334,296,336,285,295,282,283,276];
const LEVRES = [61,146,91,181,84,17,314,405,321,375,291,409,270,269,267,0,37,39,40,185], BOUCHE = [78,95,88,178,87,14,317,402,318,324,308,415,310,311,312,13,82,81,80,191], NEZ = [64,98,97,2,326,327,294,1];
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const cnv = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
function boite(a, w, h, r){
  r = Math.max(1, Math.round(r)); const t = new Float32Array(a.length), k = 1 / (2 * r + 1);
  for(let p = 0; p < 2; p++){
    for(let y = 0; y < h; y++){ const o = y * w; let s = 0; for(let x = -r; x <= r; x++) s += a[o + clamp(x, 0, w - 1)]; for(let x = 0; x < w; x++){ t[o + x] = s * k; s += a[o + Math.min(w - 1, x + r + 1)] - a[o + Math.max(0, x - r)]; } }
    for(let x = 0; x < w; x++){ let s = 0; for(let y = -r; y <= r; y++) s += t[clamp(y, 0, h - 1) * w + x]; for(let y = 0; y < h; y++){ a[y * w + x] = s * k; s += t[Math.min(h - 1, y + r + 1) * w + x] - t[Math.max(0, y - r) * w + x]; } }
  } return a;
}
/* irrégularités de taille moyenne dans la zone M : différence entre un flou fin et un flou large, plus faible sur les traits marqués */
function filtre(d, M, w, h, fw, pl){
  const n = w * h; boite(M, w, h, Math.max(1, fw * .008));
  const r0 = Math.max(1, fw / 150), r1 = Math.max(3, fw / 24), m0 = boite(Float32Array.from(M), w, h, r0), m1 = boite(Float32Array.from(M), w, h, r1), F = [0, 1, 2].map(c => { const a = new Float32Array(n), b = new Float32Array(n); for(let i = 0; i < n; i++) a[i] = b[i] = d[i*4+c] * M[i]; boite(a, w, h, r0); boite(b, w, h, r1); for(let i = 0; i < n; i++) a[i] = m0[i] > .02 && m1[i] > .02 ? a[i] / m0[i] - b[i] / m1[i] : 0; return a; });
  const N = new Float64Array(n); for(let i = 0; i < n; i++){ const l = Math.abs(.2126 * F[0][i] + .7152 * F[1][i] + .0722 * F[2][i]) / (pl + 20) * 170; N[i] = 1 + Math.pow(l / 24, 4); } return { M, F, N };
}
/* vrai profil : pas de repères, donc la peau seule, dans un ovale, loin des yeux, du nez et de la bouche (5 points du détecteur) ; yeux et dents intacts */
function unProfil(g, W, H, f, V, K){
  if(!(V.peau > .001)) return false;
  const X = Math.max(0, Math.floor(f.x0 * W)), Y = Math.max(0, Math.floor(f.y0 * H)), RW = Math.min(W, Math.ceil(f.x1 * W)) - X, RH = Math.min(H, Math.ceil(f.y1 * H)) - Y; if(RW < 32 || RH < 32) return false;
  const q = Math.min(1, 340 / Math.max(RW, RH)), w = Math.max(8, Math.round(RW * q)), h = Math.max(8, Math.round(RH * q)), n = w * h;
  if(!("p" in K)) K.p = (() => {
    const s = cnv(w, h), sg = s.getContext("2d", { willReadFrequently: true }); sg.imageSmoothingQuality = "high"; sg.drawImage(g.canvas, X, Y, RW, RH, 0, 0, w, h); const d = sg.getImageData(0, 0, w, h).data;
    const P = f.profil.map(p => [(p[0] * W - X) * w / RW, (p[1] * H - Y) * h / RH]), C = [[], [], []];
    const ov = i => { const x = (i % w + .5) / w * 2 - 1, y = ((i / w | 0) + .5) / h * 2 - 1; return Math.hypot(x, y); };
    for(let i = 0; i < n; i++){ if(ov(i) > .62) continue; const r = d[i*4], v = d[i*4+1], b = d[i*4+2]; if(r > 45 && r > v && v > b * .8 && r - b > 8 && r - v < 110) for(let c = 0; c < 3; c++) C[c].push(d[i*4+c]); }
    if(C[0].length < n * .08) return null;   /* trop peu de peau visible (nuque, cheveux, contre-jour) */
    const [pr, pg, pb] = C.map(v => v.sort((a, b) => a - b)[v.length * .6 | 0]), ps = pr + pg + pb + 1, pl = .2126 * pr + .7152 * pg + .0722 * pb, M = new Float32Array(n);
    const seg = (x, y, a, b) => { const u = b[0] - a[0], v = b[1] - a[1], t = clamp(((x - a[0]) * u + (y - a[1]) * v) / (u * u + v * v + 1e-6), 0, 1); return Math.hypot(x - a[0] - u * t, y - a[1] - v * t); };
    for(let i = 0; i < n; i++){ const r = d[i*4], v = d[i*4+1], b = d[i*4+2], t = r + v + b + 1, e = Math.hypot(r / t - pr / ps, v / t - pg / ps), l = .2126 * r + .7152 * v + .0722 * b, x = i % w, y = i / w | 0;
      const loin = Math.min(Math.hypot(x - P[0][0], (y - P[0][1]) * 1.25) / .17, Math.hypot(x - P[1][0], (y - P[1][1]) * 1.25) / .17, Math.hypot(x - P[2][0], y - P[2][1]) / .13, seg(x, y, P[3], P[4]) / .12) / w;
      M[i] = (1 - smooth(.8, .98, ov(i))) * smooth(.85, 1.3, loin) * (1 - smooth(.04, .08, e)) * smooth(.35, .6, l / (pl + 1)); }
    return filtre(d, M, w, h, w, pl); })();
  const Q = K.p; if(!Q) return false;
  const k = clamp(V.peau, 0, 1) * .85, A = [0, 1, 2].map(c => { const a = new Float32Array(n); for(let i = 0; i < n; i++) a[i] = clamp(-k * Q.M[i] / Q.N[i] * Q.F[c][i], -30, 30); return a; });
  const im = g.getImageData(X, Y, RW, RH), a = im.data, kx = w / RW, ky = h / RH;
  for(let y = 0, i = 0; y < RH; y++){ const v = clamp((y + .5) * ky - .5, 0, h - 1.001), b = v | 0, fv = v - b, L = b * w;
    for(let x = 0; x < RW; x++, i += 4){ const u = clamp((x + .5) * kx - .5, 0, w - 1.001), c = u | 0, fu = u - c, j = L + c; if(!(Q.M[j] || Q.M[j+w+1])) continue;
      for(let z = 0; z < 3; z++){ const Z = A[z]; a[i+z] += Z[j] * (1 - fu) * (1 - fv) + Z[j+1] * fu * (1 - fv) + Z[j+w] * (1 - fu) * fv + Z[j+w+1] * fu * fv; } } }
  g.putImageData(im, X, Y); return true;
}
/* lm = 478 repères [x, y] en 0-1 dans la photo ; K : ce qui ne dépend pas de la force des curseurs, gardé d'un appel à l'autre */
function unVisage(g, W, H, lm, V, K){
  const memo = (k, f) => k in K ? K[k] : (K[k] = f());
  let x0 = 1, y0 = 1, x1 = 0, y1 = 0; OVALE.forEach(i => { const [x, y] = lm[i]; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); });
  const mx = (x1 - x0) * .06, my = (y1 - y0) * .06, X = Math.max(0, Math.floor((x0 - mx) * W)), Y = Math.max(0, Math.floor((y0 - my) * H)), RW = Math.min(W, Math.ceil((x1 + mx) * W)) - X, RH = Math.min(H, Math.ceil((y1 + my) * H)) - Y;
  if(RW < 32 || RH < 32) return false;
  const q = Math.min(1, 340 / Math.max(RW, RH)), w = Math.max(8, Math.round(RW * q)), h = Math.max(8, Math.round(RH * q)), n = w * h;
  const d = memo("d", () => { const s = cnv(w, h), sg = s.getContext("2d", { willReadFrequently: true }); sg.imageSmoothingQuality = "high"; sg.drawImage(g.canvas, X, Y, RW, RH, 0, 0, w, h); return sg.getImageData(0, 0, w, h).data; });
  const P = i => [(lm[i][0] * W - X) * w / RW, (lm[i][1] * H - Y) * h / RH], D = (a, b) => { const p = P(a), r = P(b); return Math.hypot(p[0] - r[0], p[1] - r[1]); }, fw = (x1 - x0) * W * w / RW;
  const zone = (L, gros, flou) => { const c = cnv(w, h), z = c.getContext("2d", { willReadFrequently: true }); z.fillStyle = z.strokeStyle = "#fff"; z.lineJoin = "round"; z.lineWidth = Math.max(.01, gros * 2);
    L.forEach(l => { z.beginPath(); l.forEach((i, k) => { const p = P(i); k ? z.lineTo(p[0], p[1]) : z.moveTo(p[0], p[1]); }); z.closePath(); z.fill(); if(gros > 0) z.stroke(); });
    const a = z.getImageData(0, 0, w, h).data, o = new Float32Array(n); for(let i = 0; i < n; i++) o[i] = a[i*4+3] / 255; return flou ? boite(o, w, h, flou) : o; };
  /* couleur de la peau : médiane des joues */
  const R = [], G = [], B = []; [50, 280, 205, 425, 101, 330].forEach(i => { const [cx, cy] = P(i), r = Math.max(1, fw * .035); for(let y = Math.round(cy - r); y <= cy + r; y++) for(let x = Math.round(cx - r); x <= cx + r; x++) if(x >= 0 && y >= 0 && x < w && y < h){ const k = (y * w + x) * 4; R.push(d[k]); G.push(d[k+1]); B.push(d[k+2]); } });
  if(R.length < 6) return false; const med = v => v.sort((a, b) => a - b)[v.length >> 1], pr = med(R), pg = med(G), pb = med(B), ps = pr + pg + pb + 1, pl = .2126 * pr + .7152 * pg + .0722 * pb;
  let A = null, O = null, T = null;
  if(V.peau > .001){ const Q = memo("peau", () => {
    const ov = zone([OVALE], 0, fw * .02), sauf = zone([OEILD, OEILG, SOURD, SOURG, LEVRES, NEZ], fw * .022, fw * .012), M = new Float32Array(n);
    for(let i = 0; i < n; i++){ const r = d[i*4], v = d[i*4+1], b = d[i*4+2], t = r + v + b + 1, e = Math.hypot(r / t - pr / ps, v / t - pg / ps), l = .2126 * r + .7152 * v + .0722 * b; M[i] = smooth(.45, .95, ov[i]) * (1 - smooth(.05, .5, sauf[i])) * (1 - smooth(.05, .1, e)) * smooth(.22, .45, l / (pl + 1)); }
    return filtre(d, M, w, h, fw, pl); });
    const k = clamp(V.peau, 0, 1) * .85; A = [0, 1, 2].map(() => new Float32Array(n)); for(let i = 0; i < n; i++){ const z = -k * Q.M[i] / Q.N[i]; for(let c = 0; c < 3; c++) A[c][i] = clamp(Q.F[c][i] * z, -30, 30); }
  }
  if(V.yeux > .001) O = memo("yeux", () => { const L = [];   /* œil fermé, trop petit ou flou : on n'y touche pas */ if(D(159, 145) > .17 * D(33, 133) && D(33, 133) * RW / w > 9) L.push(OEILD); if(D(386, 374) > .17 * D(263, 362) && D(263, 362) * RW / w > 9) L.push(OEILG); const net = L.filter(l => { const m = zone([l], 0, 0), v = []; for(let i = 0; i < n; i++) if(m[i] > .5) v.push(.2126 * d[i*4] + .7152 * d[i*4+1] + .0722 * d[i*4+2]); v.sort((a, b) => a - b); return v.length > 5 && v[(v.length * .95) | 0] - v[(v.length * .05) | 0] > .38 * (pl + 20); });
    return net.length ? zone(net, 0, Math.max(1, fw * .005)) : null; });
  if(V.dents > .001 && D(13, 14) > .07 * D(78, 308) && D(78, 308) * RW / w > 12) T = memo("dents", () => zone([BOUCHE], 0, Math.max(1, fw * .004)));
  if(!A && !O && !T) return false;
  const im = g.getImageData(X, Y, RW, RH), a = im.data, kx = w / RW, ky = h / RH, ko = clamp(V.yeux || 0, 0, 1), kd = clamp(V.dents || 0, 0, 1);
  for(let y = 0, i = 0; y < RH; y++){ const v = clamp((y + .5) * ky - .5, 0, h - 1.001), b = v | 0, fv = v - b, L = b * w;
    for(let x = 0; x < RW; x++, i += 4){ const u = clamp((x + .5) * kx - .5, 0, w - 1.001), c = u | 0, fu = u - c, j = L + c, p0 = (1 - fu) * (1 - fv), p1 = fu * (1 - fv), p2 = (1 - fu) * fv, p3 = fu * fv, lit = Z => Z[j] * p0 + Z[j+1] * p1 + Z[j+w] * p2 + Z[j+w+1] * p3;
      let r = a[i], e = a[i+1], f = a[i+2], touche = false;
      if(A && (A[0][j] || A[0][j+w+1] || A[1][j] || A[1][j+w+1])){ r += lit(A[0]); e += lit(A[1]); f += lit(A[2]); touche = true; }
      if(O){ const m = lit(O); if(m > .02){ const l = .2126 * r + .7152 * e + .0722 * f, mm = Math.max(r, e, f), st = mm > 0 ? (mm - Math.min(r, e, f)) / mm : 0, bl = smooth(.35, .7, l / (pl + 1)) * (1 - smooth(.28, .45, st)), t = 1 - .55 * ko * bl * m, z = 1 + .26 * ko * m * (1 - smooth(190, 245, l)); r = (l + (r - l) * t) * z; e = (l + (e - l) * t) * z; f = (l + (f - l) * t) * z; touche = true; } }
      if(T){ const m = lit(T); if(m > .02){ const l = .2126 * r + .7152 * e + .0722 * f, dn = m * (1 - smooth(.2, .32, (r - e) / Math.max(1, r))) * smooth(.4, .65, l / (pl + 1)); if(dn > .01){ const j2 = (r + e) / 2 - f, z = 1 + .12 * kd * dn * (1 - smooth(200, 245, l)); if(j2 > 0) f += j2 * .55 * kd * dn; r *= z; e *= z; f *= z; touche = true; } } }
      if(touche){ a[i] = r; a[i+1] = e; a[i+2] = f; } } }
  g.putImageData(im, X, Y); return true;
}
/* aperçu : l'analyse des visages est gardée tant que la photo affichée est la même ; un visage qui en touche un autre est toujours recalculé */
const GARDE = new WeakMap();
const cadre = lm => { let a = 1, b = 1, c = 0, d = 0; OVALE.forEach(i => { const [x, y] = lm[i]; a = Math.min(a, x); c = Math.max(c, x); b = Math.min(b, y); d = Math.max(d, y); }); const m = (c - a) * .07 + .003, n = (d - b) * .07 + .003; return [a - m, b - n, c + m, d + n]; };
/* renvoie une nouvelle photo ; la source n'est jamais modifiée */
export function applique(src, faces, V, max){
  const q = max ? Math.min(1, Math.sqrt(max / (src.width * src.height))) : 1, c = cnv(Math.round(src.width * q), Math.round(src.height * q)), g = c.getContext("2d", { willReadFrequently: true }); g.imageSmoothingQuality = "high"; g.drawImage(src, 0, 0, c.width, c.height);
  let G = max ? null : GARDE.get(src); if(!max && !(G && G.faces === faces)) GARDE.set(src, G = { faces, K: faces.map(() => ({})), seul: faces.map((f, i) => { const a = f.lm ? cadre(f.lm) : [f.x0, f.y0, f.x1, f.y1]; return !faces.some((o, j) => { if(j >= i) return false; const b = o.lm ? cadre(o.lm) : [o.x0, o.y0, o.x1, o.y1]; return a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]; }); }) });
  let n = 0; faces.forEach((f, i) => { const K = G && G.seul[i] ? G.K[i] : {}; if(f.lm ? unVisage(g, c.width, c.height, f.lm, V, K) : f.profil && unProfil(g, c.width, c.height, f, V, K)) n++; }); c.visages = n; return c;
}
