/* Profondeur de champ réglable — Alexis Événementiel 81
   1) carte de profondeur de la photo : Depth Anything V2 Small (Apache 2.0), exécuté dans le navigateur avec onnxruntime-web ;
      la photo ne quitte pas l'appareil. Le modèle (27 Mo) n'est téléchargé qu'à la première utilisation, puis gardé.
   2) flou d'objectif : chaque point est flouté selon son écart à la distance de mise au point ; les sujets nets ne bavent pas sur le fond. */
const ORT = "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/";
const MODELE = "https://huggingface.co/onnx-community/depth-anything-v2-small/resolve/main/onnx/model_quantized.onnx";
const IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const COTE = IOS ? 518 : 616;                       // plus grand côté vu par le modèle (multiple de 14)
let ort = null, ses = null, enCours = null;

async function modele(st){
  let c = null; try{ c = await caches.open("profondeur-1"); const r = await c.match(MODELE); if(r) return new Uint8Array(await r.arrayBuffer()); }catch(e){}
  const r = await fetch(MODELE); if(!r.ok) throw new Error("modèle de profondeur indisponible (" + r.status + ")");
  const tot = +r.headers.get("content-length") || 27258801, rd = r.body.getReader(), L = []; let n = 0;
  for(;;){ const { done, value } = await rd.read(); if(done) break; L.push(value); n += value.length; st && st("Première utilisation : téléchargement… " + Math.min(99, Math.round(n / tot * 100)) + " %"); }
  const u = new Uint8Array(n); let o = 0; L.forEach(x => { u.set(x, o); o += x.length; });
  try{ if(c) await c.put(MODELE, new Response(u, { headers: { "content-type": "application/octet-stream" } })); }catch(e){}
  return u;
}
function charger(st){
  if(!enCours) enCours = (async () => {
    ort = await import(ORT + "ort.wasm.min.mjs"); ort.env.wasm.wasmPaths = ORT; ort.env.wasm.numThreads = 1; ort.env.wasm.proxy = false;
    ses = await ort.InferenceSession.create(await modele(st), { executionProviders: ["wasm"], graphOptimizationLevel: "all" });
  })().catch(e => { enCours = null; throw e; });
  return enCours;
}
const cnv = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
function reduit(src, w, h){ const c = cnv(w, h), g = c.getContext("2d", { willReadFrequently: true }); g.imageSmoothingQuality = "high"; g.drawImage(src, 0, 0, w, h); return g.getImageData(0, 0, w, h); }

/* moyenne sur une fenêtre carrée (sommes glissantes) */
function boite(a, w, h, r){
  const t = new Float32Array(w * h), o = new Float32Array(w * h);
  for(let y = 0; y < h; y++){ let s = 0, n = 0; const L = y * w; for(let x = 0; x < Math.min(r, w); x++){ s += a[L + x]; n++; }
    for(let x = 0; x < w; x++){ if(x + r < w){ s += a[L + x + r]; n++; } if(x - r - 1 >= 0){ s -= a[L + x - r - 1]; n--; } t[L + x] = s / n; } }
  for(let x = 0; x < w; x++){ let s = 0, n = 0; for(let y = 0; y < Math.min(r, h); y++){ s += t[y * w + x]; n++; }
    for(let y = 0; y < h; y++){ if(y + r < h){ s += t[(y + r) * w + x]; n++; } if(y - r - 1 >= 0){ s -= t[(y - r - 1) * w + x]; n--; } o[y * w + x] = s / n; } }
  return o;
}
/* filtre guidé : les contours de la carte se calent sur ceux de la photo */
function guide(I, p, w, h, r, eps, ab){
  const N = w * h, m = (a, b) => { const o = new Float32Array(N); for(let i = 0; i < N; i++) o[i] = a[i] * b[i]; return o; };
  const mI = boite(I, w, h, r), mp = boite(p, w, h, r), cII = boite(m(I, I), w, h, r), cIp = boite(m(I, p), w, h, r), a = new Float32Array(N), b = new Float32Array(N);
  for(let i = 0; i < N; i++){ a[i] = (cIp[i] - mI[i] * mp[i]) / (cII[i] - mI[i] * mI[i] + eps); b[i] = mp[i] - a[i] * mI[i]; }
  const A = boite(a, w, h, r), B = boite(b, w, h, r), o = new Float32Array(N); for(let i = 0; i < N; i++) o[i] = Math.max(0, Math.min(1, A[i] * I[i] + B[i])); if(ab){ ab.A = A; ab.B = B; } return o;
}
/* Carte de profondeur (1 = tout près, 0 = au loin) d'une image ou d'un canvas */
export async function carte(src, st){
  await charger(st); st && st("Calcul des distances…"); await new Promise(r => setTimeout(r, 30));
  const W = src.width, H = src.height, k = COTE / Math.max(W, H), mw = Math.max(14, Math.round(W * k / 14) * 14), mh = Math.max(14, Math.round(H * k / 14) * 14);
  const d = reduit(src, mw, mh).data, n = mw * mh, x = new Float32Array(3 * n);
  for(let i = 0; i < n; i++){ x[i] = (d[i*4] / 255 - .485) / .229; x[n+i] = (d[i*4+1] / 255 - .456) / .224; x[2*n+i] = (d[i*4+2] / 255 - .406) / .225; }
  const out = await ses.run({ [ses.inputNames[0]]: new ort.Tensor("float32", x, [1, 3, mh, mw]) }), T = out[ses.outputNames[0]], v = T.data, oh = T.dims[T.dims.length - 2], ow = T.dims[T.dims.length - 1];
  if(IOS){ const s = ses; ses = enCours = null; try{ await s.release(); }catch(e){} }   /* iPhone : la mémoire est rendue tout de suite (le modèle reste dans le cache) */
  let mn = Infinity, mx = -Infinity; for(let i = 0; i < v.length; i++){ if(v[i] < mn) mn = v[i]; if(v[i] > mx) mx = v[i]; }
  /* agrandie puis recalée sur les contours de la photo */
  const q = Math.min(1, 1100 / Math.max(W, H)), w = Math.round(W * q), h = Math.round(H * q), p = new Float32Array(w * h), z = 1 / (mx - mn || 1);
  for(let y = 0; y < h; y++){ const fy = Math.max(0, Math.min(oh - 1.001, (y + .5) / h * oh - .5)), y0 = fy | 0, ty = fy - y0;
    for(let xx = 0; xx < w; xx++){ const fx = Math.max(0, Math.min(ow - 1.001, (xx + .5) / w * ow - .5)), x0 = fx | 0, tx = fx - x0, i = y0 * ow + x0;
      p[y * w + xx] = (((v[i] * (1 - tx) + v[i+1] * tx) * (1 - ty) + (v[i+ow] * (1 - tx) + v[i+ow+1] * tx) * ty) - mn) * z; } }
  const g = reduit(src, w, h).data, I = new Float32Array(w * h); for(let i = 0; i < w * h; i++) I[i] = (.2126 * g[i*4] + .7152 * g[i*4+1] + .0722 * g[i*4+2]) / 255;
  return { w, h, d: guide(I, p, w, h, Math.max(3, Math.round(Math.max(w, h) / 180)), 4e-4) };
}
/* profondeur médiane autour d'un point, ou d'une liste de zones {x0,y0,x1,y1} (coordonnées 0-1) */
export function distance(C, zones){
  const L = []; zones.forEach(z => { const x0 = Math.max(0, z.x0 * C.w | 0), x1 = Math.min(C.w - 1, z.x1 * C.w | 0), y0 = Math.max(0, z.y0 * C.h | 0), y1 = Math.min(C.h - 1, z.y1 * C.h | 0), s = Math.max(1, (x1 - x0) / 20 | 0), M = [];
    for(let y = y0; y <= y1; y += s) for(let x = x0; x <= x1; x += s) M.push(C.d[y * C.w + x]); M.sort((a, b) => a - b); if(M.length) L.push(M[M.length >> 1]); });
  return L;
}
/* ouverture affichée : 0 = photo d'origine … 1 = f/1 */
export const ouverture = k => k <= .001 ? "aucun" : "f/" + (8 * Math.pow(2, -3 * k)).toFixed(1).replace(".", ",").replace(",0", "");

const LIN = new Float32Array(256), DELIN = new Uint8ClampedArray(4097);
for(let i = 0; i < 256; i++) LIN[i] = Math.pow(i / 255, 2.2); for(let i = 0; i <= 4096; i++) DELIN[i] = Math.pow(i / 4096, 1 / 2.2) * 255;
const NB = 72, SPI = Array.from({ length: NB }, (_, i) => { const r = Math.sqrt((i + .5) / NB), t = i * 2.399963; return [r * Math.cos(t), r * Math.sin(t), r]; });
const SP2 = Array.from({ length: 16 }, (_, i) => { const r = Math.sqrt((i + .5) / 16), t = i * 2.399963 + 1; return [r * Math.cos(t), r * Math.sin(t)]; });
/* carte agrandie sans marches (interpolée), puis recalée sur les contours de l'image à cette taille */
function affine(C, s, w, h, ab){
  const N = w * h, p = new Float32Array(N), I = new Float32Array(N);
  for(let y = 0, i = 0; y < h; y++){ const fy = Math.max(0, Math.min(C.h - 1.001, (y + .5) / h * C.h - .5)), y0 = fy | 0, ty = fy - y0;
    for(let x = 0; x < w; x++, i++){ const fx = Math.max(0, Math.min(C.w - 1.001, (x + .5) / w * C.w - .5)), x0 = fx | 0, tx = fx - x0, j = y0 * C.w + x0;
      p[i] = (C.d[j] * (1 - tx) + C.d[j+1] * tx) * (1 - ty) + (C.d[j+C.w] * (1 - tx) + C.d[j+C.w+1] * tx) * ty; I[i] = (.2126 * s[i*4] + .7152 * s[i*4+1] + .0722 * s[i*4+2]) / 255; } }
  return guide(I, p, w, h, Math.max(2, Math.round(Math.max(w, h) / 400)), 4e-4, ab);
}
/* F = { k: force 0-1, min, max : distances nettes, zone: tolérance 0-1, avant: flouter aussi ce qui est devant }. Renvoie un calque transparent là où la photo reste nette. */
export function calque(src, C, F, cote, det){
  const q = Math.min(1, cote / Math.max(src.width, src.height)), w = Math.round(src.width * q), h = Math.round(src.height * q), im = reduit(src, w, h), s = im.data, N = w * h;
  const R = F.k * F.k * .032 * Math.max(w, h) + F.k * .006 * Math.max(w, h), tol = .02 + F.zone * .3, coc = new Float32Array(N), prof = new Float32Array(N), lr = new Float32Array(N), lg = new Float32Array(N), lb = new Float32Array(N);
  const D = affine(C, s, w, h, det);
  for(let y = 0, i = 0; y < h; y++){ for(let x = 0; x < w; x++, i++){
    const d = D[i], e = d > F.max ? (F.avant ? d - F.max : 0) : d < F.min ? F.min - d : 0; prof[i] = d; coc[i] = R * Math.min(1, Math.max(0, e - tol) / .32);
    lr[i] = LIN[s[i*4]]; lg[i] = LIN[s[i*4+1]]; lb[i] = LIN[s[i*4+2]]; } }
  const fr = new Float32Array(N), fg = new Float32Array(N), fb = new Float32Array(N);
  const o = cnv(w, h), g = o.getContext("2d"), out = g.createImageData(w, h), a = out.data;
  for(let y = 0, i = 0; y < h; y++) for(let x = 0; x < w; x++, i++){
    const c = coc[i]; if(c < .35) continue;
    let r = lr[i], v = lg[i], b = lb[i], n = 1; const p = prof[i];
    for(let j = 0; j < NB; j++){ const S = SPI[j], X = x + S[0] * c + .5 | 0, Y = y + S[1] * c + .5 | 0; if(X < 0 || Y < 0 || X >= w || Y >= h) continue;
      const m = Y * w + X, cm = coc[m]; if(prof[m] > p + .04 && cm < S[2] * c * .8) continue;   /* sujet net devant : il ne bave pas sur le fond */
      const l = Math.max(lr[m], lg[m], lb[m]), W = Math.min(1, .15 + cm / c) * (1 + 2 * l * l * l * l); r += lr[m] * W; v += lg[m] * W; b += lb[m] * W; n += W; }
    fr[i] = r / n; fg[i] = v / n; fb[i] = b / n;
  }
  /* second passage, court : efface la trame des points de mesure */
  for(let y = 0, i = 0; y < h; y++) for(let x = 0; x < w; x++, i++){
    const c = coc[i]; if(c < .35) continue; const q2 = c * .2 + .6; let r = fr[i], v = fg[i], b = fb[i], n = 1;
    for(let j = 0; j < 16; j++){ const S = SP2[j], X = x + S[0] * q2 + .5 | 0, Y = y + S[1] * q2 + .5 | 0; if(X < 0 || Y < 0 || X >= w || Y >= h) continue; const m = Y * w + X; if(coc[m] < c * .5) continue; r += fr[m]; v += fg[m]; b += fb[m]; n++; }
    a[i*4] = DELIN[r / n * 4096 | 0]; a[i*4+1] = DELIN[v / n * 4096 | 0]; a[i*4+2] = DELIN[b / n * 4096 | 0]; const t = Math.min(1, (c - .35) / 1.4); a[i*4+3] = t * t * (3 - 2 * t) * 255;
  }
  if(det){ det.w = w; det.h = h; det.R = R; det.tol = tol; etale(a, w, h, Math.max(2, Math.round(Math.max(w, h) / 320))); }
  g.putImageData(out, 0, 0); return o;
}
/* les couleurs du fond flouté débordent un peu sous le sujet : le contour exact est ensuite découpé en pleine définition */
function etale(a, w, h, r){
  const N = w * h, K = [0, 1, 2].map(k => { const o = new Float32Array(N); for(let i = 0; i < N; i++) o[i] = a[i*4+k] * a[i*4+3]; return boite(o, w, h, r); }), q = new Float32Array(N); for(let i = 0; i < N; i++) q[i] = a[i*4+3]; const Q = boite(q, w, h, r);
  for(let i = 0; i < N; i++){ if(a[i*4+3] > 250) continue; if(Q[i] < .5){ a[i*4+3] = 0; continue; } const t = a[i*4+3] / 255; for(let k = 0; k < 3; k++) a[i*4+k] = a[i*4+k] * t + K[k][i] / Q[i] * (1 - t); a[i*4+3] = 255; }
}
const lum = (s, i) => (.2126 * s[i] + .7152 * s[i+1] + .0722 * s[i+2]) / 255;
export function applique(src, C, F, cote, max){
  const q = max ? Math.min(1, Math.sqrt(max / (src.width * src.height))) : 1, c = cnv(Math.round(src.width * q), Math.round(src.height * q)), g = c.getContext("2d", { willReadFrequently: true }); g.imageSmoothingQuality = "high";
  g.drawImage(src, 0, 0, c.width, c.height); if(F.k <= .001) return c;
  const L = {}, f = calque(src, C, F, cote, L), W = c.width, H = c.height, w = L.w, h = L.h, A = L.A, B = L.B, PAS = 256, LA = Math.max(1.4, L.R * .12);
  /* par bandes : distance recalculée à chaque point de la grande image, puis mélange du fond flouté */
  const b = cnv(W, Math.min(PAS, H)), t = b.getContext("2d", { willReadFrequently: true }); t.imageSmoothingQuality = "high";
  const X0 = new Int32Array(W), TX = new Float32Array(W); for(let x = 0; x < W; x++){ const fx = Math.max(0, Math.min(w - 1.001, (x + .5) / W * w - .5)); X0[x] = fx; TX[x] = fx - X0[x]; }
  for(let y0 = 0; y0 < H; y0 += PAS){ const n = Math.min(PAS, H - y0); t.clearRect(0, 0, W, PAS); t.drawImage(f, 0, -y0, W, H);
    const im = g.getImageData(0, y0, W, n), s = im.data, l = t.getImageData(0, 0, W, n).data;
    for(let y = 0, i = 0; y < n; y++){ const fy = Math.max(0, Math.min(h - 1.001, (y + y0 + .5) / H * h - .5)), yy = fy | 0, ty = fy - yy, o = yy * w;
      let g0 = lum(s, i), g1 = g0;
      for(let x = 0; x < W; x++, i += 4){ const g2 = x + 1 < W ? lum(s, i + 4) : g1, I = (g0 + 2 * g1 + g2) / 4; g0 = g1; g1 = g2; if(!l[i+3]) continue; const j = o + X0[x], tx = TX[x], p = (1 - tx) * (1 - ty), q1 = tx * (1 - ty), r = (1 - tx) * ty, u = tx * ty;
        const d = (A[j] * p + A[j+1] * q1 + A[j+w] * r + A[j+w+1] * u) * I + B[j] * p + B[j+1] * q1 + B[j+w] * r + B[j+w+1] * u;
        const e = d > F.max ? (F.avant ? d - F.max : 0) : d < F.min ? F.min - d : 0, k = L.R * Math.min(1, Math.max(0, e - L.tol) / .32); if(k < .35) continue;
        const m = Math.min(1, (k - .35) / LA), z = m * m * (3 - 2 * m) * l[i+3] / 255; s[i] += (l[i] - s[i]) * z; s[i+1] += (l[i+1] - s[i+1]) * z; s[i+2] += (l[i+2] - s[i+2]) * z; } }
    g.putImageData(im, 0, y0); }
  f.width = b.width = 0; return c;
}
