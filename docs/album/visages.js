/* Alexis Événementiel 81 — reconnaissance des visages (« Retrouvez les photos où vous apparaissez »)
   - Alexis (Mac) : analyse à l'avance les photos de l'album → empreintes de visages enregistrées
     dans _apercus/_visages.json, jamais envoyées aux invités.
   - Invité (téléphone, après accord explicite) : l'empreinte de son selfie est calculée dans son navigateur,
     le script compare côté serveur ; les photos pas encore préparées sont analysées sur le téléphone.
   Modèle « sf1 » : détecteur YuNet (MIT) + SFace (Apache 2.0), de l'OpenCV Model Zoo, via onnxruntime-web. Empreinte 128 nombres.
   Les photos sont analysées en grand (1600 px sur le Mac, 1280 px sur téléphone) : les petits visages des photos de groupe sont trouvés. */
const ORT = "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/";
const MOD = new URL("./modeles/", import.meta.url).href;
export const M = "sf1";
export const SEUIL = 1.1;   // distance max (empreintes normalisées) entre deux visages de la même personne ≈ similarité 0,40
let ort = null, det = null, rec = null, TAILLE = 1280;

export async function charger(mac, st){
  TAILLE = mac ? 1600 : 1280;
  if(det && rec) return;
  st && st("Chargement de la reconnaissance des visages (une seule fois, ~10 Mo)…");
  if(!ort){ ort = await import(ORT + "ort.wasm.min.mjs"); ort.env.wasm.wasmPaths = ORT; ort.env.wasm.numThreads = (self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 1) : 1); }
  const o = { executionProviders: ["wasm"], graphOptimizationLevel: "all" };
  [det, rec] = await Promise.all([ort.InferenceSession.create(MOD + "yunet.onnx", o), ort.InferenceSession.create(MOD + "sface.onnx", o)]);
}

/* détecteur seul (0,2 Mo de modèle, sans reconnaissance de personne) : boîtes et 5 points, pour le Portrait de l'éditeur */
export async function reperer(c){
  if(!ort){ ort = await import(ORT + "ort.wasm.min.mjs"); ort.env.wasm.wasmPaths = ORT; ort.env.wasm.numThreads = (self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 1) : 1); }
  if(!det) det = await ort.InferenceSession.create(MOD + "yunet.onnx", { executionProviders: ["wasm"], graphOptimizationLevel: "all" });
  return detecter(c, .6, 1600);
}

/* empreinte 128 nombres ↔ texte compact (octets signés, base64) */
export function pack(v){ const q = new Int8Array(128); for(let i = 0; i < 128; i++) q[i] = Math.max(-127, Math.min(127, Math.round(v[i] * 330))); let s = ""; new Uint8Array(q.buffer).forEach(b => s += String.fromCharCode(b)); return btoa(s); }
export function unpack(b64){ const t = atob(b64), v = new Float32Array(128); for(let i = 0; i < 128; i++) v[i] = ((t.charCodeAt(i) << 24) >> 24) / 330; return v; }

async function image(src){
  const b = src instanceof Blob ? src : await (await fetch(src)).blob();
  const bmp = await createImageBitmap(b, { imageOrientation: "from-image" });
  const c = document.createElement("canvas"); c.width = bmp.width; c.height = bmp.height; c.getContext("2d").drawImage(bmp, 0, 0); bmp.close && bmp.close(); return c;
}

/* détection : tous les visages (boîte + 5 points : yeux, nez, coins de la bouche) */
async function detecter(c, seuil = .6, taille = TAILLE){
  const s = Math.min(1, taille / Math.max(c.width, c.height)), nw = Math.round(c.width * s), nh = Math.round(c.height * s);
  const W = Math.ceil(nw / 32) * 32, H = Math.ceil(nh / 32) * 32;
  const t = document.createElement("canvas"); t.width = W; t.height = H; const x = t.getContext("2d", { willReadFrequently: true });
  x.fillStyle = "#000"; x.fillRect(0, 0, W, H); x.drawImage(c, 0, 0, nw, nh);
  const px = x.getImageData(0, 0, W, H).data, n = W * H, f = new Float32Array(3 * n);
  for(let i = 0; i < n; i++){ f[i] = px[4 * i + 2]; f[n + i] = px[4 * i + 1]; f[2 * n + i] = px[4 * i]; }   // YuNet : BGR, 0–255
  const out = await det.run({ [det.inputNames[0]]: new ort.Tensor("float32", f, [1, 3, H, W]) }), o = k => out[k].data;
  const res = [];
  [8, 16, 32].forEach(st => { const cl = o("cls_" + st), ob = o("obj_" + st), bb = o("bbox_" + st), kp = o("kps_" + st), gw = W / st;
    for(let k = 0; k < cl.length; k++){
      const sc = Math.sqrt(Math.min(1, Math.max(0, cl[k])) * Math.min(1, Math.max(0, ob[k]))); if(sc < seuil) continue;
      const col = k % gw, row = Math.floor(k / gw), cx = (col + bb[4 * k]) * st, cy = (row + bb[4 * k + 1]) * st, w = Math.exp(bb[4 * k + 2]) * st, h = Math.exp(bb[4 * k + 3]) * st;
      const b = [(cx - w / 2) / s, (cy - h / 2) / s, (cx + w / 2) / s, (cy + h / 2) / s];
      const p = []; for(let j = 0; j < 5; j++) p.push([(col + kp[10 * k + 2 * j]) * st / s, (row + kp[10 * k + 2 * j + 1]) * st / s]);
      res.push({ s: sc, b, p }); } });
  res.sort((a, b) => b.s - a.s);
  const iou = (a, b) => { const w = Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])), h = Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1])), i = w * h;
    return i / ((a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - i + 1e-9); };
  const keep = []; res.forEach(r => { if(keep.every(k => iou(r.b, k.b) < .3)) keep.push(r); });
  return keep;
}

/* visage redressé (112×112, yeux à la même place pour tout le monde) → empreinte normalisée */
const REF = [[38.2946, 51.6963], [73.5318, 51.5014], [56.0252, 71.7366], [41.5493, 92.3655], [70.7299, 92.2041]];
async function empreinte(c, p){
  // similitude (rotation + échelle + translation) qui amène les 5 points sur REF, au sens des moindres carrés
  let mx = 0, my = 0, rx = 0, ry = 0; p.forEach((q, i) => { mx += q[0]; my += q[1]; rx += REF[i][0]; ry += REF[i][1]; }); mx /= 5; my /= 5; rx /= 5; ry /= 5;
  let sxx = 0, sxy = 0, n2 = 0; p.forEach((q, i) => { const ax = q[0] - mx, ay = q[1] - my, bx = REF[i][0] - rx, by = REF[i][1] - ry; sxx += ax * bx + ay * by; sxy += ax * by - ay * bx; n2 += ax * ax + ay * ay; });
  const a = sxx / n2, b = sxy / n2, tx = rx - (a * mx - b * my), ty = ry - (b * mx + a * my);
  const t = document.createElement("canvas"); t.width = t.height = 112; const x = t.getContext("2d", { willReadFrequently: true });
  x.fillStyle = "#000"; x.fillRect(0, 0, 112, 112); x.imageSmoothingQuality = "high"; x.setTransform(a, b, -b, a, tx, ty); x.drawImage(c, 0, 0);
  const px = x.getImageData(0, 0, 112, 112).data, n = 112 * 112, f = new Float32Array(3 * n);
  for(let i = 0; i < n; i++){ f[i] = px[4 * i]; f[n + i] = px[4 * i + 1]; f[2 * n + i] = px[4 * i + 2]; }   // SFace : RGB, 0–255
  const out = await rec.run({ [rec.inputNames[0]]: new ort.Tensor("float32", f, [1, 3, 112, 112]) }), v = out[rec.outputNames[0]].data;
  let s = 0; for(let i = 0; i < 128; i++) s += v[i] * v[i]; s = Math.sqrt(s) || 1;
  return Float32Array.from(v, e => e / s);
}
const assez = r => Math.min(r.b[2] - r.b[0], r.b[3] - r.b[1]) >= 20;   // visages de moins de 20 px : trop flous pour être reconnus

/* tous les visages d'une image : [[x, y, l, h (0–1), empreinte]] */
export async function visages(src){
  const c = await image(src), out = [];
  for(const r of (await detecter(c)).filter(assez).slice(0, 40)){ const v = await empreinte(c, r.p);
    out.push([+(r.b[0] / c.width).toFixed(3), +(r.b[1] / c.height).toFixed(3), +((r.b[2] - r.b[0]) / c.width).toFixed(3), +((r.b[3] - r.b[1]) / c.height).toFixed(3), pack(v)]); }
  return out;
}
/* selfie : le plus grand visage, plus une petite version JPEG (600 px) pour qu'Alexis puisse vérifier */
export async function selfie(file){
  const c = await image(file), r = await detecter(c, .5);
  if(!r.length) return null;
  const best = r.sort((a, b) => (b.b[2] - b.b[0]) * (b.b[3] - b.b[1]) - (a.b[2] - a.b[0]) * (a.b[3] - a.b[1]))[0];
  const e = best.p, t = (e[2][0] - e[0][0]) / ((e[1][0] - e[0][0]) || 1);   // nez entre les deux yeux ? sinon visage de profil, mal reconnu
  if(!(t > .25 && t < .75)) return { profil: true };
  const v = await empreinte(c, best.p);
  const k = Math.min(1, 600 / Math.max(c.width, c.height)), s = document.createElement("canvas"); s.width = Math.round(c.width * k); s.height = Math.round(c.height * k); s.getContext("2d").drawImage(c, 0, 0, s.width, s.height);
  return { d: pack(v), jpg: s.toDataURL("image/jpeg", .8).split(",")[1], n: r.length };
}
/* téléphone de l'invité : plus petite distance entre ses selfies (liste d'empreintes) et les visages d'une photo (9 = aucun visage) */
export async function distance(src, mes){
  const c = await image(src); let best = 9;
  for(const r of (await detecter(c)).filter(assez).slice(0, 40)){ const v = await empreinte(c, r.p);
    for(const me of mes){ let s = 0; for(let i = 0; i < 128; i++){ const d = v[i] - me[i]; s += d * d; } best = Math.min(best, Math.sqrt(s)); } }
  return best;
}
/* Best of (Alexis et clients connectés) : tous les visages d'une photo choisie dans la galerie (selfie ou n'importe quelle photo),
   chacun avec une petite vignette ronde pour choisir qui chercher. Rien n'est envoyé : seules les empreintes partent pour la comparaison. */
export async function portraits(file){
  const c = await image(file), out = [];
  for(const r of (await detecter(c, .5)).filter(assez).slice(0, 20)){
    const e = r.p, t = (e[2][0] - e[0][0]) / ((e[1][0] - e[0][0]) || 1), w = r.b[2] - r.b[0], h = r.b[3] - r.b[1], m = Math.max(w, h) * .35;
    const x0 = Math.max(0, r.b[0] - m), y0 = Math.max(0, r.b[1] - m), cw = Math.min(c.width - x0, w + 2 * m), ch = Math.min(c.height - y0, h + 2 * m);
    const s = document.createElement("canvas"); s.width = s.height = 160; const x = s.getContext("2d"); x.fillStyle = "#000"; x.fillRect(0, 0, 160, 160);
    const k = 160 / Math.max(cw, ch); x.drawImage(c, x0, y0, cw, ch, (160 - cw * k) / 2, (160 - ch * k) / 2, cw * k, ch * k);
    out.push({ d: pack(await empreinte(c, r.p)), img: s.toDataURL("image/jpeg", .85), profil: !(t > .2 && t < .8), aire: w * h }); }
  return out.sort((a, b) => b.aire - a.aire);
}
