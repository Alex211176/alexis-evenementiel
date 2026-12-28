/* ⌫ Gomme : efface un passant ou un objet — Alexis Événementiel 81
   Remplissage par la matière voisine (recherche des morceaux les plus ressemblants, du plus grossier au plus fin).
   Aucun modèle à télécharger ; tout se passe sur l'appareil, dans un fil à part pour ne pas bloquer l'écran. */

/* I = couleurs (3 par point), T = 1 là où il faut remplir. Modifie I. */
function remplir(I, T, w, h, st){
  const R = 3, etages = [{ I, T, w, h }];
  for(;;){ const a = etages[etages.length - 1], W = a.w >> 1, H = a.h >> 1; if(Math.min(W, H) < 28) break;
    const J = new Float32Array(W * H * 3), U = new Uint8Array(W * H); let libres = 0;
    for(let y = 0; y < H; y++) for(let x = 0; x < W; x++){ let n = 0, r = 0, g = 0, b = 0; for(let k = 0; k < 4; k++){ const q = (y * 2 + (k >> 1)) * a.w + x * 2 + (k & 1); if(!a.T[q]){ n++; r += a.I[q*3]; g += a.I[q*3+1]; b += a.I[q*3+2]; } }
      const o = y * W + x; if(n < 4) U[o] = 1; else libres++; if(n){ J[o*3] = r / n; J[o*3+1] = g / n; J[o*3+2] = b / n; } }
    if(libres < W * H * .3) break; etages.push({ I: J, T: U, w: W, h: H }); }
  let N = null, pw = 0, ph = 0, graine = 12345; const alea = n => { graine = (Math.imul(graine, 1103515245) + 12345) & 0x7fffffff; return Math.floor(graine / 0x80000000 * n); };
  for(let e = etages.length - 1; e >= 0; e--){
    const { I: C, T: U, w: W, h: H } = etages[e], n = W * H, dil = new Uint8Array(n), prof = new Float32Array(n);
    for(let y = 0; y < H; y++) for(let x = 0; x < W; x++) if(U[y * W + x]) for(let v = Math.max(0, y - R); v <= Math.min(H - 1, y + R); v++) for(let u = Math.max(0, x - R); u <= Math.min(W - 1, x + R); u++) dil[v * W + u] = 1;
    /* profondeur dans le trou, et remplissage de départ de l'extérieur vers l'intérieur */
    let front = []; const fait = new Uint8Array(n); for(let q = 0; q < n; q++) fait[q] = U[q] ? 0 : 1;
    for(let t = 1; t < 9999; t++){ front = []; for(let y = 0; y < H; y++) for(let x = 0; x < W; x++){ const q = y * W + x; if(fait[q]) continue; let k = 0, r = 0, g = 0, b = 0;
        for(let v = Math.max(0, y - 1); v <= Math.min(H - 1, y + 1); v++) for(let u = Math.max(0, x - 1); u <= Math.min(W - 1, x + 1); u++){ const o = v * W + u; if(fait[o]){ k++; r += C[o*3]; g += C[o*3+1]; b += C[o*3+2]; } }
        if(k){ prof[q] = t; if(!N){ C[q*3] = r / k; C[q*3+1] = g / k; C[q*3+2] = b / k; } front.push(q); } }
      if(!front.length) break; front.forEach(q => fait[q] = 1); }
    const cib = [], src = []; for(let y = R; y < H - R; y++) for(let x = R; x < W - R; x++) (dil[y * W + x] ? cib : src).push(y * W + x);
    if(!src.length || !cib.length) continue;
    const ok = q => { const x = q % W, y = (q / W) | 0; return q >= 0 && q < n && x >= R && x < W - R && y >= R && y < H - R && !dil[q]; };
    const M = new Int32Array(n).fill(-1), D = new Float32Array(n), conf = new Float32Array(n); for(let q = 0; q < n; q++) conf[q] = Math.pow(1.25, -prof[q]);
    /* à ressemblance égale, prendre la matière à la même hauteur (ciel avec ciel, herbe avec herbe) */
    const pen = 5200 * 147 / 10 / (H * H), dist = (a, b, max) => { const dy = ((a / W) | 0) - ((b / W) | 0), dx = (a % W - b % W) * .35; let d = pen * (dy * dy + dx * dx); for(let v = -R; v <= R; v++){ let p = (a + v * W - R) * 3, q = (b + v * W - R) * 3; for(let u = 0; u < (2 * R + 1) * 3; u++){ const z = C[p + u] - C[q + u]; d += z * z; } if(d >= max) return d; } return d; };
    for(const q of cib){ let m = -1; if(N){ const x = q % W, y = (q / W) | 0, o = Math.min(ph - 1, y >> 1) * pw + Math.min(pw - 1, x >> 1); if(N[o] >= 0){ m = ((N[o] / pw) | 0) * 2 * W + (N[o] % pw) * 2 + (y & 1) * W + (x & 1); } } M[q] = m >= 0 && ok(m) ? m : src[alea(src.length)]; }
    const vote = () => { const A = new Float32Array(n * 3), P = new Float32Array(n), t = Float32Array.from(cib, q => D[q]).sort(), s2 = Math.max(60, t[(t.length * .6) | 0]) * .6;
      for(const q of cib){ const m = M[q], k = conf[q] * Math.exp(-D[q] / s2) + 1e-9; for(let v = -R; v <= R; v++) for(let u = -R; u <= R; u++){ const o = q + v * W + u; if(!U[o]) continue; const z = m + v * W + u; P[o] += k; A[o*3] += C[z*3] * k; A[o*3+1] += C[z*3+1] * k; A[o*3+2] += C[z*3+2] * k; } }
      for(let q = 0; q < n; q++) if(U[q] && P[q]){ C[q*3] = A[q*3] / P[q]; C[q*3+1] = A[q*3+1] / P[q]; C[q*3+2] = A[q*3+2] / P[q]; } };
    if(N) vote();
    const tours = e === 0 ? 4 : e === 1 ? 8 : 24;
    for(let t = 0; t < tours; t++){
      for(const q of cib) D[q] = dist(q, M[q], Infinity);
      for(let p = 0; p < 4; p++){ const av = p & 1, L = cib.length, pas = av ? -1 : 1;
        for(let i = 0; i < L; i++){ const q = cib[av ? L - 1 - i : i]; let m = M[q], d = D[q]; const essai = z => { if(z === m || !ok(z)) return; const k = dist(q, z, d); if(k < d){ d = k; m = z; } };
          if(M[q - pas] >= 0) essai(M[q - pas] + pas); if(M[q - pas * W] >= 0) essai(M[q - pas * W] + pas * W);
          for(let r = Math.max(W, H) >> (N ? 2 : 0); r >= 1; r >>= 1){ const x = m % W + alea(2 * r + 1) - r, y = ((m / W) | 0) + alea(2 * r + 1) - r; if(x >= R && x < W - R && y >= R && y < H - R) essai(y * W + x); }
          M[q] = m; D[q] = d; } }
      vote();
    }
    N = M; pw = W; ph = H; st && st(etages.length - e, etages.length);
  }
}
/* le même fichier sert de fil de calcul */
if(typeof document === "undefined") self.onmessage = e => { const { I, T, w, h } = e.data; remplir(I, T, w, h, (a, b) => self.postMessage({ a, b })); self.postMessage({ I }, [I.buffer]); };
const calcul = (I, T, w, h, st) => new Promise((ok, ko) => { const f = new Worker(import.meta.url, { type: "module" });
  f.onmessage = e => { if(e.data.I){ f.terminate(); ok(e.data.I); } else st && st("Effacement… " + Math.round(e.data.a / e.data.b * 100) + " %"); }; f.onerror = e => { f.terminate(); ko(new Error(e.message || "calcul interrompu")); }; f.postMessage({ I, T, w, h }, [I.buffer, T.buffer]); });

const cnv = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
/* pose les morceaux réparés sur une photo (quelle que soit sa taille) */
export function pose(g, W, H, morceaux){ g.imageSmoothingQuality = "high"; morceaux.forEach(m => g.drawImage(m.c, m.x * W, m.y * H, m.w * W, m.h * H)); }
export function applique(src, morceaux, max){
  const q = max ? Math.min(1, Math.sqrt(max / (src.width * src.height))) : 1, c = cnv(Math.round(src.width * q), Math.round(src.height * q)), g = c.getContext("2d"); g.imageSmoothingQuality = "high";
  g.drawImage(src, 0, 0, c.width, c.height); pose(g, c.width, c.height, morceaux); return c;
}
/* trait = [{ x, y, r }] : positions 0-1 dans la photo, r en part de la largeur. Renvoie le morceau réparé { c, x, y, w, h }. */
export async function efface(src, trait, morceaux, st){
  st && st("Effacement…");
  const W = src.width, H = src.height, xs = trait.map(p => p.x * W), ys = trait.map(p => p.y * H), R = trait[0].r * W;
  let x0 = Math.max(0, Math.min(...xs) - R), x1 = Math.min(W, Math.max(...xs) + R), y0 = Math.max(0, Math.min(...ys) - R), y1 = Math.min(H, Math.max(...ys) + R);
  /* zone à la forme de l'objet, avec assez de décor autour pour trouver de quoi remplir */
  const bw = x1 - x0, bh = y1 - y0, mg = Math.max(1.8 * Math.min(bw, bh), .4 * Math.max(bw, bh), .06 * Math.max(W, H)), cw = Math.min(W, Math.round(bw + 2 * mg)), ch = Math.min(H, Math.round(bh + 2 * mg));
  const cx = Math.max(0, Math.min(W - cw, (x0 + x1 - cw) / 2)), cy = Math.max(0, Math.min(H - ch, (y0 + y1 - ch) / 2)), q = Math.min(1, 1200 / Math.max(cw, ch)), w = Math.round(cw * q), h = Math.round(ch * q);
  const c = cnv(w, h), g = c.getContext("2d", { willReadFrequently: true }); g.imageSmoothingQuality = "high"; g.drawImage(src, cx, cy, cw, ch, 0, 0, w, h);
  g.save(); g.scale(w / cw, h / ch); g.translate(-cx, -cy); pose(g, W, H, morceaux); g.restore();
  const ligne = (t, k, flou) => { const m = cnv(w, h), z = m.getContext("2d"), P = trait.map(p => [(p.x * W - cx) * w / cw, (p.y * H - cy) * h / ch]); z.strokeStyle = z.fillStyle = t; z.lineWidth = 2 * R * q * k; z.lineCap = z.lineJoin = "round";
    z.beginPath(); P.forEach((p, i) => i ? z.lineTo(p[0], p[1]) : z.moveTo(p[0], p[1])); z.stroke(); z.beginPath(); z.arc(P[0][0], P[0][1], R * q * k, 0, 7); z.fill();
    if(!flou) return z.getImageData(0, 0, w, h).data;
    /* bord adouci sans « filter » (absent sur iPhone) : réduction puis agrandissement */
    const s = cnv(Math.max(1, Math.round(w / flou)), Math.max(1, Math.round(h / flou))), y = s.getContext("2d"); y.imageSmoothingQuality = "high"; y.drawImage(m, 0, 0, s.width, s.height); z.clearRect(0, 0, w, h); z.imageSmoothingQuality = "high"; z.drawImage(s, 0, 0, w, h); return z.getImageData(0, 0, w, h).data; };
  const d = g.getImageData(0, 0, w, h), M = ligne("#fff", 1.12, 0), n = w * h, I = new Float32Array(3 * n), T = new Uint8Array(n);
  for(let i = 0; i < n; i++){ I[i*3] = d.data[i*4]; I[i*3+1] = d.data[i*4+1]; I[i*3+2] = d.data[i*4+2]; T[i] = M[i*4+3] > 40 ? 1 : 0; }
  const v = await calcul(I, T, w, h, st), A = ligne("#fff", 1.06, 5);
  for(let i = 0; i < n; i++){ d.data[i*4] = v[i*3]; d.data[i*4+1] = v[i*3+1]; d.data[i*4+2] = v[i*3+2]; d.data[i*4+3] = A[i*4+3]; }
  g.putImageData(d, 0, 0); return { c, x: cx / W, y: cy / H, w: cw / W, h: ch / H };
}
