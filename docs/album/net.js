/* 🔍 Photo nette une fois zoomée.
   L'aperçu (1400 à 1800 px) porte tous les réglages ; il manque seulement les détails fins. On ne recalcule donc pas les réglages en grand :
   pour la partie visible, on ajoute à l'aperçu la différence entre la photo en pleine définition et sa version réduite. */
const cnv = (w, h) => { const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
const lire = c => c.getContext("2d", { willReadFrequently: true });

/* o = { cv : aperçu affiché, R : partie voulue de l'aperçu { x, y, w, h } en 0-1, tw : largeur voulue,
         W, H : taille de la photo entière, P : cadrage (rot, flip, angle, crop), FW, FH : cadre après rotation,
         persp : point du résultat -> point avant perspective (-1 à 1), ou null,
         fin(g) et bas(g) : dessinent la photo pleine définition et sa version réduite dans un repère W x H, flou(g) : couche floue (transparente là où c'est net) ou null } */
export function tuile(o){
  const { cv, R, P, W, H, FW, FH } = o, tw = Math.max(1, Math.round(o.tw)), th = Math.max(1, Math.round(tw * (R.h * cv.height) / (R.w * cv.width)));
  const c = P.crop, X0 = c.x + R.x * c.w, Y0 = c.y + R.y * c.h, XW = R.w * c.w, YH = R.h * c.h;
  const t = P.angle * Math.PI / 180, ct = Math.abs(Math.cos(t)), st = Math.abs(Math.sin(t)), z = Math.max((FW * ct + FH * st) / FW, (FW * st + FH * ct) / FH);
  /* zone lue avant perspective */
  let B = { x: X0, y: Y0, w: XW, h: YH }, w = tw, h = th;
  const lieu = (gx, gy) => { const s = o.persp(gx * 2 - 1, gy * 2 - 1); return [(s[0] + 1) / 2, (s[1] + 1) / 2]; };
  if(o.persp){ const C = [[X0, Y0], [X0 + XW, Y0], [X0, Y0 + YH], [X0 + XW, Y0 + YH]].map(p => lieu(...p)), xs = C.map(p => p[0]), ys = C.map(p => p[1]), a = Math.min(...xs), b = Math.min(...ys);
    B = { x: a, y: b, w: Math.max(1e-4, Math.max(...xs) - a), h: Math.max(1e-4, Math.max(...ys) - b) }; h = Math.max(1, Math.round(w * B.h * FH / (B.w * FW))); const q = Math.min(1, Math.sqrt(2.6e6 / (w * h))); w = Math.max(1, Math.round(w * q)); h = Math.max(1, Math.round(h * q)); }
  const pose = f => { const k = cnv(w, h), g = lire(k); g.imageSmoothingQuality = "high"; g.scale(w / (B.w * FW), h / (B.h * FH)); g.translate(-B.x * FW + FW / 2, -B.y * FH + FH / 2);
    g.rotate(t); g.scale(z, z); g.rotate(-P.rot * Math.PI / 2); if(P.flip) g.scale(-1, 1); g.translate(-W / 2, -H / 2); f(g); const d = g.getImageData(0, 0, w, h).data; k.width = k.height = 0; return d; };
  const F = pose(o.fin), S = pose(o.bas), L = o.flou ? pose(o.flou) : null, n = w * h;
  /* détail = écart de lumière, atténué là où la photo est floutée */
  const D = new Float32Array(n), M = new Float32Array(n);
  for(let i = 0, j = 0; i < n; i++, j += 4){ const a = .2126 * F[j] + .7152 * F[j+1] + .0722 * F[j+2], b = .2126 * S[j] + .7152 * S[j+1] + .0722 * S[j+2]; D[i] = (a - b) * (L ? 1 - L[j+3] / 255 : 1); M[i] = b; }
  const out = cnv(tw, th), g = lire(out); g.imageSmoothingQuality = "high"; g.drawImage(cv, R.x * cv.width, R.y * cv.height, R.w * cv.width, R.h * cv.height, 0, 0, tw, th);
  const im = g.getImageData(0, 0, tw, th), A = im.data, bi = (T, i, p, q) => (T[i] * (1 - p) + T[i+1] * p) * (1 - q) + (T[i+w] * (1 - p) + T[i+w+1] * p) * q;
  for(let y = 0, i = 0, j = 0; y < th; y++) for(let x = 0; x < tw; x++, i++, j += 4){
    let d, m;
    if(o.persp && w > 1 && h > 1){ const s = lieu(X0 + (x + .5) / tw * XW, Y0 + (y + .5) / th * YH), u = Math.min(w - 1.001, Math.max(0, (s[0] - B.x) / B.w * w - .5)), v = Math.min(h - 1.001, Math.max(0, (s[1] - B.y) / B.h * h - .5)), k = (v | 0) * w + (u | 0); d = bi(D, k, u - (u | 0), v - (v | 0)); m = bi(M, k, u - (u | 0), v - (v | 0)); }
    else { d = D[i] || 0; m = M[i] || 0; }
    if(!d) continue;
    const l = .2126 * A[j] + .7152 * A[j+1] + .0722 * A[j+2], e = d * Math.min(3, (l + 10) / (m + 10)); A[j] += e; A[j+1] += e; A[j+2] += e;   /* le détail suit l'éclaircissement de l'endroit */
  }
  g.putImageData(im, 0, 0); return out;
}
